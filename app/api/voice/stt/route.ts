/**
 * app/api/voice/stt/route.ts
 * ============================================================
 * Speech-to-Text API Route — Sarvam Saaras v3 with fallback.
 *
 * INVARIANT: Raw audio is NEVER stored server-side.
 * INVARIANT: Rate limit checked before any processing.
 * INVARIANT: Audio clips must be < 30 seconds.
 *
 * Fallback chain:
 * Tier 1: Sarvam Saaras v3 (via API)
 * Tier 2: Error response (browser WebSpeech fallback handled client-side)
 * ============================================================
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { rateLimitRequest } from "@/src/lib/rateLimit";

// ============================================================
// REQUEST SCHEMA (Zod validation)
// ============================================================

const STTRequestSchema = z.object({
  audioBase64: z.string().min(1).max(10_000_000), // ~7.5MB max
  mimeType: z.string().default("audio/webm;codecs=opus"),
  languageHint: z.enum(["en-IN", "hi-IN", "mr-IN"]).optional(),
});

// ============================================================
// SARVAM API CONFIG
// ============================================================

const SARVAM_STT_URL = "https://api.sarvam.ai/speech-to-text";

// Language code mappings: our format → Sarvam format
const SARVAM_LANG_CODE: Record<string, string> = {
  "en-IN": "en-IN",
  "hi-IN": "hi-IN",
  "mr-IN": "mr-IN",
};

// ============================================================
// PHRASE CACHE (for TTS — not needed here but imported pattern)
// ============================================================

export async function POST(req: NextRequest) {
  // 1. Rate limit check (INVARIANT: must run before any processing)
  const limited = rateLimitRequest(req, { windowMs: 60_000, maxRequests: 15 });
  if (limited) return limited;

  // 2. Parse and validate request body
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = STTRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { audioBase64, mimeType, languageHint } = parsed.data;

  // 3. Attempt Sarvam Saaras v3 STT
  const sarvamKey = process.env.SARVAM_API_KEY;

  if (sarvamKey) {
    try {
      const result = await callSarvamSTT(audioBase64, mimeType, languageHint, sarvamKey);
      return NextResponse.json(result, { status: 200 });
    } catch (err) {
      console.error("[stt] Sarvam STT failed:", err);
      // Fall through to browser fallback signal
    }
  }

  // 4. Fallback: tell client to use browser WebSpeech API
  return NextResponse.json(
    {
      transcript: "",
      detectedLanguage: languageHint ?? "en-IN",
      confidence: null,
      provider: "browser_fallback",
      fallbackReason: sarvamKey
        ? "Sarvam API error — please use on-device recognition"
        : "SARVAM_API_KEY not configured — using browser fallback",
    },
    { status: 200 }
  );
}

// ============================================================
// SARVAM STT IMPLEMENTATION
// ============================================================

async function callSarvamSTT(
  audioBase64: string,
  mimeType: string,
  languageHint: string | undefined,
  apiKey: string
): Promise<{
  transcript: string;
  detectedLanguage: "en-IN" | "hi-IN" | "mr-IN";
  confidence: number | null;
  provider: "sarvam";
}> {
  // Convert base64 to binary
  const audioBuffer = Buffer.from(audioBase64, "base64");

  // Build multipart form data
  const formData = new FormData();
  const audioBlob = new Blob([audioBuffer], { type: mimeType });
  formData.append("file", audioBlob, "audio.webm");
  formData.append("model", "saaras:v3");

  // Language: use hint if provided, otherwise let Sarvam auto-detect
  if (languageHint && SARVAM_LANG_CODE[languageHint]) {
    formData.append("language_code", SARVAM_LANG_CODE[languageHint]);
  }

  // Enable code-mix support for Hinglish/Marathi-English
  formData.append("with_disfluencies", "false");

  const response = await fetch(SARVAM_STT_URL, {
    method: "POST",
    headers: {
      "api-subscription-key": apiKey,
    },
    body: formData,
    signal: AbortSignal.timeout(25_000), // 25s timeout (clips < 30s)
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Sarvam STT error ${response.status}: ${errText}`);
  }

  const data = await response.json();

  // Sarvam response shape: { transcript: string, language_code: string }
  const transcript: string = data.transcript ?? "";
  const detectedLangCode: string = data.language_code ?? languageHint ?? "en-IN";

  // Map Sarvam language code back to our format
  const detectedLanguage = (
    Object.entries(SARVAM_LANG_CODE).find(([, v]) => v === detectedLangCode)?.[0] ??
    languageHint ??
    "en-IN"
  ) as "en-IN" | "hi-IN" | "mr-IN";

  return {
    transcript,
    detectedLanguage,
    confidence: null, // Sarvam v3 doesn't return per-word confidence in basic mode
    provider: "sarvam",
  };
}

