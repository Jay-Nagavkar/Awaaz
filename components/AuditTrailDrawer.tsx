"use client";

import React from "react";
import { X, Shield, User, Cpu, Clock } from "lucide-react";
import type { Ticket, TicketEvent } from "@/src/types/awaaz";

interface AuditTrailDrawerProps {
  ticket: Ticket | null;
  events: TicketEvent[];
  onClose: () => void;
}

const ACTOR_BADGE: Record<string, { label: string; cls: string; icon: React.ComponentType<{ className?: string }> }> = {
  citizen: { label: "Citizen", cls: "bg-emerald-100 text-emerald-900", icon: User },
  officer: { label: "Officer", cls: "bg-sky-100 text-sky-900", icon: Shield },
  system: { label: "System", cls: "bg-amber-100 text-amber-900", icon: Cpu },
};

export function AuditTrailDrawer({
  ticket,
  events,
  onClose,
}: AuditTrailDrawerProps) {
  if (!ticket) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Audit trail for ticket ${ticket.ticketCode}`}
    >
      <div className="w-full max-w-md bg-white h-full shadow-2xl flex flex-col border-l border-slate-200">
        {/* Header */}
        <div className="p-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm font-bold text-slate-900">
                #{ticket.ticketCode}
              </span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-700">
                Append-Only Audit
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {ticket.landmarkMatched ?? ticket.landmarkRaw}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
            aria-label="Close audit drawer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Summary */}
        <div className="p-4 bg-slate-50 border-b border-slate-200 space-y-1">
          <p className="text-xs font-semibold text-slate-800">{ticket.summaryEn}</p>
          {ticket.summaryNative && ticket.summaryNative !== ticket.summaryEn && (
            <p className="text-xs text-slate-600">{ticket.summaryNative}</p>
          )}
        </div>

        {/* Timeline */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {events.length === 0 ? (
            <p className="text-xs text-slate-500 italic">No audit events recorded yet.</p>
          ) : (
            events.map((evt) => {
              const actor = ACTOR_BADGE[evt.actorRole] ?? ACTOR_BADGE.system;
              const Icon = actor.icon;
              return (
                <div
                  key={evt.id}
                  className="relative pl-6 pb-4 border-l-2 border-slate-200 last:border-l-transparent"
                >
                  <span className="absolute -left-[9px] top-0.5 h-4 w-4 rounded-full bg-white border-2 border-slate-400" />
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${actor.cls}`}
                    >
                      <Icon className="h-3 w-3" aria-hidden="true" />
                      {actor.label}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] text-slate-500">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {new Date(evt.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-slate-900 mt-1 capitalize">
                    {evt.action.replace(/_/g, " ")}
                  </p>
                  {(evt.previousStatus || evt.newStatus) && (
                    <p className="text-[11px] font-mono text-slate-600 mt-0.5">
                      {evt.previousStatus ?? "—"} → {evt.newStatus ?? "—"}
                    </p>
                  )}
                  {evt.metadataJson && Object.keys(evt.metadataJson).length > 0 && (
                    <pre className="mt-1.5 rounded-lg bg-slate-100 p-2 text-[10px] text-slate-700 overflow-x-auto">
                      {JSON.stringify(evt.metadataJson, null, 2)}
                    </pre>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
