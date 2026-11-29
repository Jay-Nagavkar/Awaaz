# AGENT.md — Awaaz: Voice Civic Accountability & Closure Auditor
> **Single Source of Truth** — Read this file FIRST at the start of every session. Update it at the end of every milestone.

---

## 1. Project Snapshot & Locked Stack

**App Goal**: Awaaz is a civic grievance **Closure Auditor**. It surfaces the "Closure Honesty Gap" — the delta between what officers claim is fixed vs. what citizens actually confirm is resolved — using voice-first multilingual interaction (English, Hindi, Marathi).

**Current Build Phase**: Final Polish (Phases 1–4 COMPLETE — DEPLOY-READY)

**Target Date**: 30 Nov 2026 (MVP), 13 Dec 2026 (Finale Phase 2)

**Framework**: Next.js 16.4.6 (App Router) + TypeScript (strict)

**Locked Stack**:
| Layer | Technology |
|---|---|
| Framework | Next.js 16.4.6, App Router, TypeScript strict |
| UI | Tailwind CSS v4, shadcn/ui, Framer Motion, light-theme tokens (`#17130F` ink, `#FAFAF7` surface, `#1E40C8` CTA, `#F7F4FF` lavender, `#F1F9F4` mint) |
| Charts | Recharts |
| Fonts | Plus Jakarta Sans (UI), Instrument Serif (accent), Noto Sans (Latin + Devanagari) |
| Database | Supabase (PostgreSQL + Realtime) |
| STT | `STT_PROVIDER`: Wispr Flow WebSocket (STT-only, server-minted short-lived token) → Sarvam Saaras v3 → Browser SpeechRecognition |
| TTS | `TTS_PROVIDER`: Sarvam Bulbul (native script, `0.9x` pace, phrase cache) → Browser SpeechSynthesis |
| LLM | Gemini 2.5 Flash via `src/lib/llm.ts` (swappable) |
| Validation | Zod (all API request/response schemas) |
| Rate Limiting | In-memory per-IP (`src/lib/rateLimit.ts`) |
| Testing | Node built-in `node --test` (`npm test` — 19/19 unit tests) |

**Required ENV Vars** (names only — never commit values):
```
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY
SARVAM_API_KEY
GEMINI_API_KEY
WISPR_API_KEY
STT_PROVIDER
TTS_PROVIDER
NEXT_PUBLIC_DEMO_MODE
NEXT_PUBLIC_SHOW_DEBUG_VOICE
```

---

## 2. File Structure

