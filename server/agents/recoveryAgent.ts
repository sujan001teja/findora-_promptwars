import crypto from 'node:crypto';
import {
  MatchRecord,
  NotificationItem,
  NotificationType,
  PublicItemReport,
  RecoveryStatus,
} from '../../src/types/findora';

export function buildNotification(params: {
  userId: string;
  matchId?: string;
  type: NotificationType;
  title: string;
  message: string;
  isDemo: boolean;
}): NotificationItem {
  return {
    id: `notif-${crypto.randomUUID().slice(0, 8)}`,
    userId: params.userId,
    matchId: params.matchId,
    type: params.type,
    title: params.title,
    message: params.message,
    read: false,
    isDemo: params.isDemo,
    createdAt: new Date().toISOString(),
  };
}

export function createMatchDetectedNotifications(
  match: MatchRecord,
  lostItem: PublicItemReport,
  foundItem: PublicItemReport,
): NotificationItem[] {
  return [
    buildNotification({
      userId: lostItem.ownerId,
      matchId: match.id,
      type: 'potential_match',
      title: `Potential match detected for ${lostItem.itemName} (${match.confidenceScore}%)`,
      message: `A found ${foundItem.category.toLowerCase()} reported near ${foundItem.location} may match your item. Ownership verification is required before contact details are shared.`,
      isDemo: match.isDemo,
    }),
    buildNotification({
      userId: foundItem.ownerId,
      matchId: match.id,
      type: 'verification_request',
      title: `Match flagged for ${foundItem.itemName}`,
      message: `A lost item report matches your found item (${match.confidenceScore}% weighted similarity). Private owner verification is pending.`,
      isDemo: match.isDemo,
    }),
  ];
}

export function getNextRecoveryStatusAfterVerification(
  verificationStatus: 'pending' | 'passed' | 'manual_review',
): RecoveryStatus {
  if (verificationStatus === 'passed') {
    return 'verification_completed';
  }
  return 'owner_verification_pending';
}

export function canConfirmHumanReturn(match: MatchRecord): { allowed: boolean; reason?: string } {
  if (match.recoveryStatus === 'successfully_returned') {
    return { allowed: false, reason: 'This match is already marked as successfully returned.' };
  }
  if (match.verificationStatus !== 'passed') {
    return {
      allowed: false,
      reason: 'Ownership verification must pass (or be manually approved by the finder/desk) before confirming return.',
    };
  }
  return { allowed: true };
}
