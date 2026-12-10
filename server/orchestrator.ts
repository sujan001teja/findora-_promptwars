import crypto from 'node:crypto';
import {
  CreateReportPayload,
  DEFAULT_MATCHING_WEIGHTS,
  EnrichedMatch,
  FullItemRecord,
  MatchRecord,
  MatchingWeights,
  PublicItemReport,
  VerificationAnswerInput,
} from '../src/types/findora';
import { maskContactInfo, sanitizePublicItem } from '../src/lib/validation';
import { runVisionAgent } from './agents/visionAgent';
import { runMatchingAgentForPair } from './agents/matchingAgent';
import {
  evaluateVerificationAnswers,
  generateVerificationQuestions,
} from './agents/verificationAgent';
import {
  buildNotification,
  canConfirmHumanReturn,
  createMatchDetectedNotifications,
  getNextRecoveryStatusAfterVerification,
} from './agents/recoveryAgent';
import { findoraStore } from './store';
import type { ActorContext } from './auth';

export interface ReportSubmissionResult {
  item: PublicItemReport;
  detectedMatches: EnrichedMatch[];
  aiNotice?: string;
}

function assertParticipantOrAdmin(match: MatchRecord, actor: ActorContext): void {
  if (actor.isAdmin) return;
  if (match.lostOwnerId === actor.uid || match.foundOwnerId === actor.uid) return;
  throw new Error('Forbidden: Only a participant on this match or an administrator can perform this action.');
}

function assertCustodianOrAdmin(match: MatchRecord, actor: ActorContext): void {
  if (actor.isAdmin || match.foundOwnerId === actor.uid) return;
  throw new Error('Forbidden: Only the finder/custodian or an administrator can approve escalated verification.');
}

export async function orchestrateNewReport(
  payload: CreateReportPayload,
  actor: ActorContext,
): Promise<ReportSubmissionResult> {
  const startEpoch = findoraStore.getEpoch();
  const now = new Date().toISOString();
  const id = `${payload.reportType}-${crypto.randomUUID().slice(0, 8)}`;
  const ownerId = actor.uid;

  let aiVision;
  let aiNotice: string | undefined;

  try {
    aiVision = await runVisionAgent({
      itemName: payload.itemName.trim(),
      category: payload.category,
      description: payload.description.trim(),
      visibleCharacteristics: payload.visibleCharacteristics?.trim(),
      imageDataUrl: payload.imageDataUrl,
    });
    if (aiVision.notice) {
      aiNotice = aiVision.notice;
    }
  } catch (err) {
    aiNotice =
      err instanceof Error
        ? `${err.message} Saved item using user-entered description.`
        : 'AI vision analysis unavailable; saved using user-entered description.';
    aiVision = {
      color: 'Not analyzed',
      shape: payload.category,
      brandOrType: payload.itemName.trim(),
      material: 'Not analyzed',
      visibleFeatures: [],
      summary: payload.description.trim().slice(0, 140),
      source: 'demo_fallback' as const,
      notice: aiNotice,
    };
  }

  const imageUrl = payload.imageDataUrl || payload.imageUrl || undefined;

  const fullRecord: FullItemRecord = {
    id,
    ownerId,
    reportType: payload.reportType,
    itemName: payload.itemName.trim(),
    category: payload.category,
    description: payload.description.trim(),
    visibleCharacteristics: payload.visibleCharacteristics?.trim() || '',
    location: payload.location.trim(),
    eventDate: payload.eventDate.trim(),
    imageUrl,
    aiVision,
    aiVisionSummary: aiVision.summary,
    status: 'open',
    isDemo: false,
    contactMasked: maskContactInfo(payload.contactInfo),
    createdAt: now,
    updatedAt: now,
    privateDetails: {
      ownerId,
      reporterName: payload.reporterName.trim(),
      contactInfo: payload.contactInfo.trim(),
      hiddenDetails: payload.hiddenDetails?.trim() || '',
    },
  };

  if (findoraStore.getEpoch() !== startEpoch) {
    return {
      item: sanitizePublicItem(fullRecord),
      detectedMatches: [],
      aiNotice,
    };
  }

  findoraStore.addItem(fullRecord);
  const publicItem = sanitizePublicItem(fullRecord);

  // Run Matching Agent against open/matched opposite-type reports
  const candidates = findoraStore
    .getAllFullItems()
    .filter(
      (other) =>
        other.reportType !== fullRecord.reportType &&
        other.status !== 'recovered' &&
        other.id !== fullRecord.id,
    );

  const eligibleCandidates = candidates.filter((candidate) => {
    const lost = fullRecord.reportType === 'lost' ? fullRecord : candidate;
    const found = fullRecord.reportType === 'found' ? fullRecord : candidate;
    return !findoraStore.findMatchByPair(lost.id, found.id);
  });

  const evaluatedPairs = await Promise.all(
    eligibleCandidates.map(async (candidate) => {
      const lost = fullRecord.reportType === 'lost' ? fullRecord : candidate;
      const found = fullRecord.reportType === 'found' ? fullRecord : candidate;
      const pairResult = await runMatchingAgentForPair(
        sanitizePublicItem(lost),
        sanitizePublicItem(found),
        DEFAULT_MATCHING_WEIGHTS,
      );
      return { lost, found, pairResult };
    }),
  );

  const matchedPairs = evaluatedPairs.filter(({ pairResult }) => pairResult.confidenceScore >= 52);
  const questionsByPair = await Promise.all(
    matchedPairs.map(({ lost, found }) => generateVerificationQuestions(lost, found)),
  );

  const createdMatches: EnrichedMatch[] = [];

  if (findoraStore.getEpoch() !== startEpoch) {
    return {
      item: publicItem,
      detectedMatches: [],
      aiNotice,
    };
  }

  matchedPairs.forEach(({ lost, found, pairResult }, idx) => {
    const questions = questionsByPair[idx];
    const matchId = `match-${crypto.randomUUID().slice(0, 8)}`;
    const matchRecord: MatchRecord = {
      id: matchId,
      lostItemId: lost.id,
      foundItemId: found.id,
      lostOwnerId: lost.ownerId,
      foundOwnerId: found.ownerId,
      confidenceScore: pairResult.confidenceScore,
      scoreBreakdown: pairResult.scoreBreakdown,
      explanation: pairResult.explanation,
      analysisSource: pairResult.analysisSource,
      disclaimer: pairResult.disclaimer,
      verificationQuestions: questions,
      verificationStatus: 'pending',
      recoveryStatus: 'match_detected',
      humanConfirmed: false,
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    };

    findoraStore.addMatch(matchRecord);
    findoraStore.updateItemStatus(lost.id, 'matched');
    findoraStore.updateItemStatus(found.id, 'matched');

    const notifs = createMatchDetectedNotifications(
      matchRecord,
      sanitizePublicItem(lost),
      sanitizePublicItem(found),
    );
    for (const n of notifs) {
      findoraStore.addNotification(n);
    }

    createdMatches.push({
      ...matchRecord,
      lostItem: sanitizePublicItem(lost),
      foundItem: sanitizePublicItem(found),
    });
  });

  return {
    item: publicItem,
    detectedMatches: createdMatches,
    aiNotice,
  };
}

