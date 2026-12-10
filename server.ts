import 'dotenv/config';
import express, { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';
import { validateImageDataUrl, validateReportInput } from './src/lib/validation';
import { DEFAULT_MATCHING_WEIGHTS, MatchingWeights, VerificationAnswerInput } from './src/types/findora';
import { isGeminiConfigured } from './server/geminiClient';
import { runVisionAgent } from './server/agents/visionAgent';
import { AssistantMessage, runAssistantChat } from './server/agents/assistantAgent';
import { findoraStore } from './server/store';
import { resolveActor } from './server/auth';
import {
  orchestrateArrangeRecovery,
  orchestrateDeleteItem,
  orchestrateHumanConfirmReturn,
  orchestrateManualApprove,
  orchestrateMatchingSweep,
  orchestrateNewReport,
  orchestrateStartVerification,
  orchestrateSubmitVerification,
  orchestrateUpdateItem,
} from './server/orchestrator';

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

// Trust reverse proxy headers (Cloud Run / Vercel / AI Studio preview)
app.set('trust proxy', 1);

// Strict CORS origin validation
const explicitOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

if (process.env.APP_URL) {
  explicitOrigins.push(process.env.APP_URL.trim());
}

const allowedOriginSet = new Set([
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  ...explicitOrigins,
]);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow same-origin requests with no Origin header (e.g. server curl, SSR, mobile webview)
      if (!origin) return callback(null, true);
      if (allowedOriginSet.has(origin)) return callback(null, true);
      try {
        const parsed = new URL(origin);
        if (
          parsed.protocol === 'https:' &&
          (parsed.hostname.endsWith('.run.app') || parsed.hostname.endsWith('.vercel.app'))
        ) {
          return callback(null, true);
        }
      } catch {
        // invalid URL
      }
      return callback(new Error('Origin not allowed by FINDORA CORS policy'));
    },
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    credentials: true,
  }),
);

// Bounded JSON body parser to support validated base64 images up to ~6MB
app.use(express.json({ limit: '6mb' }));

// Rate limiting on AI and mutating routes
const aiLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  validate: { trustProxy: false },
  message: { error: 'Too many AI requests from this client. Please wait a few minutes and try again.' },
});

const writeLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  limit: 45,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  validate: { trustProxy: false },
  message: { error: 'Too many write requests from this client. Please slow down and try again.' },
});

// Health & capabilities status
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    service: 'findora-backend',
    aiMode: isGeminiConfigured() ? 'gemini_live' : 'demo_fallback',
    geminiConfigured: isGeminiConfigured(),
    timestamp: new Date().toISOString(),
  });
});

// Dashboard state (PII contacts and notifications strictly scoped to active actor)
app.get('/api/dashboard', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const actor = await resolveActor(req, res);
    res.json({
      actor: {
        uid: actor.uid,
        isAdmin: actor.isAdmin,
        isAuthenticated: actor.isAuthenticated,
      },
      stats: findoraStore.getStats(),
      items: findoraStore.getPublicItems(),
      matches: findoraStore.getEnrichedMatchesForActor(actor.uid, actor.isAdmin),
      notifications: findoraStore.getNotificationsForActor(actor.uid, actor.isAdmin),
      aiConfigured: isGeminiConfigured(),
    });
  } catch (err) {
    next(err);
  }
});

app.get('/api/items', (_req: Request, res: Response) => {
  res.json({ items: findoraStore.getPublicItems() });
});

// Create a new lost or found report & run AI Vision + Matching orchestrator
app.post('/api/items', writeLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const validation = validateReportInput(req.body ?? {});
    if (!validation.valid) {
      res.status(400).json({
        error: 'Validation failed',
        details: validation.errors,
      });
      return;
    }

    const actor = await resolveActor(req, res);
    const result = await orchestrateNewReport(req.body, actor);
    res.status(201).json({
      item: result.item,
      detectedMatches: result.detectedMatches,
      aiNotice: result.aiNotice,
      stats: findoraStore.getStats(),
    });
  } catch (err) {
    next(err);
  }
});

// Update report fields or status (report owner or admin only)
app.patch('/api/items/:id', writeLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const actor = await resolveActor(req, res);
    const id = String(req.params.id || '');
    const { itemName, description, visibleCharacteristics, location, status } = req.body ?? {};
    const allowedStatus = status === 'open' || status === 'matched' || status === 'recovered' ? status : undefined;
    if (typeof itemName === 'string' && itemName.trim().length < 2) {
      res.status(400).json({ error: 'Item name must be at least 2 characters.' });
      return;
    }
    if (typeof description === 'string' && description.trim().length < 8) {
      res.status(400).json({ error: 'Description must be at least 8 characters.' });
      return;
    }
    const updated = orchestrateUpdateItem(
      id,
      { itemName, description, visibleCharacteristics, location, status: allowedStatus },
      actor,
    );
    res.json({ item: updated, stats: findoraStore.getStats() });
  } catch (err) {
    next(err);
  }
});

