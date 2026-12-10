import { ThinkingLevel } from '@google/genai';
import { getGeminiClient, getGeminiModelName } from '../geminiClient';
import { findoraStore } from '../store';

export interface AssistantMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AssistantReply {
  reply: string;
  source: 'gemini_ai' | 'demo_fallback';
}

function buildFallbackAssistantReply(message: string): string {
  const lower = message.toLowerCase();
  const stats = findoraStore.getStats();
  const publicItems = findoraStore.getPublicItems();

  if (lower.includes('verify') || lower.includes('ownership') || lower.includes('privacy')) {
    return 'FINDORA protects every owner by keeping contact info and private clues hidden from public feeds. When a potential match appears, the Verification Agent asks private questions about undisclosed traits, and human confirmation is always required before an item is marked returned.';
  }

  if (lower.includes('weight') || lower.includes('score') || lower.includes('match')) {
    return 'Our Matching Agent uses configurable baseline weights: 40% Visual similarity, 30% Description alignment, 20% Location proximity, and 10% Date consistency. Confidence scores serve as an investigative guide rather than proof of ownership.';
  }

  if (lower.includes('airport') || lower.includes('lost') || lower.includes('report')) {
    return `You can file a Lost Report directly from "Report Lost" without creating an account. There are currently ${stats.totalLost} lost and ${stats.totalFound} found reports active (including ${stats.potentialMatches} open potential matches) across hubs such as SFO Terminal 2, Seattle King Street Station, and New York City SoHo.`;
  }

  if (lower.includes('found') || lower.includes('available') || lower.includes('camera') || lower.includes('electronics')) {
    const foundHighlights = publicItems
      .filter((item) => item.reportType === 'found' && item.status !== 'recovered')
      .slice(0, 3)
      .map((item) => `${item.itemName} (${item.location})`)
      .join('; ');
    return `Recent open found listings include: ${foundHighlights || 'browse the Discover section to filter by category and city'}. Open any match card to review details or verify ownership.`;
  }

  return `Welcome to FINDORA. We currently track ${stats.totalLost} lost reports, ${stats.totalFound} found reports, and ${stats.recoveredItems} human-confirmed recoveries. Ask me how our 4-agent matching works, how private verification protects your contact info, or how to file a report.`;
}

export async function runAssistantChat(
  message: string,
  history: AssistantMessage[] = [],
): Promise<AssistantReply> {
  const cleanMessage = message.trim().slice(0, 600);
  const ai = getGeminiClient();

  if (!ai) {
    return {
      reply: buildFallbackAssistantReply(cleanMessage),
      source: 'demo_fallback',
    };
  }

  const stats = findoraStore.getStats();
  const publicCatalog = findoraStore
    .getPublicItems()
    .slice(0, 10)
    .map(
      (i) =>
        `- [${i.reportType.toUpperCase()}] ${i.itemName} (${i.category}) at ${i.location} on ${i.eventDate} [status: ${i.status}${i.isDemo ? ', sample demo' : ''}]`,
    )
    .join('\n');

  const recentHistory = history
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'Visitor' : 'FINDORA Concierge'}: ${m.content.slice(0, 400)}`)
    .join('\n');

  const prompt = [
    recentHistory ? `Recent conversation:\n${recentHistory}\n` : '',
    `Current public platform counts: ${stats.totalLost} lost reports, ${stats.totalFound} found reports, ${stats.potentialMatches} active matches, ${stats.recoveredItems} confirmed recoveries.`,
    `Public non-private item catalog:\n${publicCatalog}`,
    `\nVisitor question: ${cleanMessage}`,
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const response = await ai.models.generateContent({
      model: getGeminiModelName(),
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'You are the FINDORA Recovery Concierge, a warm, trustworthy, concise assistant for a global Lost & Found discovery platform. Explain FINDORA features accurately: Vision Agent, Matching Agent (40% visual, 30% description, 20% location, 10% date baseline weights), Verification Agent (private Q&A), and Recovery Agent (mandatory human confirmation). NEVER reveal private contact details or hidden clues, and NEVER promise automatic ownership from AI confidence scores. Keep answers brief (2-4 sentences) and helpful.',
      },
    });

    const text = (response.text ?? '').trim();
    if (!text) {
      return {
        reply: buildFallbackAssistantReply(cleanMessage),
        source: 'demo_fallback',
      };
    }

    return {
      reply: text,
      source: 'gemini_ai',
    };
  } catch {
    return {
      reply: buildFallbackAssistantReply(cleanMessage),
      source: 'demo_fallback',
    };
  }
}
