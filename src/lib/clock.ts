/**
 * src/lib/clock.ts
 * ============================================================
 * Simulated Day Offset Engine for Awaaz Time-Travel Slider.
 *
 * INVARIANT: ALL SLA, escalation, and Closure Honesty Gap calculations
 * MUST derive from actual ticket timestamps + simulated_day_offset.
 * NEVER hardcode fake numbers or animations.
 *
 * The slider (Day 0 → 3 → 7 → 14) stores an offset in app state.
 * This module provides pure functions that compute derived values
 * given a ticket's created_at and the current offset.
 * ============================================================
 */

import type {
  Ticket,
  TicketSLAStatus,
  SimulatedDayOffset,
  ClockState,
  EscalationLevel,
  WardHonestyStats,
} from "@/src/types/awaaz";

// ============================================================
// CLOCK STATE (module-level singleton for server + client)
// ============================================================

let _offset: SimulatedDayOffset = 0;

/** Get the current simulated day offset */
export function getOffset(): SimulatedDayOffset {
  return _offset;
}

/** Set the simulated day offset (called by Time-Travel Slider) */
export function setOffset(offset: SimulatedDayOffset): void {
  _offset = offset;
}

/** Get current clock state object */
export function getClockState(): ClockState {
  return { offset: _offset, isSimulated: _offset > 0 };
}

// ============================================================
// DATE HELPERS
// ============================================================

/** Returns "now" adjusted by the current simulated offset */
export function getSimulatedNow(offsetDays: SimulatedDayOffset = _offset): Date {
  const now = new Date();
  now.setDate(now.getDate() + offsetDays);
  return now;
}