// Delete a report and clean up orphaned matches/notifications (report owner or admin only)
app.delete('/api/items/:id', writeLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const actor = await resolveActor(req, res);
    const id = String(req.params.id || '');
    orchestrateDeleteItem(id, actor);
    res.json({
      deletedId: id,
      stats: findoraStore.getStats(),
      items: findoraStore.getPublicItems(),
      matches: findoraStore.getEnrichedMatchesForActor(actor.uid, actor.isAdmin),
      notifications: findoraStore.getNotificationsForActor(actor.uid, actor.isAdmin),
    });
  } catch (err) {
    next(err);
  }
});

// Standalone AI Vision preview endpoint
app.post('/api/ai/vision', aiLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { itemName, category, description, visibleCharacteristics, imageDataUrl } = req.body ?? {};
    if (typeof itemName !== 'string' || itemName.trim().length < 2) {
      res.status(400).json({ error: 'Item name is required for vision analysis.' });
      return;
    }
    if (imageDataUrl) {
      const imgErr = validateImageDataUrl(imageDataUrl);
      if (imgErr) {
        res.status(400).json({ error: imgErr });
        return;
      }
    }

    const vision = await runVisionAgent({
      itemName: itemName.trim(),
      category: category || 'Accessories',
      description: typeof description === 'string' ? description.trim() : itemName.trim(),
      visibleCharacteristics:
        typeof visibleCharacteristics === 'string' ? visibleCharacteristics.trim() : undefined,
      imageDataUrl,
    });
    res.json({ vision });
  } catch (err) {
    next(err);
  }
});

app.get('/api/matches', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const actor = await resolveActor(req, res);
    res.json({ matches: findoraStore.getEnrichedMatchesForActor(actor.uid, actor.isAdmin) });
  } catch (err) {
    next(err);
  }
});

// Run configurable weighted AI matching sweep
app.post('/api/matches/scan', aiLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const actor = await resolveActor(req, res);
    const rawWeights = req.body?.weights as Partial<MatchingWeights> | undefined;
    const weights: MatchingWeights = {
      visual: typeof rawWeights?.visual === 'number' && rawWeights.visual >= 0 ? rawWeights.visual : DEFAULT_MATCHING_WEIGHTS.visual,
      description:
        typeof rawWeights?.description === 'number' && rawWeights.description >= 0
          ? rawWeights.description
          : DEFAULT_MATCHING_WEIGHTS.description,
      location:
        typeof rawWeights?.location === 'number' && rawWeights.location >= 0
          ? rawWeights.location
          : DEFAULT_MATCHING_WEIGHTS.location,
      date: typeof rawWeights?.date === 'number' && rawWeights.date >= 0 ? rawWeights.date : DEFAULT_MATCHING_WEIGHTS.date,
    };

    const result = await orchestrateMatchingSweep(weights);
    res.json({
      matches: findoraStore.getEnrichedMatchesForActor(actor.uid, actor.isAdmin),
      newlyCreated: result.newlyCreated,
      stats: findoraStore.getStats(),
      notifications: findoraStore.getNotificationsForActor(actor.uid, actor.isAdmin),
    });
  } catch (err) {
    next(err);
  }
});

// Initiate ownership verification & get private questions (never exposes ground-truth answers)
app.post('/api/matches/:id/verify/start', writeLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const actor = await resolveActor(req, res);
    const id = String(req.params.id || '');
    const match = await orchestrateStartVerification(id, actor);
    res.json({
      match,
      notifications: findoraStore.getNotificationsForActor(actor.uid, actor.isAdmin),
    });
  } catch (err) {
    next(err);
  }
});

// Evaluate owner's private verification answers
app.post('/api/matches/:id/verify/submit', writeLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const actor = await resolveActor(req, res);
    const id = String(req.params.id || '');
    const answers = req.body?.answers as VerificationAnswerInput[] | undefined;
    if (!Array.isArray(answers) || answers.length === 0) {
      res.status(400).json({ error: 'Please provide at least one verification answer.' });
      return;
    }

    const sanitizedAnswers = answers.map((a) => ({
      questionId: String(a.questionId || ''),
      answer: String(a.answer || '').slice(0, 600),
    }));

    const match = await orchestrateSubmitVerification(id, sanitizedAnswers, actor);
    res.json({
      match,
      notifications: findoraStore.getNotificationsForActor(actor.uid, actor.isAdmin),
    });
  } catch (err) {
    next(err);
  }
});

