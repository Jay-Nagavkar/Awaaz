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
  Mic,
  ArrowRight,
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
// STATUS BADGE CONFIG (new design tokens)
// ============================================================

const STATUS_BADGE: Record<string, { label: string; chipClass: string }> = {
  open: { label: "Open", chipClass: "chip chip-greige" },
  assigned: { label: "Assigned", chipClass: "chip chip-blue" },
  awaiting_citizen_confirmation: {
    label: "Awaiting Voice Check",
    chipClass: "chip chip-cream",
  },
  confirmed_closed: {
    label: "Confirmed Closed ✓",
    chipClass: "chip chip-mint",
  },
  reopened_escalated: {
    label: "Reopened & Escalated",
    chipClass: "chip chip-pink",
  },
  deleted_by_citizen: {
    label: "Deleted",
    chipClass: "chip",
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
    return () => { active = false; };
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
          ? { ...t, status: "awaiting_citizen_confirmation", officerMarkedFixedAt: now, updatedAt: now }
          : t
      )
    );
  };

  const wardStats = useMemo(() => {
    return DEMO_WARDS.map((w) =>
      computeWardHonestyStats(w.id, w.name, w.code, w.officerName, tickets, w.avgSlaDays, dayOffset)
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

  const escalatedCount = slas.filter((s) => s.escalationLevel > 0 || s.shouldAutoEscalate).length;
  const activeTickets = tickets.filter((t) => t.status !== "deleted_by_citizen");

  return (
    <div
      className={`min-h-screen flex flex-col transition-colors ${
        highContrast ? "bg-black text-white" : "bg-[#FAFAF7] text-[#17130F]"
      } ${largeText ? "text-lg" : ""}`}
    >
      {/* ============================================================
          TOP HEADER BAR
          ============================================================ */}
      <header
        className={`sticky top-[3px] z-30 border-b backdrop-blur-md ${
          highContrast
            ? "bg-black/95 border-yellow-300"
            : "bg-white/95 border-[#E8E5E0]"
        }`}
      >
        <div className="mx-auto max-w-7xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          {/* Wordmark */}
          <div className="flex items-center gap-3">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-xl text-white font-bold text-lg shadow-sm"
              style={{ background: "linear-gradient(135deg, #1E40C8 0%, #3B5FF0 100%)" }}
            >
              <Mic className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight" style={{ fontFamily: "var(--font-heading)" }}>
                  Awaaz
                </h1>
                <span className="hidden sm:inline-block text-xs text-[#7A7570] font-medium">
                  Civic Closure Auditor
                </span>
              </div>
            </div>
            <DemoModeBadge dayOffset={dayOffset} isOfflineFallback={isOfflineFallback} />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Language Switcher */}
            <div
              className="inline-flex rounded-full border border-[#E8E5E0] bg-[#F1F1EA] p-0.5"
              role="group"
              aria-label="Select voice language"
            >
              {LANG_OPTIONS.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => voice.setLanguage(opt.code)}
                  className={`px-3 py-1 text-xs font-semibold rounded-full transition-colors cursor-pointer indic ${
                    voice.language === opt.code
                      ? "bg-white text-[#17130F] shadow-sm"
                      : "text-[#7A7570] hover:text-[#17130F]"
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
              className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium cursor-pointer transition-colors ${
                highContrast
                  ? "bg-yellow-300 text-black border-yellow-300"
                  : "border-[#E8E5E0] bg-white text-[#7A7570] hover:bg-[#FAFAF7]"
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
              className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium cursor-pointer transition-colors ${
                largeText
                  ? "bg-[#17130F] text-white border-[#17130F]"
                  : "border-[#E8E5E0] bg-white text-[#7A7570] hover:bg-[#FAFAF7]"
              }`}
              title="Toggle Large Text"
            >
              <Type className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden md:inline">Large</span>
            </button>

            {/* Nav links */}
            <Link
              href="/officer"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E8E5E0] bg-white px-3 py-1.5 text-xs font-semibold text-[#3D3630] hover:bg-[#FAFAF7] transition-colors"
            >
              <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
              Officer Console
            </Link>
            <Link
              href="/scoreboard"
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:opacity-90"
              style={{ background: "#1E40C8" }}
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
            LEFT PANEL: CITIZEN VOICE EXPERIENCE (7 cols)
            ---------------------------------------------------------- */}
        <section
          aria-label="Citizen Voice Filing"
          className="lg:col-span-7 flex flex-col gap-4"
        >
          {/* Story Presets Bar */}
          <div
            className={`rounded-[20px] border p-4 space-y-3 ${
              highContrast
                ? "bg-black border-yellow-300"
                : "bg-white border-[#E8E5E0]"
            }`}
            style={{ boxShadow: "0 1px 4px rgba(23,19,15,0.06)" }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#7A7570] uppercase tracking-wider">
                <Sparkles className="h-3.5 w-3.5 text-[#F59E0B]" aria-hidden="true" />
                One-Click Story Presets
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-[#7A7570]">Same-Ticket Test:</span>
                {(["hi-IN", "mr-IN", "en-IN"] as Language[]).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => voice.runSameTicketLanguageTest(lang)}
                    className="rounded-full border border-[#E8E5E0] bg-[#F1F1EA] px-2.5 py-0.5 text-[11px] font-bold text-[#3D3630] hover:bg-[#E8E5E0] cursor-pointer transition-colors"
                    title="Test same Sector 17 Water complaint in this language"
                  >
                    {lang.split("-")[0].toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {(Object.keys(STORY_PRESETS) as Array<keyof typeof STORY_PRESETS>).map((key) => {
                const preset = STORY_PRESETS[key];
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => voice.runStoryPreset(preset.id)}
                    className="inline-flex items-center gap-2 rounded-full border border-[#E8E5E0] bg-[#FAFAF7] px-4 py-2 text-xs font-semibold text-[#3D3630] hover:bg-[#F1F1EA] transition-colors cursor-pointer"
                  >
                    <span className="text-sm">{preset.iconEmoji}</span>
                    <span>{preset.labelEn}</span>
                  </button>
                );
              })}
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
                className="rounded-[20px] border-2 border-red-500 bg-red-50 p-4 flex items-center justify-between gap-3 text-red-950"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-600 text-white">
                    <PhoneCall className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-sm font-bold">Emergency Flagged — Call 112 Immediately</p>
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
                  className="shrink-0 rounded-[14px] bg-red-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-red-700"
                >
                  Call 112
                </a>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Main Voice Orb Card */}
          <div
            className={`rounded-[24px] border p-6 flex flex-col items-center gap-5 ${
              highContrast
                ? "bg-black border-yellow-300"
                : "bg-white border-[#E8E5E0]"
            }`}
            style={{ boxShadow: "0 1px 4px rgba(23,19,15,0.06), 0 4px 16px rgba(23,19,15,0.04)" }}
          >
            {/* FSM State Indicator + Controls */}
            <div className="w-full flex items-center justify-between text-xs">
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-[11px] font-bold"
                style={{ background: "#E6EEFF", color: "#1E40C8" }}
              >
                {voice.conversation.id}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => voice.setShowTapAPicture(!voice.showTapAPicture)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#7A7570] hover:text-[#17130F] cursor-pointer transition-colors"
                >
                  <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                  {voice.showTapAPicture ? "Hide Cards" : "Picture Cards"}
                </button>
                <button
                  type="button"
                  onClick={voice.resetSession}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#7A7570] hover:text-[#17130F] cursor-pointer transition-colors"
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
              color={voice.orbState === "speaking" ? "#1E40C8" : "#1F4B43"}
            />

            {/* Spoken Assistant Prompt Bubble */}
            <div
              className={`w-full rounded-[16px] border px-4 py-3 citizen-text leading-relaxed indic ${
                highContrast
                  ? "bg-zinc-900 border-yellow-300 text-yellow-100"
                  : "bg-[#F7F4FF] border-[#E6DDFB] text-[#17130F]"
              }`}
              aria-live="polite"
            >
              {voice.assistantMessage}
            </div>

            {/* Duplicate Cluster Prompt */}
            {voice.matchedCluster &&
              (voice.conversation.id === "CHECK_DUPLICATE" ||
                voice.conversation.id === "READ_BACK_CONFIRM") && (
                <div
                  className="w-full rounded-[16px] border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  style={{ background: "#F1F9F4", borderColor: "#CFE8D8" }}
                >
                  <div className="flex items-start gap-2.5">
                    <Layers className="h-5 w-5 shrink-0 mt-0.5" style={{ color: "#1F4B43" }} aria-hidden="true" />
                    <div>
                      <p className="text-xs font-bold" style={{ color: "#1F4B43" }}>
                        Nearby Cluster Found: {voice.matchedCluster.landmarkNormalized}
                      </p>
                      <p className="text-xs" style={{ color: "#3D7A6E" }}>
                        {voice.matchedCluster.householdCount} households already reported this. Join their cluster?
                      </p>
                    </div>
                  </div>
                  {voice.conversation.id === "CHECK_DUPLICATE" && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => voice.joinDuplicateCluster(true)}
                        className="rounded-[14px] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer transition-colors hover:opacity-90"
                        style={{ background: "#1F4B43" }}
                      >
                        Yes, Join
                      </button>
                      <button
                        type="button"
                        onClick={() => voice.joinDuplicateCluster(false)}
                        className="rounded-[14px] border px-3 py-1.5 text-xs font-semibold cursor-pointer hover:opacity-80 transition-colors"
                        style={{ borderColor: "#CFE8D8", background: "white", color: "#1F4B43" }}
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
                  className="inline-flex items-center gap-2 rounded-[14px] px-6 py-2.5 text-sm font-bold text-white disabled:opacity-50 cursor-pointer transition-all hover:opacity-90 hover:-translate-y-0.5"
                  style={{ background: "#1F4B43", boxShadow: "0 4px 12px rgba(31,75,67,0.25)" }}
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Yes, File Complaint
                </button>
                <button
                  type="button"
                  onClick={voice.confirmNo}
                  disabled={voice.isProcessing}
                  className="inline-flex items-center gap-2 rounded-[14px] border border-[#E8E5E0] bg-white px-6 py-2.5 text-sm font-bold text-[#17130F] hover:bg-[#FAFAF7] disabled:opacity-50 cursor-pointer transition-colors"
                >
                  <XCircle className="h-4 w-4 text-rose-500" aria-hidden="true" />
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
                  className="w-full rounded-[16px] border-2 p-4 space-y-2"
                  style={{ borderColor: "#1F4B43", background: "#F1F9F4" }}
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider" style={{ color: "#1F4B43" }}>
                      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                      Complaint Filed — Voice Receipt
                    </span>
                    <Link
                      href={`/ticket/${voice.filedTicket.ticketCode}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold underline hover:opacity-80"
                      style={{ color: "#1F4B43" }}
                    >
                      Track Status
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </Link>
                  </div>
                  <div className="flex items-baseline gap-3">
                    <span className="text-2xl font-mono font-extrabold tracking-widest" style={{ color: "#1F4B43" }}>
                      {voice.filedTicket.ticketCode}
                    </span>
                    <span className="text-xs" style={{ color: "#3D7A6E" }}>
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
            RIGHT PANEL: LIVE WARD CONSOLE & HONESTY GAP (5 cols)
            ---------------------------------------------------------- */}
        <aside
          aria-label="Live Ward Console & Honesty Gap"
          className="lg:col-span-5 flex flex-col gap-4"
        >
          {/* Closure Honesty Gap Summary Card */}
          <div
            className={`rounded-[24px] border p-5 space-y-4 ${
              highContrast ? "bg-black border-yellow-300" : "bg-white border-[#E8E5E0]"
            }`}
            style={{ boxShadow: "0 1px 4px rgba(23,19,15,0.06)" }}
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold" style={{ fontFamily: "var(--font-heading)" }}>
                  Closure Honesty Gap {dayOffset > 0 ? `(Day +${dayOffset})` : ""}
                </h2>
                <p className="text-xs" style={{ color: "#7A7570" }}>
                  Officer Claimed Fixed vs. Citizen Confirmed
                </p>
              </div>
              <Link
                href="/scoreboard"
                className="inline-flex items-center gap-1 text-xs font-semibold transition-colors hover:opacity-80"
                style={{ color: "#1E40C8" }}
              >
                Full Scoreboard
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            <div className="space-y-3">
              {wardStats.map((w) => (
                <div key={w.wardId} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold">
                      {w.wardName} <span style={{ color: "#7A7570" }}>({w.wardCode})</span>
                    </span>
                    <span className="font-mono text-[11px]" style={{ color: "#7A7570" }}>
                      {w.citizenConfirmedPct}% confirmed ·{" "}
                      <strong
                        style={{ color: w.honestyGap > 20 ? "#991B1B" : "#17130F" }}
                      >
                        {w.honestyGap}% gap
                      </strong>
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full overflow-hidden flex" style={{ background: "#F1F1EA" }}>
                    <div
                      className="h-full transition-all"
                      style={{ width: `${w.citizenConfirmedPct}%`, background: "#1F4B43" }}
                      title={`Citizen Confirmed: ${w.citizenConfirmedPct}%`}
                    />
                    <div
                      className="h-full transition-all"
                      style={{ width: `${w.honestyGap}%`, background: "#FCD34D" }}
                      title={`Honesty Gap: ${w.honestyGap}%`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Active Community Clusters */}
          <div
            className={`rounded-[24px] border p-5 space-y-3 ${
              highContrast ? "bg-black border-yellow-300" : "bg-white border-[#E8E5E0]"
            }`}
            style={{ boxShadow: "0 1px 4px rgba(23,19,15,0.06)" }}
          >
            <div className="flex items-center justify-between">
              <h2
                className="text-sm font-bold flex items-center gap-1.5"
                style={{ fontFamily: "var(--font-heading)" }}
              >
                <Layers className="h-4 w-4" style={{ color: "#1E40C8" }} aria-hidden="true" />
                Active Community Clusters
              </h2>
              <span className="text-[11px]" style={{ color: "#7A7570" }}>Auto-grouped</span>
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
            className={`rounded-[24px] border p-5 space-y-3 flex-1 ${
              highContrast ? "bg-black border-yellow-300" : "bg-white border-[#E8E5E0]"
            }`}
            style={{ boxShadow: "0 1px 4px rgba(23,19,15,0.06)" }}
          >
            <div className="flex items-center justify-between">
              <h2
                className="text-sm font-bold"
                style={{ fontFamily: "var(--font-heading)" }}
              >
                Live Ward Queue
              </h2>
              <Link
                href="/officer"
                className="inline-flex items-center gap-1 text-xs font-semibold transition-colors hover:opacity-80"
                style={{ color: "#1E40C8" }}
              >
                Officer Console
                <ArrowRight className="h-3 w-3" />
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
                      className="rounded-[16px] border border-[#E8E5E0] p-3 space-y-2 bg-white"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Link
                          href={`/ticket/${ticket.ticketCode}`}
                          className="font-mono text-xs font-bold hover:underline"
                          style={{ color: "#1E40C8" }}
                        >
                          #{ticket.ticketCode}
                        </Link>
                        <span className={badge.chipClass} style={{ fontSize: "10px", padding: "2px 8px" }}>
                          {badge.label}
                        </span>
                      </div>
                      <p className="text-xs font-medium line-clamp-2 indic" style={{ color: "#17130F" }}>
                        {ticket.summaryNative || ticket.summaryEn}
                      </p>
                      <div className="flex items-center justify-between text-[11px]" style={{ color: "#7A7570" }}>
                        <span>{ticket.landmarkMatched ?? ticket.landmarkRaw}</span>
                        <div className="flex items-center gap-2">
                          {(ticket.status === "open" || ticket.status === "assigned") && (
                            <button
                              type="button"
                              onClick={() => handleQuickMarkFixed(ticket)}
                              className="rounded-full px-2.5 py-0.5 text-[10px] font-bold text-white cursor-pointer transition-colors hover:opacity-90"
                              style={{ background: "#1F4B43" }}
                            >
                              Mark Fixed
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setAuditTicket(ticket);
                              setAuditEvents(
                                ticket.events?.length ? ticket.events : buildFallbackEvents(ticket)
                              );
                            }}
                            className="inline-flex items-center gap-0.5 text-[10px] font-semibold hover:text-[#17130F] cursor-pointer transition-colors"
                            style={{ color: "#7A7570" }}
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
          FOOTER
          ============================================================ */}
      <footer
        className="border-t py-3 px-4 text-center text-xs"
        style={{ borderColor: "#E8E5E0", background: "white", color: "#7A7570" }}
      >
        Awaaz never stores raw citizen audio • Phone numbers masked •{" "}
        <span className="font-medium" style={{ color: "#3D3630" }}>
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
