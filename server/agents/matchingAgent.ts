import { ThinkingLevel, Type } from '@google/genai';
import { getGeminiClient, getGeminiModelName } from '../geminiClient';
import { computeWeightedMatchScore } from '../../src/lib/matchingEngine';
import {
  DEFAULT_MATCHING_WEIGHTS,
  MatchingWeights,
  PublicItemReport,
  ScoreBreakdown,
} from '../../src/types/findora';

export interface MatchingAgentPairResult {
  confidenceScore: number;
  scoreBreakdown: ScoreBreakdown;
  explanation: string;
  analysisSource: 'gemini_ai' | 'weighted_heuristic_demo';
  disclaimer: string;
}

const MATCH_DISCLAIMER =
  'Confidence scores use configurable baseline weights (40% visual, 30% description, 20% location, 10% date) as an investigative aid only and never serve as proof of ownership.';

function extractInlineImage(imageUrl?: string): { mimeType: string; data: string } | null {
  if (!imageUrl || !imageUrl.startsWith('data:image/')) return null;
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(imageUrl.trim());
  if (!match) return null;
  if (match[2].length > 5_400_000) return null;
  return {
    mimeType: match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase(),
    data: match[2],
  };
}

export async function runMatchingAgentForPair(
  lost: PublicItemReport,
  found: PublicItemReport,
  weights: MatchingWeights = DEFAULT_MATCHING_WEIGHTS,
): Promise<MatchingAgentPairResult> {
  const baseline = computeWeightedMatchScore(lost, found, weights);
  const ai = getGeminiClient();

  if (!ai) {
    return {
      ...baseline,
      analysisSource: 'weighted_heuristic_demo',
      disclaimer: MATCH_DISCLAIMER,
    };
  }

  // Invoke Gemini semantic comparison for same-category candidates or plausible cross-category candidates
  const sameCategoryCandidate = lost.category === found.category && baseline.confidenceScore >= 35;
  const crossCategoryStrong = baseline.confidenceScore >= 35;
  if (!sameCategoryCandidate && !crossCategoryStrong) {
    return {
      ...baseline,
      analysisSource: 'weighted_heuristic_demo',
      disclaimer: MATCH_DISCLAIMER,
    };
  }

  try {
    const lostPhoto = extractInlineImage(lost.imageUrl);
    const foundPhoto = extractInlineImage(found.imageUrl);

    const prompt = `Compare these two Lost & Found reports${lostPhoto && foundPhoto ? ' and their attached photographs (first image is LOST, second image is FOUND)' : ''} and produce component scores (0-100) plus a clear factual explanation.
Never expose or assume private contact details. Do not treat similarity as proof of ownership.

LOST REPORT:
- Name: ${lost.itemName}
- Category: ${lost.category}
- Location: ${lost.location}
- Date Lost: ${lost.eventDate}
- Description: ${lost.description}
- Visible Marks: ${lost.visibleCharacteristics || 'None'}
- Vision Summary: ${lost.aiVision?.summary || lost.aiVisionSummary || 'None'}

FOUND REPORT:
- Name: ${found.itemName}
- Category: ${found.category}
- Location: ${found.location}
- Date Found: ${found.eventDate}
- Description: ${found.description}
- Visible Marks: ${found.visibleCharacteristics || 'None'}
- Vision Summary: ${found.aiVision?.summary || found.aiVisionSummary || 'None'}`;

    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
      { text: prompt },
    ];
    if (lostPhoto) parts.push({ inlineData: lostPhoto });
    if (foundPhoto) parts.push({ inlineData: foundPhoto });

    const response = await ai.models.generateContent({
      model: getGeminiModelName(),
      contents: [{ role: 'user', parts }],
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'Score visualScore, descriptionScore, locationScore, and dateScore from 0 to 100 and write a concise 2-sentence factual comparison explanation.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            visualScore: { type: Type.INTEGER },
            descriptionScore: { type: Type.INTEGER },
            locationScore: { type: Type.INTEGER },
            dateScore: { type: Type.INTEGER },
            explanation: { type: Type.STRING },
          },
          required: ['visualScore', 'descriptionScore', 'locationScore', 'dateScore', 'explanation'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      visualScore?: number;
      descriptionScore?: number;
      locationScore?: number;
      dateScore?: number;
      explanation?: string;
    };

    const clamp = (val: number | undefined, fallback: number) =>
      typeof val === 'number' && !Number.isNaN(val) ? Math.max(0, Math.min(100, Math.round(val))) : fallback;

    const visualScore = clamp(parsed.visualScore, baseline.scoreBreakdown.visualScore);
    const descriptionScore = clamp(parsed.descriptionScore, baseline.scoreBreakdown.descriptionScore);
    const locationScore = clamp(parsed.locationScore, baseline.scoreBreakdown.locationScore);
    const dateScore = clamp(parsed.dateScore, baseline.scoreBreakdown.dateScore);

    const weighted =
      visualScore * baseline.scoreBreakdown.weightsUsed.visual +
      descriptionScore * baseline.scoreBreakdown.weightsUsed.description +
      locationScore * baseline.scoreBreakdown.weightsUsed.location +
      dateScore * baseline.scoreBreakdown.weightsUsed.date;

    const strongCrossCategorySignal =
      visualScore >= 52 ||
      descriptionScore >= 52 ||
      (visualScore >= 40 && descriptionScore >= 50);
    const categoryMultiplier =
      lost.category === found.category ? 1 : strongCrossCategorySignal ? 0.9 : 0.45;
    const confidenceScore = Math.round(Math.min(99, Math.max(0, weighted * categoryMultiplier)));

    return {
      confidenceScore,
      scoreBreakdown: {
        visualScore,
        descriptionScore,
        locationScore,
        dateScore,
        weightsUsed: baseline.scoreBreakdown.weightsUsed,
      },
      explanation: parsed.explanation || baseline.explanation,
      analysisSource: 'gemini_ai',
      disclaimer: MATCH_DISCLAIMER,
    };
  } catch {
    // Transparent fallback to deterministic weighted baseline if API call fails
    return {
      ...baseline,
      analysisSource: 'weighted_heuristic_demo',
      disclaimer: `${MATCH_DISCLAIMER} (Fallback heuristic used due to upstream AI unavailability.)`,
    };
  }
}
