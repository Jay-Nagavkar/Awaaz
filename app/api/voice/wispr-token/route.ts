/**
 * app/api/voice/wispr-token/route.ts
 * ============================================================
 * Server route that mints a short-lived Wispr client access token.
 *
 * INVARIANT: WISPR_API_KEY never leaves the server.
 * INVARIANT: Rate-limited (15 tokens/minute per IP).
 * INVARIANT: Token expires in 300 seconds (1 voice session).
 *
 * Browser calls this route first, receives a ws_url, then
 * connects directly to Wispr WebSocket without exposing secrets.
 * ============================================================
 */

import { NextRequest, NextResponse } from "next/server";
import { rateLimitRequest } from "@/src/lib/rateLimit";
import { mintWisprClientToken, warmUpWispr } from "@/src/lib/providers/wisprStt";

export async function POST(req: NextRequest) {
  // 1. Rate limit — mint at most 15 tokens/min per IP
  const limited = rateLimitRequest(req, { windowMs: 60_000, maxRequests: 15 });
  if (limited) return limited;

  const wisprKey = process.env.WISPR_API_KEY;

  if (!wisprKey) {
    return NextResponse.json(
      {
        error: "WISPR_API_KEY not configured",
        fallback: "sarvam",
        message: "Wispr is not available. The app will use Sarvam STT instead.",
      },
      { status: 503 }
    );
  }

  try {
    // Warm up in background (don't await — reduces token-mint latency)
    warmUpWispr(wisprKey).catch(() => {});

    // Mint a 5-minute token for one voice session
    const clientId = `awaaz-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const tokenData = await mintWisprClientToken(wisprKey, clientId, 300);

    return NextResponse.json({
      ws_url: tokenData.ws_url,
      expires_in: tokenData.expires_in,
      provider: "wispr",
    });
  } catch (err) {
    console.error("[wispr-token] Token mint failed:", err);
    return NextResponse.json(
      {
        error: "Failed to mint Wispr token",
        fallback: "sarvam",
        message: "Switching to Sarvam STT — Wispr is temporarily unavailable.",
      },
      { status: 503 }
    );
  }
}
