"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BarChart3,
  ClipboardList,
  PhoneOutgoing,
  ShieldCheck,
} from "lucide-react";
import type {
  Ticket,
  Cluster,
  TicketEvent,
  SimulatedDayOffset,
} from "@/src/types/awaaz";
import {
  DEMO_WARDS,
  DEMO_CLUSTERS,
  DEMO_TICKETS,
  WARD_SLA_MAP,
  buildFallbackEvents,
} from "@/src/lib/demoSeed";
import {
  computeAllSLAs,
  getPendingCallbacks,
  computeWardHonestyStats,
} from "@/src/lib/clock";
import { createBrowserClient } from "@/src/lib/supabase";
import { DemoModeBadge } from "@/components/DemoModeBadge";
import { TimeTravelSlider } from "@/components/TimeTravelSlider";
import { OfficerQueue } from "@/components/OfficerQueue";
import { ClusterCard } from "@/components/ClusterCard";
import { AuditTrailDrawer } from "@/components/AuditTrailDrawer";

export default function OfficerConsolePage() {
  const [tickets, setTickets] = useState<Ticket[]>(DEMO_TICKETS);
  const [clusters] = useState<Cluster[]>(DEMO_CLUSTERS);
  const [dayOffset, setDayOffset] = useState<SimulatedDayOffset>(0);
  const [selectedWardId, setSelectedWardId] = useState<string>("all");
  const [isOfflineFallback, setIsOfflineFallback] = useState(false);
  const [busyTicketId, setBusyTicketId] = useState<string | null>(null);
  const [auditTicket, setAuditTicket] = useState<Ticket | null>(null);
  const [auditEvents, setAuditEvents] = useState<TicketEvent[]>([]);

  const loadTickets = useCallback(async () => {
    try {
      const res = await fetch("/api/tickets?limit=100");
      if (!res.ok) throw new Error("API unavailable");
      const data = await res.json();
      if (Array.isArray(data.tickets) && data.tickets.length > 0) {
        setTickets(data.tickets);
        setIsOfflineFallback(false);
        return;
      }
      setIsOfflineFallback(true);
    } catch {
      setIsOfflineFallback(true);
    }
  }, []);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  // Supabase Realtime subscription (if configured)
  useEffect(() => {
    if (
      !process.env.NEXT_PUBLIC_SUPABASE_URL ||
      !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    ) {
      return;
    }
    try {
      const supabase = createBrowserClient();
      const channel = supabase
        .channel("awaaz-officer-realtime")
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "tickets" },
          () => {
            loadTickets();
          }
        )
        .subscribe();

      return () => {
        supabase.removeChannel(channel);
      };
    } catch {
      return;
    }
  }, [loadTickets]);

  const handleAction = async (
    ticket: Ticket,
    action: "assign" | "request_info" | "mark_fixed" | "confirm_closed" | "reopen"
  ) => {
    setBusyTicketId(ticket.id);
    const actorRole =
      action === "confirm_closed" || action === "reopen" ? "citizen" : "officer";

    try {
      const res = await fetch(`/api/tickets/${ticket.id}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          actorRole,
          callbackDay: dayOffset >= 7 ? 7 : 3,
          note:
            action === "mark_fixed"
              ? "Marked fixed by officer — awaiting citizen voice confirmation"
              : action === "confirm_closed"
              ? "Citizen confirmed resolution via simulated callback"
              : action === "reopen"
              ? "Citizen reported issue still unresolved on ground"
              : undefined,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setTickets((prev) =>
          prev.map((t) => (t.id === ticket.id ? data.ticket : t))
        );
        setBusyTicketId(null);
        return;
      }
    } catch {
      // Fall through to local state simulation if DB not connected
    }

    // Local demo fallback update
    const now = new Date().toISOString();
    setTickets((prev) =>
      prev.map((t) => {
        if (t.id !== ticket.id) return t;
        if (action === "assign") return { ...t, status: "assigned", updatedAt: now };
        if (action === "request_info") return { ...t, status: "assigned", updatedAt: now };
        if (action === "mark_fixed") {
          return {
            ...t,
            status: "awaiting_citizen_confirmation",
            officerMarkedFixedAt: now,
            updatedAt: now,
          };
        }
        if (action === "confirm_closed") {
          return {
            ...t,
            status: "confirmed_closed",
            citizenConfirmedAt: now,
            updatedAt: now,
          };
        }
        if (action === "reopen") {
          return {
            ...t,
            status: "reopened_escalated",
            escalationLevel: Math.min(2, t.escalationLevel + 1) as 0 | 1 | 2,
            updatedAt: now,
          };
        }
        return t;
      })
    );
    setBusyTicketId(null);
  };

  const handleInspectAudit = async (ticket: Ticket) => {
    setAuditTicket(ticket);
    if (ticket.events && ticket.events.length > 0) {
      setAuditEvents(ticket.events);
      return;
    }
    setAuditEvents(buildFallbackEvents(ticket));
  };

  const filteredTickets = useMemo(() => {
    if (selectedWardId === "all") return tickets;
    return tickets.filter((t) => t.wardId === selectedWardId);
  }, [tickets, selectedWardId]);

  const slas = useMemo(
    () => computeAllSLAs(filteredTickets, WARD_SLA_MAP, dayOffset),
    [filteredTickets, dayOffset]
  );

  const pendingCallbacks = useMemo(
    () => getPendingCallbacks(filteredTickets, WARD_SLA_MAP, dayOffset),
    [filteredTickets, dayOffset]
  );

  const escalatedCount = slas.filter(
    (s) => s.escalationLevel > 0 || s.shouldAutoEscalate
  ).length;

  const wardStats = useMemo(
    () =>
      DEMO_WARDS.map((w) =>
        computeWardHonestyStats(
          w.id,
          w.name,
          w.code,
          w.officerName,
          tickets,
          w.avgSlaDays,
          dayOffset
        )
      ),
    [tickets, dayOffset]
  );

  return (
    <div className="min-h-screen flex flex-col" style={{ background: "#FAFAF7", color: "#17130F" }}>
      {/* Header */}
      <header className="sticky top-[3px] z-30 border-b backdrop-blur-md" style={{ background: "rgba(255,255,255,0.95)", borderColor: "#E8E5E0" }}>
        <div className="mx-auto max-w-7xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors hover:opacity-80"
              style={{ borderColor: "#E8E5E0", background: "white", color: "#3D3630" }}
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Home
            </Link>
            <div className="flex items-center gap-2">
              <ClipboardList className="h-5 w-5" style={{ color: "#1E40C8" }} aria-hidden="true" />
              <h1 className="text-base font-bold" style={{ fontFamily: "var(--font-heading)" }}>Officer & Ward Console</h1>
            </div>
            <DemoModeBadge
              dayOffset={dayOffset}
              isOfflineFallback={isOfflineFallback}
            />
          </div>

          <Link
            href="/scoreboard"
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:opacity-90"
            style={{ background: "#1E40C8" }}
          >
            <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
            Public Scoreboard
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 space-y-6">
        {/* Time-Travel Slider */}
        <TimeTravelSlider
          offset={dayOffset}
          onChange={setDayOffset}
          pendingCallbacksCount={pendingCallbacks.length}
          escalatedCount={escalatedCount}
        />

        {/* Ward Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedWardId("all")}
              className="rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors"
              style={selectedWardId === "all"
                ? { background: "#17130F", color: "white" }
                : { background: "white", border: "1px solid #E8E5E0", color: "#3D3630" }}
            >
              All Wards ({tickets.length})
            </button>
            {DEMO_WARDS.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => setSelectedWardId(w.id)}
                className="rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors"
                style={selectedWardId === w.id
                  ? { background: "#17130F", color: "white" }
                  : { background: "white", border: "1px solid #E8E5E0", color: "#3D3630" }}
              >
                {w.name} ({w.code})
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-1.5 text-xs" style={{ color: "#7A7570" }}>
            <ShieldCheck className="h-4 w-4" style={{ color: "#1F4B43" }} aria-hidden="true" />
            Officers can only set <strong style={{ color: "#17130F" }}>Awaiting Citizen Confirmation</strong> — never direct close.
          </div>
        </div>

        {/* Grid: Priority Queue (8 cols) + Callbacks & Clusters (4 cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-8 space-y-3" aria-label="Priority Queue">
            <h2 className="text-sm font-bold" style={{ fontFamily: "var(--font-heading)", color: "#17130F" }}>
              Priority Queue (Urgency × Cluster Size × SLA Age)
            </h2>
            <OfficerQueue
              tickets={filteredTickets}
              clusters={clusters}
              wardSlaMap={WARD_SLA_MAP}
              dayOffset={dayOffset}
              onAction={handleAction}
              onInspectAudit={handleInspectAudit}
              busyTicketId={busyTicketId}
            />
          </section>

          <aside className="lg:col-span-4 space-y-5">
            {/* Simulated Pending Callbacks */}
            <div className="rounded-[24px] border p-4 space-y-3" style={{ background: "white", borderColor: "#E8E5E0", boxShadow: "0 1px 4px rgba(23,19,15,0.06)" }}>
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold flex items-center gap-1.5" style={{ fontFamily: "var(--font-heading)" }}>
                  <PhoneOutgoing className="h-4 w-4" style={{ color: "#7A4A12" }} aria-hidden="true" />
                  Simulated Callbacks
                </h2>
                <span className="chip chip-cream text-[10px]">
                  Day {dayOffset === 0 ? "3/7" : dayOffset}
                </span>
              </div>
              {pendingCallbacks.length === 0 ? (
                <p className="text-xs" style={{ color: "#7A7570" }}>
                  No pending callbacks at Day +{dayOffset}. Slide to Day 3 or Day 7, or mark a ticket fixed.
                </p>
              ) : (
                <div className="space-y-2">
                  {pendingCallbacks.map((cb) => {
                    const t = tickets.find((x) => x.id === cb.ticketId);
                    if (!t) return null;
                    return (
                      <div
                        key={cb.ticketId}
                        className="rounded-[16px] border p-3 space-y-2"
                        style={{ borderColor: "#FDE68A", background: "#FEFCE8" }}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono font-bold" style={{ color: "#17130F" }}>#{cb.ticketCode}</span>
                          <span className="font-semibold" style={{ color: "#92400E" }}>
                            Day {cb.callbackDay} Callback
                          </span>
                        </div>
                        <p className="text-xs line-clamp-2" style={{ color: "#3D3630" }}>{cb.summaryEn}</p>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleAction(t, "confirm_closed")}
                            className="flex-1 rounded-[12px] px-2 py-1 text-[11px] font-semibold text-white cursor-pointer transition-colors hover:opacity-90"
                            style={{ background: "#1F4B43" }}
                          >
                            Citizen: Yes Fixed
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAction(t, "reopen")}
                            className="flex-1 rounded-[12px] px-2 py-1 text-[11px] font-semibold text-white cursor-pointer transition-colors hover:opacity-90"
                            style={{ background: "#DC2626" }}
                          >
                            Citizen: Not Fixed
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Live Honesty Gap */}
            <div className="rounded-[24px] border p-4 space-y-3" style={{ background: "white", borderColor: "#E8E5E0", boxShadow: "0 1px 4px rgba(23,19,15,0.06)" }}>
              <h2 className="text-sm font-bold" style={{ fontFamily: "var(--font-heading)" }}>Honesty Gap at Day +{dayOffset}</h2>
              <div className="space-y-2.5">
                {wardStats.map((w) => (
                  <div key={w.wardId} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold">{w.wardName}</span>
                      <span className="font-mono text-[11px]">
                        Gap{" "}
                        <strong style={{ color: w.honestyGap > 20 ? "#991B1B" : "#17130F" }}>
                          {w.honestyGap}%
                        </strong>
                      </span>
                    </div>
                    <div className="h-2 rounded-full overflow-hidden flex" style={{ background: "#F1F1EA" }}>
                      <div className="h-full transition-all" style={{ width: `${w.citizenConfirmedPct}%`, background: "#1F4B43" }} />
                      <div className="h-full transition-all" style={{ width: `${w.honestyGap}%`, background: "#FCD34D" }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Active Clusters */}
            <div className="rounded-[24px] border p-4 space-y-3" style={{ background: "white", borderColor: "#E8E5E0", boxShadow: "0 1px 4px rgba(23,19,15,0.06)" }}>
              <h2 className="text-sm font-bold" style={{ fontFamily: "var(--font-heading)" }}>Active Clusters</h2>
              <div className="space-y-2">
                {clusters.map((c) => (
                  <ClusterCard key={c.id} cluster={c} />
                ))}
              </div>
            </div>
          </aside>
        </div>
      </main>

      {/* Immutable Audit Trail Drawer */}
      <AuditTrailDrawer
        ticket={auditTicket}
        events={auditEvents}
        onClose={() => setAuditTicket(null)}
      />
    </div>
  );
}
