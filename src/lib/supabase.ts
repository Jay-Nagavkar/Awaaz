/**
 * src/lib/supabase.ts
 * ============================================================
 * Supabase client factory — browser + server (service role).
 *
 * INVARIANT: SUPABASE_SERVICE_ROLE_KEY is NEVER exposed to the browser.
 * - Browser routes use createBrowserClient() with anon key (RLS enforced)
 * - Server routes (API handlers) use createServerClient() with service role
 * ============================================================
 */

import { createClient, SupabaseClient } from "@supabase/supabase-js";

// ============================================================
// ENVIRONMENT VALIDATION
// ============================================================

function requireEnv(key: string): string {
  const val = process.env[key];
  if (!val) {
    throw new Error(
      `[Awaaz] Missing required environment variable: ${key}. ` +
        `Copy .env.example to .env.local and fill in the values.`
    );
  }
  return val;
}

// ============================================================
// BROWSER CLIENT
// ============================================================

/** Singleton browser-side Supabase client (anon key, RLS enforced) */
let _browserClient: SupabaseClient | null = null;

/**
 * Returns a browser-safe Supabase client.
 * Uses the public anon key — relies on Row Level Security.
 * Call from client components and client-side hooks only.
 */
export function createBrowserClient(): SupabaseClient {
  if (_browserClient) return _browserClient;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error(
      "[Awaaz] NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY must be set."
    );
  }

  _browserClient = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    realtime: {
      params: { eventsPerSecond: 10 },
    },
  });

  return _browserClient;
}

// ============================================================
// SERVER CLIENT (service role)
// ============================================================

/**
 * Returns a server-side Supabase client with service role privileges.
 * Bypasses RLS — use ONLY in /api route handlers, never in client components.
 *
 * Creates a new instance per call (not a singleton) to avoid leaking
 * service role context across concurrent requests.
 */
export function createServerClient(): SupabaseClient {
  const url = requireEnv("NEXT_PUBLIC_SUPABASE_URL");
  const serviceKey = requireEnv("SUPABASE_SERVICE_ROLE_KEY");

  return createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

// ============================================================
// TYPED QUERY HELPERS
// ============================================================

import type { Ward, Cluster, Ticket, TicketEvent } from "@/src/types/awaaz";

/**
 * Fetches all wards ordered by name.
 */
export async function fetchWards(
  client: SupabaseClient
): Promise<Ward[]> {
  const { data, error } = await client
    .from("wards")
    .select("*")
    .order("name");

  if (error) throw new Error(`fetchWards: ${error.message}`);
  return (data ?? []).map(rowToWard);
}

/**
 * Fetches all active clusters with their ward info.
 */
export async function fetchClusters(
  client: SupabaseClient,
  wardId?: string
): Promise<Cluster[]> {
  let query = client
    .from("clusters")
    .select("*, ward:wards(*)")
    .order("urgency_score", { ascending: false });

  if (wardId) {
    query = query.eq("ward_id", wardId);
  }

  const { data, error } = await query;
  if (error) throw new Error(`fetchClusters: ${error.message}`);
  return (data ?? []).map(rowToCluster);
}

/**
 * Fetches tickets with optional filters.
 */
export async function fetchTickets(
  client: SupabaseClient,
  options: {
    wardId?: string;
    status?: string;
    limit?: number;
    includEvents?: boolean;
  } = {}
): Promise<Ticket[]> {
  let query = client
    .from("tickets")
    .select(options.includEvents ? "*, ward:wards(*), events:ticket_events(*)" : "*, ward:wards(*)")
    .order("created_at", { ascending: false });

  if (options.wardId) query = query.eq("ward_id", options.wardId);
  if (options.status) query = query.eq("status", options.status);
  if (options.limit) query = query.limit(options.limit);

  const { data, error } = await query;
  if (error) throw new Error(`fetchTickets: ${error.message}`);
  return (data ?? []).map(rowToTicket);
}

/**
 * Fetches a single ticket by its 6-digit code.
 */
export async function fetchTicketByCode(
  client: SupabaseClient,
  code: string
): Promise<Ticket | null> {
  const { data, error } = await client
    .from("tickets")
    .select("*, ward:wards(*), events:ticket_events(*, created_at)")
    .eq("ticket_code", code)
    .single();

  if (error && error.code !== "PGRST116") throw new Error(`fetchTicketByCode: ${error.message}`);
  if (!data) return null;
  return rowToTicket(data);
}

/**
 * Appends an event to ticket_events (APPEND-ONLY — never update/delete).
 */
export async function appendTicketEvent(
  client: SupabaseClient,
  event: Omit<TicketEvent, "id" | "createdAt">
): Promise<TicketEvent> {
  const { data, error } = await client
    .from("ticket_events")
    .insert({
      ticket_id: event.ticketId,
      actor_role: event.actorRole,
      action: event.action,
      previous_status: event.previousStatus,
      new_status: event.newStatus,
      metadata_json: event.metadataJson,
    })
    .select()
    .single();

  if (error) throw new Error(`appendTicketEvent: ${error.message}`);
  return rowToEvent(data);
}

// ============================================================
// ROW MAPPERS (snake_case DB → camelCase TypeScript)
// ============================================================

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function rowToWard(row: any): Ward {
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    city: row.city,
    officerName: row.officer_name,
    officerEmail: row.officer_email,
    avgSlaDays: row.avg_sla_days,
    population: row.population,
    areaSqKm: row.area_sq_km,
    createdAt: row.created_at,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function rowToCluster(row: any): Cluster {
  return {
    id: row.id,
    wardId: row.ward_id,
    issueCategory: row.issue_category,
    landmarkNormalized: row.landmark_normalized,
    householdCount: row.household_count,
    ticketCount: row.ticket_count,
    urgencyScore: row.urgency_score,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ward: row.ward ? rowToWard(row.ward) : undefined,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function rowToTicket(row: any): Ticket {
  return {
    id: row.id,
    ticketCode: row.ticket_code,
    clusterId: row.cluster_id,
    wardId: row.ward_id,
    language: row.language,
    issueCategory: row.issue_category,
    summaryEn: row.summary_en,
    summaryNative: row.summary_native,
    landmarkRaw: row.landmark_raw,
    landmarkMatched: row.landmark_matched,
    durationDays: row.duration_days,
    peopleAffected: row.people_affected,
    urgency: row.urgency,
    phoneMasked: row.phone_masked,
    status: row.status,
    escalationLevel: row.escalation_level,
    officerMarkedFixedAt: row.officer_marked_fixed_at,
    citizenConfirmedAt: row.citizen_confirmed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ward: row.ward ? rowToWard(row.ward) : undefined,
    cluster: row.cluster ? rowToCluster(row.cluster) : undefined,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    events: row.events ? row.events.map((e: any) => rowToEvent(e)) : undefined,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function rowToEvent(row: any): TicketEvent {
  return {
    id: row.id,
    ticketId: row.ticket_id,
    actorRole: row.actor_role,
    action: row.action,
    previousStatus: row.previous_status,
    newStatus: row.new_status,
    metadataJson: row.metadata_json,
    createdAt: row.created_at,
  };
}

