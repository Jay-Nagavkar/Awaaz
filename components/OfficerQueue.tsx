"use client";

import React from "react";
import Link from "next/link";
import {
  Clock,
  CheckCircle2,
  AlertTriangle,
  UserCheck,
  MessageSquare,
  FileSearch,
  PhoneCall,
  ArrowUpRight,
} from "lucide-react";
import type { Ticket, Cluster, SimulatedDayOffset, TicketSLAStatus } from "@/src/types/awaaz";
import { computeTicketSLA, formatSLALabel } from "@/src/lib/clock";

interface OfficerQueueProps {
  tickets: Ticket[];
  clusters: Cluster[];
  wardSlaMap: Record<string, number>;
  dayOffset: SimulatedDayOffset;
  onAction: (
    ticket: Ticket,
    action: "assign" | "request_info" | "mark_fixed" | "confirm_closed" | "reopen"
  ) => void;
  onInspectAudit: (ticket: Ticket) => void;
  busyTicketId?: string | null;
}

const URGENCY_WEIGHT: Record<string, number> = {
  emergency: 3,
  high: 2,
  normal: 1,
};

const ESCALATION_LABELS = [
  "L0: Ward Officer",
  "L1: Asst. Commissioner",
  "L2: Dy. Commissioner",
];

export function OfficerQueue({
  tickets,
  clusters,
  wardSlaMap,
  dayOffset,
  onAction,
  onInspectAudit,
  busyTicketId,
}: OfficerQueueProps) {
  const clusterMap = new Map(clusters.map((c) => [c.id, c]));

  // Enrich with SLA + cluster household count, then sort by priority
  const enriched = tickets
    .filter((t) => t.status !== "deleted_by_citizen")
    .map((t) => {
      const sla: TicketSLAStatus = computeTicketSLA(
        t,
        wardSlaMap[t.wardId] ?? 7,
        dayOffset
      );
      const cluster = t.clusterId ? clusterMap.get(t.clusterId) : undefined;
      const householdScore = cluster?.householdCount ?? t.peopleAffected ?? 1;
      const priorityScore =
        (URGENCY_WEIGHT[t.urgency] ?? 1) * 1000 +
        (sla.isOverdue ? 500 : 0) +
        householdScore +
        sla.daysElapsed * 5;
      return { ticket: t, sla, cluster, priorityScore };
    })
    .sort((a, b) => b.priorityScore - a.priorityScore);

  return (
    <div className="space-y-3">
      {enriched.map(({ ticket, sla, cluster }) => {
        const isBusy = busyTicketId === ticket.id;
        return (
          <div
            key={ticket.id}
            className={`rounded-xl border bg-white p-4 space-y-3 shadow-xs ${
              ticket.urgency === "emergency" || sla.shouldAutoEscalate
                ? "border-rose-300"
                : "border-slate-200"
            }`}
          >
            {/* Top row: Code + Urgency + Escalation + SLA Clock */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/ticket/${ticket.ticketCode}`}
                  className="inline-flex items-center gap-1 font-mono text-sm font-bold text-slate-900 hover:underline"
                >
                  #{ticket.ticketCode}
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                    ticket.urgency === "emergency"
                      ? "bg-red-100 text-red-900"
                      : ticket.urgency === "high"
                      ? "bg-amber-100 text-amber-900"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {ticket.urgency}
                </span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                  {ESCALATION_LABELS[sla.escalationLevel] ?? "L0"}
                </span>
                {cluster && (
                  <span className="rounded-full bg-sky-50 border border-sky-200 px-2 py-0.5 text-[10px] font-semibold text-sky-900">
                    Cluster: {cluster.householdCount} households
                  </span>
                )}
              </div>

              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  sla.isOverdue
                    ? "bg-rose-100 text-rose-900"
                    : "bg-slate-100 text-slate-700"
                }`}
              >
                <Clock className="h-3 w-3" aria-hidden="true" />
                {sla.daysElapsed}d elapsed · {formatSLALabel(sla)}
              </span>
            </div>

            {/* Body */}
            <div>
              <p className="text-sm font-semibold text-slate-900">
                {ticket.summaryEn}
              </p>
              {ticket.summaryNative !== ticket.summaryEn && (
                <p className="text-xs text-slate-600 mt-0.5">{ticket.summaryNative}</p>
              )}
              <p className="text-xs text-slate-500 mt-1 capitalize">
                {ticket.issueCategory} • {ticket.landmarkMatched ?? ticket.landmarkRaw}
                {ticket.phoneMasked ? ` • ${ticket.phoneMasked}` : ""}
              </p>
            </div>

            {/* Status & Action Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-700 capitalize">
                  Status: {ticket.status.replace(/_/g, " ")}
                </span>
                {sla.pendingCallback && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                    <PhoneCall className="h-3 w-3" aria-hidden="true" />
                    Simulated Callback: {sla.pendingCallback.label}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {ticket.status === "open" && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onAction(ticket, "assign")}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                  >
                    <UserCheck className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
                    Assign
                  </button>
                )}

                {(ticket.status === "open" || ticket.status === "assigned") && (
                  <>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onAction(ticket, "request_info")}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                    >
                      <MessageSquare className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                      Request Info
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onAction(ticket, "mark_fixed")}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                      title="Moves to Awaiting Citizen Confirmation (never directly closed)"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                      Mark Fixed
                    </button>
                  </>
                )}

                {ticket.status === "awaiting_citizen_confirmation" && (
                  <>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onAction(ticket, "confirm_closed")}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                    >
                      <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                      Sim Callback: Fixed (Yes)
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onAction(ticket, "reopen")}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                    >
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      Sim Callback: Not Fixed (No)
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => onInspectAudit(ticket)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <FileSearch className="h-3.5 w-3.5" aria-hidden="true" />
                  Audit Trail
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
