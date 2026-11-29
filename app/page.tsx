"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  PhoneCall,
  RefreshCw,
  CheckCircle2,
  XCircle,
  ExternalLink,
  Layers,
  ShieldCheck,
  Eye,
  Type,
  LayoutGrid,
  BarChart3,
  ClipboardList,
  Sparkles,
  FileSearch,
} from "lucide-react";
import type {
  Language,
  Ticket,
  Cluster,
  TicketEvent,
  SimulatedDayOffset,
} from "@/src/types/awaaz";
import { STORY_PRESETS } from "@/src/lib/stateMachine";
import {
  computeWardHonestyStats,
  computeAllSLAs,
  getPendingCallbacks,
} from "@/src/lib/clock";
import {
  DEMO_WARDS,
  DEMO_CLUSTERS,
  DEMO_TICKETS,
  WARD_SLA_MAP,
  buildFallbackEvents,
} from "@/src/lib/demoSeed";
import { DemoModeBadge } from "@/components/DemoModeBadge";
import { VoiceOrb } from "@/components/VoiceOrb";
import { Waveform } from "@/components/Waveform";
import { EditableTranscript } from "@/components/EditableTranscript";
import { TapAPicture } from "@/components/TapAPicture";
import { TimeTravelSlider } from "@/components/TimeTravelSlider";
import { ClusterCard } from "@/components/ClusterCard";
import { AuditTrailDrawer } from "@/components/AuditTrailDrawer";
import { useVoiceSession } from "@/hooks/useVoiceSession";

// ============================================================
// STATUS BADGE HELPER
// ============================================================

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  open: { label: "Open", cls: "bg-slate-100 text-slate-800 border-slate-200" },
  assigned: { label: "Assigned", cls: "bg-sky-50 text-sky-800 border-sky-200" },
  awaiting_citizen_confirmation: {
    label: "Awaiting Citizen Voice Check",
    cls: "bg-amber-50 text-amber-900 border-amber-300 font-semibold",
  },
  confirmed_closed: {
    label: "Confirmed Closed",
    cls: "bg-emerald-50 text-emerald-900 border-emerald-300",
  },
  reopened_escalated: {
    label: "Reopened & Escalated",
    cls: "bg-red-50 text-red-900 border-red-300 font-semibold",
  },
  deleted_by_citizen: {
    label: "Deleted by Citizen",
    cls: "bg-zinc-100 text-zinc-500 border-zinc-200",
  },
};

const LANG_OPTIONS: { code: Language; label: string }[] = [
  { code: "en-IN", label: "English" },
  { code: "hi-IN", label: "हिन्दी" },
  { code: "mr-IN", label: "मराठी" },
];

// ============================================================
// PAGE COMPONENT
// ============================================================

