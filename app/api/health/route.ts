/**
 * app/api/health/route.ts
 * ============================================================
 * Health check endpoint for deploy readiness verification.
 * Returns app status, version, and configured providers.
 * ============================================================
 */

import { NextResponse } from "next/server";

export async function GET() {
  const providers = {
    stt: process.env.WISPR_API_KEY
      ? "wispr"
      : process.env.SARVAM_API_KEY
      ? "sarvam"
      : "browser",
    tts: process.env.SARVAM_API_KEY ? "sarvam" : "browser",
    llm: process.env.GEMINI_API_KEY ? "gemini" : "unavailable",
    db: process.env.NEXT_PUBLIC_SUPABASE_URL ? "supabase" : "demo_seed",
  };

  return NextResponse.json({
    status: "ok",
    version: "1.0.0-final-polish",
    timestamp: new Date().toISOString(),
    providers,
    env: {
      hasWisprKey: !!process.env.WISPR_API_KEY,
      hasSarvamKey: !!process.env.SARVAM_API_KEY,
      hasGeminiKey: !!process.env.GEMINI_API_KEY,
      hasSupabaseUrl: !!process.env.NEXT_PUBLIC_SUPABASE_URL,
      demoMode: process.env.NEXT_PUBLIC_DEMO_MODE === "true",
    },
  });
}
