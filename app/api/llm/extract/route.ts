/**
 * app/api/llm/extract/route.ts
 * ============================================================
 * LLM Slot Extraction Endpoint.
 *
 * INVARIANT: GEMINI_API_KEY is server-side only.
 * INVARIANT: Rate limit checked before any LLM call.
 * INVARIANT: All inputs/outputs validated with Zod.
 * ============================================================
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { rateLimitRequest } from "@/src/lib/rateLimit";
import { extractSlots } from "@/src/lib/llm";
import { classifyYesNo } from "@/src/lib/llm";
import { matchLandmark } from "@/src/lib/landmarks";

// ============================================================
// REQUEST SCHEMAS
// ============================================================

const ExtractRequestSchema = z.object({
  transcript: z.string().min(1).max(5000),
  language: z.enum(["en-IN", "hi-IN", "mr-IN"]),
  currentSlots: z
    .object({
      issueCategory: z.string().optional(),
      landmark: z.string().optional(),
      durationDays: z.number().optional(),
      peopleAffected: z.number().optional(),
      urgency: z.string().optional(),
      phoneMasked: z.string().optional(),
    })
    .default({}),
  conversationHistory: z.array(z.string()).max(10).default([]),
  mode: z.enum(["extract", "yesno"]).default("extract"),
  yesNoContext: z.string().max(200).optional(),
});

// ============================================================
// ROUTE HANDLER
// ============================================================

export async function POST(req: NextRequest) {
  // 1. Rate limit — stricter for LLM (expensive)
  const limited = rateLimitRequest(req, { windowMs: 60_000, maxRequests: 15 });
  if (limited) return limited;

  // 2. Validate request
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = ExtractRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { transcript, language, currentSlots, conversationHistory, mode, yesNoContext } =
    parsed.data;

  try {
    if (mode === "yesno") {
      // Yes/no classification for confirm/deny responses
      const result = await classifyYesNo(transcript, language, yesNoContext);
      return NextResponse.json(result, { status: 200 });
    }

    // Default: slot extraction
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await extractSlots(transcript, language, currentSlots as any, conversationHistory);

    // Enrich with fuzzy landmark match
    const enriched: typeof result & {
      landmarkMatched?: string;
      landmarkWardId?: string;
      landmarkWardCode?: string;
    } = result;
    if (result.slots.landmark) {
      const match = matchLandmark(result.slots.landmark);
      if (match) {
        enriched.landmarkMatched = match.canonical;
        enriched.landmarkWardId = match.wardId;
        enriched.landmarkWardCode = match.wardCode;
      }
    }

    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    console.error("[llm/extract] Error:", err);
    return NextResponse.json(
      { error: "LLM extraction failed. Please try again." },
      { status: 500 }
    );
  }
}