export async function orchestrateMatchingSweep(
  weights: MatchingWeights = DEFAULT_MATCHING_WEIGHTS,
): Promise<{ matches: EnrichedMatch[]; newlyCreated: number }> {
  const startEpoch = findoraStore.getEpoch();
  const allItems = findoraStore.getAllFullItems();
  const lostItems = allItems.filter((i) => i.reportType === 'lost' && i.status !== 'recovered');
  const foundItems = allItems.filter((i) => i.reportType === 'found' && i.status !== 'recovered');

  const pairs = lostItems.flatMap((lost) => foundItems.map((found) => ({ lost, found })));
  const evaluated = await Promise.all(
    pairs.map(async ({ lost, found }) => {
      const existing = findoraStore.findMatchByPair(lost.id, found.id);
      const pairResult = await runMatchingAgentForPair(
        sanitizePublicItem(lost),
        sanitizePublicItem(found),
        weights,
      );
      return { lost, found, existing, pairResult };
    }),
  );

  if (findoraStore.getEpoch() !== startEpoch) {
    return {
      matches: findoraStore.getEnrichedMatches(),
      newlyCreated: 0,
    };
  }

  let newlyCreated = 0;
  const now = new Date().toISOString();

  const toCreate = evaluated.filter(({ existing, pairResult }) => !existing && pairResult.confidenceScore >= 52);
  const generatedQuestions = await Promise.all(
    toCreate.map(({ lost, found }) => generateVerificationQuestions(lost, found)),
  );
  let createIdx = 0;

  for (const { lost, found, existing, pairResult } of evaluated) {
    if (existing) {
      findoraStore.updateMatch(existing.id, (curr) => ({
        ...curr,
        confidenceScore: pairResult.confidenceScore,
        scoreBreakdown: pairResult.scoreBreakdown,
        explanation: pairResult.explanation,
        analysisSource: pairResult.analysisSource,
        updatedAt: now,
      }));
    } else if (pairResult.confidenceScore >= 52) {
      const questions = generatedQuestions[createIdx++];
      const matchId = `match-${crypto.randomUUID().slice(0, 8)}`;
      const matchRecord: MatchRecord = {
        id: matchId,
        lostItemId: lost.id,
        foundItemId: found.id,
        lostOwnerId: lost.ownerId,
        foundOwnerId: found.ownerId,
        confidenceScore: pairResult.confidenceScore,
        scoreBreakdown: pairResult.scoreBreakdown,
        explanation: pairResult.explanation,
        analysisSource: pairResult.analysisSource,
        disclaimer: pairResult.disclaimer,
        verificationQuestions: questions,
        verificationStatus: 'pending',
        recoveryStatus: 'match_detected',
        humanConfirmed: false,
        isDemo: lost.isDemo && found.isDemo,
        createdAt: now,
        updatedAt: now,
      };
      findoraStore.addMatch(matchRecord);
      findoraStore.updateItemStatus(lost.id, 'matched');
      findoraStore.updateItemStatus(found.id, 'matched');
      for (const n of createMatchDetectedNotifications(
        matchRecord,
        sanitizePublicItem(lost),
        sanitizePublicItem(found),
      )) {
        findoraStore.addNotification(n);
      }
      newlyCreated += 1;
    }
  }

  return {
    matches: findoraStore.getEnrichedMatches(),
    newlyCreated,
  };
}

