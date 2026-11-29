/**
 * app/api/voice/tts/route.ts
 * ============================================================
 * Text-to-Speech API Route — Sarvam Bulbul v3 with phrase cache.
 *
 * INVARIANT: Text sent to Bulbul MUST be in native script (Devanagari for hi/mr).
 *            NEVER send romanized Hinglish.
 * INVARIANT: Rate limit checked before any processing.
 * INVARIANT: Fixed phrases are served from in-memory cache (zero Sarvam API calls).
 * ============================================================
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { rateLimitRequest } from "@/src/lib/rateLimit";

// ============================================================
// REQUEST SCHEMA
// ============================================================

const TTSRequestSchema = z.object({
  text: z.string().min(1).max(2000),
  language: z.enum(["en-IN", "hi-IN", "mr-IN"]),
  speed: z.number().min(0.5).max(2.0).default(0.9),
  cacheKey: z.string().max(100).optional(),
});

// ============================================================
// IN-MEMORY PHRASE CACHE
// Key: `${cacheKey}:${language}` → base64 audio
// Populated on first call, then served from memory.
// ============================================================

const phraseCache = new Map<string, string>(); // key → base64 audio

// ============================================================
// SARVAM TTS CONFIG
// ============================================================

const SARVAM_TTS_URL = "https://api.sarvam.ai/text-to-speech";

// Sarvam Bulbul v3 speaker mappings (native-sounding voices)
const SARVAM_SPEAKER: Record<string, string> = {
  "en-IN": "meera",    // Indian English female
  "hi-IN": "amartya",  // Hindi male (clear Devanagari)
  "mr-IN": "amartya",  // Marathi (closest available)
};

// ============================================================
// ROUTE HANDLER
// ============================================================

export async function POST(req: NextRequest) {
  // 1. Rate limit
  const limited = rateLimitRequest(req, { windowMs: 60_000, maxRequests: 30 });
  if (limited) return limited;

  // 2. Validate request
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = TTSRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { text, language, speed, cacheKey } = parsed.data;

  // 3. Check phrase cache
  const cacheMapKey = cacheKey ? `${cacheKey}:${language}` : null;
  if (cacheMapKey && phraseCache.has(cacheMapKey)) {
    return NextResponse.json({
      audioBase64: phraseCache.get(cacheMapKey),
      mimeType: "audio/mpeg",
      provider: "sarvam",
      fromCache: true,
    });
  }

  // 4. Try Sarvam Bulbul v3
  const sarvamKey = process.env.SARVAM_API_KEY;

  if (sarvamKey) {
    try {
      const audioBase64 = await callSarvamTTS(text, language, speed, sarvamKey);

      // Store in cache if cacheKey provided
      if (cacheMapKey) {
        phraseCache.set(cacheMapKey, audioBase64);
      }

      return NextResponse.json({
        audioBase64,
        mimeType: "audio/mpeg",
        provider: "sarvam",
        fromCache: false,
      });
    } catch (err) {
      console.error("[tts] Sarvam TTS failed:", err);
    }
  }

  // 5. Fallback: tell client to use browser SpeechSynthesis
  return NextResponse.json(
    {
      audioBase64: null,
      mimeType: null,
      provider: "browser_fallback",
      fromCache: false,
      text, // return text so client can speak it via WebSpeechSynthesis
      language,
      fallbackReason: sarvamKey
        ? "Sarvam API error — using browser speech synthesis"
        : "SARVAM_API_KEY not configured — using browser speech synthesis",
    },
    { status: 200 }
  );
}

// ============================================================
// SARVAM TTS IMPLEMENTATION
// ============================================================

async function callSarvamTTS(
  text: string,
  language: "en-IN" | "hi-IN" | "mr-IN",
  speed: number,
  apiKey: string
): Promise<string> {
  const payload = {
    inputs: [text],
    target_language_code: language,
    speaker: SARVAM_SPEAKER[language] ?? "meera",
    pitch: 0,
    pace: speed,            // 0.9 for accessibility
    loudness: 1.5,
    speech_sample_rate: 22050,
    enable_preprocessing: true,
    model: "bulbul:v2",     // Sarvam's latest multilingual TTS
  };

  const response = await fetch(SARVAM_TTS_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "api-subscription-key": apiKey,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Sarvam TTS error ${response.status}: ${errText}`);
  }

  const data = await response.json();

  // Sarvam response shape: { audios: [base64_string] }
  const audioBase64: string = data.audios?.[0];
  if (!audioBase64) {
    throw new Error("Sarvam TTS returned empty audio");
  }

  return audioBase64;
}

// ============================================================
// CACHE MANAGEMENT (for testing/admin)
// ============================================================

export async function DELETE() {
  phraseCache.clear();
  return NextResponse.json({ cleared: true, size: 0 });
}

export async function GET() {
  return NextResponse.json({
    cacheSize: phraseCache.size,
    keys: Array.from(phraseCache.keys()),
  });
}

