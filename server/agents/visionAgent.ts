import { ThinkingLevel, Type } from '@google/genai';
import { getGeminiClient, getGeminiModelName } from '../geminiClient';
import { ItemCategory, VisionAnalysisResult } from '../../src/types/findora';

export interface VisionAgentInput {
  itemName: string;
  category: ItemCategory;
  description: string;
  visibleCharacteristics?: string;
  imageDataUrl?: string;
}

function extractInlineImage(dataUrl?: string): { mimeType: string; data: string } | null {
  if (!dataUrl) return null;
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  return {
    mimeType: match[1].toLowerCase(),
    data: match[2],
  };
}

function buildFallbackVisionResult(input: VisionAgentInput, notice: string): VisionAnalysisResult {
  const text = `${input.itemName} ${input.description} ${input.visibleCharacteristics ?? ''}`.toLowerCase();
  const knownColors = ['black', 'navy', 'blue', 'brown', 'cognac', 'silver', 'gold', 'gray', 'white', 'red', 'tan', 'green'];
  const detectedColors = knownColors.filter((c) => text.includes(c));
  const color = detectedColors.length > 0 ? detectedColors.join(', ') : 'Not specified in text';

  return {
    color,
    shape: `${input.category} item profile`,
    brandOrType: input.itemName,
    material: text.includes('leather')
      ? 'Leather'
      : text.includes('steel') || text.includes('metal')
        ? 'Metal / Alloy'
        : 'Standard consumer material',
    visibleFeatures: input.visibleCharacteristics
      ? input.visibleCharacteristics
          .split(/[.,;]/)
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 4)
      : ['Reported description indexed for matching'],
    summary: `${input.itemName} (${input.category}) — ${input.visibleCharacteristics || input.description.slice(0, 120)}`,
    source: 'demo_fallback',
    notice,
  };
}

export async function runVisionAgent(input: VisionAgentInput): Promise<VisionAnalysisResult> {
  const ai = getGeminiClient();
  const inlineImage = extractInlineImage(input.imageDataUrl);

  if (!ai) {
    return buildFallbackVisionResult(
      input,
      'Demo mode fallback used because GEMINI_API_KEY is not configured on the server.',
    );
  }

  try {
    const promptText = [
      'You are the Vision Agent for FINDORA, a Lost & Found detective platform.',
      'Analyze the provided item image (if attached) and the user-supplied public item metadata.',
      'Extract objective, visible physical attributes only. Do not invent brand names or serial numbers if uncertain.',
      `Item name: ${input.itemName}`,
      `Category: ${input.category}`,
      `Description: ${input.description}`,
      input.visibleCharacteristics ? `Visible marks: ${input.visibleCharacteristics}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const parts = inlineImage
      ? [{ inlineData: inlineImage }, { text: promptText }]
      : [{ text: promptText }];

    const response = await ai.models.generateContent({
      model: getGeminiModelName(),
      contents: { parts },
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'Return concise, accurate JSON describing visible color, shape, brandOrType (only if reasonably identifiable), material, visibleFeatures, and a one-sentence summary.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            color: { type: Type.STRING, description: 'Primary and secondary colors observed.' },
            shape: { type: Type.STRING, description: 'Physical form factor or silhouette.' },
            brandOrType: { type: Type.STRING, description: 'Brand or object type where reasonably identifiable.' },
            material: { type: Type.STRING, description: 'Apparent material or surface finish.' },
            visibleFeatures: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Up to 5 concise visible identifying features.',
            },
            summary: { type: Type.STRING, description: 'Single-sentence objective visual summary.' },
          },
          required: ['color', 'shape', 'brandOrType', 'material', 'visibleFeatures', 'summary'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<VisionAnalysisResult>;
    return {
      color: parsed.color || 'Unspecified',
      shape: parsed.shape || input.category,
      brandOrType: parsed.brandOrType || input.itemName,
      material: parsed.material || 'Unspecified',
      visibleFeatures: Array.isArray(parsed.visibleFeatures) ? parsed.visibleFeatures.slice(0, 5) : [],
      summary: parsed.summary || `${input.itemName} (${input.category})`,
      source: 'gemini_ai',
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Upstream Gemini vision call failed.';
    throw new Error(`Vision Agent error: ${message}`);
  }
}