export async function orchestrateStartVerification(
  matchId: string,
  actor: ActorContext,
): Promise<EnrichedMatch> {
  const match = findoraStore.getMatchById(matchId);
  if (!match) {
    throw new Error('Match not found.');
  }
  assertParticipantOrAdmin(match, actor);

  const lost = findoraStore.getFullItemById(match.lostItemId);
  const found = findoraStore.getFullItemById(match.foundItemId);
  if (!lost || !found) {
    throw new Error('Associated lost or found item record is missing.');
  }

  const questions =
    match.verificationQuestions.length > 0
      ? match.verificationQuestions
      : await generateVerificationQuestions(lost, found);

  const updated = findoraStore.updateMatch(matchId, (curr) => ({
    ...curr,
    verificationQuestions: questions,
    recoveryStatus:
      curr.recoveryStatus === 'match_detected'
        ? 'owner_verification_pending'
        : curr.recoveryStatus,
    updatedAt: new Date().toISOString(),
  }))!;

  findoraStore.addNotification(
    buildNotification({
      userId: lost.ownerId,
      matchId: updated.id,
      type: 'verification_request',
      title: `Verification prompts ready for ${lost.itemName}`,
      message: `Answer ${questions.length} private ownership question(s) to proceed with recovery.`,
      isDemo: updated.isDemo,
    }),
  );

  return findoraStore.enrichMatch(updated);
}

export async function orchestrateSubmitVerification(
  matchId: string,
  answers: VerificationAnswerInput[],
  actor: ActorContext,
): Promise<EnrichedMatch> {
  const match = findoraStore.getMatchById(matchId);
  if (!match) {
    throw new Error('Match not found.');
  }
  assertParticipantOrAdmin(match, actor);

  if (match.recoveryStatus === 'successfully_returned') {
    throw new Error('Recovery has already been confirmed and completed.');
  }

  const lost = findoraStore.getFullItemById(match.lostItemId);
  const found = findoraStore.getFullItemById(match.foundItemId);
  if (!lost || !found) {
    throw new Error('Associated item records could not be found.');
  }

  const evaluation = await evaluateVerificationAnswers(
    lost,
    found,
    match.verificationQuestions,
    answers,
  );
  const nextRecovery = getNextRecoveryStatusAfterVerification(evaluation.status);

  const updated = findoraStore.updateMatch(matchId, (curr) => ({
    ...curr,
    verificationStatus: evaluation.status,
    verificationEvaluation: evaluation,
    recoveryStatus: nextRecovery,
    updatedAt: new Date().toISOString(),
  }))!;

  findoraStore.addNotification(
    buildNotification({
      userId: lost.ownerId,
      matchId: updated.id,
      type: 'verification_update',
      title:
        evaluation.status === 'passed'
          ? `Ownership verification passed for ${lost.itemName}`
          : `Manual review requested for ${lost.itemName}`,
      message: evaluation.rationale,
      isDemo: updated.isDemo,
    }),
  );

  return findoraStore.enrichMatch(updated);
}

