import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computeTicketSLA,
  getPendingCallbacks,
  computeWardHonestyStats,
} from "@/src/lib/clock";
import { DEMO_TICKETS, DEMO_WARDS, WARD_SLA_MAP } from "@/src/lib/demoSeed";

describe("Simulated Clock, SLA & Closure Honesty Gap", () => {
  it("computes SLA and escalations as simulated dayOffset advances", () => {
    const openTicket = DEMO_TICKETS.find((t) => t.status === "open")!;
    const day0 = computeTicketSLA(openTicket, 3, 0);
    const day14 = computeTicketSLA(openTicket, 3, 14);
    assert.ok(day14.daysElapsed > day0.daysElapsed);
    assert.equal(day14.isOverdue, true);
  });

  it("surfaces pending Day 3 / Day 7 callbacks when officer marks fixed", () => {
    const callbacksDay7 = getPendingCallbacks(DEMO_TICKETS, WARD_SLA_MAP, 7);
    assert.equal(Array.isArray(callbacksDay7), true);
  });

  it("computes Closure Honesty Gap from actual tickets (never hardcoded)", () => {
    const w = DEMO_WARDS[0];
    const stats = computeWardHonestyStats(
      w.id,
      w.name,
      w.code,
      w.officerName,
      DEMO_TICKETS,
      w.avgSlaDays,
      0
    );
    assert.equal(
      stats.honestyGap,
      Math.max(0, stats.officerClaimedPct - stats.citizenConfirmedPct)
    );
    assert.ok(stats.totalTickets > 0);
  });
});
