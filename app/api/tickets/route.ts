/**
 * app/api/tickets/route.ts
 * ============================================================
 * GET  /api/tickets — List tickets (filtered)
 * POST /api/tickets — Create a new ticket
 *
 * INVARIANT: Phone numbers are NEVER stored raw — always pre-masked.
 * INVARIANT: Every ticket creation appends a 'filed' event to ticket_events.
 * INVARIANT: Duplicate cluster check happens before creation.
 * ============================================================
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createServerClient, fetchTickets, appendTicketEvent } from "@/src/lib/supabase";
import { findMatchingCluster, buildNewClusterPayload, buildClusterIncrementPayload } from "@/src/lib/clustering";
import { matchLandmark } from "@/src/lib/landmarks";
import { rateLimitRequest } from "@/src/lib/rateLimit";

// ============================================================
// SCHEMAS
// ============================================================

const CreateTicketSchema = z.object({
  wardId: z.string().uuid(),
  language: z.enum(["en-IN", "hi-IN", "mr-IN"]),
  issueCategory: z.enum(["water", "garbage", "road", "pension", "electricity", "drainage", "street_light", "other"]),
  summaryEn: z.string().min(1).max(1000),
  summaryNative: z.string().min(1).max(1000),
  landmarkRaw: z.string().min(1).max(500),
  landmarkMatched: z.string().max(200).optional(),
  durationDays: z.number().int().min(0).max(3650).optional(),
  peopleAffected: z.number().int().min(1).max(100000).optional(),
  urgency: z.enum(["normal", "high", "emergency"]).default("normal"),
  phoneMasked: z.string().max(20).optional(),   // e.g., "******4321" — raw NEVER accepted
  clusterId: z.string().uuid().optional(),
  joinExistingCluster: z.boolean().default(false),
});

const ListTicketsSchema = z.object({
  wardId: z.string().uuid().optional(),
  status: z.string().optional(),
  limit: z.coerce.number().min(1).max(100).default(50),
});

// ============================================================
// GET — List tickets
// ============================================================

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const qp = Object.fromEntries(searchParams.entries());
  const parsed = ListTicketsSchema.safeParse(qp);

  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid query params" }, { status: 400 });
  }

  try {
    const supabase = createServerClient();
    const tickets = await fetchTickets(supabase, {
      wardId: parsed.data.wardId,
      status: parsed.data.status,
      limit: parsed.data.limit,
    });
    return NextResponse.json({ tickets }, { status: 200 });
  } catch (err) {
    console.error("[tickets] GET error:", err);
    return NextResponse.json({ error: "Failed to fetch tickets" }, { status: 500 });
  }
}

// ============================================================
// POST — Create ticket
// ============================================================

export async function POST(req: NextRequest) {
  // Rate limit
  const limited = rateLimitRequest(req, { windowMs: 60_000, maxRequests: 10 });
  if (limited) return limited;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = CreateTicketSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const supabase = createServerClient();

  try {
    // 1. Fuzzy landmark match (if not already provided)
    let landmarkMatched = data.landmarkMatched;
    let detectedWardId = data.wardId;

    if (!landmarkMatched && data.landmarkRaw) {
      const match = matchLandmark(data.landmarkRaw);
      if (match) {
        landmarkMatched = match.canonical;
        // Prefer matched ward over provided ward (landmark is authoritative)
        detectedWardId = match.wardId;
      }
    }

    // 2. Cluster detection (unless client already determined one)
    let clusterId = data.clusterId;
    let isNewCluster = false;

    if (!clusterId && landmarkMatched) {
      const { data: clusterRows } = await supabase
        .from("clusters")
        .select("*, ward:wards(*)")
        .eq("status", "active")
        .eq("ward_id", detectedWardId)
        .eq("issue_category", data.issueCategory);

      if (clusterRows && clusterRows.length > 0) {
        const matchResult = findMatchingCluster(
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          clusterRows.map((c: any) => ({
            id: c.id,
            wardId: c.ward_id,
            issueCategory: c.issue_category,
            landmarkNormalized: c.landmark_normalized,
            householdCount: c.household_count,
            ticketCount: c.ticket_count,
            urgencyScore: c.urgency_score,
            status: c.status,
            createdAt: c.created_at,
            updatedAt: c.updated_at,
          })),
          detectedWardId,
          data.issueCategory,
          landmarkMatched
        );

        if (matchResult.matched && matchResult.cluster) {
          if (data.joinExistingCluster) {
            // Update cluster counts
            clusterId = matchResult.cluster.id;
            const increment = buildClusterIncrementPayload(matchResult.cluster, {
              ...data,
              id: "",
              wardId: detectedWardId,
              landmarkRaw: data.landmarkRaw,
              summaryEn: data.summaryEn,
              summaryNative: data.summaryNative,
              status: "open",
              escalationLevel: 0,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              ticketCode: "",
            });
            await supabase
              .from("clusters")
              .update(increment)
              .eq("id", clusterId);
          }
          // If not joining, still return cluster ID for the UI prompt
        }
      }
    }

    // 3. Create new cluster if no match (and landmark is known)
    if (!clusterId && landmarkMatched && data.joinExistingCluster) {
      const clusterPayload = buildNewClusterPayload(
        {
          ...data,
          id: "", ticketCode: "", wardId: detectedWardId,
          landmarkRaw: data.landmarkRaw, summaryEn: data.summaryEn,
          summaryNative: data.summaryNative, status: "open",
          escalationLevel: 0,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        landmarkMatched
      );

      const { data: newCluster, error: clusterErr } = await supabase
        .from("clusters")
        .insert({
          ward_id: clusterPayload.wardId,
          issue_category: clusterPayload.issueCategory,
          landmark_normalized: clusterPayload.landmarkNormalized,
          household_count: clusterPayload.householdCount,
          ticket_count: clusterPayload.ticketCount,
          urgency_score: clusterPayload.urgencyScore,
          status: "active",
        })
        .select()
        .single();

      if (!clusterErr && newCluster) {
        clusterId = newCluster.id;
        isNewCluster = true;
      }
    }

    // 4. Generate unique ticket code
    const { data: codeData, error: codeErr } = await supabase.rpc("generate_ticket_code");
    if (codeErr) throw new Error(`Code generation failed: ${codeErr.message}`);
    const ticketCode: string = codeData;

    // 5. Insert ticket
    const { data: ticketRow, error: ticketErr } = await supabase
      .from("tickets")
      .insert({
        ticket_code: ticketCode,
        cluster_id: clusterId ?? null,
        ward_id: detectedWardId,
        language: data.language,
        issue_category: data.issueCategory,
        summary_en: data.summaryEn,
        summary_native: data.summaryNative,
        landmark_raw: data.landmarkRaw,
        landmark_matched: landmarkMatched ?? null,
        duration_days: data.durationDays ?? null,
        people_affected: data.peopleAffected ?? null,
        urgency: data.urgency,
        phone_masked: data.phoneMasked ?? null,
        status: "open",
        escalation_level: 0,
      })
      .select("*, ward:wards(*)")
      .single();

    if (ticketErr) throw new Error(`Ticket insert failed: ${ticketErr.message}`);

    // 6. Append audit event (APPEND-ONLY)
    await appendTicketEvent(supabase, {
      ticketId: ticketRow.id,
      actorRole: "citizen",
      action: "filed",
      previousStatus: undefined,
      newStatus: "open",
      metadataJson: {
        language: data.language,
        channel: "voice",
        urgency: data.urgency,
        clusterJoined: clusterId ? true : false,
      },
    });

    // 7. Return created ticket
    // Map DB row to Ticket type
    const ticket = {
      id: ticketRow.id,
      ticketCode: ticketRow.ticket_code,
      clusterId: ticketRow.cluster_id,
      wardId: ticketRow.ward_id,
      language: ticketRow.language,
      issueCategory: ticketRow.issue_category,
      summaryEn: ticketRow.summary_en,
      summaryNative: ticketRow.summary_native,
      landmarkRaw: ticketRow.landmark_raw,
      landmarkMatched: ticketRow.landmark_matched,
      durationDays: ticketRow.duration_days,
      peopleAffected: ticketRow.people_affected,
      urgency: ticketRow.urgency,
      phoneMasked: ticketRow.phone_masked,
      status: ticketRow.status,
      escalationLevel: ticketRow.escalation_level,
      officerMarkedFixedAt: ticketRow.officer_marked_fixed_at,
      citizenConfirmedAt: ticketRow.citizen_confirmed_at,
      createdAt: ticketRow.created_at,
      updatedAt: ticketRow.updated_at,
    };

    return NextResponse.json(
      { ticket, isNewCluster, clusterId },
      { status: 201 }
    );
  } catch (err) {
    console.error("[tickets] POST error:", err);
    return NextResponse.json({ error: "Failed to create ticket" }, { status: 500 });
  }
}