export function orchestrateManualApprove(
  matchId: string,
  actor: ActorContext,
  reviewNote?: string,
): EnrichedMatch {
  const match = findoraStore.getMatchById(matchId);
  if (!match) {
    throw new Error('Match not found.');
  }
  assertCustodianOrAdmin(match, actor);

  if (match.recoveryStatus === 'successfully_returned') {
    throw new Error('Recovery has already been confirmed and completed.');
  }
  if (match.verificationStatus !== 'manual_review') {
    throw new Error('Manual custodian approval only applies to matches escalated for manual review.');
  }

  const lost = findoraStore.getFullItemById(match.lostItemId);
  const now = new Date().toISOString();
  const noteSuffix = reviewNote?.trim() ? ` (${reviewNote.trim().slice(0, 180)})` : '';

  const updated = findoraStore.updateMatch(matchId, (curr) => ({
    ...curr,
    verificationStatus: 'passed',
    recoveryStatus: 'verification_completed',
    verificationEvaluation: curr.verificationEvaluation
      ? {
          ...curr.verificationEvaluation,
          status: 'passed',
          requiresHumanReview: false,
          rationale: `${curr.verificationEvaluation.rationale} Custodian approved after manual review${noteSuffix}.`,
          evaluatedAt: now,
        }
      : undefined,
    updatedAt: now,
  }))!;

  findoraStore.addNotification(
    buildNotification({
      userId: match.lostOwnerId,
      matchId: updated.id,
      type: 'verification_update',
      title: `Custodian approved verification for ${lost?.itemName || 'item'}`,
      message: 'Verification approved after manual review. You may now arrange safe handover.',
      isDemo: updated.isDemo,
    }),
  );

  return findoraStore.enrichMatch(updated);
}

export function orchestrateArrangeRecovery(
  matchId: string,
  actor: ActorContext,
): EnrichedMatch {
  const match = findoraStore.getMatchById(matchId);
  if (!match) {
    throw new Error('Match not found.');
  }
  assertParticipantOrAdmin(match, actor);

  if (match.verificationStatus !== 'passed') {
    throw new Error(
      'Forbidden: Ownership verification must pass or be approved by a custodian before unlocking contact coordination.',
    );
  }

  const lost = findoraStore.getFullItemById(match.lostItemId);

  const updated = findoraStore.updateMatch(matchId, (curr) => ({
    ...curr,
    recoveryStatus: 'recovery_arranged',
    updatedAt: new Date().toISOString(),
  }))!;

  findoraStore.addNotification(
    buildNotification({
      userId: match.lostOwnerId,
      matchId: updated.id,
      type: 'recovery_progress',
      title: 'Handover & recovery arranged',
      message: `Protected contact coordination unlocked for ${lost?.itemName || 'item'}. Confirm return once handed over in person.`,
      isDemo: updated.isDemo,
    }),
  );

  return findoraStore.enrichMatch(updated);
}

export function orchestrateHumanConfirmReturn(
  matchId: string,
  confirmerName: string,
  actor: ActorContext,
): EnrichedMatch {
  const match = findoraStore.getMatchById(matchId);
  if (!match) {
    throw new Error('Match not found.');
  }
  assertParticipantOrAdmin(match, actor);

  const gate = canConfirmHumanReturn(match);
  if (!gate.allowed) {
    throw new Error(gate.reason || 'Human confirmation is not permitted in this state.');
  }

  const now = new Date().toISOString();
  const updated = findoraStore.updateMatch(matchId, (curr) => ({
    ...curr,
    recoveryStatus: 'successfully_returned',
    humanConfirmed: true,
    humanConfirmedBy: confirmerName.trim() || 'Authorized Reviewer',
    humanConfirmedAt: now,
    updatedAt: now,
  }))!;

  findoraStore.updateItemStatus(updated.lostItemId, 'recovered');
  findoraStore.updateItemStatus(updated.foundItemId, 'recovered');

  const lost = findoraStore.getFullItemById(updated.lostItemId);

  findoraStore.addNotification(
    buildNotification({
      userId: updated.lostOwnerId,
      matchId: updated.id,
      type: 'recovery_progress',
      title: `${lost?.itemName || 'Item'} confirmed Successfully Returned`,
      message: `Handover confirmed by ${updated.humanConfirmedBy}. Case closed.`,
      isDemo: updated.isDemo,
    }),
  );

  return findoraStore.enrichMatch(updated);
}

export function orchestrateUpdateItem(
  itemId: string,
  updates: {
    itemName?: string;
    description?: string;
    visibleCharacteristics?: string;
    location?: string;
    status?: FullItemRecord['status'];
  },
  actor: ActorContext,
): PublicItemReport {
  const existing = findoraStore.getFullItemById(itemId);
  if (!existing) {
    throw new Error('Report not found.');
  }
  if (!actor.isAdmin && existing.ownerId !== actor.uid) {
    throw new Error('Forbidden: Only the report owner or an administrator can edit this report.');
  }
  const updated = findoraStore.updateItemFields(itemId, updates);
  if (!updated) {
    throw new Error('Report not found.');
  }
  return sanitizePublicItem(updated);
}

export function orchestrateDeleteItem(itemId: string, actor: ActorContext): void {
  const existing = findoraStore.getFullItemById(itemId);
  if (!existing) {
    throw new Error('Report not found.');
  }
  if (!actor.isAdmin && existing.ownerId !== actor.uid) {
    throw new Error('Forbidden: Only the report owner or an administrator can delete this report.');
  }
  findoraStore.deleteItem(itemId);
}