```
d:\Projects\Awaaz\
├── AGENT.md                          ← This file (ALWAYS READ FIRST)
├── .env.example                      ← ENV var template (no values)
├── .env.local                        ← Local secrets (gitignored)
├── .gitignore
├── components.json                   ← shadcn/ui config
├── next.config.ts                    ← Next.js config (security headers, image domains)
├── package.json                      ← Dependencies (see locked stack)
├── tsconfig.json                     ← TypeScript strict mode
├── supabase/
│   ├── schema.sql                    ← Full DB schema (source of truth)
│   └── seed.sql                      ← Realistic Navi Mumbai/Mumbai data
├── app/
│   ├── layout.tsx                    ← Root layout (Noto Sans Devanagari+Latin, metadata)
│   ├── page.tsx                      ← Split-screen demo homepage
│   ├── globals.css                   ← Tailwind v4 + shadcn/ui CSS vars
│   ├── scoreboard/
│   │   └── page.tsx                  ← ✅ Ward Scoreboard + Honesty Gap + CSV Export
│   ├── ticket/
│   │   └── [code]/
│   │       └── page.tsx              ← ✅ Public ticket status + citizen callback page
│   ├── officer/
│   │   └── page.tsx                  ← ✅ Officer console (Realtime + Time-Travel + Callbacks)
│   └── api/
│       ├── voice/
│       │   ├── stt/route.ts          ← STT: Sarvam → WebSpeech fallback [PHASE 2]
│       │   └── tts/route.ts          ← TTS: Sarvam → WebSpeech fallback [PHASE 2]
│       ├── llm/
│       │   └── extract/route.ts      ← LLM slot extraction via Gemini [PHASE 2]
│       ├── tickets/
│       │   ├── route.ts              ← GET (list) + POST (create) [PHASE 2]
│       │   └── [id]/
│       │       └── action/route.ts   ← Officer/citizen actions + audit [PHASE 2]
│       └── export/
│           └── csv/route.ts          ← Anonymized CSV export [PHASE 5]
├── src/
│   ├── types/
│   │   └── awaaz.ts                  ← ✅ All shared TypeScript types/interfaces
│   └── lib/
│       ├── supabase.ts               ← Supabase client (browser + server) [PHASE 2]
│       ├── llm.ts                    ← Gemini Flash abstraction (swappable) [PHASE 2]
│       ├── stateMachine.ts           ← Deterministic conversation FSM [PHASE 2]
│       ├── clock.ts                  ← Simulated day offset engine [PHASE 2]
│       ├── rateLimit.ts              ← In-memory per-IP rate limiter [PHASE 2]
│       ├── landmarks.ts              ← Fuzzy landmark matching [PHASE 2]
│       ├── clustering.ts             ← Rule-based cluster grouping [PHASE 2]
│       └── demoSeed.ts               ← ✅ Shared client fallback seed data
├── components/
│   ├── ui/                           ← ✅ shadcn/ui base components (button.tsx etc.)
│   ├── DemoModeBadge.tsx             ← ✅ "Simulated Demo Mode" badge + day offset
│   ├── VoiceOrb.tsx                  ← ✅ 4-state Framer Motion orb (idle/listening/thinking/speaking)
│   ├── Waveform.tsx                  ← ✅ Canvas live audio level visualizer
│   ├── EditableTranscript.tsx        ← ✅ Live editable transcript + slot chips + delete
│   ├── TapAPicture.tsx               ← ✅ Large icon-card fallback (5 categories)
│   ├── TimeTravelSlider.tsx          ← ✅ Day 0→3→7→14 slider + dynamic counters
│   ├── ClusterCard.tsx               ← ✅ Cluster summary with merge highlight animation
│   ├── AuditTrailDrawer.tsx          ← ✅ Append-only ticket_events drawer
│   └── OfficerQueue.tsx              ← ✅ Priority-sorted officer queue + actions
│   ├── HonestyGapChart.tsx           ← ✅ Recharts Closure Honesty Gap bar chart
├── hooks/
│   └── useVoiceSession.ts            ← ✅ Voice session hook (MediaRecorder + VAD + 3-tier fallback + Spacebar)
└── lib/
    └── utils.ts                      ← ✅ shadcn/ui utility (cn() helper)
```

---

## 3. File Responsibility Map

| File Path | Responsibility | Key Exports |
|---|---|---|
| `src/types/awaaz.ts` | All shared TS interfaces/enums | `Ward`, `Cluster`, `Ticket`, `TicketEvent`, `IssueCategory`, `TicketStatus`, `Language`, `ConversationState`, `SlotData` |
| `src/lib/supabase.ts` | Supabase browser+server clients | `createBrowserClient()`, `createServerClient()` |
| `src/lib/llm.ts` | LLM abstraction (Gemini 2.5 Flash) | `extractSlots()`, `generatePrompt()`, `classifyYesNo()`, `detectUrgency()` |
| `src/lib/stateMachine.ts` | Deterministic conversation FSM | `ConversationMachine`, `transition()`, `getCurrentPrompt()` |
| `src/lib/clock.ts` | Simulated day offset engine | `SimulatedClock`, `getOffset()`, `setOffset()`, `computeSLA()`, `getPendingCallbacks()` |
| `src/lib/rateLimit.ts` | In-memory per-IP rate limiter | `checkRateLimit()`, `RateLimitConfig` |
| `src/lib/landmarks.ts` | Fuzzy landmark/ward matching | `matchLandmark()`, `normalizeLandmark()`, `LANDMARKS` |
| `src/lib/clustering.ts` | Auto-cluster rule engine | `findMatchingCluster()`, `shouldMergeToClusters()` |
| `supabase/schema.sql` | Full PostgreSQL schema | `wards`, `clusters`, `tickets`, `ticket_events` tables |
| `supabase/seed.sql` | Realistic Navi Mumbai/Mumbai demo data | 4 wards, 20+ tickets, 8+ clusters |
| `.env.example` | ENV var names (no values) | — |

---

## 4. Critical & Protected Files (DO NOT COMPROMISE)

