"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BarChart3,
  ClipboardList,
  Download,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  FolderOpen,
} from "lucide-react";
import type { Ticket, SimulatedDayOffset } from "@/src/types/awaaz";
import { DEMO_WARDS, DEMO_TICKETS, WARD_SLA_MAP } from "@/src/lib/demoSeed";
import {
  computeWardHonestyStats,
  computeAllSLAs,
  getPendingCallbacks,
} from "@/src/lib/clock";
import { DemoModeBadge } from "@/components/DemoModeBadge";
import { TimeTravelSlider } from "@/components/TimeTravelSlider";
import { HonestyGapChart } from "@/components/HonestyGapChart";

export default function ScoreboardPage() {
  const [tickets, setTickets] = useState<Ticket[]>(DEMO_TICKETS);
  const [dayOffset, setDayOffset] = useState<SimulatedDayOffset>(0);
  const [isOfflineFallback, setIsOfflineFallback] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/tickets?limit=100")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("API unavailable"))))
      .then((data) => {
        if (active && Array.isArray(data.tickets) && data.tickets.length > 0) {
          setTickets(data.tickets);
          setIsOfflineFallback(false);
        }
      })
      .catch(() => {
        if (active) setIsOfflineFallback(true);
      });
    return () => {
      active = false;
    };
  }, []);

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

  const slas = useMemo(
    () => computeAllSLAs(tickets, WARD_SLA_MAP, dayOffset),
    [tickets, dayOffset]
  );
  const pendingCallbacks = useMemo(
    () => getPendingCallbacks(tickets, WARD_SLA_MAP, dayOffset),
    [tickets, dayOffset]
  );

  const totals = useMemo(() => {
    const total = wardStats.reduce((s, w) => s + w.totalTickets, 0);
    const open = wardStats.reduce((s, w) => s + w.openTickets, 0);
    const escalated = wardStats.reduce((s, w) => s + w.escalatedCount, 0);
    const confirmed = wardStats.reduce((s, w) => s + w.citizenConfirmedFixed, 0);
    const claimed = wardStats.reduce((s, w) => s + w.officerClaimedFixed, 0);
    const avgGap =
      wardStats.length > 0
        ? Math.round(
            wardStats.reduce((s, w) => s + w.honestyGap, 0) / wardStats.length
          )
        : 0;
    return { total, open, escalated, confirmed, claimed, avgGap };
  }, [wardStats]);

  const handleDownloadCSV = async (format: "summary" | "tickets") => {
    try {
      const res = await fetch(`/api/export/csv?format=${format}`);
      if (res.ok) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `awaaz-${format}-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
        return;
      }
    } catch {
      // Fall back to client-side anonymized CSV generation if DB isn't connected
    }

    const headers =
      format === "summary"
        ? [
            "ward_name",
            "ward_code",
            "officer_name",
            "total_tickets",
            "open_tickets",
            "officer_claimed_pct",
            "citizen_confirmed_pct",
            "honesty_gap_pct",
            "escalated_count",
          ]
        : [
            "ticket_code",
            "ward_id",
            "issue_category",
            "landmark",
            "urgency",
            "status",
            "escalation_level",
            "created_at",
          ];

    const rows =
      format === "summary"
        ? wardStats.map((w) =>
            [
              w.wardName,
              w.wardCode,
              w.officerName,
              w.totalTickets,
              w.openTickets,
              `${w.officerClaimedPct}%`,
              `${w.citizenConfirmedPct}%`,
              `${w.honestyGap}%`,
              w.escalatedCount,
            ].join(",")
          )
        : tickets
            .filter((t) => t.status !== "deleted_by_citizen")
            .map((t) =>
              [
                t.ticketCode,
                t.wardId,
                t.issueCategory,
                `"${(t.landmarkMatched ?? t.landmarkRaw).replace(/"/g, '""')}"`,
                t.urgency,
                t.status,
                t.escalationLevel,
                t.createdAt,
              ].join(",")
            );

    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `awaaz-${format}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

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
              <BarChart3 className="h-5 w-5" style={{ color: "#1E40C8" }} aria-hidden="true" />
              <h1 className="text-base font-bold" style={{ fontFamily: "var(--font-heading)" }}>Public Transparency Scoreboard</h1>
            </div>
            <DemoModeBadge
              dayOffset={dayOffset}
              isOfflineFallback={isOfflineFallback}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleDownloadCSV("summary")}
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors hover:opacity-80"
              style={{ borderColor: "#E8E5E0", background: "white", color: "#3D3630" }}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Ward CSV
            </button>
            <button
              type="button"
              onClick={() => handleDownloadCSV("tickets")}
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors hover:opacity-80"
              style={{ borderColor: "#E8E5E0", background: "white", color: "#3D3630" }}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Tickets CSV
            </button>
            <Link
              href="/officer"
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:opacity-90"
              style={{ background: "#1E40C8" }}
            >
              <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
              Officer Console
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 space-y-6">
        {/* Time-Travel Slider */}
        <TimeTravelSlider
          offset={dayOffset}
          onChange={setDayOffset}
          pendingCallbacksCount={pendingCallbacks.length}
          escalatedCount={slas.filter((s) => s.escalationLevel > 0 || s.shouldAutoEscalate).length}
        />

        {/* Privacy Banner */}
        <div className="rounded-[18px] border px-4 py-3 flex items-center gap-2.5 text-xs" style={{ borderColor: "#CFE8D8", background: "#F1F9F4", color: "#1F4B43" }}>
          <ShieldCheck className="h-4 w-4 shrink-0" style={{ color: "#1F4B43" }} aria-hidden="true" />
          <span>
            <strong>Anonymous by Default:</strong> Zero citizen names, raw audio, or unmasked phone numbers appear on this public scoreboard or in CSV exports.
          </span>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-[24px] border bg-white p-5" style={{ borderColor: "#E8E5E0", boxShadow: "0 1px 4px rgba(23,19,15,0.06)" }}>
            <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: "#7A7570" }}>
              <FolderOpen className="h-4 w-4" aria-hidden="true" />
              Open / Active
            </div>
            <p className="text-2xl font-extrabold mt-1" style={{ fontFamily: "var(--font-heading)" }}>{totals.open}</p>
            <p className="text-[11px]" style={{ color: "#7A7570" }}>of {totals.total} total tickets</p>
          </div>

          <div className="rounded-[24px] border bg-white p-5" style={{ borderColor: "#E8E5E0", boxShadow: "0 1px 4px rgba(23,19,15,0.06)" }}>
            <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: "#7A7570" }}>
              <AlertTriangle className="h-4 w-4 text-rose-600" aria-hidden="true" />
              Escalated
            </div>
            <p className="text-2xl font-extrabold text-rose-600 mt-1" style={{ fontFamily: "var(--font-heading)" }}>
              {totals.escalated}
            </p>
            <p className="text-[11px]" style={{ color: "#7A7570" }}>Auto-escalated or citizen reopened</p>
          </div>

          <div className="rounded-[24px] border bg-white p-5" style={{ borderColor: "#E8E5E0", boxShadow: "0 1px 4px rgba(23,19,15,0.06)" }}>
            <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: "#7A7570" }}>
              <CheckCircle2 className="h-4 w-4" style={{ color: "#1F4B43" }} aria-hidden="true" />
              Citizen Confirmed
            </div>
            <p className="text-2xl font-extrabold mt-1" style={{ color: "#1F4B43", fontFamily: "var(--font-heading)" }}>
              {totals.confirmed}
            </p>
            <p className="text-[11px]" style={{ color: "#7A7570" }}>
              vs {totals.claimed} officer-claimed fixed
            </p>
          </div>

          <div className="rounded-[24px] border p-5" style={{ borderColor: "#E6DDFB", background: "#F7F4FF", boxShadow: "0 1px 4px rgba(23,19,15,0.06)" }}>
            <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: "#4B3B8C" }}>
              <BarChart3 className="h-4 w-4" style={{ color: "#4B3B8C" }} aria-hidden="true" />
              Avg Honesty Gap
            </div>
            <p className="text-2xl font-extrabold mt-1" style={{ color: "#7A4A12", fontFamily: "var(--font-heading)" }}>
              {totals.avgGap}%
            </p>
            <p className="text-[11px]" style={{ color: "#4B3B8C" }}>Lower is more honest</p>
          </div>
        </div>

        {/* Recharts Closure Honesty Gap Visualization */}
        <section className="rounded-[24px] border bg-white p-5 space-y-3" style={{ borderColor: "#E8E5E0", boxShadow: "0 1px 4px rgba(23,19,15,0.06)" }}>
          <div>
            <h2 className="text-sm font-bold" style={{ fontFamily: "var(--font-heading)" }}>
              Closure Honesty Gap by Ward
            </h2>
            <p className="text-xs" style={{ color: "#7A7570" }}>
              Compares % of complaints officers marked fixed vs. % citizens confirmed fixed by voice.
            </p>
          </div>
          <HonestyGapChart stats={wardStats} />
        </section>

        {/* Ward Comparison Table */}
        <section className="rounded-[24px] border bg-white overflow-hidden" style={{ borderColor: "#E8E5E0", boxShadow: "0 1px 4px rgba(23,19,15,0.06)" }}>
          <div className="p-5 border-b" style={{ borderColor: "#E8E5E0" }}>
            <h2 className="text-sm font-bold" style={{ fontFamily: "var(--font-heading)" }}>
              Side-by-Side Ward Comparison
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="px-4 py-3">Ward</th>
                  <th className="px-4 py-3">Ward Officer</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Open</th>
                  <th className="px-4 py-3 text-right">Escalated</th>
                  <th className="px-4 py-3 text-right">Officer Claimed</th>
                  <th className="px-4 py-3 text-right">Citizen Confirmed</th>
                  <th className="px-4 py-3 text-right">Honesty Gap</th>
                  <th className="px-4 py-3 text-right">Avg Days</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {wardStats.map((w) => (
                  <tr key={w.wardId} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-bold text-slate-900">
                      {w.wardName}{" "}
                      <span className="font-mono text-[11px] font-normal text-slate-500">
                        ({w.wardCode})
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{w.officerName}</td>
                    <td className="px-4 py-3 text-right font-mono">{w.totalTickets}</td>
                    <td className="px-4 py-3 text-right font-mono">{w.openTickets}</td>
                    <td className="px-4 py-3 text-right font-mono text-rose-600 font-semibold">
                      {w.escalatedCount}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-amber-700">
                      {w.officerClaimedPct}%
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-emerald-700 font-semibold">
                      {w.citizenConfirmedPct}%
                    </td>
                    <td className="px-4 py-3 text-right font-mono">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                          w.honestyGap > 20
                            ? "bg-rose-100 text-rose-900"
                            : "bg-emerald-100 text-emerald-900"
                        }`}
                      >
                        {w.honestyGap}%
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-600">
                      {w.avgResolutionDays !== undefined ? `${w.avgResolutionDays}d` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
