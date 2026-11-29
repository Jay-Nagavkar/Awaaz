/**
 * src/lib/providers/sarvamStt.ts
 * ============================================================
 * Sarvam Saaras v3 STT provider adapter.
 * Used as Tier-2 fallback after Wispr, or primary if no Wispr key.
 *
 * API: POST https://api.sarvam.ai/speech-to-text
 * Auth: api-subscription-key header
 * Accepts: audio/webm, audio/wav, audio/mp4 (clips < 30s)
 * ============================================================
 */

import type { STTProvider, STTResult, STTLanguage } from "./stt";

const SARVAM_STT_URL = "https://api.sarvam.ai/speech-to-text";

const SARVAM_LANG_MAP: Record<STTLanguage, string> = {
  "en-IN": "en-IN",
  "hi-IN": "hi-IN",
  "mr-IN": "mr-IN",
};

export class SarvamSttProvider implements STTProvider {
  readonly name = "sarvam" as const;
  private readonly apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  async transcribe(
    audioBase64: string,
    mimeType: string,
    languageHint?: STTLanguage
  ): Promise<STTResult> {
    const audioBuffer = Buffer.from(audioBase64, "base64");
    const formData = new FormData();
    const audioBlob = new Blob([audioBuffer], { type: mimeType });

    // Sarvam expects the file extension to match the mime type
    const ext = mimeType.includes("webm")
      ? "webm"
      : mimeType.includes("wav")
      ? "wav"
      : mimeType.includes("mp4")
      ? "mp4"
      : "webm";

    formData.append("file", audioBlob, `audio.${ext}`);
    formData.append("model", "saaras:v3");
    formData.append("with_disfluencies", "false");

    if (languageHint && SARVAM_LANG_MAP[languageHint]) {
      formData.append("language_code", SARVAM_LANG_MAP[languageHint]);
    }

    const response = await fetch(SARVAM_STT_URL, {
      method: "POST",
      headers: { "api-subscription-key": this.apiKey },
      body: formData,
      signal: AbortSignal.timeout(25_000),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Sarvam STT ${response.status}: ${errText}`);
    }

    const data = await response.json();
    const transcript: string = data.transcript ?? "";
    const detectedLangRaw: string = data.language_code ?? languageHint ?? "en-IN";
    const detectedLanguage = (
      (["en-IN", "hi-IN", "mr-IN"].includes(detectedLangRaw) ? detectedLangRaw : languageHint ?? "en-IN")
    ) as STTLanguage;

    return {
      transcript,
      detectedLanguage,
      confidence: null,
      provider: "sarvam",
    };
  }
}
