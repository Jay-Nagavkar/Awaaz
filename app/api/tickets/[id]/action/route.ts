/**
 * app/api/tickets/[id]/action/route.ts
 * ============================================================
 * POST /api/tickets/[id]/action — Officer and citizen actions.
 *
 * INVARIANT: Officers CANNOT set status = 'confirmed_closed' directly.
 *            Only citizens (via callback) can set confirmed_closed.
 * INVARIANT: Every action MUST append to ticket_events (append-only).
 * INVARIANT: ticket_events rows are NEVER modified or deleted.
 * ============================================================
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createServerClient, appendTicketEvent } from "@/src/lib/supabase";
import { rateLimitRequest } from "@/src/lib/rateLimit";

// ============================================================
// SCHEMA
// ============================================================

const ActionSchema = z.object({
  action: z.enum(["assign", "request_info", "mark_fixed", "confirm_closed", "reopen", "delete"]),
  actorRole: z.enum(["citizen", "officer", "system"]),
  note: z.string().max(500).optional(),
  callbackDay: z.union([z.literal(3), z.literal(7), z.literal(14)]).optional(),
  officerName: z.string().max(100).optional(),
});

// ============================================================
// ALLOWED ACTOR→ACTION MATRIX (security enforcement)
// ============================================================

const ALLOWED_ACTIONS: Record<string, string[]> = {
  officer: ["assign", "request_info", "mark_fixed"],
  citizen: ["confirm_closed", "reopen", "delete"],
  system:  ["assign", "mark_fixed", "confirm_closed", "reopen"],
};

// Status transitions per action
const STATUS_TRANSITIONS: Record<string, { from: string[]; to: string }> = {
  assign:          { from: ["open"],                                      to: "assigned" },
  request_info:    { from: ["open", "assigned"],                          to: "assigned" },
  mark_fixed:      { from: ["open", "assigned"],                          to: "awaiting_citizen_confirmation" },
  confirm_closed:  { from: ["awaiting_citizen_confirmation"],              to: "confirmed_closed" },
  reopen:          { from: ["awaiting_citizen_confirmation"],              to: "reopened_escalated" },
  delete:          { from: ["open", "assigned"],                          to: "deleted_by_citizen" },
};

// ============================================================
// ROUTE HANDLER
// ============================================================

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  // Rate limit
  const limited = rateLimitRequest(req, { windowMs: 60_000, maxRequests: 20 });
  if (limited) return limited;

  const { id: ticketId } = await params;

  if (!ticketId || !/^[0-9a-f-]{36}$/.test(ticketId)) {
    return NextResponse.json({ error: "Invalid ticket ID" }, { status: 400 });
  }

  // Validate body
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = ActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { action, actorRole, note, callbackDay, officerName } = parsed.data;

  // Security: check actor is allowed to perform action
  if (!ALLOWED_ACTIONS[actorRole]?.includes(action)) {
    return NextResponse.json(
      { error: `Actor '${actorRole}' cannot perform action '${action}'` },
      { status: 403 }
    );
  }

  const supabase = createServerClient();

  try {
    // Fetch current ticket
    const { data: ticket, error: fetchErr } = await supabase
      .from("tickets")
      .select("*")
      .eq("id", ticketId)
      .single();

    if (fetchErr || !ticket) {
      return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
    }

    // Validate status transition
    const transition = STATUS_TRANSITIONS[action];
    if (!transition) {
      return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
    }

    if (!transition.from.includes(ticket.status)) {
      return NextResponse.json(
        {
          error: `Cannot perform '${action}' on ticket with status '${ticket.status}'. Expected: ${transition.from.join(" or ")}`,
        },
        { status: 409 }
      );
    }

    const previousStatus = ticket.status;
    const newStatus = transition.to;

    // Build update payload
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const updatePayload: Record<string, any> = { status: newStatus };

    if (action === "mark_fixed") {
      updatePayload.officer_marked_fixed_at = new Date().toISOString();
    }

    if (action === "confirm_closed") {
      updatePayload.citizen_confirmed_at = new Date().toISOString();
    }

    if (action === "reopen") {
      // Increment escalation level (capped at 2)
      updatePayload.escalation_level = Math.min(2, (ticket.escalation_level ?? 0) + 1);
    }

    // Perform update
    const { data: updatedTicket, error: updateErr } = await supabase
      .from("tickets")
      .update(updatePayload)
      .eq("id", ticketId)
      .select("*, ward:wards(*)")
      .single();

    if (updateErr) throw new Error(`Update failed: ${updateErr.message}`);

    // Append audit event (APPEND-ONLY — NEVER modify existing events)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const metadata: Record<string, any> = {};
    if (note) metadata.note = note;
    if (officerName) metadata.officer_name = officerName;
    if (callbackDay) metadata.callback_day = callbackDay;
    if (action === "reopen") metadata.escalation_level = updatePayload.escalation_level;

    const event = await appendTicketEvent(supabase, {
      ticketId,
      actorRole,
      action,
      previousStatus: previousStatus as import("@/src/types/awaaz").TicketStatus,
      newStatus: newStatus as import("@/src/types/awaaz").TicketStatus,
      metadataJson: metadata,
    });

    // If reopened, also append escalation event
    if (action === "reopen") {
      const escalationLabels = ["Ward Officer", "Asst. Commissioner", "Dy. Commissioner"];
      await appendTicketEvent(supabase, {
        ticketId,
        actorRole: "system",
        action: "escalated",
        previousStatus: "reopened_escalated" as import("@/src/types/awaaz").TicketStatus,
        newStatus: "reopened_escalated" as import("@/src/types/awaaz").TicketStatus,
        metadataJson: {
          escalation_level: updatePayload.escalation_level,
          escalated_to: escalationLabels[updatePayload.escalation_level] ?? "Unknown",
          reason: "Citizen rejected closure",
          callback_day: callbackDay,
        },
      });
    }

    // Map updatedTicket to our TS type
    const responseTicket = {
      id: updatedTicket.id,
      ticketCode: updatedTicket.ticket_code,
      clusterId: updatedTicket.cluster_id,
      wardId: updatedTicket.ward_id,
      language: updatedTicket.language,
      issueCategory: updatedTicket.issue_category,
      summaryEn: updatedTicket.summary_en,
      summaryNative: updatedTicket.summary_native,
      landmarkRaw: updatedTicket.landmark_raw,
      landmarkMatched: updatedTicket.landmark_matched,
      durationDays: updatedTicket.duration_days,
      peopleAffected: updatedTicket.people_affected,
      urgency: updatedTicket.urgency,
      phoneMasked: updatedTicket.phone_masked,
      status: updatedTicket.status,
      escalationLevel: updatedTicket.escalation_level,
      officerMarkedFixedAt: updatedTicket.officer_marked_fixed_at,
      citizenConfirmedAt: updatedTicket.citizen_confirmed_at,
      createdAt: updatedTicket.created_at,
      updatedAt: updatedTicket.updated_at,
    };

    return NextResponse.json({ ticket: responseTicket, event }, { status: 200 });
  } catch (err) {
    console.error("[tickets/action] POST error:", err);
    return NextResponse.json({ error: "Action failed" }, { status: 500 });
  }
}