// Custodian / Admin approval for matches escalated to manual_review
app.post('/api/matches/:id/manual-approve', writeLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const actor = await resolveActor(req, res);
    const id = String(req.params.id || '');
    const reviewNote = typeof req.body?.reviewNote === 'string' ? req.body.reviewNote : undefined;
    const match = orchestrateManualApprove(id, actor, reviewNote);
    res.json({
      match,
      notifications: findoraStore.getNotificationsForActor(actor.uid, actor.isAdmin),
    });
  } catch (err) {
    next(err);
  }
});

// Move passed-verification match to recovery_arranged and unlock participant contacts
app.post('/api/matches/:id/arrange', writeLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const actor = await resolveActor(req, res);
    const id = String(req.params.id || '');
    const match = orchestrateArrangeRecovery(id, actor);
    res.json({
      match,
      notifications: findoraStore.getNotificationsForActor(actor.uid, actor.isAdmin),
    });
  } catch (err) {
    next(err);
  }
});

// Require explicit human confirmation before marking item successfully_returned
app.post('/api/matches/:id/confirm-recovery', writeLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const actor = await resolveActor(req, res);
    const id = String(req.params.id || '');
    const confirmerName = String(req.body?.confirmerName || 'Owner / Desk Reviewer').slice(0, 100);
    const match = orchestrateHumanConfirmReturn(id, confirmerName, actor);
    res.json({
      match,
      stats: findoraStore.getStats(),
      notifications: findoraStore.getNotificationsForActor(actor.uid, actor.isAdmin),
    });
  } catch (err) {
    next(err);
  }
});

app.get('/api/notifications', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const actor = await resolveActor(req, res);
    res.json({ notifications: findoraStore.getNotificationsForActor(actor.uid, actor.isAdmin) });
  } catch (err) {
    next(err);
  }
});

// FINDORA AI Concierge Assistant endpoint
app.post('/api/assistant', aiLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rawMessage = req.body?.message;
    if (typeof rawMessage !== 'string' || rawMessage.trim().length < 2) {
      res.status(400).json({ error: 'Please enter a question for the FINDORA assistant.' });
      return;
    }

    const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
    const history: AssistantMessage[] = rawHistory
      .filter(
        (m: unknown): m is AssistantMessage =>
          Boolean(m) &&
          typeof m === 'object' &&
          ((m as AssistantMessage).role === 'user' || (m as AssistantMessage).role === 'assistant') &&
          typeof (m as AssistantMessage).content === 'string',
      )
      .slice(-6);

    const result = await runAssistantChat(rawMessage, history);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

app.patch('/api/notifications/:id/read', writeLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const actor = await resolveActor(req, res);
    const id = String(req.params.id || '');
    const notif = findoraStore.getNotificationById(id);
    if (!notif) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    if (!actor.isAdmin && notif.userId !== actor.uid) {
      res.status(403).json({ error: 'Forbidden: Cannot update another user notification.' });
      return;
    }
    const updated = findoraStore.markNotificationRead(id);
    res.json({ notification: updated });
  } catch (err) {
    next(err);
  }
});

app.post('/api/workspace/clear', writeLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const actor = await resolveActor(req, res);
    findoraStore.clearWorkspaceForActor(actor.uid, actor.isAdmin);
    res.json({
      stats: findoraStore.getStats(),
      items: findoraStore.getPublicItems(),
      matches: findoraStore.getEnrichedMatchesForActor(actor.uid, actor.isAdmin),
      notifications: findoraStore.getNotificationsForActor(actor.uid, actor.isAdmin),
    });
  } catch (err) {
    next(err);
  }
});

app.post('/api/demo/reset', writeLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const actor = await resolveActor(req, res);
    findoraStore.clearWorkspaceForActor(actor.uid, actor.isAdmin);
    res.json({
      stats: findoraStore.getStats(),
      items: findoraStore.getPublicItems(),
      matches: findoraStore.getEnrichedMatchesForActor(actor.uid, actor.isAdmin),
      notifications: findoraStore.getNotificationsForActor(actor.uid, actor.isAdmin),
    });
  } catch (err) {
    next(err);
  }
});

// Secure API error handler (never leaks stack traces in production)
app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
  if (!req.path.startsWith('/api/')) {
    res.status(500).send('Internal server error');
    return;
  }
  const message = err instanceof Error ? err.message : 'Unexpected server error';
  const status = message.startsWith('Forbidden') || message.includes('CORS')
    ? 403
    : message.includes('not found')
      ? 404
      : 400;
  res.status(status).json({
    error: message,
  });
});

async function startServer() {
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FINDORA server running on http://0.0.0.0:${PORT} (${isProduction ? 'production' : 'development'})`);
  });
}

startServer();
