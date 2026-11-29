/**
 * app/api/export/csv/route.ts
 * ============================================================
 * GET /api/export/csv — Anonymized ward & ticket data export.
 *
 * INVARIANT: Zero citizen identity in export — no names, no unmasked phones.
 * INVARIANT: Phone numbers are only included in masked form (e.g., ******4321).
 * Target audience: NGOs, journalists, civic watchdogs.
 * ============================================================
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createServerClient } from "@/src/lib/supabase";
import { rateLimitRequest } from "@/src/lib/rateLimit";

// ============================================================
// QUERY SCHEMA
// ============================================================

const ExportQuerySchema = z.object({
  wardId: z.string().uuid().optional(),
  format: z.enum(["tickets", "summary", "honesty"]).default("tickets"),
  limit: z.coerce.number().min(1).max(5000).default(500),
});

// ============================================================
// CSV BUILDER
// ============================================================

function escapeCSVCell(val: unknown): string {
  if (val === null || val === undefined) return "";
  const str = String(val);
  // Escape quotes and wrap in quotes if contains comma, newline, or quote
  if (str.includes(",") || str.includes("\n") || str.includes('"')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function rowToCSV(values: unknown[]): string {
  return values.map(escapeCSVCell).join(",");
}

// ============================================================
// ROUTE HANDLER
// ============================================================

export async function GET(req: NextRequest) {
  // Rate limit — CSV export is expensive, stricter limit
  const limited = rateLimitRequest(req, { windowMs: 60_000, maxRequests: 5 });
  if (limited) return limited;

  const { searchParams } = new URL(req.url);
  const qp = Object.fromEntries(searchParams.entries());
  const parsed = ExportQuerySchema.safeParse(qp);

  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid query params" }, { status: 400 });
  }

  const { wardId, format, limit } = parsed.data;
  const supabase = createServerClient();

  try {
    if (format === "summary" || format === "honesty") {
      return await exportSummaryCSV(supabase, wardId);
    }
    return await exportTicketsCSV(supabase, wardId, limit);
  } catch (err) {
    console.error("[export/csv] Error:", err);
    return NextResponse.json({ error: "Export failed" }, { status: 500 });
  }
}

// ============================================================
// TICKET-LEVEL EXPORT (anonymized)
// ============================================================

async function exportTicketsCSV(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  wardId: string | undefined,
  limit: number
): Promise<Response> {
  let query = supabase
    .from("tickets")
    .select(`
      ticket_code,
      ward_id,
      language,
      issue_category,
      summary_en,
      landmark_matched,
      duration_days,
      people_affected,
      urgency,
      status,
      escalation_level,
      officer_marked_fixed_at,
      citizen_confirmed_at,
      created_at,
      wards!inner(name, code, officer_name)
    `)
    .neq("status", "deleted_by_citizen") // exclude citizen-deleted tickets
    .order("created_at", { ascending: false })
    .limit(limit);

  if (wardId) {
    query = query.eq("ward_id", wardId);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  const headers = [
    "ticket_code",
    "ward_name",
    "ward_code",
    "officer_name",
    "language",
    "issue_category",
    "summary_en",
    "landmark",
    "duration_days",
    "people_affected",
    "urgency",
    "status",
    "escalation_level",
    "officer_marked_fixed_at",
    "citizen_confirmed_at",
    "created_at",
    // NOTE: phone_masked deliberately NOT included in public CSV export
  ];

  const rows = (data ?? []).map(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (t: any) => rowToCSV([
      t.ticket_code,
      t.wards?.name ?? "",
      t.wards?.code ?? "",
      t.wards?.officer_name ?? "",
      t.language,
      t.issue_category,
      t.summary_en,
      t.landmark_matched ?? "",
      t.duration_days ?? "",
      t.people_affected ?? "",
      t.urgency,
      t.status,
      t.escalation_level,
      t.officer_marked_fixed_at ?? "",
      t.citizen_confirmed_at ?? "",
      t.created_at,
    ])
  );

  const csv = [headers.join(","), ...rows].join("\n");
  const filename = `awaaz-tickets-${new Date().toISOString().slice(0, 10)}.csv`;

  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

// ============================================================
// WARD SUMMARY / HONESTY GAP EXPORT
// ============================================================

async function exportSummaryCSV(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  wardId: string | undefined
): Promise<Response> {
  let wardsQuery = supabase.from("wards").select("*").order("name");
  if (wardId) wardsQuery = wardsQuery.eq("id", wardId);

  const { data: wards, error: wardErr } = await wardsQuery;
  if (wardErr) throw new Error(wardErr.message);

  const headers = [
    "ward_name",
    "ward_code",
    "officer_name",
    "total_tickets",
    "open_tickets",
    "officer_claimed_fixed",
    "citizen_confirmed_fixed",
    "escalated_count",
    "officer_claimed_pct",
    "citizen_confirmed_pct",
    "honesty_gap_pct",
    "avg_sla_days",
    "exported_at",
  ];

  const rows = [];

  for (const ward of wards ?? []) {
    const { data: tickets } = await supabase
      .from("tickets")
      .select("status, escalation_level, officer_marked_fixed_at, citizen_confirmed_at")
      .eq("ward_id", ward.id)
      .neq("status", "deleted_by_citizen");

    const total = (tickets ?? []).length;
    const open = (tickets ?? []).filter(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (t: any) => ["open", "assigned"].includes(t.status)
    ).length;
    const officerClaimed = (tickets ?? []).filter(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (t: any) => t.officer_marked_fixed_at != null
    ).length;
    const citizenConfirmed = (tickets ?? []).filter(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (t: any) => t.status === "confirmed_closed"
    ).length;
    const escalated = (tickets ?? []).filter(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (t: any) => t.escalation_level > 0 || t.status === "reopened_escalated"
    ).length;

    const officerPct = total > 0 ? Math.round((officerClaimed / total) * 100) : 0;
    const citizenPct = total > 0 ? Math.round((citizenConfirmed / total) * 100) : 0;
    const gap = Math.max(0, officerPct - citizenPct);

    rows.push(rowToCSV([
      ward.name,
      ward.code,
      ward.officer_name,
      total,
      open,
      officerClaimed,
      citizenConfirmed,
      escalated,
      `${officerPct}%`,
      `${citizenPct}%`,
      `${gap}%`,
      ward.avg_sla_days,
      new Date().toISOString(),
    ]));
  }

  const csv = [headers.join(","), ...rows].join("\n");
  const filename = `awaaz-ward-summary-${new Date().toISOString().slice(0, 10)}.csv`;

  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

