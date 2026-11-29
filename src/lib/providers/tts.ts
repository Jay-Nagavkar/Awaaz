/**
 * src/lib/providers/tts.ts
 * ============================================================
 * TTS Provider interface + factory.
 * Chosen by env: TTS_PROVIDER = sarvam | browser
 * Default: sarvam if SARVAM_API_KEY exists, else browser
 * ============================================================
 */

export type TTSLanguage = "en-IN" | "hi-IN" | "mr-IN";

export interface TTSResult {
  audioBase64: string | null;
  mimeType: string | null;
  provider: "sarvam" | "browser";
  fromCache: boolean;
  /** Returned when provider is 'browser' so client can speak via SpeechSynthesis */
  text?: string;
  language?: TTSLanguage;
  fallbackReason?: string;
}

/** Common interface that all TTS providers must implement */
export interface TTSProvider {
  readonly name: "sarvam" | "browser";
  synthesize(
    text: string,
    language: TTSLanguage,
    speed: number,
    cacheKey?: string
  ): Promise<TTSResult>;
}

/**
 * Resolve which TTS provider to use server-side.
 */
export function resolveTTSProvider(): "sarvam" | "browser" {
  const explicit = process.env.TTS_PROVIDER?.toLowerCase();
  if (explicit === "sarvam" || explicit === "browser") return explicit;
  if (process.env.SARVAM_API_KEY) return "sarvam";
  return "browser";
}
