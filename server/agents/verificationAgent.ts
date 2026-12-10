import { ThinkingLevel, Type } from '@google/genai';
import { getGeminiClient, getGeminiModelName } from '../geminiClient';
import { tokenizeText } from '../../src/lib/matchingEngine';
import {
  FullItemRecord,
  VerificationAnswerInput,
  VerificationEvaluation,
  VerificationQuestion,
} from '../../src/types/findora';

export async function generateVerificationQuestions(
  lostItem: FullItemRecord,
  foundItem: FullItemRecord,
): Promise<VerificationQuestion[]> {
  const ai = getGeminiClient();
  const secretEvidence = [
    foundItem.privateDetails.hiddenDetails,
    lostItem.privateDetails.hiddenDetails,
  ]
    .filter(Boolean)
    .join('\n');

  if (!ai || !secretEvidence.trim()) {
    return [
      {
        id: 'q1',
        prompt: `Describe one non-public identifying mark, engraving, or accessory inside or on the ${foundItem.category.toLowerCase()} that is not visible in the public listing.`,
        hint: 'Avoid repeating details already shown in the public report.',
      },
      {
        id: 'q2',
        prompt: `What specific item, note, or personal detail would the rightful owner recognize inside the ${foundItem.itemName}?`,
      },
    ];
  }

  try {
    const prompt = `Generate 2 private ownership verification questions for a Lost & Found claimant.
CRITICAL PRIVACY RULE: NEVER reveal, quote, or hint at the exact secret answers inside the questions.

Item: ${foundItem.itemName} (${foundItem.category})
Public description (already visible): ${foundItem.description}
Private ground-truth details held by finder/desk: ${foundItem.privateDetails.hiddenDetails || 'None provided'}
Owner's private notes: ${lostItem.privateDetails.hiddenDetails || 'None provided'}`;

    const response = await ai.models.generateContent({
      model: getGeminiModelName(),
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'Generate 2 concise verification questions asking about unrevealed characteristics without leaking the answers.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              prompt: { type: Type.STRING },
              hint: { type: Type.STRING },
            },
            required: ['id', 'prompt'],
          },
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '[]').trim()) as VerificationQuestion[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.slice(0, 3).map((q, idx) => ({
        id: q.id || `q${idx + 1}`,
        prompt: q.prompt,
        hint: q.hint,
      }));
    }
  } catch {
    // Fall back to deterministic private prompts without exposing hidden secrets
  }

  return [
    {
      id: 'q1',
      prompt: `Describe a hidden identifying detail or interior feature of the ${foundItem.itemName} not mentioned in the public listing.`,
    },
    {
      id: 'q2',
      prompt: 'State any unique contents, markings, or accessories enclosed with the item.',
    },
  ];
}

