import {
  DEFAULT_MATCHING_WEIGHTS,
  MatchingWeights,
  PublicItemReport,
  ScoreBreakdown,
} from '../types/findora';

const STOP_WORDS = new Set([
  'the', 'and', 'with', 'from', 'that', 'this', 'near', 'into', 'have', 'has',
  'was', 'were', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'had', 'her',
  'his', 'one', 'our', 'out', 'item', 'lost', 'found', 'left', 'inside', 'very',
  'some', 'about', 'around', 'side', 'color', 'looks', 'like',
]);

export function tokenizeText(text: string): Set<string> {
  const cleaned = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
  return new Set(cleaned);
}

export function computeTokenOverlapScore(aText: string, bText: string): number {
  const aTokens = tokenizeText(aText);
  const bTokens = tokenizeText(bText);
  if (aTokens.size === 0 || bTokens.size === 0) return 0;

  let intersection = 0;
  for (const token of aTokens) {
    if (bTokens.has(token)) {
      intersection += 1;
    }
  }
  if (intersection === 0) return 0;

  const dice = (2 * intersection) / (aTokens.size + bTokens.size);
  const minCoverage = intersection / Math.min(aTokens.size, bTokens.size);
  // Real-world paraphrased descriptions share key nouns; blend dice and coverage smoothly
  const blended = dice * 0.55 + minCoverage * 0.45;
  return Math.round(Math.min(100, Math.pow(blended, 0.72) * 100));
}

export function computeVisualSimilarityScore(
  lost: PublicItemReport,
  found: PublicItemReport,
): number {
  const lostVisualText = [
    lost.aiVision?.color,
    lost.aiVision?.shape,
    lost.aiVision?.brandOrType,
    lost.aiVision?.material,
    lost.aiVision?.summary,
    ...(lost.aiVision?.visibleFeatures ?? []),
    lost.visibleCharacteristics,
  ]
    .filter(Boolean)
    .join(' ');

  const foundVisualText = [
    found.aiVision?.color,
    found.aiVision?.shape,
    found.aiVision?.brandOrType,
    found.aiVision?.material,
    found.aiVision?.summary,
    ...(found.aiVision?.visibleFeatures ?? []),
    found.visibleCharacteristics,
  ]
    .filter(Boolean)
    .join(' ');

  if (!lostVisualText.trim() || !foundVisualText.trim()) {
    return lost.category === found.category ? 45 : 15;
  }

  const baseOverlap = computeTokenOverlapScore(lostVisualText, foundVisualText);
  const categoryBonus = lost.category === found.category ? 20 : 0;
  const colorA = lost.aiVision?.color?.toLowerCase() || '';
  const colorB = found.aiVision?.color?.toLowerCase() || '';
  const colorMatch =
    colorA && colorB && (colorA === colorB || colorA.includes(colorB) || colorB.includes(colorA))
      ? 16
      : 0;

  return Math.min(100, Math.round(baseOverlap * 0.72 + categoryBonus + colorMatch));
}

export function computeDescriptionSimilarityScore(
  lost: PublicItemReport,
  found: PublicItemReport,
): number {
  const lostText = `${lost.itemName} ${lost.description} ${lost.visibleCharacteristics}`;
  const foundText = `${found.itemName} ${found.description} ${found.visibleCharacteristics}`;
  const overlap = computeTokenOverlapScore(lostText, foundText);
  const categoryBoost = lost.category === found.category ? 20 : 0;
  return Math.min(100, Math.round(overlap * 0.8 + categoryBoost));
}

function normalizeLocationAliases(loc: string): string {
  return loc
    .trim()
    .toLowerCase()
    .replace(/san francisco international airport/g, 'sfo airport')
    .replace(/o['’]hare/g, 'ohare')
    .replace(/\b(espresso bar|espresso counter|coffee bar|coffee counter|coffee shop|cafe)\b/g, 'cafe')
    .replace(/\b(intl|international)\b/g, 'international');
}

export function computeLocationSimilarityScore(locA: string, locB: string): number {
  const normA = normalizeLocationAliases(locA);
  const normB = normalizeLocationAliases(locB);
  if (!normA || !normB) return 0;
  if (normA === normB) return 100;
  if (normA.includes(normB) || normB.includes(normA)) return 88;

  const tokensA = tokenizeText(normA);
  const tokensB = tokenizeText(normB);
  if (tokensA.size === 0 || tokensB.size === 0) return 0;

  let shared = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) shared += 1;
  }
  if (shared === 0) return 10;
  const dice = (2 * shared) / (tokensA.size + tokensB.size);
  const coverage = shared / Math.min(tokensA.size, tokensB.size);
  return Math.min(95, Math.round(Math.pow(dice * 0.5 + coverage * 0.5, 0.75) * 100));
}

