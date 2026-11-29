/**
 * app/api/voice/stt/route.ts
 * ============================================================
 * Speech-to-Text API Route — Sarvam Saaras v3 (server-side fallback).
 *
 * This route handles CLIP-BASED STT (base64 audio POST).
 * For streaming STT, the browser connects directly to Wispr WebSocket
 * using a token minted by /api/voice/wispr-token.
 *
 * INVARIANT: Raw audio is NEVER stored server-side.
 * INVARIANT: Rate limit checked before any processing.
 * INVARIANT: Audio clips must be < 30 seconds (~7.5MB base64).
 * INVARIANT: Request body limit: 10MB.
 *
 * Provider chain (this route):
 *   Tier 1: Sarvam Saaras v3
 *   Tier 2: Browser WebSpeech fallback signal
 * ============================================================
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { rateLimitRequest } from "@/src/lib/rateLimit";
import { SarvamSttProvider } from "@/src/lib/providers/sarvamStt";

// ============================================================
// REQUEST SCHEMA (Zod validation)
// ============================================================

const MAX_AUDIO_BASE64_BYTES = 10_000_000; // ~7.5MB audio ≈ <30s webm/opus
const MAX_AUDIO_DURATION_HINT_MS = 30_000; // 30 seconds

const STTRequestSchema = z.object({
  audioBase64: z.string().min(1).max(MAX_AUDIO_BASE64_BYTES),
  mimeType: z.string().default("audio/webm;codecs=opus"),
  languageHint: z.enum(["en-IN", "hi-IN", "mr-IN"]).optional(),
  /** Client-reported duration in ms — rejected if > 30s */
  durationMs: z.number().min(0).max(MAX_AUDIO_DURATION_HINT_MS).optional(),
});

// ============================================================
// ROUTE HANDLER
// ============================================================

export async function POST(req: NextRequest) {
  // 1. Rate limit (INVARIANT: must run before any processing)
  const limited = rateLimitRequest(req, { windowMs: 60_000, maxRequests: 15 });
  if (limited) return limited;

  // 2. Content-length guard (before parsing body)
  const contentLength = req.headers.get("content-length");
  if (contentLength && parseInt(contentLength, 10) > MAX_AUDIO_BASE64_BYTES * 1.4) {
    return NextResponse.json({ error: "Request too large (max ~10MB audio)" }, { status: 413 });
  }

  // 3. Parse and validate request body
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

  // 4. Attempt Sarvam Saaras v3 STT
  const sarvamKey = process.env.SARVAM_API_KEY;

  if (sarvamKey) {
    try {
      const provider = new SarvamSttProvider(sarvamKey);
      const result = await provider.transcribe(audioBase64, mimeType, languageHint);
      return NextResponse.json(result, { status: 200 });
    } catch (err) {
      console.error("[stt] Sarvam STT failed:", err);
      // Fall through to browser fallback signal
    }
  }

  // 5. Fallback: tell client to use browser WebSpeech API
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
