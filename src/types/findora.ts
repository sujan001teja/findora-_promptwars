export type ReportType = 'lost' | 'found';

export type ItemCategory =
  | 'Electronics'
  | 'Bags'
  | 'Wallets'
  | 'Watches'
  | 'Documents'
  | 'Accessories';

export const ITEM_CATEGORIES: ItemCategory[] = [
  'Electronics',
  'Bags',
  'Wallets',
  'Watches',
  'Documents',
  'Accessories',
];

export type ItemStatus = 'open' | 'matched' | 'recovered';

export type VerificationStatus = 'pending' | 'passed' | 'manual_review';

export type RecoveryStatus =
  | 'match_detected'
  | 'owner_verification_pending'
  | 'verification_completed'
  | 'recovery_arranged'
  | 'successfully_returned';

export type NotificationType =
  | 'potential_match'
  | 'verification_request'
  | 'verification_update'
  | 'recovery_progress';

export interface VisionAnalysisResult {
  color: string;
  shape: string;
  brandOrType: string;
  material: string;
  visibleFeatures: string[];
  summary: string;
  source: 'gemini_ai' | 'demo_fallback';
  notice?: string;
}

export interface PublicItemReport {
  id: string;
  ownerId: string;
  reportType: ReportType;
  itemName: string;
  category: ItemCategory;
  description: string;
  visibleCharacteristics: string;
  location: string;
  eventDate: string; // YYYY-MM-DD
  imageUrl?: string;
  aiVision?: VisionAnalysisResult;
  aiVisionSummary?: string;
  status: ItemStatus;
  isDemo: boolean;
  contactMasked: string;
  createdAt: string;
  updatedAt: string;
}

export interface PrivateItemDetails {
  ownerId: string;
  reporterName: string;
  contactInfo: string;
  hiddenDetails: string;
}

export interface FullItemRecord extends PublicItemReport {
  privateDetails: PrivateItemDetails;
}

export interface MatchingWeights {
  visual: number; // default 0.40
  description: number; // default 0.30
  location: number; // default 0.20
  date: number; // default 0.10
}

export const DEFAULT_MATCHING_WEIGHTS: MatchingWeights = {
  visual: 0.4,
  description: 0.3,
  location: 0.2,
  date: 0.1,
};

export interface ScoreBreakdown {
  visualScore: number; // 0-100
  descriptionScore: number; // 0-100
  locationScore: number; // 0-100
  dateScore: number; // 0-100
  weightsUsed: MatchingWeights;
}

export interface VerificationQuestion {
  id: string;
  prompt: string;
  hint?: string;
}

export interface VerificationAnswerInput {
  questionId: string;
  answer: string;
}

export interface VerificationEvaluation {
  status: VerificationStatus;
  score: number; // 0-100
  rationale: string;
  requiresHumanReview: boolean;
  evaluatedBy: 'gemini_ai' | 'rule_assisted_demo';
  evaluatedAt: string;
}

export interface MatchRecord {
  id: string;
  lostItemId: string;
  foundItemId: string;
  lostOwnerId: string;
  foundOwnerId: string;
  confidenceScore: number; // 0-100
  scoreBreakdown: ScoreBreakdown;
  explanation: string;
  analysisSource: 'gemini_ai' | 'weighted_heuristic_demo';
  disclaimer: string;
  verificationQuestions: VerificationQuestion[];
  verificationStatus: VerificationStatus;
  verificationEvaluation?: VerificationEvaluation;
  recoveryStatus: RecoveryStatus;
  humanConfirmed: boolean;
  humanConfirmedBy?: string;
  humanConfirmedAt?: string;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RecoveryCoordination {
  ownerName: string;
  ownerContact: string;
  finderName: string;
  finderContact: string;
}

export interface EnrichedMatch extends MatchRecord {
  lostItem?: PublicItemReport;
  foundItem?: PublicItemReport;
  recoveryCoordination?: RecoveryCoordination;
}

export interface NotificationItem {
  id: string;
  userId: string;
  matchId?: string;
  type: NotificationType;
  title: string;
  message: string;
  read: boolean;
  isDemo: boolean;
  createdAt: string;
}

export interface CreateReportPayload {
  reportType: ReportType;
  itemName: string;
  category: ItemCategory;
  description: string;
  visibleCharacteristics?: string;
  hiddenDetails?: string;
  location: string;
  eventDate: string;
  reporterName: string;
  contactInfo: string;
  imageDataUrl?: string;
  imageUrl?: string;
  ownerId?: string;
}

export interface DashboardStats {
  totalLost: number;
  totalFound: number;
  potentialMatches: number;
  recoveredItems: number;
}

export interface CurrentActor {
  uid: string;
  isAdmin: boolean;
  isAuthenticated: boolean;
}