### `src/lib/stateMachine.ts`
- **Invariant**: The LLM NEVER controls state transitions. LLM only returns structured JSON slots.
- **Invariant**: Max 3 follow-up questions (`ASK_MISSING_FIELD` state) before proceeding.
- **Invariant**: State flow is strictly linear: `IDLE → CONSENT_GREET → LISTEN_ISSUE → ASK_MISSING_FIELD → CHECK_DUPLICATE → READ_BACK_CONFIRM → FIX_FIELD → FILE_AND_RECEIPT`.

### `supabase/schema.sql` + `ticket_events` table
- **Invariant**: `ticket_events` is APPEND-ONLY. No `UPDATE` or `DELETE` ever on this table.
- **Invariant**: Officers can NEVER set `status = 'confirmed_closed'` directly. They can only set `awaiting_citizen_confirmation`.
- **Invariant**: Enable Supabase Realtime on `tickets`, `clusters`, `ticket_events`.

### `src/lib/llm.ts`
- **Invariant**: API key (`GEMINI_API_KEY`) MUST stay server-side. Never expose in `NEXT_PUBLIC_*`.
- **Invariant**: All LLM calls must go through typed Zod schemas for both request and response.

### `src/lib/clock.ts`
- **Invariant**: The Closure Honesty Gap and SLA calculations MUST derive from actual ticket timestamps + `simulated_day_offset`. No hardcoded fake numbers.

### `src/lib/rateLimit.ts`
- **Invariant**: ALL `/api/voice/*` and `/api/llm/*` routes MUST check rate limits before processing.
- **Invariant**: Rate limiter must be per-IP (use `x-forwarded-for` → `request.ip`).

---

## 5. Changelog