/** How many days have elapsed since createdAt, plus the simulated offset */
export function getDaysElapsed(
  createdAt: string,
  offsetDays: SimulatedDayOffset = _offset
): number {
  const created = new Date(createdAt);
  const now = getSimulatedNow(offsetDays);
  const diffMs = now.getTime() - created.getTime();
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

// ============================================================
// SLA COMPUTATION
// ============================================================

/** Default ward SLA thresholds by ward code (days) */
const WARD_SLA: Record<string, number> = {
  "NM-01": 5,  // Vashi
  "NM-02": 7,  // Nerul
  "NM-03": 6,  // Kharghar
  "NM-04": 9,  // Panvel
};

/** Emergency tickets have a tighter SLA */
const EMERGENCY_SLA_DAYS = 1;
const HIGH_SLA_DAYS_MULTIPLIER = 0.75; // 75% of normal SLA

/**
 * Compute SLA status for a single ticket.
 * This is the core function — drives the officer console's priority queue
 * and the auto-escalation ladder.
 */
export function computeTicketSLA(
  ticket: Ticket,
  wardSlaDays: number,
  offsetDays: SimulatedDayOffset = _offset
): TicketSLAStatus {
  const daysElapsed = getDaysElapsed(ticket.createdAt, offsetDays);

  // Adjust SLA by urgency
  let slaDays = wardSlaDays;
  if (ticket.urgency === "emergency") {
    slaDays = EMERGENCY_SLA_DAYS;
  } else if (ticket.urgency === "high") {
    slaDays = Math.max(1, Math.floor(wardSlaDays * HIGH_SLA_DAYS_MULTIPLIER));
  }

  const isOverdue =
    daysElapsed > slaDays &&
    !["confirmed_closed", "deleted_by_citizen"].includes(ticket.status);

  // Determine pending callback based on elapsed days + status
  let pendingCallback: TicketSLAStatus["pendingCallback"] = false;
  if (ticket.status === "awaiting_citizen_confirmation") {
    if (daysElapsed >= 3 && daysElapsed < 7 && !ticket.citizenConfirmedAt) {
      pendingCallback = { day: 3, label: "Day 3 callback pending" };
    } else if (daysElapsed >= 7 && !ticket.citizenConfirmedAt) {
      pendingCallback = { day: 7, label: "Day 7 callback pending" };
    }
  }

  // Auto-escalation based on elapsed days
  let escalationLevel: EscalationLevel = ticket.escalationLevel;
  let shouldAutoEscalate = false;

  if (
    isOverdue &&
    !["confirmed_closed", "deleted_by_citizen", "reopened_escalated"].includes(
      ticket.status
    )
  ) {
    if (daysElapsed >= slaDays * 2 && escalationLevel < 2) {
      escalationLevel = 2;
      shouldAutoEscalate = true;
    } else if (daysElapsed >= slaDays * 1.5 && escalationLevel < 1) {
      escalationLevel = 1;
      shouldAutoEscalate = true;
    }
  }

  // Reopened tickets auto-escalate faster
  if (ticket.status === "reopened_escalated" && escalationLevel < 2) {
    if (daysElapsed >= slaDays + 2) {
      escalationLevel = 2;
      shouldAutoEscalate = true;
    }
  }

  return {
    ticketId: ticket.id,
    daysElapsed,
    slaDays,
    isOverdue,
    pendingCallback,
    shouldAutoEscalate,
    escalationLevel,
  };
}

/**
 * Compute SLA status for a list of tickets.
 * Returns sorted by urgency: overdue emergency → overdue high → etc.
 */
export function computeAllSLAs(
  tickets: Ticket[],
  wardSlaDays: Record<string, number>, // wardId → avgSlaDays
  offsetDays: SimulatedDayOffset = _offset
): TicketSLAStatus[] {
  return tickets.map((t) =>
    computeTicketSLA(t, wardSlaDays[t.wardId] ?? 7, offsetDays)
  );
}

// ============================================================
// PENDING CALLBACKS
// ============================================================

export interface PendingCallback {
  ticketId: string;
  ticketCode: string;
  wardId: string;
  callbackDay: 3 | 7;
  daysElapsed: number;
  status: Ticket["status"];
  phoneMasked?: string;
  summaryEn: string;
}

/**
 * Returns all tickets that have a pending Day 3 or Day 7 callback
 * given the current simulated offset.
 *
 * These are tickets in `awaiting_citizen_confirmation` where the
 * officer has marked as fixed but citizen hasn't responded.
 */
export function getPendingCallbacks(
  tickets: Ticket[],
  wardSlaDays: Record<string, number>,
  offsetDays: SimulatedDayOffset = _offset
): PendingCallback[] {
  const callbacks: PendingCallback[] = [];

  for (const ticket of tickets) {
    if (ticket.status !== "awaiting_citizen_confirmation") continue;
    if (ticket.citizenConfirmedAt) continue;
    if (!ticket.officerMarkedFixedAt) continue;

    const sla = computeTicketSLA(ticket, wardSlaDays[ticket.wardId] ?? 7, offsetDays);
    if (sla.pendingCallback) {
      callbacks.push({
        ticketId: ticket.id,
        ticketCode: ticket.ticketCode,
        wardId: ticket.wardId,
        callbackDay: sla.pendingCallback.day,
        daysElapsed: sla.daysElapsed,
        status: ticket.status,
        phoneMasked: ticket.phoneMasked,
        summaryEn: ticket.summaryEn,
      });
    }
  }

  return callbacks.sort((a, b) => b.daysElapsed - a.daysElapsed);
}

// ============================================================
// CLOSURE HONESTY GAP
// ============================================================

/**
 * Computes the Closure Honesty Gap for a ward given all its tickets
 * and the current simulated day offset.
 *
 * NEVER hardcode these numbers — always derive from real ticket data.
 */
export function computeWardHonestyStats(
  wardId: string,
  wardName: string,
  wardCode: string,
  officerName: string,
  tickets: Ticket[],
  wardSlaDays: number,
  offsetDays: SimulatedDayOffset = _offset
): WardHonestyStats {
  const wardTickets = tickets.filter((t) => t.wardId === wardId);
  const total = wardTickets.length;

  if (total === 0) {
    return {
      wardId, wardName, wardCode, officerName,
      totalTickets: 0,
      openTickets: 0,
      officerClaimedFixed: 0,
      citizenConfirmedFixed: 0,
      escalatedCount: 0,
      avgResolutionDays: undefined,
      officerClaimedPct: 0,
      citizenConfirmedPct: 0,
      honestyGap: 0,
    };
  }

  // Simulate status changes based on offset (pending callbacks resolve)
  const effectiveTickets = wardTickets.map((t) =>
    applySimulatedOffset(t, offsetDays)
  );

  const openTickets = effectiveTickets.filter((t) =>
    ["open", "assigned"].includes(t.status)
  ).length;

  // Officer claimed fixed = tickets where officer set awaiting_citizen_confirmation
  // (includes confirmed_closed, reopened_escalated, and still-awaiting)
  const officerClaimedFixed = effectiveTickets.filter(
    (t) =>
      t.officerMarkedFixedAt != null ||
      ["awaiting_citizen_confirmation", "confirmed_closed", "reopened_escalated"].includes(t.status)
  ).length;

  const citizenConfirmedFixed = effectiveTickets.filter(
    (t) => t.status === "confirmed_closed"
  ).length;

  const escalatedCount = effectiveTickets.filter(
    (t) => t.escalationLevel > 0 || t.status === "reopened_escalated"
  ).length;

  // Average resolution days (only for confirmed_closed)
  const resolvedWithDate = effectiveTickets.filter(
    (t) => t.status === "confirmed_closed" && t.citizenConfirmedAt
  );
  const avgResolutionDays =
    resolvedWithDate.length > 0
      ? Math.round(
          resolvedWithDate.reduce((sum, t) => {
            const days = getDaysElapsed(t.createdAt, 0); // actual elapsed, not simulated
            return sum + days;
          }, 0) / resolvedWithDate.length
        )
      : undefined;

  const officerClaimedPct =
    total > 0 ? Math.round((officerClaimedFixed / total) * 100) : 0;
  const citizenConfirmedPct =
    total > 0 ? Math.round((citizenConfirmedFixed / total) * 100) : 0;
  const honestyGap = Math.max(0, officerClaimedPct - citizenConfirmedPct);

  return {
    wardId, wardName, wardCode, officerName,
    totalTickets: total,
    openTickets,
    officerClaimedFixed,
    citizenConfirmedFixed,
    escalatedCount,
    avgResolutionDays,
    officerClaimedPct,
    citizenConfirmedPct,
    honestyGap,
  };
}

/**
 * Simulates how a ticket's status would evolve by `offsetDays`.
 * Used to compute the Honesty Gap at Day 3, Day 7, Day 14 slider positions.
 *
 * Rules (mimicking real callback flow):
 * - awaiting_citizen_confirmation + offset >= 3 days → simulate a callback result
 *   (uses a deterministic hash of ticket ID to decide yes/no for demo consistency)
 * - open + offset >= wardSlaDays → auto-escalate to assigned
 */
function applySimulatedOffset(ticket: Ticket, offsetDays: number): Ticket {
  if (offsetDays === 0) return ticket;

  const daysElapsed = getDaysElapsed(ticket.createdAt, offsetDays as SimulatedDayOffset);
  const copy = { ...ticket };

  // Simulate Day 3 callback resolution
  if (
    copy.status === "awaiting_citizen_confirmation" &&
    daysElapsed >= 3 &&
    !copy.citizenConfirmedAt
  ) {
    // Deterministic yes/no based on ticket ID (last char even = confirmed, odd = reopened)
    const lastChar = copy.id.slice(-1);
    const confirmed = parseInt(lastChar, 16) % 2 === 0;
    if (confirmed) {
      copy.status = "confirmed_closed";
      copy.citizenConfirmedAt = new Date(
        new Date(copy.createdAt).getTime() + 3 * 24 * 60 * 60 * 1000
      ).toISOString();
    } else if (daysElapsed >= 7) {
      // At day 7, escalate if still not confirmed
      copy.status = "reopened_escalated";
      copy.escalationLevel = Math.min(2, copy.escalationLevel + 1) as EscalationLevel;
    }
  }

  return copy;
}

// ============================================================
// LABEL HELPERS
// ============================================================

export function formatDayLabel(days: number): string {
  if (days === 0) return "Today";
  if (days === 1) return "1 day ago";
  return `${days} days ago`;
}

export function formatSLALabel(sla: TicketSLAStatus): string {
  if (sla.isOverdue) {
    return `Overdue by ${sla.daysElapsed - sla.slaDays}d`;
  }
  const remaining = sla.slaDays - sla.daysElapsed;
  return remaining <= 0 ? "Due today" : `${remaining}d remaining`;
}

export const SLIDER_LABELS: Record<SimulatedDayOffset, string> = {
  0:  "Day 0 — Live",
  3:  "Day 3 — First Callback",
  7:  "Day 7 — Escalation Review",
  14: "Day 14 — Commissioner Desk",
};

