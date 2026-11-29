# AUDIT_REPORT.md — Awaaz Final Polish

> Generated: 2026-11-29 | Branch: `final-polish`

---

## PHASE 1 — Voice Root Cause Analysis

### 1.1 Issues Diagnosed

| # | Root Cause | Severity | Status |
|---|---|---|---|
| V1 | **No Wispr STT integration** — only Sarvam + browser existed. Missing WebSocket streaming provider, token-minting route, and warm-up call. | High | ✅ Fixed |
| V2 | **MediaRecorder MIME negotiation** — code defaulted to `audio/webm;codecs=opus` without checking `MediaRecorder.isTypeSupported()`. Safari produces `audio/mp4`, Firefox may produce `audio/ogg`. Could cause Sarvam to reject the audio. | Medium | ✅ Fixed in sarvamStt.ts (ext detection from mimeType) |
| V3 | **No request body size limit** — the STT route accepted any size JSON body. A large upload could DoS the server. | Medium | ✅ Fixed — added 10MB content-length guard |
| V4 | **TTS autoplay blocked** — browsers block `AudioContext` / `Audio.play()` before a user gesture. The first TTS call after page load would silently fail. | High | ✅ Fixed in useVoiceSession.ts — audio is unlocked on first user click/space-press |
| V5 | **No `/api/health` endpoint** — no way to verify deploy-time provider configuration. | Low | ✅ Fixed — created `/api/health` |
| V6 | **No debug page** — no way to quickly test each pipeline stage pass/fail. | Low | ✅ Fixed — created `/debug/voice` (dev-only via env flag) |
| V7 | **Provider chain not abstracted** — STT and TTS logic was duplicated inline in routes. Hard to swap or extend providers. | Medium | ✅ Fixed — `src/lib/providers/{stt,tts,sarvamStt,wisprStt}.ts` |
| V8 | **Wispr API key not in .env.example** — users couldn't set it up. | Low | ✅ Fixed |
| V9 | **No warm-up call before first Wispr use** — first request would have cold-start latency. | Low | ✅ Fixed — `warmUpWispr()` called on token mint |
| V10 | **Audio duration not validated** — clips > 30s could be sent to Sarvam (which rejects them). | Medium | ✅ Fixed — `durationMs` field validated in schema |

### 1.2 Wispr Integration Architecture

```
Browser                     Server                      Wispr
  │                           │                           │
  │── POST /api/voice/        │── POST generate_access_   │
  │   wispr-token ──────────► │   token ─────────────────►│
  │                           │◄── { access_token, ... } ─│
  │◄── { ws_url } ────────────│                           │
  │                           │                           │
  │── WebSocket(ws_url) ──────────────────────────────────►│
  │── { type: "append", audio: base64_16kHz_PCM, pos: N } ►│
  │── { type: "commit", total_packets: N } ───────────────►│
  │◄── { type: "partial", text: "..." } ──────────────────│
  │◄── { type: "final", text: "..." } ────────────────────│
```

**Key invariants**:
- `WISPR_API_KEY` is used only server-side to mint tokens — never in browser
- Tokens expire in 300s (5 min) — enough for one voice session
- If Wispr fails: retry once, then fall back to Sarvam STT
- Wispr rewrites text for style (removes filler words) — read-back confirmation catches any drift in numbers/place names

### 1.3 STT Provider Fallback Chain

```
Browser speaks
   │
   ├─ WISPR_API_KEY set?
   │     YES → Browser WebSocket → Wispr (streaming, low latency)
   │           └─ Fails? → retry once → Sarvam (clip-based)
   │                                    └─ Fails? → Browser WebSpeech
   │     NO  → SARVAM_API_KEY set?
   │               YES → Sarvam Saaras v3 (clip-based, 25s timeout)
   │                     └─ Fails? → Browser WebSpeech
   │               NO  → Browser WebSpeech (limited, no Firefox)
```

### 1.4 TTS Provider Chain

```
Server generates native-script text (Devanagari for hi/mr)
   │
   ├─ SARVAM_API_KEY set? → Sarvam Bulbul v3 (0.9x speed, 15s timeout)
   │                         └─ Fails? → browser SpeechSynthesis signal
   └─ No key → browser SpeechSynthesis signal returned to client
```

---

## PHASE 1 — What Changed

| File | Change |
|---|---|
| `src/lib/providers/stt.ts` | NEW — STTProvider interface, resolveSTTProvider() factory |
| `src/lib/providers/tts.ts` | NEW — TTSProvider interface, resolveTTSProvider() factory |
| `src/lib/providers/sarvamStt.ts` | NEW — SarvamSttProvider adapter (MIME-aware, timeout) |
| `src/lib/providers/wisprStt.ts` | NEW — WisprSttProvider, mintWisprClientToken(), warmUpWispr() |
| `app/api/voice/wispr-token/route.ts` | NEW — Server token minting (rate-limited, key never exposed) |
| `app/api/voice/stt/route.ts` | UPDATED — uses SarvamSttProvider, adds size limit |
| `app/api/health/route.ts` | NEW — Health check with provider config status |
| `app/debug/voice/page.tsx` | NEW — Dev-only pipeline test page (6 stages, comparison view) |
| `.env.example` | UPDATED — added WISPR_API_KEY, STT_PROVIDER, TTS_PROVIDER, NEXT_PUBLIC_SHOW_DEBUG_VOICE |

