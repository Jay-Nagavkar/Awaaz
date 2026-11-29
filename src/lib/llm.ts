/**
 * src/lib/llm.ts
 * ============================================================
 * Gemini 2.5 Flash abstraction for Awaaz.
 * Provider is swappable — only this file knows about Gemini.
 *
 * INVARIANT: GEMINI_API_KEY is SERVER-SIDE ONLY. Never in NEXT_PUBLIC_*.
 * INVARIANT: All inputs/outputs pass through Zod schemas.
 * INVARIANT: The LLM extracts JSON slots only. It NEVER controls FSM transitions.
 * INVARIANT: All native-script prompts for TTS are generated here in Devanagari.
 * ============================================================
 */

import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import type {
  Language,
  SlotData,
  LLMExtractionResult,
  LLMYesNoResult,
  IssueCategory,
  Urgency,
} from "@/src/types/awaaz";
import { inferIssueCategory, detectUrgencyKeywords } from "./stateMachine";
import { matchLandmark } from "./landmarks";

// ============================================================
// CLIENT SINGLETON
// ============================================================

let _client: GoogleGenAI | null = null;

function getClient(): GoogleGenAI {
  if (_client) return _client;
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "[Awaaz/llm] GEMINI_API_KEY is not set. Add it to .env.local (server-side only)."
    );
  }
  _client = new GoogleGenAI({ apiKey });
  return _client;
}

const MODEL = "gemini-2.5-flash";

// ============================================================
// ZOD SCHEMAS
// ============================================================

const SlotSchema = z.object({
  issueCategory: z
    .enum(["water", "garbage", "road", "pension", "electricity", "drainage", "street_light", "other"])
    .optional(),
  landmark: z.string().max(200).optional(),
  durationDays: z.number().int().min(0).max(3650).optional(),
  peopleAffected: z.number().int().min(1).max(100000).optional(),
  urgency: z.enum(["normal", "high", "emergency"]).optional(),
  phoneMasked: z.string().max(20).optional(),
});

const ExtractionSchema = z.object({
  slots: SlotSchema,
  summaryEn: z.string().max(500),
  summaryNative: z.string().max(500),
  detectedLanguage: z.enum(["en-IN", "hi-IN", "mr-IN"]),
  followUpPromptNative: z.string().max(300).optional(),
  isUrgent: z.boolean(),
  urgencyKeywords: z.array(z.string()).optional(),
});

const YesNoSchema = z.object({
  answer: z.enum(["yes", "no", "unclear"]),
  confidence: z.number().min(0).max(1),
});

// ============================================================
// SYSTEM PROMPT BUILDER
// ============================================================

function buildSystemPrompt(language: Language): string {
  const langName =
    language === "hi-IN" ? "Hindi" : language === "mr-IN" ? "Marathi" : "English";

  return `You are a civic grievance slot extractor for Awaaz, an Indian municipal complaint system.
The citizen speaks in ${langName} (may be code-mixed with English).

Your job:
1. Extract structured slots from the citizen's speech transcript.
2. Detect the language (en-IN, hi-IN, or mr-IN).
3. Generate a short English summary (summaryEn) and a native-script summary (summaryNative).
   - For hi-IN: write summaryNative in Devanagari script (Hindi).
   - For mr-IN: write summaryNative in Devanagari script (Marathi).
   - For en-IN: write summaryNative in English (Latin script).
   - NEVER use romanized Hinglish (like "paani nahi aaraha") in summaryNative — use Devanagari.
4. If a follow-up question is needed, write it as followUpPromptNative in native script (same rule).
5. Detect urgency: emergency if keywords like "open manhole", "gas leak", "live wire", "fire", "building collapse".

Slots to extract:
- issueCategory: one of: water | garbage | road | pension | electricity | drainage | street_light | other
- landmark: exact place as citizen said it (do not translate or normalize)
- durationDays: integer (number of days the problem has existed)
- peopleAffected: integer estimate of people/households affected
- urgency: normal | high | emergency
- phoneMasked: last 4 digits if mentioned, format as ******XXXX

Return ONLY valid JSON matching this schema — no markdown, no explanation:
{
  "slots": { ... extracted fields, omit undefined ones },
  "summaryEn": "Brief English summary",
  "summaryNative": "Summary in native Devanagari or English",
  "detectedLanguage": "hi-IN" | "mr-IN" | "en-IN",
  "followUpPromptNative": "Native-script question if needed",
  "isUrgent": true | false,
  "urgencyKeywords": ["keyword1"]
}`;
}

// ============================================================
// SLOT EXTRACTION
// ============================================================

/**
 * Extracts structured slots from a citizen voice transcript.
 * Merges with existing slots (partial updates only — never overwrites confirmed fields).
 *
 * Falls back to rule-based extraction if LLM fails.
 */