export function computeDateSimilarityScore(lostDate: string, foundDate: string): number {
  const lostTime = Date.parse(lostDate);
  const foundTime = Date.parse(foundDate);
  if (Number.isNaN(lostTime) || Number.isNaN(foundTime)) return 0;

  const diffDays = (foundTime - lostTime) / (1000 * 60 * 60 * 24);
  // Found more than 7 days BEFORE it was reported lost is unlikely
  if (diffDays < -7) return 5;
  if (diffDays < 0) return 35;
  if (diffDays === 0) return 100;
  if (diffDays <= 1) return 95;
  if (diffDays <= 3) return 85;
  if (diffDays <= 7) return 70;
  if (diffDays <= 14) return 50;
  if (diffDays <= 30) return 30;
  return 10;
}

export function normalizeWeights(weights: MatchingWeights): MatchingWeights {
  const sum = weights.visual + weights.description + weights.location + weights.date;
  if (sum <= 0) return DEFAULT_MATCHING_WEIGHTS;
  return {
    visual: weights.visual / sum,
    description: weights.description / sum,
    location: weights.location / sum,
    date: weights.date / sum,
  };
}

export function computeWeightedMatchScore(
  lost: PublicItemReport,
  found: PublicItemReport,
  customWeights: MatchingWeights = DEFAULT_MATCHING_WEIGHTS,
): { confidenceScore: number; scoreBreakdown: ScoreBreakdown; explanation: string } {
  const weights = normalizeWeights(customWeights);

  const visualScore = computeVisualSimilarityScore(lost, found);
  const descriptionScore = computeDescriptionSimilarityScore(lost, found);
  const locationScore = computeLocationSimilarityScore(lost.location, found.location);
  const dateScore = computeDateSimilarityScore(lost.eventDate, found.eventDate);

  const weighted =
    visualScore * weights.visual +
    descriptionScore * weights.description +
    locationScore * weights.location +
    dateScore * weights.date;

  // Apply a gentle adjustment when text/visual signals strongly align across categories,
  // and a stronger penalty when both visual and description signals are weak.
  const strongCrossCategorySignal =
    visualScore >= 52 ||
    descriptionScore >= 52 ||
    (visualScore >= 40 && descriptionScore >= 50);
  const categoryMultiplier =
    lost.category === found.category ? 1 : strongCrossCategorySignal ? 0.9 : 0.45;
  const confidenceScore = Math.round(Math.min(99, Math.max(0, weighted * categoryMultiplier)));

  const reasons: string[] = [];
  if (lost.category === found.category) {
    reasons.push(`Matching category (${lost.category})`);
  } else {
    reasons.push(`Different categories (${lost.category} vs ${found.category})`);
  }
  if (visualScore >= 60) {
    reasons.push(`strong visual/attribute alignment (${visualScore}%)`);
  }
  if (descriptionScore >= 50) {
    reasons.push(`overlapping descriptive markers (${descriptionScore}%)`);
  }
  if (locationScore >= 55) {
    reasons.push(`nearby location overlap (${lost.location} / ${found.location})`);
  }
  if (dateScore >= 70) {
    reasons.push(`consistent timeline (${lost.eventDate} -> ${found.eventDate})`);
  }

  const explanation =
    reasons.length > 0
      ? `Baseline weighted comparison indicates ${reasons.join('; ')}.`
      : 'Low cross-signal overlap; manual inspection recommended before proceeding.';

  return {
    confidenceScore,
    scoreBreakdown: {
      visualScore,
      descriptionScore,
      locationScore,
      dateScore,
      weightsUsed: weights,
    },
    explanation,
  };
}

export interface RankedMatchCandidate {
  lostItem: PublicItemReport;
  foundItem: PublicItemReport;
  confidenceScore: number;
  scoreBreakdown: ScoreBreakdown;
  explanation: string;
}

export function rankPotentialMatches(
  items: PublicItemReport[],
  threshold = 48,
  weights: MatchingWeights = DEFAULT_MATCHING_WEIGHTS,
): RankedMatchCandidate[] {
  const lostItems = items.filter((i) => i.reportType === 'lost' && i.status !== 'recovered');
  const foundItems = items.filter((i) => i.reportType === 'found' && i.status !== 'recovered');

  const candidates: RankedMatchCandidate[] = [];
  for (const lostItem of lostItems) {
    for (const foundItem of foundItems) {
      const result = computeWeightedMatchScore(lostItem, foundItem, weights);
      if (result.confidenceScore >= threshold) {
        candidates.push({
          lostItem,
          foundItem,
          ...result,
        });
      }
    }
  }

  return candidates.sort((a, b) => b.confidenceScore - a.confidenceScore);
}
