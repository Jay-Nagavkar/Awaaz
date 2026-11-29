"use client";

import React, { useState, useEffect, use } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Volume2,
  ShieldCheck,
  Clock,
  Trash2,
  MapPin,
} from "lucide-react";
import type { Ticket, TicketEvent } from "@/src/types/awaaz";
import { DEMO_TICKETS, DEMO_WARDS, buildFallbackEvents } from "@/src/lib/demoSeed";
import { STATIC_PROMPTS } from "@/src/lib/stateMachine";
import { DemoModeBadge } from "@/components/DemoModeBadge";

export default function TicketStatusPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [events, setEvents] = useState<TicketEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/tickets?limit=100")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("API unavailable"))))
      .then((data) => {
        if (!active) return;
        const found = (data.tickets as Ticket[] | undefined)?.find(
          (t) => t.ticketCode === code
        );
        if (found) {
          setTicket(found);
          setEvents(found.events?.length ? found.events : buildFallbackEvents(found));
        } else {
          const fallback = DEMO_TICKETS.find((t) => t.ticketCode === code) ?? null;
          setTicket(fallback);
          if (fallback) setEvents(buildFallbackEvents(fallback));
        }
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        const fallback = DEMO_TICKETS.find((t) => t.ticketCode === code) ?? null;
        setTicket(fallback);
        if (fallback) setEvents(buildFallbackEvents(fallback));
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [code]);

  const speakCallbackPrompt = async () => {
    if (!ticket) return;
    setIsSpeaking(true);
    const template =
      STATIC_PROMPTS.callback_day3[ticket.language] ??
      STATIC_PROMPTS.callback_day3["en-IN"];
    const text = template.replace("{code}", ticket.ticketCode);

    try {
      const res = await fetch("/api/voice/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, language: ticket.language, speed: 0.9 }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.provider === "sarvam" && data.audioBase64) {
          const audio = new Audio(`data:${data.mimeType};base64,${data.audioBase64}`);
          audio.onended = () => setIsSpeaking(false);
          audio.onerror = () => setIsSpeaking(false);
          await audio.play();
          return;
        }
      }
    } catch {
      // Fallback to SpeechSynthesis
    }

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = ticket.language;
      u.rate = 0.9;
      u.onend = () => setIsSpeaking(false);
      u.onerror = () => setIsSpeaking(false);
      window.speechSynthesis.speak(u);
    } else {
      setIsSpeaking(false);
    }
  };

  const handleCitizenAction = async (action: "confirm_closed" | "reopen" | "delete") => {
    if (!ticket) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/tickets/${ticket.id}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          actorRole: "citizen",
          callbackDay: 3,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setTicket(data.ticket);
        setEvents((prev) => [...prev, data.event]);
        setBusy(false);
        return;
      }
    } catch {
      // Local fallback
    }

    const now = new Date().toISOString();
    const nextStatus =
      action === "confirm_closed"
        ? "confirmed_closed"
        : action === "reopen"
        ? "reopened_escalated"
        : "deleted_by_citizen";

    setTicket({
      ...ticket,
      status: nextStatus,
      escalationLevel:
        action === "reopen"
          ? (Math.min(2, ticket.escalationLevel + 1) as 0 | 1 | 2)
          : ticket.escalationLevel,
      citizenConfirmedAt: action === "confirm_closed" ? now : ticket.citizenConfirmedAt,
      updatedAt: now,
    });
    setEvents((prev) => [
      ...prev,
      {
        id: `evt-local-${Date.now()}`,
        ticketId: ticket.id,
        actorRole: "citizen",
        action,
        previousStatus: ticket.status,
        newStatus: nextStatus,
        createdAt: now,
      },
    ]);
    setBusy(false);
  };

  const ward = ticket ? DEMO_WARDS.find((w) => w.id === ticket.wardId) : undefined;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-3xl px-4 py-3 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Awaaz
          </Link>
          <DemoModeBadge />
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-8 space-y-6">
        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Loading ticket #{code}...
          </div>
        ) : !ticket ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-3">
            <h1 className="text-lg font-bold">Ticket #{code} not found</h1>
            <p className="text-xs text-slate-500">
              Try one of the seeded demo codes like 482910, 751203, or 573918.
            </p>
            <Link
              href="/"
              className="inline-block rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
            >
              File a New Complaint
            </Link>
          </div>
        ) : (
          <>
            {/* Ticket Summary Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Civic Grievance Receipt
                  </span>
                  <h1 className="text-2xl font-mono font-extrabold tracking-widest text-slate-900">
                    #{ticket.ticketCode}
                  </h1>
                </div>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold uppercase text-slate-800">
                  {ticket.status.replace(/_/g, " ")}
                </span>
              </div>

              <div className="space-y-1">
                <p className="text-base font-semibold text-slate-900">
                  {ticket.summaryEn}
                </p>
                {ticket.summaryNative !== ticket.summaryEn && (
                  <p className="text-sm text-slate-700">{ticket.summaryNative}</p>
                )}
              </div>

              <div className="flex flex-wrap gap-3 text-xs text-slate-600 pt-2 border-t border-slate-100">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  {ticket.landmarkMatched ?? ticket.landmarkRaw}
                </span>
                {ward && (
                  <span>
                    Ward: <strong>{ward.name} ({ward.code})</strong> • Officer: {ward.officerName}
                  </span>
                )}
                {ticket.phoneMasked && <span>Phone: {ticket.phoneMasked}</span>}
              </div>

              {(ticket.status === "open" || ticket.status === "assigned") && (
                <div className="pt-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleCitizenAction("delete")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Delete My Complaint
                  </button>
                </div>
              )}
            </div>

            {/* Citizen Closure Audit Callback Box */}
            {ticket.status === "awaiting_citizen_confirmation" && (
              <div className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-900">
                      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                      Simulated Day 3/7 Closure Audit
                    </span>
                    <h2 className="text-base font-bold text-amber-950 mt-1">
                      The officer marked this complaint as fixed. Is it actually resolved?
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={speakCallbackPrompt}
                    disabled={isSpeaking}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100 cursor-pointer shrink-0"
                  >
                    <Volume2 className="h-4 w-4" aria-hidden="true" />
                    {isSpeaking ? "Speaking..." : "Hear Voice Call"}
                  </button>
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleCitizenAction("confirm_closed")}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    Yes, It Is Fixed
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleCitizenAction("reopen")}
                    className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 cursor-pointer"
                  >
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    No, Still Not Fixed (Escalate)
                  </button>
                </div>
              </div>
            )}

            {/* Immutable Audit Trail */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4 shadow-xs">
              <h2 className="text-sm font-bold text-slate-900">
                Immutable Audit Trail (ticket_events)
              </h2>
              <div className="space-y-4">
                {events.map((evt) => (
                  <div
                    key={evt.id}
                    className="relative pl-6 pb-3 border-l-2 border-slate-200 last:border-l-transparent"
                  >
                    <span className="absolute -left-[7px] top-1 h-3 w-3 rounded-full bg-slate-800" />
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold capitalize text-slate-900">
                        {evt.actorRole}: {evt.action.replace(/_/g, " ")}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {new Date(evt.createdAt).toLocaleString()}
                      </span>
                    </div>
                    {(evt.previousStatus || evt.newStatus) && (
                      <p className="text-xs font-mono text-slate-600 mt-0.5">
                        {evt.previousStatus ?? "—"} → {evt.newStatus ?? "—"}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
