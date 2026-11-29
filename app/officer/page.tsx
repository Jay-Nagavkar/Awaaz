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
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Split Demo
            </Link>
            <div className="flex items-center gap-2">
              <ClipboardList className="h-5 w-5 text-slate-800" aria-hidden="true" />
              <h1 className="text-base font-bold">Officer & Ward Console</h1>
            </div>
            <DemoModeBadge
              dayOffset={dayOffset}
              isOfflineFallback={isOfflineFallback}
            />
          </div>

          <Link
            href="/scoreboard"
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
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
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                selectedWardId === "all"
                  ? "bg-slate-900 text-white"
                  : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
              }`}
            >
              All Wards ({tickets.length})
            </button>
            {DEMO_WARDS.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => setSelectedWardId(w.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  selectedWardId === w.id
                    ? "bg-slate-900 text-white"
                    : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {w.name} ({w.code})
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-1.5 text-xs text-slate-600">
            <ShieldCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            Officers can only set <strong>Awaiting Citizen Confirmation</strong> — never direct close.
          </div>
        </div>

        {/* Grid: Priority Queue (8 cols) + Callbacks & Clusters (4 cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-8 space-y-3" aria-label="Priority Queue">
            <h2 className="text-sm font-bold text-slate-800">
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
            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold flex items-center gap-1.5">
                  <PhoneOutgoing className="h-4 w-4 text-amber-600" aria-hidden="true" />
                  Simulated Callbacks
                </h2>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                  Day {dayOffset === 0 ? "3/7" : dayOffset}
                </span>
              </div>
              {pendingCallbacks.length === 0 ? (
                <p className="text-xs text-slate-500">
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
                        className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono font-bold">#{cb.ticketCode}</span>
                          <span className="font-semibold text-amber-900">
                            Day {cb.callbackDay} Callback
                          </span>
                        </div>
                        <p className="text-xs text-slate-700 line-clamp-2">{cb.summaryEn}</p>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleAction(t, "confirm_closed")}
                            className="flex-1 rounded-lg bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                          >
                            Citizen: Yes Fixed
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAction(t, "reopen")}
                            className="flex-1 rounded-lg bg-rose-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-rose-700 cursor-pointer"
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
            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-xs">
              <h2 className="text-sm font-bold">Honesty Gap at Day +{dayOffset}</h2>
              <div className="space-y-2.5">
                {wardStats.map((w) => (
                  <div key={w.wardId} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold">{w.wardName}</span>
                      <span className="font-mono text-[11px]">
                        Gap{" "}
                        <strong className={w.honestyGap > 20 ? "text-rose-600" : "text-slate-800"}>
                          {w.honestyGap}%
                        </strong>
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden flex">
                      <div
                        className="bg-emerald-500 h-full transition-all"
                        style={{ width: `${w.citizenConfirmedPct}%` }}
                      />
                      <div
                        className="bg-amber-400 h-full transition-all"
                        style={{ width: `${w.honestyGap}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Active Clusters */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-xs">
              <h2 className="text-sm font-bold">Active Clusters</h2>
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
