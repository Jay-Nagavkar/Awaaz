/**
 * src/lib/providers/stt.ts
 * ============================================================
 * STT Provider interface + factory.
 * Chosen by env: STT_PROVIDER = wispr | sarvam | browser
 * Default: wispr if WISPR_API_KEY exists, else sarvam if SARVAM_API_KEY exists, else browser
 * ============================================================
 */

export type STTLanguage = "en-IN" | "hi-IN" | "mr-IN";

export interface STTResult {
  transcript: string;
  detectedLanguage: STTLanguage;
  confidence: number | null;
  provider: "wispr" | "sarvam" | "browser";
  partial?: boolean;
}

export interface STTError {
  code: "rate_limit" | "auth" | "network" | "timeout" | "unsupported" | "empty_audio";
  message: string;
  retryable: boolean;
}

/** Common interface that all STT providers must implement */
export interface STTProvider {
  readonly name: "wispr" | "sarvam" | "browser";
  /**
   * Transcribe a base64-encoded audio clip.
   * Throws STTError on unrecoverable failure.
   */
  transcribe(
    audioBase64: string,
    mimeType: string,
    languageHint?: STTLanguage
  ): Promise<STTResult>;
}

/**
 * Resolve which provider to use server-side.
 * Priority: STT_PROVIDER env > key-based auto-select.
 */
export function resolveSTTProvider(): "wispr" | "sarvam" | "browser" {
  const explicit = process.env.STT_PROVIDER?.toLowerCase();
  if (explicit === "wispr" || explicit === "sarvam" || explicit === "browser") {
    return explicit;
  }
  // Auto-select based on available keys
  if (process.env.WISPR_API_KEY) return "wispr";
  if (process.env.SARVAM_API_KEY) return "sarvam";
  return "browser";
}