function evaluateRuleAssisted(
  questions: VerificationQuestion[],
  answers: VerificationAnswerInput[],
  foundSecret: string,
  lostSecret: string,
): VerificationEvaluation {
  const combinedSubmitted = answers.map((a) => a.answer.trim()).filter(Boolean).join(' ');
  const now = new Date().toISOString();

  if (combinedSubmitted.length < 3) {
    return {
      status: 'manual_review',
      score: 15,
      rationale: 'Submitted verification answers were too brief. Escalated for manual human review.',
      requiresHumanReview: true,
      evaluatedBy: 'rule_assisted_demo',
      evaluatedAt: now,
    };
  }

  const groundTruth = `${foundSecret} ${lostSecret}`.trim();
  if (!groundTruth) {
    return {
      status: 'manual_review',
      score: 50,
      rationale:
        'No private ground-truth clue was logged on the found report; escalated for human concierge verification.',
      requiresHumanReview: true,
      evaluatedBy: 'rule_assisted_demo',
      evaluatedAt: now,
    };
  }

  const answerTokens = tokenizeText(combinedSubmitted);
  const secretTokens = tokenizeText(groundTruth);

  let matched = 0;
  for (const token of secretTokens) {
    if (answerTokens.has(token)) {
      matched += 1;
    }
  }

  // Also check substring match for codes/initials like "M.L." or "7K9P2L" or "E.V."
  const normalizedSubmitted = combinedSubmitted.toLowerCase().replace(/\s+/g, '');
  const specialCodes = groundTruth
    .split(/[\s,;"]+/)
    .map((w) => w.trim().toLowerCase())
    .filter((w) => w.length >= 3 && (/\d/.test(w) || /\./.test(w)));

  for (const code of specialCodes) {
    if (normalizedSubmitted.includes(code.replace(/\s+/g, ''))) {
      matched += 2;
    }
  }

  const ratio = secretTokens.size > 0 ? matched / Math.max(2, Math.min(secretTokens.size, 6)) : 0;
  const score = Math.min(98, Math.round(ratio * 100));

  if (score >= 60 && answers.length >= Math.min(1, questions.length)) {
    return {
      status: 'passed',
      score,
      rationale:
        'Claimant responses align with private non-public characteristics on record. Proceed to human handover confirmation.',
      requiresHumanReview: false,
      evaluatedBy: 'rule_assisted_demo',
      evaluatedAt: now,
    };
  }

  return {
    status: 'manual_review',
    score,
    rationale:
      'Claimant responses only partially matched private details or were inconclusive. Escalated for manual human review before releasing contact details.',
    requiresHumanReview: true,
    evaluatedBy: 'rule_assisted_demo',
    evaluatedAt: now,
  };
}

export async function evaluateVerificationAnswers(
  lostItem: FullItemRecord,
  foundItem: FullItemRecord,
  questions: VerificationQuestion[],
  answers: VerificationAnswerInput[],
): Promise<VerificationEvaluation> {
  const ai = getGeminiClient();
  const foundSecret = foundItem.privateDetails.hiddenDetails;
  const lostSecret = lostItem.privateDetails.hiddenDetails;

  if (!ai) {
    return evaluateRuleAssisted(questions, answers, foundSecret, lostSecret);
  }

  try {
    const qaText = questions
      .map((q) => {
        const ans = answers.find((a) => a.questionId === q.id)?.answer ?? '';
        return `Q: ${q.prompt}\nClaimant Answer: ${ans}`;
      })
      .join('\n\n');

    const prompt = `Evaluate whether the claimant's answers demonstrate authentic ownership based on private ground truth.
Be conservative: if ambiguous, incomplete, or mismatched, mark status as "manual_review" and requiresHumanReview: true.
NEVER copy the exact secret answer verbatim into the public rationale if the claimant failed.

Finder's Private Ground-Truth Notes: ${foundSecret || 'None'}
Original Lost Private Notes: ${lostSecret || 'None'}

${qaText}`;

    const response = await ai.models.generateContent({
      model: getGeminiModelName(),
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'Evaluate ownership answers strictly. Return JSON with status ("passed" or "manual_review"), score (0-100), rationale, and requiresHumanReview.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            status: { type: Type.STRING, enum: ['passed', 'manual_review'] },
            score: { type: Type.INTEGER },
            rationale: { type: Type.STRING },
            requiresHumanReview: { type: Type.BOOLEAN },
          },
          required: ['status', 'score', 'rationale', 'requiresHumanReview'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      status?: 'passed' | 'manual_review';
      score?: number;
      rationale?: string;
      requiresHumanReview?: boolean;
    };

    const status = parsed.status === 'passed' && !parsed.requiresHumanReview ? 'passed' : 'manual_review';

    return {
      status,
      score: typeof parsed.score === 'number' ? Math.max(0, Math.min(100, parsed.score)) : 50,
      rationale: parsed.rationale || 'Evaluation completed; human confirmation required prior to handover.',
      requiresHumanReview: status === 'manual_review',
      evaluatedBy: 'gemini_ai',
      evaluatedAt: new Date().toISOString(),
    };
  } catch {
    return evaluateRuleAssisted(questions, answers, foundSecret, lostSecret);
  }
}