export default function HomePage() {
  const [tickets, setTickets] = useState<Ticket[]>(DEMO_TICKETS);
  const [clusters, setClusters] = useState<Cluster[]>(DEMO_CLUSTERS);
  const [highlightedClusterId, setHighlightedClusterId] = useState<string | undefined>();
  const [dayOffset, setDayOffset] = useState<SimulatedDayOffset>(0);
  const [isOfflineFallback, setIsOfflineFallback] = useState(false);
  const [highContrast, setHighContrast] = useState(false);
  const [largeText, setLargeText] = useState(false);
  const [auditTicket, setAuditTicket] = useState<Ticket | null>(null);
  const [auditEvents, setAuditEvents] = useState<TicketEvent[]>([]);

  // Load live tickets from API (gracefully falls back to local seed)
  useEffect(() => {
    let active = true;
    fetch("/api/tickets?limit=25")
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

  const voice = useVoiceSession({
    initialLanguage: "en-IN",
    clusters,
    onTicketFiled: (newTicket) => {
      setTickets((prev) => [newTicket, ...prev]);
      if (newTicket.clusterId) {
        setHighlightedClusterId(newTicket.clusterId);
        setClusters((prev) =>
          prev.map((c) =>
            c.id === newTicket.clusterId
              ? {
                  ...c,
                  ticketCount: c.ticketCount + 1,
                  householdCount: c.householdCount + (newTicket.peopleAffected ?? 1),
                }
              : c
          )
        );
      }
    },
    onTicketDeleted: (ticketId) => {
      setTickets((prev) =>
        prev.map((t) =>
          t.id === ticketId ? { ...t, status: "deleted_by_citizen" } : t
        )
      );
    },
  });

  const handleQuickMarkFixed = async (ticket: Ticket) => {
    try {
      const res = await fetch(`/api/tickets/${ticket.id}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "mark_fixed", actorRole: "officer" }),
      });
      if (res.ok) {
        const data = await res.json();
        setTickets((prev) => prev.map((t) => (t.id === ticket.id ? data.ticket : t)));
        return;
      }
    } catch {
      // Local fallback
    }
    const now = new Date().toISOString();
    setTickets((prev) =>
      prev.map((t) =>
        t.id === ticket.id
          ? {
              ...t,
              status: "awaiting_citizen_confirmation",
              officerMarkedFixedAt: now,
              updatedAt: now,
            }
          : t
      )
    );
  };

  // Compute live Closure Honesty Gap, SLAs & pending callbacks from simulated dayOffset
  const wardStats = useMemo(() => {
    return DEMO_WARDS.map((w) =>
      computeWardHonestyStats(
        w.id,
        w.name,
        w.code,
        w.officerName,
        tickets,
        w.avgSlaDays,
        dayOffset
      )
    );
  }, [tickets, dayOffset]);

  const slas = useMemo(
    () => computeAllSLAs(tickets, WARD_SLA_MAP, dayOffset),
    [tickets, dayOffset]
  );

  const pendingCallbacks = useMemo(
    () => getPendingCallbacks(tickets, WARD_SLA_MAP, dayOffset),
    [tickets, dayOffset]
  );

  const escalatedCount = slas.filter(
    (s) => s.escalationLevel > 0 || s.shouldAutoEscalate
  ).length;

  const activeTickets = tickets.filter((t) => t.status !== "deleted_by_citizen");

  return (
    <div
      className={`min-h-screen flex flex-col transition-colors ${
        highContrast
          ? "bg-black text-white"
          : "bg-slate-50 text-slate-900"
      } ${largeText ? "text-lg" : ""}`}
    >
      {/* ============================================================
          TOP HEADER BAR
          ============================================================ */}
      <header
        className={`sticky top-0 z-30 border-b backdrop-blur-md ${
          highContrast
            ? "bg-black/95 border-yellow-300"
            : "bg-white/90 border-slate-200"
        }`}
      >
        <div className="mx-auto max-w-7xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white font-bold text-lg shadow-xs">
              आ
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight">Awaaz</h1>
                <span className="hidden sm:inline-block text-xs text-slate-500 font-medium">
                  Voice Civic Closure Auditor
                </span>
              </div>
            </div>
            <DemoModeBadge
              dayOffset={dayOffset}
              isOfflineFallback={isOfflineFallback}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Language Switcher */}
            <div
              className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5"
              role="group"
              aria-label="Select voice language"
            >
              {LANG_OPTIONS.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => voice.setLanguage(opt.code)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    voice.language === opt.code
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Accessibility toggles */}
            <button
              type="button"
              onClick={() => setHighContrast((v) => !v)}
              aria-pressed={highContrast}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                highContrast
                  ? "bg-yellow-300 text-black border-yellow-300"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
              title="Toggle High Contrast"
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden md:inline">Contrast</span>
            </button>

            <button
              type="button"
              onClick={() => setLargeText((v) => !v)}
              aria-pressed={largeText}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                largeText
                  ? "bg-slate-900 text-white border-slate-900"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
              title="Toggle Large Text"
            >
              <Type className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden md:inline">Large</span>
            </button>

            {/* Navigation Links */}
            <Link
              href="/officer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
              Officer Console
            </Link>
            <Link
              href="/scoreboard"
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
              Scoreboard
            </Link>
          </div>
        </div>
      </header>

      {/* ============================================================
          TIME-TRAVEL SLIDER BAR
          ============================================================ */}
      <div className="mx-auto w-full max-w-7xl px-4 pt-5">
        <TimeTravelSlider
          offset={dayOffset}
          onChange={setDayOffset}
          pendingCallbacksCount={pendingCallbacks.length}
          escalatedCount={escalatedCount}
        />
      </div>

      {/* ============================================================
          MAIN SPLIT-SCREEN WORKSPACE
          ============================================================ */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* ----------------------------------------------------------
            LEFT PANEL: CITIZEN VOICE EXPERIENCE (7 cols on lg)
            ---------------------------------------------------------- */}
        <section
          aria-label="Citizen Voice Filing"
          className="lg:col-span-7 flex flex-col gap-4"
        >
          {/* Demo Presets & Same-Ticket Language Test Bar */}
          <div
            className={`rounded-xl border p-3.5 space-y-2.5 ${
              highContrast
                ? "bg-black border-yellow-300"
                : "bg-white border-slate-200 shadow-xs"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                <Sparkles className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                One-Click Story Presets
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-slate-500">Same-Ticket Test:</span>
                {(["hi-IN", "mr-IN", "en-IN"] as Language[]).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => voice.runSameTicketLanguageTest(lang)}
                    className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
                    title="Test same Sector 17 Water complaint in this language"
                  >
                    {lang.split("-")[0].toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {(Object.keys(STORY_PRESETS) as Array<keyof typeof STORY_PRESETS>).map(
                (key) => {
                  const preset = STORY_PRESETS[key];
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => voice.runStoryPreset(preset.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                    >
                      <span>{preset.iconEmoji}</span>
                      <span>{preset.labelEn}</span>
                    </button>
                  );
                }
              )}
            </div>
          </div>

          {/* Emergency 112 Guardrail Banner */}
          <AnimatePresence>
            {voice.emergencyDetected && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                role="alert"
                className="rounded-xl border-2 border-red-500 bg-red-50 p-4 flex items-center justify-between gap-3 text-red-950"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-600 text-white">
                    <PhoneCall className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-sm font-bold">
                      Emergency Flagged — Call 112 Immediately
                    </p>
                    <p className="text-xs text-red-800">
                      Detected urgent hazard
                      {voice.emergencyKeywords.length > 0
                        ? `: ${voice.emergencyKeywords.join(", ")}`
                        : ""}
                      . Your ticket is marked Emergency.
                    </p>
                  </div>
                </div>
                <a
                  href="tel:112"
                  className="shrink-0 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-red-700"
                >
                  Call 112
                </a>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Main Voice Orb Card */}
          <div
            className={`rounded-2xl border p-6 flex flex-col items-center gap-5 ${
              highContrast
                ? "bg-black border-yellow-300"
                : "bg-white border-slate-200 shadow-sm"
            }`}
          >
            {/* FSM State Indicator + Reset */}
            <div className="w-full flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-700">
                State: {voice.conversation.id}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => voice.setShowTapAPicture(!voice.showTapAPicture)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                  {voice.showTapAPicture ? "Hide Cards" : "Picture Cards"}
                </button>
                <button
                  type="button"
                  onClick={voice.resetSession}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Reset
                </button>
              </div>
            </div>

            {/* Voice Orb */}
            <VoiceOrb
              state={voice.orbState}
              audioLevel={voice.audioLevel}
              onPress={voice.startOrToggleVoice}
              disabled={voice.isProcessing}
              highContrast={highContrast}
            />

            {/* Live Audio Waveform */}
            <Waveform
              audioLevel={voice.audioLevel}
              isActive={voice.orbState === "listening" || voice.orbState === "speaking"}
              color={voice.orbState === "speaking" ? "#0ea5e9" : "#10b981"}
            />

            {/* Spoken Assistant Prompt Bubble */}
            <div
              className={`w-full rounded-xl border px-4 py-3 text-sm leading-relaxed ${
                highContrast
                  ? "bg-zinc-900 border-yellow-300 text-yellow-100"
                  : "bg-slate-50 border-slate-200 text-slate-800"
              }`}
              aria-live="polite"
            >
              {voice.assistantMessage}
            </div>

            {/* Duplicate Cluster Prompt */}
            {voice.matchedCluster &&
              (voice.conversation.id === "CHECK_DUPLICATE" ||
                voice.conversation.id === "READ_BACK_CONFIRM") && (
                <div className="w-full rounded-xl border border-sky-200 bg-sky-50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <Layers className="h-5 w-5 text-sky-700 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <p className="text-xs font-bold text-sky-950">
                        Nearby Cluster Found: {voice.matchedCluster.landmarkNormalized}
                      </p>
                      <p className="text-xs text-sky-800">
                        {voice.matchedCluster.householdCount} households already reported this. Join their cluster?
                      </p>
                    </div>
                  </div>
                  {voice.conversation.id === "CHECK_DUPLICATE" && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => voice.joinDuplicateCluster(true)}
                        className="rounded-lg bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-800 cursor-pointer"
                      >
                        Yes, Join
                      </button>
                      <button
                        type="button"
                        onClick={() => voice.joinDuplicateCluster(false)}
                        className="rounded-lg border border-sky-300 bg-white px-3 py-1.5 text-xs font-semibold text-sky-900 hover:bg-sky-100 cursor-pointer"
                      >
                        Separate
                      </button>
                    </div>
                  )}
                </div>
              )}

            {/* Read-Back Confirmation Buttons */}
            {voice.conversation.id === "READ_BACK_CONFIRM" && (
              <div className="w-full flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={voice.confirmYes}
                  disabled={voice.isProcessing}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer shadow-xs"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Yes, File Complaint
                </button>
                <button
                  type="button"
                  onClick={voice.confirmNo}
                  disabled={voice.isProcessing}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                >
                  <XCircle className="h-4 w-4 text-rose-600" aria-hidden="true" />
                  No, Fix Detail
                </button>
              </div>
            )}

            {/* Voice Receipt Card */}
            <AnimatePresence>
              {voice.filedTicket && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="w-full rounded-xl border-2 border-emerald-500 bg-emerald-50 p-4 space-y-2 text-emerald-950"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-800">
                      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                      Complaint Filed — Voice Receipt
                    </span>
                    <Link
                      href={`/ticket/${voice.filedTicket.ticketCode}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 underline hover:text-emerald-950"
                    >
                      Track Status
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </Link>
                  </div>
                  <div className="flex items-baseline gap-3">
                    <span className="text-2xl font-mono font-extrabold tracking-widest text-emerald-900">
                      {voice.filedTicket.ticketCode}
                    </span>
                    <span className="text-xs text-emerald-800">
                      (Spoken digit-by-digit • Day 3 callback scheduled)
                    </span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Tap-a-Picture Fallback */}
          {voice.showTapAPicture && (
            <TapAPicture
              language={voice.language}
              selected={voice.conversation.slots.issueCategory}
              onSelect={voice.selectTapAPicture}
              highContrast={highContrast}
            />
          )}

          {/* Editable Transcript & Extracted Slot Chips */}
          <EditableTranscript
            transcript={voice.transcript}
            onTranscriptChange={voice.setTranscript}
            onSubmitText={voice.processTranscriptInput}
            slots={voice.conversation.slots}
            landmarkMatched={voice.landmarkMatched}
            onSlotUpdate={voice.updateSlot}
            onDeleteComplaint={voice.deleteFiledComplaint}
            canDelete={Boolean(voice.filedTicket)}
            disabled={voice.isProcessing}
            highContrast={highContrast}
          />
        </section>

        {/* ----------------------------------------------------------
            RIGHT PANEL: LIVE WARD CONSOLE & HONESTY GAP PREVIEW (5 cols)
            ---------------------------------------------------------- */}
        <aside
          aria-label="Live Ward Console & Honesty Gap"
          className="lg:col-span-5 flex flex-col gap-4"
        >
          {/* Closure Honesty Gap Summary Card */}
          <div
            className={`rounded-2xl border p-5 space-y-4 ${
              highContrast
                ? "bg-black border-yellow-300"
                : "bg-white border-slate-200 shadow-xs"
            }`}
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold">
                  Closure Honesty Gap {dayOffset > 0 ? `(Day +${dayOffset})` : ""}
                </h2>
                <p className="text-xs text-slate-500">
                  Officer Claimed Fixed vs. Citizen Confirmed
                </p>
              </div>
              <Link
                href="/scoreboard"
                className="text-xs font-semibold text-sky-700 hover:underline"
              >
                Full Scoreboard →
              </Link>
            </div>

            <div className="space-y-3">
              {wardStats.map((w) => (
                <div key={w.wardId} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold">
                      {w.wardName} ({w.wardCode})
                    </span>
                    <span className="font-mono text-[11px] text-slate-600">
                      Claimed {w.officerClaimedPct}% · Confirmed {w.citizenConfirmedPct}% ·{" "}
                      <strong className={w.honestyGap > 20 ? "text-rose-600" : "text-slate-800"}>
                        Gap {w.honestyGap}%
                      </strong>
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden flex">
                    <div
                      className="h-full bg-emerald-500 transition-all"
                      style={{ width: `${w.citizenConfirmedPct}%` }}
                      title={`Citizen Confirmed: ${w.citizenConfirmedPct}%`}
                    />
                    <div
                      className="h-full bg-amber-400 transition-all"
                      style={{ width: `${w.honestyGap}%` }}
                      title={`Unconfirmed / Honesty Gap: ${w.honestyGap}%`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Active Community Clusters */}
          <div
            className={`rounded-2xl border p-5 space-y-3 ${
              highContrast
                ? "bg-black border-yellow-300"
                : "bg-white border-slate-200 shadow-xs"
            }`}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold flex items-center gap-1.5">
                <Layers className="h-4 w-4 text-sky-600" aria-hidden="true" />
                Active Community Clusters
              </h2>
              <span className="text-[11px] text-slate-500">Auto-grouped</span>
            </div>

            <div className="space-y-2">
              {clusters.map((c) => (
                <ClusterCard
                  key={c.id}
                  cluster={c}
                  isHighlighted={c.id === highlightedClusterId}
                />
              ))}
            </div>
          </div>

          {/* Live Incoming Ticket Feed */}
          <div
            className={`rounded-2xl border p-5 space-y-3 flex-1 ${
              highContrast
                ? "bg-black border-yellow-300"
                : "bg-white border-slate-200 shadow-xs"
            }`}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">Live Ward Queue</h2>
              <Link
                href="/officer"
                className="text-xs font-semibold text-sky-700 hover:underline"
              >
                Open Officer Console →
              </Link>
            </div>

            <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
              <AnimatePresence initial={false}>
                {activeTickets.slice(0, 8).map((ticket) => {
                  const badge = STATUS_BADGE[ticket.status] ?? STATUS_BADGE.open;
                  return (
                    <motion.div
                      key={ticket.id}
                      initial={{ opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      className="rounded-xl border border-slate-200 p-3 space-y-2 bg-white text-slate-900"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Link
                          href={`/ticket/${ticket.ticketCode}`}
                          className="font-mono text-xs font-bold text-slate-700 hover:underline"
                        >
                          #{ticket.ticketCode}
                        </Link>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-slate-800 line-clamp-2">
                        {ticket.summaryNative || ticket.summaryEn}
                      </p>
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span>{ticket.landmarkMatched ?? ticket.landmarkRaw}</span>
                        <div className="flex items-center gap-2">
                          {(ticket.status === "open" || ticket.status === "assigned") && (
                            <button
                              type="button"
                              onClick={() => handleQuickMarkFixed(ticket)}
                              className="rounded bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-slate-800 cursor-pointer"
                            >
                              Mark Fixed
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setAuditTicket(ticket);
                              setAuditEvents(
                                ticket.events?.length
                                  ? ticket.events
                                  : buildFallbackEvents(ticket)
                              );
                            }}
                            className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                          >
                            <FileSearch className="h-3 w-3" aria-hidden="true" />
                            Audit
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          </div>
        </aside>
      </main>

      {/* ============================================================
          FOOTER (Privacy + Phase 2 Roadmap Note)
          ============================================================ */}
      <footer className="border-t border-slate-200 bg-white/80 py-3 px-4 text-center text-xs text-slate-500">
        Awaaz never stores raw citizen audio • Phone numbers masked •{" "}
        <span className="font-medium text-slate-700">
          Roadmap: WhatsApp / IVR / BMC MARG integration (Phase 2)
        </span>
      </footer>

      <AuditTrailDrawer
        ticket={auditTicket}
        events={auditEvents}
        onClose={() => setAuditTicket(null)}
      />
    </div>
  );
}
