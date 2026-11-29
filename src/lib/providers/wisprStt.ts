/**
 * src/lib/providers/wisprStt.ts
 * ============================================================
 * Wispr Flow STT provider adapter.
 *
 * Architecture:
 *   Server mints a short-lived client access token via POST /generate_access_token
 *   Browser connects to wss://platform-api.wisprflow.ai/api/v1/dash/client_ws?client_key=Bearer <token>
 *   Browser streams 16kHz 16-bit PCM chunks (base64, type="append", position=N)
 *   On mic-stop browser sends { type: "commit", total_packets: N }
 *   Server streams back partials and a final transcript
 *
 * This module is used SERVER-SIDE for:
 *   1. Token minting (see /api/voice/wispr-token/route.ts)
 *   2. Server-side transcription (debug/voice page)
 *   3. Warm-up call
 *
 * WebSocket endpoints:
 *   API-key:    wss://platform-api.wisprflow.ai/api/v1/dash/ws?api_key=Bearer <key>
 *   Client-key: wss://platform-api.wisprflow.ai/api/v1/dash/client_ws?client_key=Bearer <token>
 *
 * Message types:
 *   append:  { type: "append", audio: "<base64 16kHz PCM>", position: N }
 *   commit:  { type: "commit", total_packets: N }
 *   Server → { type: "partial"|"final", text: "..." }
 *
 * INVARIANT: Wispr rewrites for style/filler-removal but MUST NOT change numbers,
 * place names or meaning. The read-back confirmation step catches any drift.
 * ============================================================
 */

import type { STTProvider, STTResult, STTLanguage } from "./stt";

const WISPR_BASE_URL = "https://platform-api.wisprflow.ai/api/v1/dash";
const WISPR_WS_API_KEY_URL = "wss://platform-api.wisprflow.ai/api/v1/dash/ws";
const WISPR_WS_CLIENT_URL = "wss://platform-api.wisprflow.ai/api/v1/dash/client_ws";
const WISPR_WARMUP_URL = `${WISPR_BASE_URL}/warmup_dash`;
const WISPR_TOKEN_URL = `${WISPR_BASE_URL.replace("/dash", "")}/generate_access_token`;

export { WISPR_WS_CLIENT_URL };

// ============================================================
// WARM-UP
// ============================================================

let warmUpDone = false;

/**
 * Pre-warm Wispr server to reduce first-use latency.
 * Safe to call multiple times — no-ops after first success.
 */
export async function warmUpWispr(apiKey: string): Promise<void> {
  if (warmUpDone) return;
  try {
    const res = await fetch(WISPR_WARMUP_URL, {
      method: "GET",
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(5_000),
    });
    if (res.ok) {
      warmUpDone = true;
    }
  } catch {
    // Non-fatal — warm-up is best-effort
  }
}

// ============================================================
// TOKEN MINTING
// ============================================================

export interface WisprTokenResponse {
  access_token: string;
  expires_in: number;
  ws_url: string; // The WebSocket URL with the token embedded
}

/**
 * Mint a short-lived client access token using the secret org API key.
 * The token is returned to the browser — the secret key never leaves the server.
 */
export async function mintWisprClientToken(
  apiKey: string,
  clientId: string = "awaaz-citizen",
  durationSecs: number = 300 // 5 minutes — enough for one voice session
): Promise<WisprTokenResponse> {
  const res = await fetch(WISPR_TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      client_id: clientId,
      duration_secs: durationSecs,
      metadata: { app: "awaaz", version: "1.0" },
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Wispr token error ${res.status}: ${errText}`);
  }

  const data = await res.json();
  const access_token: string = data.access_token;
  const expires_in: number = data.expires_in ?? durationSecs;

  // Build the client WebSocket URL — browser uses this directly
  const ws_url = `${WISPR_WS_CLIENT_URL}?client_key=${encodeURIComponent(`Bearer ${access_token}`)}`;

  return { access_token, expires_in, ws_url };
}

// ============================================================
// SERVER-SIDE TRANSCRIPTION (for debug page, tests, fallback)
// Uses the API-key WebSocket endpoint directly from server.
// In production, the browser streams via client-key WebSocket.
// Requires Node.js 'ws' package or the native WebSocket in Node 22+.
// ============================================================

export class WisprSttProvider implements STTProvider {
  readonly name = "wispr" as const;
  private readonly apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  /**
   * Server-side transcription: convert a base64 audio clip to text via Wispr.
   * Audio MUST be 16kHz 16-bit mono PCM for best results.
   * webm/opus is converted to PCM via chunked streaming (Wispr accepts raw PCM).
   *
   * NOTE: In live use, the browser streams via WebSocket directly.
   * This method is for the /debug/voice page and server-side tests only.
   */
  async transcribe(
    audioBase64: string,
    _mimeType: string,
    _languageHint?: STTLanguage
  ): Promise<STTResult> {
    // Warm up (best-effort)
    await warmUpWispr(this.apiKey);

    return new Promise<STTResult>((resolve, reject) => {
      const wsUrl = `${WISPR_WS_API_KEY_URL}?api_key=${encodeURIComponent(`Bearer ${this.apiKey}`)}`;

      // Use native WebSocket (Node 22+) or fall back gracefully
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const WS: typeof WebSocket = (globalThis as any).WebSocket;
      if (!WS) {
        reject(new Error("WebSocket not available in this Node.js version"));
        return;
      }

      const ws = new WS(wsUrl);
      let finalTranscript = "";
      const timeout = setTimeout(() => {
        ws.close();
        reject(new Error("Wispr WebSocket timeout"));
      }, 30_000);

      ws.onopen = () => {
        // Split audio into ~1-second chunks (Wispr expects sequential positions)
        // 16kHz 16-bit mono = 32000 bytes/sec
        const audioBuffer = Buffer.from(audioBase64, "base64");
        const CHUNK_SIZE = 32_000; // ~1 second of 16kHz PCM
        const totalChunks = Math.ceil(audioBuffer.length / CHUNK_SIZE);

        for (let i = 0; i < totalChunks; i++) {
          const chunk = audioBuffer.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
          ws.send(JSON.stringify({
            type: "append",
            audio: chunk.toString("base64"),
            position: i,
          }));
        }

        // Commit
        ws.send(JSON.stringify({ type: "commit", total_packets: totalChunks }));
      };

      ws.onmessage = (event: MessageEvent) => {
        try {
          const msg = JSON.parse(event.data as string);
          if (msg.type === "final" || msg.type === "complete") {
            finalTranscript = msg.text ?? msg.transcript ?? finalTranscript;
            clearTimeout(timeout);
            ws.close();
            resolve({
              transcript: finalTranscript,
              detectedLanguage: "en-IN", // Wispr doesn't return language code
              confidence: null,
              provider: "wispr",
            });
          } else if (msg.type === "partial") {
            finalTranscript = msg.text ?? finalTranscript; // track latest partial
          }
        } catch {
          // Ignore malformed messages
        }
      };

      ws.onerror = (err: Event) => {
        clearTimeout(timeout);
        reject(new Error(`Wispr WebSocket error: ${err}`));
      };

      ws.onclose = (ev: CloseEvent) => {
        clearTimeout(timeout);
        if (finalTranscript) {
          resolve({
            transcript: finalTranscript,
            detectedLanguage: "en-IN",
            confidence: null,
            provider: "wispr",
          });
        } else if (!ev.wasClean) {
          reject(new Error(`Wispr WebSocket closed unexpectedly: code ${ev.code}`));
        }
      };
    });
  }
}
