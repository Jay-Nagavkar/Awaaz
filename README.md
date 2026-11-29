# Awaaz — Voice Civic Accountability & Closure Auditor

**Your voice. Your ward. Real closure.**

Awaaz is a voice-first civic grievance **Closure Auditor** for Indian municipal wards (Navi Mumbai demo). Instead of just filing complaints, Awaaz tracks the **Closure Honesty Gap** — the delta between the percentage of complaints officers *claim* are fixed vs. the percentage citizens *actually confirm* are resolved on the ground by voice.

---

## Key Features

- **Voice-First Multilingual Filing**: Speak naturally in **Hindi (`hi-IN`)**, **Marathi (`mr-IN`)**, or **English (`en-IN`)** (including Hinglish / code-mixed speech).
- **Tiered STT & TTS Pipeline**:
  - **STT**: Wispr Flow WebSocket streaming (server-minted short-lived token) → Sarvam Saaras v3 (clip-based fallback) → Browser WebSpeech API → Offline Story Presets.
  - **TTS**: Sarvam Bulbul (native Devanagari / Latin script, `0.9x` accessible pace, in-memory phrase cache) → Browser `SpeechSynthesis`.
- **Deterministic Conversation State Machine**: `IDLE → CONSENT_GREET → LISTEN_ISSUE → ASK_MISSING_FIELD (max 3) → CHECK_DUPLICATE → READ_BACK_CONFIRM → FIX_FIELD → FILE_AND_RECEIPT`. The LLM never controls flow transitions.
- **Closure Honesty Gap & Officer Console**: Officers can only mark tickets `awaiting_citizen_confirmation` — **never** `confirmed_closed`. Only citizen voice/callback confirmation closes a ticket.
- **Simulated Time-Travel (`Day 0 → 3 → 7 → 14`)**: Preview Day 3/7 citizen callbacks, SLA countdowns, and auto-escalations live.
- **Privacy & Auditability**: Zero raw audio stored; phone numbers masked at write time; append-only `ticket_events` audit trail; anonymized public scoreboard & CSV export.

---

## Environment Variables

Copy `.env.example` to `.env.local` and fill in your values. **Never commit `.env.local`.**

| Variable | Scope | Required | Description |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Optional (falls back to demo seed) | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | Optional | Supabase anonymous key (RLS enforced) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-only** | Optional | Supabase service role key |
| `SARVAM_API_KEY` | **Server-only** | Recommended | Sarvam AI key for Saaras v3 STT & Bulbul TTS |
| `GEMINI_API_KEY` | **Server-only** | Recommended | Google Gemini 2.5 Flash key for slot extraction |
| `WISPR_API_KEY` | **Server-only** | Optional | Wispr Flow API key for Tier-1 WebSocket STT |
| `STT_PROVIDER` | Server | Optional | Force `wispr`, `sarvam`, or `browser` (auto-detected if unset) |
| `TTS_PROVIDER` | Server | Optional | Force `sarvam` or `browser` (auto-detected if unset) |
| `NEXT_PUBLIC_DEMO_MODE` | Public | Optional | Set `"true"` to show the Simulated Demo Mode badge |
| `NEXT_PUBLIC_SHOW_DEBUG_VOICE` | Public | Optional | Set `"true"` in dev to enable `/debug/voice` (keep `"false"` in prod) |

---

## Local Setup & Commands

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env.local
# Edit .env.local with your API keys

# 3. (Optional) Initialize Supabase
# Run supabase/schema.sql then supabase/seed.sql in your Supabase SQL Editor
# Enable Realtime on: tickets, clusters, ticket_events

# 4. Run development server
npm run dev
```

### Verification Commands

```bash
# TypeScript strict check
npm run type-check

# Unit tests (FSM, Yes/No Hindi/Marathi/English, Clustering, Clock/Honesty Gap)
npm test

# Production build
npm run build
```

### Health & Debug Routes

- `GET /api/health` — Returns `{ status: "ok", version, timestamp, providers, env }`
- `GET /debug/voice` — Dev-only 6-stage voice pipeline tester (requires `NEXT_PUBLIC_SHOW_DEBUG_VOICE=true`)

---

## Deploy to Vercel

1. Push the repository to GitHub/GitLab.
2. Import the project in Vercel.
3. Add the environment variables from `.env.example` in **Project Settings → Environment Variables**.
4. Ensure `NEXT_PUBLIC_SHOW_DEBUG_VOICE=false` in Production.
5. Deploy — Next.js App Router + API routes run serverless automatically over HTTPS (required for browser `getUserMedia` mic access).