| Date/Step | Summary | Files Modified |
|---|---|---|
| 2026-11-29 / Final Polish | **Phases 1–4 COMPLETE.** Added Wispr Flow STT WebSocket adapter + server token mint (`/api/voice/wispr-token`, `src/lib/providers/*`), `/debug/voice` (dev-only), `/api/health`, CSP header, light-theme UI redesign (`Plus Jakarta Sans`, `Instrument Serif`, `#1E40C8`/`#F7F4FF`/`#F1F9F4` tokens), 19 unit tests (`npm test`), `README.md`, and `AUDIT_REPORT.md`. Verified: `npm run type-check` (0 errors), `npm test` (19/19), `npm run build` (exit 0, 14 routes), `.next/static/` secret scan (0 leaks). | `src/lib/providers/*`, `app/api/voice/wispr-token/route.ts`, `app/api/health/route.ts`, `app/debug/voice/page.tsx`, `app/layout.tsx`, `app/globals.css`, `app/page.tsx`, `app/officer/page.tsx`, `app/scoreboard/page.tsx`, `next.config.ts`, `src/__tests__/*`, `scripts/test-register.mjs`, `README.md`, `AUDIT_REPORT.md`, `AGENT.md` |
|---|---|---|
| 2026-11-29 / Phase 5 | **Phase 5 COMPLETE.** Public Transparency, Polish & Full Verification done. Created `components/HonestyGapChart.tsx` (Recharts bar chart) and `app/scoreboard/page.tsx` (Ward Scoreboard, side-by-side comparison, anonymous-by-default banner, Time-Travel Slider, one-click CSV Export). Removed experimental `cacheComponents` from `next.config.ts` so `new Date()` in client components builds cleanly. Verified: `tsc --noEmit` (0 errors), `npm run build` (exit 0, all 11 routes), security key scan (0 exposed server keys). | `components/HonestyGapChart.tsx`, `app/scoreboard/page.tsx`, `next.config.ts`, `AGENT.md` |
| 2026-11-29 / Phase 4 | **Phase 4 COMPLETE.** Officer Console, Accountability Loop & Time-Travel built. TypeScript strict: 0 errors. Created `src/lib/demoSeed.ts` (shared client fallback seed + audit builder), `components/TimeTravelSlider.tsx` (Day 0→3→7→14), `components/ClusterCard.tsx` (Framer Motion highlight), `components/AuditTrailDrawer.tsx` (immutable timeline), `components/OfficerQueue.tsx` (priority-sorted queue + SLA clock + `Mark Fixed → awaiting_citizen_confirmation` + simulated callbacks), `app/officer/page.tsx` (Supabase Realtime + Ward filter + Time-Travel + Callbacks), `app/ticket/[code]/page.tsx` (public status + citizen voice callback + audit trail), and wired `TimeTravelSlider` + `AuditTrailDrawer` + `ClusterCard` into `app/page.tsx`. | `src/lib/demoSeed.ts`, `components/TimeTravelSlider.tsx`, `components/ClusterCard.tsx`, `components/AuditTrailDrawer.tsx`, `components/OfficerQueue.tsx`, `app/officer/page.tsx`, `app/ticket/[code]/page.tsx`, `app/page.tsx` |
| 2026-11-29 / Phase 3 | **Phase 3 COMPLETE.** Citizen Voice UI & Split-Screen Workspace built. TypeScript strict: 0 errors. Created `components/DemoModeBadge.tsx`, `components/VoiceOrb.tsx` (4 Framer Motion states + mic level), `components/Waveform.tsx` (Canvas visualizer), `components/EditableTranscript.tsx` (editable text + slot chips + delete), `components/TapAPicture.tsx` (5-category fallback), `hooks/useVoiceSession.ts` (MediaRecorder + VAD + 3-tier fallback + Spacebar shortcut + Story Presets + Same-Ticket Language Test + Duplicate Cluster check + Emergency 112 guardrail + Voice Receipt). Updated `app/page.tsx` (split-screen demo homepage) & `app/globals.css` (Noto Sans). | `app/globals.css`, `app/page.tsx`, `components/DemoModeBadge.tsx`, `components/VoiceOrb.tsx`, `components/Waveform.tsx`, `components/EditableTranscript.tsx`, `components/TapAPicture.tsx`, `hooks/useVoiceSession.ts` |
| 2026-11-27 / Phase 2 | **Phase 2 COMPLETE.** All 7 core lib engines + 6 API routes built. TypeScript strict: 0 errors. Files: `src/lib/rateLimit.ts` (per-IP window rate limiter), `src/lib/landmarks.ts` (Fuse.js fuzzy match, 20+ Navi Mumbai landmarks, Hindi/Marathi/English aliases), `src/lib/clock.ts` (SimulatedDayOffset, SLA, Honesty Gap computation, pendingCallbacks, applySimulatedOffset), `src/lib/stateMachine.ts` (deterministic FSM, STATIC_PROMPTS in Devanagari, STORY_PRESETS, urgency detection), `src/lib/clustering.ts` (Jaccard similarity cluster match, increment builder), `src/lib/supabase.ts` (browser + server clients, row mappers, typed query helpers), `src/lib/llm.ts` (Gemini 2.5 Flash, Zod-validated extraction, yes/no classifier, native readback, rule-based fallbacks). API: `/api/voice/stt` (Sarvam Saaras v3 + browser fallback signal), `/api/voice/tts` (Sarvam Bulbul v2, in-memory phrase cache), `/api/llm/extract` (slot extraction + yesno mode), `/api/tickets` (GET/POST with cluster logic + audit event), `/api/tickets/[id]/action` (actor permission matrix, 6 actions, escalation, append-only audit), `/api/export/csv` (anonymized tickets + ward honesty summary). | `src/lib/rateLimit.ts`, `src/lib/landmarks.ts`, `src/lib/clock.ts`, `src/lib/stateMachine.ts`, `src/lib/clustering.ts`, `src/lib/supabase.ts`, `src/lib/llm.ts`, `app/api/voice/stt/route.ts`, `app/api/voice/tts/route.ts`, `app/api/llm/extract/route.ts`, `app/api/tickets/route.ts`, `app/api/tickets/[id]/action/route.ts`, `app/api/export/csv/route.ts` |
| 2026-11-27 / Phase 1 | **Phase 1 COMPLETE.** Next.js 16.4.6 scaffold initialized. AGENT.md created. Supabase schema + seed created. `src/types/awaaz.ts` created. shadcn/ui initialized. All deps installed. Noto Sans configured. TypeScript strict: 0 errors. | AGENT.md, .env.example, supabase/schema.sql, supabase/seed.sql, src/types/awaaz.ts, app/layout.tsx, next.config.ts, package.json, .gitignore, components.json |

---

## 6. Security Mitigations Implemented