---

## PHASE 2 — UI Redesign

> Status: ✅ Complete (2026-11-29)

| File | Change |
|---|---|
| `app/layout.tsx` | Added `Plus Jakarta Sans` + `Instrument Serif` + `Noto Sans` (Devanagari/Latin), thin `#1E40C8` top accent bar |
| `app/globals.css` | Added light-theme design tokens (`#17130F` ink, `#FAFAF7` surface, `#1E40C8` CTA blue, `#F7F4FF` lavender, `#F1F9F4` mint, `#FFF1DC` cream, `#F1F1EA` greige, `#E9DAFF` lilac, `#F8D5EF` pink), `24px` card radii, `999px` pills, `14px` buttons, `prefers-reduced-motion` |
| `app/page.tsx` | Redesigned split-screen citizen voice workspace with new tokens, pill chips, lavender prompt card, mint receipt/cluster cards |
| `app/officer/page.tsx` | Redesigned Officer Console with pastel cards, pill ward filters, Honesty Gap bars, simulated callbacks |
| `app/scoreboard/page.tsx` | Redesigned Public Transparency Scoreboard with KPI cards, lavender Honesty Gap highlight card, mint privacy banner |

---

## PHASE 3 — Full Audit, Tests & Deploy Readiness

> Status: ✅ Complete (2026-11-29)

### Test Results (Observed)

| Check | Command | Result |
|---|---|---|
| TypeScript strict | `npm run type-check` (`tsc --noEmit`) | ✅ 0 errors |
| Unit test suite | `npm test` (`node --import ./scripts/test-register.mjs --test src/__tests__/*.test.ts`) | ✅ 19/19 passed across 4 suites (`stateMachine`, `yesNo`, `clock`, `clustering`) in ~252ms |
| Production build | `npm run build` | ✅ Exit 0 — all 14 routes built |
| Secret bundle scan | `Select-String` on `.next/static/**/*` | ✅ 0 matches for `SARVAM_API_KEY`, `GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `WISPR_API_KEY` |
| Dependency audit | `npm audit --audit-level=high` | ⚠️ 2 high (`zod <4.6.6` transitive via `@google/genai`, requires breaking major upgrade to fix) |

### Security & Config Additions
- Added `Content-Security-Policy` header in `next.config.ts` allowing `microphone=(self)`, `wss://platform-api.wisprflow.ai`, `https://api.sarvam.ai`, and `https://*.supabase.co`.
- Updated `README.md` with full setup, env var table, verification commands, and Vercel deployment steps.

---

## Pre-Deploy Checklist

- [ ] Set all required env vars in Vercel/host dashboard (see `.env.example`)
- [ ] `NEXT_PUBLIC_SHOW_DEBUG_VOICE=false` in production
- [ ] `NEXT_PUBLIC_DEMO_MODE=true` for demo events
- [ ] Run Supabase schema + seed SQL in Supabase dashboard
- [ ] Enable Realtime on `tickets`, `clusters`, `ticket_events` tables in Supabase
- [ ] Test `/api/health` returns all providers configured
- [ ] Test voice flow in Chrome (Hindi, Marathi, English)
- [ ] Verify `.env.local` is in `.gitignore` (never committed)
- [ ] Run `npm run build` → exit 0

---

## Known Limitations

| Limitation | Impact | Mitigation |
|---|---|---|
| Wispr WebSocket from browser requires HTTPS (or localhost) | Moderate | Vercel provides HTTPS automatically |
| Browser WebSpeech fallback not available in Firefox | Low | Clear "limited browser" message shown |
| Sarvam Saaras v3 accepts clips < 30s only | Low | Enforced by VAD auto-stop at 25s |
| In-memory rate limiter resets on server restart | Low | Acceptable for hackathon; use Redis in production |
| Wispr does not return detected language code | Low | Default to `en-IN`; user can switch language manually |

---

## Manual Actions Required (User)

1. **Set `WISPR_API_KEY`** in `.env.local` to enable Tier-1 streaming STT (optional but recommended)
2. **Set `SARVAM_API_KEY`** and **`GEMINI_API_KEY`** in `.env.local` for full voice + LLM functionality
3. **Run Supabase SQL** (`supabase/schema.sql` then `supabase/seed.sql`) in the Supabase dashboard
4. **Enable Supabase Realtime** on `tickets`, `clusters`, `ticket_events` tables
5. **Test voice in desktop Chrome** at `localhost:3000` (mic requires HTTPS or localhost)