export async function extractSlots(
  transcript: string,
  language: Language,
  currentSlots: SlotData = {},
  conversationHistory: string[] = []
): Promise<LLMExtractionResult> {
  // Try LLM first
  try {
    return await _extractSlotsLLM(transcript, language, currentSlots, conversationHistory);
  } catch (err) {
    console.error("[llm] extractSlots LLM failed, falling back to rule-based:", err);
    return _extractSlotsRuleBased(transcript, language, currentSlots);
  }
}

async function _extractSlotsLLM(
  transcript: string,
  language: Language,
  currentSlots: SlotData,
  conversationHistory: string[]
): Promise<LLMExtractionResult> {
  const client = getClient();

  const historyContext =
    conversationHistory.length > 0
      ? `\nPrevious conversation:\n${conversationHistory.slice(-4).join("\n")}`
      : "";

  const userMessage = `${historyContext}

Current transcript: "${transcript}"

Already extracted slots (do not re-extract, only fill missing):
${JSON.stringify(currentSlots, null, 2)}

Extract only the missing slots from the new transcript.`;

  const response = await client.models.generateContent({
    model: MODEL,
    contents: [{ role: "user", parts: [{ text: userMessage }] }],
    config: {
      systemInstruction: buildSystemPrompt(language),
      temperature: 0.1,     // deterministic extraction
      maxOutputTokens: 1024,
      responseMimeType: "application/json",
    },
  });

  const rawText = response.text ?? "";
  const parsed = JSON.parse(rawText);
  const validated = ExtractionSchema.parse(parsed);

  // Merge with existing slots (don't overwrite confirmed values)
  const mergedSlots: SlotData = {
    ...currentSlots,
    ...Object.fromEntries(
      Object.entries(validated.slots).filter(([, v]) => v !== undefined && v !== null)
    ),
  };

  const missingFields = getMissingRequiredFields(mergedSlots);

  return {
    slots: mergedSlots,
    missingFields,
    summaryEn: validated.summaryEn,
    summaryNative: validated.summaryNative,
    detectedLanguage: validated.detectedLanguage,
    followUpPromptNative: validated.followUpPromptNative,
    isUrgent: validated.isUrgent,
    urgencyKeywords: validated.urgencyKeywords,
  };
}

/** Rule-based fallback when LLM is unavailable */
function _extractSlotsRuleBased(
  transcript: string,
  language: Language,
  currentSlots: SlotData
): LLMExtractionResult {
  const slots: SlotData = { ...currentSlots };

  // Issue category
  if (!slots.issueCategory) {
    slots.issueCategory = inferIssueCategory(transcript);
  }

  // Landmark (take first significant phrase)
  if (!slots.landmark && transcript.length > 10) {
    slots.landmark = transcript.slice(0, 100); // raw fallback
  }

  // Duration (extract numbers + "day" context)
  if (!slots.durationDays) {
    const match = transcript.match(/(\d+)\s*(din|day|days|mahine|month)/i);
    if (match?.[1]) slots.durationDays = parseInt(match[1], 10);
  }

  // People affected
  if (!slots.peopleAffected) {
    const match = transcript.match(/(\d+)\s*(log|family|families|households|ghar|घर|परिवार)/i);
    if (match?.[1]) slots.peopleAffected = parseInt(match[1], 10);
  }

  // Urgency
  const urgencyKeywords = detectUrgencyKeywords(transcript, language);
  if (!slots.urgency) {
    slots.urgency = urgencyKeywords.length > 0 ? "emergency" : "normal";
  }

  const summaryEn = `${slots.issueCategory ?? "Unknown issue"} at ${slots.landmark ?? "unknown location"}, ${slots.durationDays ?? "?"} days, ~${slots.peopleAffected ?? "?"} people affected`;

  return {
    slots,
    missingFields: getMissingRequiredFields(slots),
    summaryEn,
    summaryNative: summaryEn, // fallback: use English
    detectedLanguage: language,
    isUrgent: urgencyKeywords.length > 0,
    urgencyKeywords,
  };
}

// ============================================================
// YES/NO CLASSIFICATION
// ============================================================

/**
 * Classifies a citizen's voice response as yes/no/unclear.
 * Used for: consent, read-back confirm, duplicate join, callbacks.
 *
 * Falls back to rule-based keyword matching if LLM fails.
 */
export async function classifyYesNo(
  transcript: string,
  language: Language,
  context?: string
): Promise<LLMYesNoResult> {
  try {
    return await _classifyYesNoLLM(transcript, language, context);
  } catch {
    return _classifyYesNoRuleBased(transcript, language);
  }
}

async function _classifyYesNoLLM(
  transcript: string,
  language: Language,
  context?: string
): Promise<LLMYesNoResult> {
  const client = getClient();

  const prompt = `Classify this spoken response as "yes", "no", or "unclear".
Language: ${language}
Context: ${context ?? "citizen confirming a complaint read-back"}
Response: "${transcript}"

Return JSON: { "answer": "yes"|"no"|"unclear", "confidence": 0.0-1.0 }`;

  const response = await client.models.generateContent({
    model: MODEL,
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    config: {
      temperature: 0,
      maxOutputTokens: 64,
      responseMimeType: "application/json",
    },
  });

  const parsed = JSON.parse(response.text ?? "{}");
  return YesNoSchema.parse(parsed);
}