- [x] Server-only API keys (SARVAM, GEMINI, SUPABASE_SERVICE_ROLE) — never in `NEXT_PUBLIC_*` (verified via codebase scan)
- [x] In-memory per-IP rate limiter on all `/api/voice/*`, `/api/llm/*`, `/api/tickets/*`, and `/api/export/csv` routes
- [x] Zod validation on all API request/response schemas
- [x] Audio streaming: raw audio never stored server-side, only transcribed
- [x] Phone numbers masked at write time (e.g., `******4321`) — raw number never stored
- [x] `ticket_events` is append-only (no UPDATE/DELETE grants or policies in DB)
- [x] Officers cannot directly set `confirmed_closed` — only citizens can confirm (`ALLOWED_ACTIONS` matrix in `/api/tickets/[id]/action`)
- [x] Citizen `delete` action soft-deletes (`deleted_by_citizen`) with audit event
- [x] Public scoreboard & CSV export show zero citizen names or unmasked phones
- [x] `.env.local` in `.gitignore`

---

## 7. Security Red Lines (MUST NEVER HAPPEN)

1. ❌ NEVER put `SARVAM_API_KEY`, `GEMINI_API_KEY`, or `SUPABASE_SERVICE_ROLE_KEY` in any `NEXT_PUBLIC_*` env var.
2. ❌ NEVER store raw citizen audio on disk or in the database.
3. ❌ NEVER store unmasked phone numbers — always mask before writing to DB.
4. ❌ NEVER allow officer to set ticket `status = 'confirmed_closed'` directly (only `awaiting_citizen_confirmation`).
5. ❌ NEVER mutate or delete rows in `ticket_events` table.
6. ❌ NEVER skip IP rate limiting on `/api/voice/*` or `/api/llm/*` routes.
7. ❌ NEVER have the LLM control state machine transitions — it only extracts structured JSON.
8. ❌ NEVER hardcode fake numbers for the Closure Honesty Gap — always derive from real ticket data + simulated offset.
9. ❌ NEVER expose citizen identity (names, unmasked phones) in public scoreboard or CSV export.
10. ❌ NEVER send romanized Hinglish/Hinglish text to Sarvam Bulbul TTS — always native script (Devanagari).

---

## 8. Current Status & Next Step

### ✅ Phase 1 — COMPLETE (2026-11-27)
- [x] AGENT.md, `.env.example`, `next.config.ts` (security headers)
- [x] `supabase/schema.sql` — Full PostgreSQL schema with RLS, triggers, `generate_ticket_code()`
- [x] `supabase/seed.sql` — 4 wards, 8 clusters, 20 tickets (all statuses), 25+ audit events
- [x] `src/types/awaaz.ts` — All TypeScript types
- [x] Next.js 16.4.6 + shadcn/ui + Noto Sans (Devanagari+Latin)
- [x] `TypeScript strict: 0 errors`

### ✅ Phase 2 — COMPLETE (2026-11-27)
- [x] `src/lib/rateLimit.ts` — Sliding-window per-IP rate limiter with response helper
- [x] `src/lib/landmarks.ts` — Fuse.js fuzzy match; 20+ Navi Mumbai landmarks; Hindi/Marathi/English/Hinglish aliases; `matchLandmark()`, `normalizeLandmark()`, `getAllCanonicalNames()`
- [x] `src/lib/clock.ts` — `SimulatedDayOffset` engine; `computeTicketSLA()`, `getPendingCallbacks()`, `computeWardHonestyStats()`, `applySimulatedOffset()` (deterministic day 3/7 simulation), `SLIDER_LABELS`
- [x] `src/lib/stateMachine.ts` — Deterministic FSM; `transition()` (LLM never controls flow); `STATIC_PROMPTS` in Devanagari (hi/mr) + Latin (en); `STORY_PRESETS` (Water/Pension/Garbage); `URGENCY_KEYWORDS`; `formatCodeForSpeech()`
- [x] `src/lib/clustering.ts` — Jaccard similarity cluster match; `findMatchingCluster()`, `buildClusterIncrementPayload()`, `buildNewClusterPayload()`, `buildClusterSummary()`
- [x] `src/lib/supabase.ts` — Browser + server clients; typed query helpers (`fetchWards`, `fetchTickets`, `fetchTicketByCode`, `appendTicketEvent`); camelCase row mappers
- [x] `src/lib/llm.ts` — Gemini 2.5 Flash; Zod-validated `extractSlots()` with rule-based fallback; `classifyYesNo()` with keyword fallback; `generateReadbackNative()` (Devanagari); `detectUrgency()`
- [x] `app/api/voice/stt/route.ts` — Sarvam Saaras v3 STT; audio never stored; browser WebSpeech fallback signal; rate-limited
- [x] `app/api/voice/tts/route.ts` — Sarvam Bulbul v2 TTS; in-memory phrase cache; browser SpeechSynthesis fallback; rate-limited
- [x] `app/api/llm/extract/route.ts` — Slot extraction + yesno mode; landmark enrichment; rate-limited
- [x] `app/api/tickets/route.ts` — GET (filtered list) + POST (create with cluster detection, audit event, ticket code generation)
- [x] `app/api/tickets/[id]/action/route.ts` — 6 actions (assign/request_info/mark_fixed/confirm_closed/reopen/delete); actor permission matrix; escalation ladder; append-only audit; `mark_fixed` → `awaiting_citizen_confirmation` only
- [x] `app/api/export/csv/route.ts` — Anonymized ticket CSV + ward honesty gap summary CSV; zero PII
- [x] `TypeScript strict: 0 errors`

