import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { getSessionSecret } from './security';

const COOKIE_NAME = 'findora_sid';
const SESSION_SECRET = getSessionSecret(process.env);

export interface ActorContext {
  uid: string;
  email?: string;
  emailVerified: boolean;
  isAdmin: boolean;
  isAuthenticated: boolean;
}

export class AuthenticationError extends Error {
  constructor(message: string, public readonly statusCode: number = 401) {
    super(message);
    this.name = 'AuthenticationError';
  }
}

let authInitAttempted = false;
let firebaseAdminEnabled = false;

function ensureFirebaseAdminAuth(): boolean {
  if (authInitAttempted) return firebaseAdminEnabled;
  authInitAttempted = true;
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return false;
    const raw = fs.readFileSync(configPath, 'utf8');
    const cfg = JSON.parse(raw) as { projectId?: string };
    const projectId = typeof cfg.projectId === 'string' ? cfg.projectId.trim() : '';
    if (!projectId || projectId === 'remixed-project-id') return false;
    if (getApps().length === 0) initializeApp({ projectId });
    else getApp();
    firebaseAdminEnabled = true;
    return true;
  } catch {
    firebaseAdminEnabled = false;
    return false;
  }
}

function signSessionId(uid: string): string {
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(uid).digest('hex');
  return `${uid}.${sig}`;
}

function verifySignedSessionId(rawCookie: string): string | null {
  const idx = rawCookie.lastIndexOf('.');
  if (idx <= 0) return null;
  const uid = rawCookie.slice(0, idx);
  const sig = rawCookie.slice(idx + 1);
  if (!/^guest-[a-f0-9]{16}$/.test(uid)) return null;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(uid).digest('hex');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return null;
  return crypto.timingSafeEqual(sigBuf, expBuf) ? uid : null;
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const k = part.slice(0, eqIdx).trim();
    try {
      out[k] = decodeURIComponent(part.slice(eqIdx + 1).trim());
    } catch {
      // Ignore malformed cookie values and issue a new guest session below.
    }
  }
  return out;
}

function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const xfProto = req.headers['x-forwarded-proto'];
  return typeof xfProto === 'string' && xfProto.split(',')[0].trim().toLowerCase() === 'https';
}

export function attachGuestSessionCookie(req: Request, res: Response, guestUid: string): void {
  const signed = signSessionId(guestUid);
  const secure = isHttpsRequest(req);
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(signed)}`,
    'Path=/',
    'HttpOnly',
    'Max-Age=2592000',
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (secure) parts.push('Secure', 'Partitioned');
  res.setHeader('Set-Cookie', parts.join('; '));
}

export interface ActorResolverDependencies {
  ensureAuth: () => boolean;
  verifyIdToken: (token: string) => Promise<DecodedIdToken>;
}

/** Dependency-injected resolver allows auth decisions to be tested without Firebase credentials. */
export function createActorResolver(dependencies: ActorResolverDependencies) {
  return async (req: Request, res: Response): Promise<ActorContext> => {
    const authHeader = req.headers.authorization;
    if (authHeader !== undefined) {
      const match = /^Bearer\s+(\S+)$/i.exec(authHeader);
      if (!match) throw new AuthenticationError('Invalid bearer token.', 401);
      if (!dependencies.ensureAuth()) {
        throw new AuthenticationError('Authentication service is temporarily unavailable.', 503);
      }

      let decoded: DecodedIdToken;
      try {
        decoded = await dependencies.verifyIdToken(match[1]);
      } catch {
        throw new AuthenticationError('Invalid or expired authentication token.', 401);
      }
      if (!decoded.uid) throw new AuthenticationError('Invalid authentication token.', 401);

      const email = typeof decoded.email === 'string' ? decoded.email : undefined;
      const emailVerified = decoded.email_verified === true;
      return {
        uid: decoded.uid,
        email,
        emailVerified,
        // Admin privileges must be explicitly granted as a Firebase custom claim.
        isAdmin: emailVerified && decoded.admin === true,
        isAuthenticated: true,
      };
    }

    const cookies = parseCookies(req.headers.cookie);
    const existingCookie = cookies[COOKIE_NAME];
    if (existingCookie) {
      const verifiedUid = verifySignedSessionId(existingCookie);
      if (verifiedUid) {
        return {
          uid: verifiedUid,
          emailVerified: false,
          isAdmin: false,
          isAuthenticated: false,
        };
      }
    }

    // Guests remain supported when no bearer token was supplied.
    const freshGuestUid = `guest-${crypto.randomBytes(8).toString('hex')}`;
    attachGuestSessionCookie(req, res, freshGuestUid);
    return {
      uid: freshGuestUid,
      emailVerified: false,
      isAdmin: false,
      isAuthenticated: false,
    };
  };
}

export const resolveActor = createActorResolver({
  ensureAuth: ensureFirebaseAdminAuth,
  verifyIdToken: (token) => getAuth().verifyIdToken(token),
});