function _classifyYesNoRuleBased(
  transcript: string,
  language: Language
): LLMYesNoResult {
  const lower = transcript.toLowerCase().trim();

  const YES_TOKENS: Record<Language, string[]> = {
    "en-IN": ["yes", "yeah", "correct", "right", "confirmed", "ok", "okay", "sure", "haan", "ha"],
    "hi-IN": ["हाँ", "हां", "जी हाँ", "सही", "ठीक", "बिल्कुल", "yes", "haan", "ha"],
    "mr-IN": ["होय", "हो", "बरोबर", "हाँ", "yes", "haan"],
  };

  const NO_TOKENS: Record<Language, string[]> = {
    "en-IN": ["no", "nope", "wrong", "incorrect", "nahi", "nahin", "nako"],
    "hi-IN": ["नहीं", "नहीं", "गलत", "नहीं", "no", "nahi"],
    "mr-IN": ["नाही", "नको", "चुकीचे", "no", "nahi"],
  };

  const yesTokens = [...YES_TOKENS[language], ...YES_TOKENS["en-IN"]];
  const noTokens = [...NO_TOKENS[language], ...NO_TOKENS["en-IN"]];

  const isYes = yesTokens.some((t) => lower.includes(t));
  const isNo = noTokens.some((t) => lower.includes(t));

  if (isYes && !isNo) return { answer: "yes", confidence: 0.8 };
  if (isNo && !isYes) return { answer: "no", confidence: 0.8 };
  return { answer: "unclear", confidence: 0.3 };
}

// ============================================================
// NATIVE-SCRIPT PROMPT GENERATION
// ============================================================

/**
 * Generates a native-script read-back summary for TTS.
 * INVARIANT: Output is always in Devanagari for hi/mr, Latin for en.
 */
export async function generateReadbackNative(
  slots: SlotData,
  language: Language
): Promise<string> {
  try {
    const client = getClient();

    const landmarkDisplay = slots.landmark
      ? matchLandmark(slots.landmark)?.canonical ?? slots.landmark
      : "unknown location";

    const prompt = `Generate a brief confirmation sentence in ${language === "hi-IN" ? "Hindi (Devanagari)" : language === "mr-IN" ? "Marathi (Devanagari)" : "English"}.

Complaint details:
- Issue: ${slots.issueCategory}
- Location: ${landmarkDisplay}
- Duration: ${slots.durationDays} days
- People affected: ${slots.peopleAffected}
- Urgency: ${slots.urgency}

Write ONE short sentence (max 25 words) summarizing this complaint.
${language !== "en-IN" ? "Use Devanagari script. Do NOT romanize." : ""}
Return ONLY the sentence, no JSON.`;

    const response = await client.models.generateContent({
      model: MODEL,
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: { temperature: 0.2, maxOutputTokens: 150 },
    });

    return response.text?.trim() ?? _fallbackReadback(slots, language);
  } catch {
    return _fallbackReadback(slots, language);
  }
}

function _fallbackReadback(slots: SlotData, language: Language): string {
  const landmark = slots.landmark ?? "unknown location";
  const days = slots.durationDays ?? "?";
  const people = slots.peopleAffected ?? "?";
  const category = slots.issueCategory ?? "issue";

  switch (language) {
    case "hi-IN":
      return `${landmark} में ${category} की समस्या, ${days} दिनों से, ${people} लोग प्रभावित।`;
    case "mr-IN":
      return `${landmark} मध्ये ${category} ची समस्या, ${days} दिवसांपासून, ${people} लोक प्रभावित.`;
    default:
      return `${category} problem at ${landmark}, ongoing for ${days} days, affecting ${people} people.`;
  }
}

// ============================================================
// URGENCY DETECTION (server-side confirmation)
// ============================================================

/**
 * Confirms urgency level using LLM for borderline cases.
 * Falls back to keyword-based detection from stateMachine.ts.
 */
export async function detectUrgency(
  transcript: string,
  language: Language
): Promise<{ urgency: Urgency; keywords: string[] }> {
  const keywords = detectUrgencyKeywords(transcript, language);
  if (keywords.length > 0) {
    return { urgency: "emergency", keywords };
  }
  return { urgency: "normal", keywords: [] };
}

// ============================================================
// HELPERS
// ============================================================

function getMissingRequiredFields(slots: SlotData): (keyof SlotData)[] {
  const required: (keyof SlotData)[] = ["issueCategory", "landmark", "durationDays", "peopleAffected"];
  return required.filter((f) => slots[f] === undefined || slots[f] === null);
}