### ✅ Phase 3 — COMPLETE (2026-11-29)
- [x] `app/globals.css` — Noto Sans (Devanagari + Latin) font binding
- [x] `components/DemoModeBadge.tsx` — "Simulated Demo Mode" badge with day offset & local seed indicator
- [x] `components/VoiceOrb.tsx` — 4-state Framer Motion orb (`idle`, `listening` reactive to `audioLevel`, `thinking`, `speaking`)
- [x] `components/Waveform.tsx` — Canvas-based live mic/speech waveform
- [x] `components/EditableTranscript.tsx` — Live editable transcript, slot chips, inline day/affected edit, delete complaint button
- [x] `components/TapAPicture.tsx` — 5-card icon fallback (Water, Garbage, Road/Manhole, Pension/Docs, Electricity)
- [x] `hooks/useVoiceSession.ts` — Full client voice hook: MediaRecorder + VAD, 3-tier fallback (Sarvam → Browser WebSpeech → Story Presets), Hold Spacebar to Talk, Same-Ticket Language Test, Duplicate Cluster check, Emergency 112 detection, Voice Receipt
- [x] `app/page.tsx` — Split-screen homepage (Citizen Voice Panel left + Live Ward Queue & Honesty Gap right, High-Contrast & Large-Text toggles)
- [x] `TypeScript strict: 0 errors`

### ✅ Phase 4 — COMPLETE (2026-11-29)
- [x] `src/lib/demoSeed.ts` — Shared client fallback wards, clusters, tickets, and `buildFallbackEvents()`
- [x] `components/TimeTravelSlider.tsx` — `Day 0 → Day 3 → Day 7 → Day 14` slider with dynamic callback & escalation counts
- [x] `components/ClusterCard.tsx` — Cluster summary card with Framer Motion merge highlight
- [x] `components/AuditTrailDrawer.tsx` — Slide-over drawer for immutable `ticket_events` timeline
- [x] `components/OfficerQueue.tsx` — Priority-sorted officer queue (urgency + cluster household_count + SLA age), `Assign`, `Request Info`, `Mark Fixed` (`awaiting_citizen_confirmation` only), and simulated callback buttons
- [x] `app/officer/page.tsx` — Full Officer Console with Supabase Realtime, Ward filter, Simulated Callbacks, and Audit Trail drawer
- [x] `app/ticket/[code]/page.tsx` — Public ticket status page with voice callback prompt, citizen confirm/reopen/delete, and audit timeline
- [x] `app/page.tsx` — Wired `TimeTravelSlider`, `ClusterCard`, `AuditTrailDrawer`, and quick `Mark Fixed`
- [x] `TypeScript strict: 0 errors`

### ✅ Phase 5 — COMPLETE (2026-11-29)
- [x] `components/HonestyGapChart.tsx` — Recharts Closure Honesty Gap bar chart
- [x] `app/scoreboard/page.tsx` — Public Ward Scoreboard, side-by-side Ward Comparison table, anonymous-by-default notice, Time-Travel Slider, and one-click CSV Export
- [x] `next.config.ts` — Removed experimental `cacheComponents` for clean Next 16 production build
- [x] `TypeScript strict: 0 errors` + `npm run build` exited 0 (all 11 routes)
- [x] Security key scan: 0 exposed server keys

### 🚀 MVP Status: READY FOR DEMO
Run `npm run dev` to start locally, or deploy to Vercel with `.env.local` values configured.
