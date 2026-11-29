"use client";

/**
 * app/debug/voice/page.tsx
 * ============================================================
 * Dev-only voice debug page. Disabled in production unless
 * NEXT_PUBLIC_SHOW_DEBUG_VOICE=true is set.
 *
 * Tests each stage of the voice pipeline with pass/fail + latency:
 *   1. Mic permission
 *   2. Record (5s clip)
 *   3. STT — runs the recorded clip through each configured provider
 *   4. LLM slot extraction
 *   5. TTS synthesis
 *   6. Audio playback
 *
 * Side-by-side comparison: same recorded clip through Wispr, Sarvam, Browser.
 * ============================================================
 */

import { useState, useRef, useCallback } from "react";

type StageStatus = "idle" | "running" | "pass" | "fail" | "skipped";

interface StageResult {
  status: StageStatus;
  latencyMs?: number;
  detail?: string;
  error?: string;
}

interface ProviderResult {
  provider: string;
  transcript: string;
  latencyMs: number;
  error?: string;
}

function StatusBadge({ status }: { status: StageStatus }) {
  const colors: Record<StageStatus, string> = {
    idle: "bg-gray-100 text-gray-500",
    running: "bg-blue-100 text-blue-700 animate-pulse",
    pass: "bg-green-100 text-green-700",
    fail: "bg-red-100 text-red-700",
    skipped: "bg-yellow-100 text-yellow-700",
  };
  const labels: Record<StageStatus, string> = {
    idle: "IDLE",
    running: "RUNNING…",
    pass: "PASS",
    fail: "FAIL",
    skipped: "SKIPPED",
  };
  return (
    <span className={`px-2 py-0.5 rounded text-xs font-mono font-bold ${colors[status]}`}>
      {labels[status]}
    </span>
  );
}

function Stage({
  number,
  name,
  result,
}: {
  number: number;
  name: string;
  result: StageResult;
}) {
  return (
    <div className="flex items-start gap-4 p-4 rounded-lg border border-gray-200 bg-white">
      <div className="w-8 h-8 rounded-full bg-gray-800 text-white flex items-center justify-center text-sm font-bold shrink-0">
        {number}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-3 mb-1">
          <span className="font-semibold text-gray-900">{name}</span>
          <StatusBadge status={result.status} />
          {result.latencyMs !== undefined && (
            <span className="text-xs text-gray-400 font-mono">{result.latencyMs}ms</span>
          )}
        </div>
        {result.detail && (
          <p className="text-sm text-gray-600 font-mono break-all">{result.detail}</p>
        )}
        {result.error && (
          <p className="text-sm text-red-600 font-mono break-all">❌ {result.error}</p>
        )}
      </div>
    </div>
  );
}

export default function DebugVoicePage() {
  const showDebug = process.env.NEXT_PUBLIC_SHOW_DEBUG_VOICE === "true";

  const [stages, setStages] = useState<Record<string, StageResult>>({
    mic: { status: "idle" },
    record: { status: "idle" },
    stt: { status: "idle" },
    llm: { status: "idle" },
    tts: { status: "idle" },
    playback: { status: "idle" },
  });

  const [providerComparison, setProviderComparison] = useState<ProviderResult[]>([]);
  const [recordedAudio, setRecordedAudio] = useState<{ base64: string; mimeType: string } | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [ttsAudio, setTtsAudio] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const updateStage = useCallback((stage: string, result: StageResult) => {
    setStages((prev) => ({ ...prev, [stage]: result }));
  }, []);

  const runFullTest = useCallback(async () => {
    if (isRunning) return;
    setIsRunning(true);
    setProviderComparison([]);
    setTtsAudio(null);

    // Reset all stages
    const idle: StageResult = { status: "idle" };
    setStages({
      mic: idle, record: idle, stt: idle, llm: idle, tts: idle, playback: idle,
    });

    // ── STAGE 1: Mic permission ─────────────────────────────
    updateStage("mic", { status: "running" });
    let stream: MediaStream;
    try {
      const t0 = performance.now();
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      updateStage("mic", { status: "pass", latencyMs: Math.round(performance.now() - t0), detail: "getUserMedia granted" });
    } catch (err) {
      updateStage("mic", { status: "fail", error: `${err}` });
      setIsRunning(false);
      return;
    }

    // ── STAGE 2: Record 4s clip ─────────────────────────────
    updateStage("record", { status: "running", detail: "Recording 4 seconds… speak now" });
    let audioBase64 = "";
    let mimeType = "";
    try {
      const t0 = performance.now();
      const supportedMime = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ].find((m) => MediaRecorder.isTypeSupported(m)) ?? "";

      mimeType = supportedMime;
      const chunks: Blob[] = [];
      const mr = new MediaRecorder(stream, supportedMime ? { mimeType: supportedMime } : {});
      mediaRecorderRef.current = mr;
      mr.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };

      await new Promise<void>((resolve, reject) => {
        mr.onerror = (e) => reject(e);
        mr.onstop = () => resolve();
        mr.start(100);
        setTimeout(() => mr.stop(), 4000);
      });

      const blob = new Blob(chunks, { type: mimeType || "audio/webm" });
      const arrayBuffer = await blob.arrayBuffer();
      audioBase64 = Buffer.from(arrayBuffer).toString("base64");
      setRecordedAudio({ base64: audioBase64, mimeType: mimeType || "audio/webm" });

      // Stop all tracks
      stream.getTracks().forEach((t) => t.stop());

      updateStage("record", {
        status: "pass",
        latencyMs: Math.round(performance.now() - t0),
        detail: `${blob.size} bytes, mimeType: ${mimeType || "audio/webm"}`,
      });
    } catch (err) {
      updateStage("record", { status: "fail", error: `${err}` });
      stream.getTracks().forEach((t) => t.stop());
      setIsRunning(false);
      return;
    }

    // ── STAGE 3: STT (primary provider + comparison) ───────
    updateStage("stt", { status: "running" });
    let primaryTranscript = "";
    try {
      const t0 = performance.now();
      const res = await fetch("/api/voice/stt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ audioBase64, mimeType, languageHint: "hi-IN" }),
      });
      const data = await res.json();
      const latencyMs = Math.round(performance.now() - t0);
      primaryTranscript = data.transcript ?? "";
      updateStage("stt", {
        status: data.provider === "browser_fallback" ? "skipped" : "pass",
        latencyMs,
        detail: `[${data.provider}] "${primaryTranscript}" ${data.fallbackReason ? "→ " + data.fallbackReason : ""}`,
      });

      // Run comparison (Sarvam)
      runProviderComparison(audioBase64, mimeType);
    } catch (err) {
      updateStage("stt", { status: "fail", error: `${err}` });
    }

    // ── STAGE 4: LLM slot extraction ───────────────────────
    updateStage("llm", { status: "running" });
    let readbackText = "";
    try {
      const t0 = performance.now();
      const testTranscript = primaryTranscript || "पानी नहीं आ रहा नेरुल में तीन दिन से";
      const res = await fetch("/api/llm/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript: testTranscript, language: "hi-IN", mode: "extract" }),
      });
      const data = await res.json();
      const latencyMs = Math.round(performance.now() - t0);
      readbackText = data.readbackText ?? "आपकी शिकायत दर्ज की जा रही है।";
      updateStage("llm", {
        status: "pass",
        latencyMs,
        detail: `Slots: ${JSON.stringify(data.slots ?? {})}`,
      });
    } catch (err) {
      updateStage("llm", { status: "fail", error: `${err}` });
      readbackText = "नमस्ते, आपकी शिकायत दर्ज की जा रही है।";
    }

    // ── STAGE 5: TTS synthesis ─────────────────────────────
    updateStage("tts", { status: "running" });
    try {
      const t0 = performance.now();
      const res = await fetch("/api/voice/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: readbackText, language: "hi-IN", speed: 0.9 }),
      });
      const data = await res.json();
      const latencyMs = Math.round(performance.now() - t0);

      if (data.audioBase64) {
        setTtsAudio(data.audioBase64);
        updateStage("tts", { status: "pass", latencyMs, detail: `[${data.provider}] ${data.fromCache ? "(cached)" : "(fresh)"} ${data.mimeType}` });
      } else {
        updateStage("tts", { status: "skipped", latencyMs, detail: `[${data.provider}] ${data.fallbackReason}` });
      }
    } catch (err) {
      updateStage("tts", { status: "fail", error: `${err}` });
    }

    // ── STAGE 6: Playback ──────────────────────────────────
    updateStage("playback", { status: "running" });
    try {
      if (ttsAudio || stages.tts.status === "pass") {
        // Will be played by user clicking the audio element
        updateStage("playback", { status: "pass", detail: "Audio ready — click play button below" });
      } else {
        updateStage("playback", { status: "skipped", detail: "No TTS audio (browser SpeechSynthesis will be used instead)" });
      }
    } catch (err) {
      updateStage("playback", { status: "fail", error: `${err}` });
    }

    setIsRunning(false);
  }, [isRunning, stages.tts.status, ttsAudio, updateStage]);

  const runProviderComparison = useCallback(async (audioBase64: string, mimeType: string) => {
    const providers = [
      { name: "sarvam", label: "Sarvam Saaras v3" },
      { name: "browser", label: "Browser WebSpeech" },
    ];

    const results: ProviderResult[] = [];
    for (const { name, label } of providers) {
      try {
        const t0 = performance.now();
        const res = await fetch("/api/voice/stt", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ audioBase64, mimeType, languageHint: "hi-IN" }),
        });
        const data = await res.json();
        results.push({
          provider: label,
          transcript: data.transcript ?? "(browser fallback signal)",
          latencyMs: Math.round(performance.now() - t0),
        });
      } catch (err) {
        results.push({
          provider: label,
          transcript: "",
          latencyMs: 0,
          error: `${err}`,
        });
      }
    }
    setProviderComparison(results);
  }, []);

  if (!showDebug) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="text-6xl mb-4">🔒</div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Debug page disabled</h1>
          <p className="text-gray-500">
            Set <code className="bg-gray-100 px-1 rounded">NEXT_PUBLIC_SHOW_DEBUG_VOICE=true</code> in your{" "}
            <code className="bg-gray-100 px-1 rounded">.env.local</code> to enable.
          </p>
        </div>
      </div>
    );
  }

  const stageList = [
    { key: "mic", name: "Mic Permission (getUserMedia)" },
    { key: "record", name: "Record Audio Clip (4s)" },
    { key: "stt", name: "STT Transcription (primary provider)" },
    { key: "llm", name: "LLM Slot Extraction (Gemini)" },
    { key: "tts", name: "TTS Synthesis (Sarvam Bulbul)" },
    { key: "playback", name: "Audio Playback" },
  ];

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-3xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <span className="bg-orange-100 text-orange-700 text-xs font-bold px-2 py-1 rounded">DEV ONLY</span>
            <h1 className="text-2xl font-bold text-gray-900">Awaaz Voice Debug</h1>
          </div>
          <p className="text-gray-500 text-sm">
            Tests each stage of the voice pipeline with pass/fail and latency. Speak Hindi when prompted.
          </p>
        </div>

        {/* Run button */}
        <button
          onClick={runFullTest}
          disabled={isRunning}
          className="mb-6 px-6 py-3 bg-gray-900 text-white rounded-lg font-semibold disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-700 transition-colors"
        >
          {isRunning ? "⏳ Running tests…" : "▶ Run Full Pipeline Test"}
        </button>

        {/* Stage results */}
        <div className="space-y-3 mb-8">
          {stageList.map((s, i) => (
            <Stage
              key={s.key}
              number={i + 1}
              name={s.name}
              result={stages[s.key]}
            />
          ))}
        </div>

        {/* TTS audio player */}
        {ttsAudio && (
          <div className="mb-8 p-4 bg-white rounded-lg border border-gray-200">
            <h2 className="font-semibold text-gray-900 mb-2">🔊 TTS Audio</h2>
            <audio
              controls
              src={`data:audio/mpeg;base64,${ttsAudio}`}
              className="w-full"
            />
          </div>
        )}

        {/* Provider comparison */}
        {providerComparison.length > 0 && (
          <div className="p-4 bg-white rounded-lg border border-gray-200">
            <h2 className="font-semibold text-gray-900 mb-3">🔁 STT Provider Comparison (same clip)</h2>
            <div className="space-y-3">
              {providerComparison.map((r) => (
                <div key={r.provider} className="flex items-start gap-3">
                  <span className="text-xs font-mono font-bold text-gray-500 w-32 shrink-0 pt-0.5">{r.provider}</span>
                  <div className="flex-1">
                    {r.error ? (
                      <span className="text-red-600 text-sm font-mono">❌ {r.error}</span>
                    ) : (
                      <span className="text-gray-900 text-sm">
                        &ldquo;{r.transcript}&rdquo;{" "}
                        <span className="text-gray-400 text-xs font-mono">{r.latencyMs}ms</span>
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Env status */}
        <div className="mt-8 p-4 bg-gray-900 text-green-400 rounded-lg font-mono text-sm">
          <div className="font-bold text-white mb-2">ENV STATUS</div>
          <div>WISPR_API_KEY: {process.env.NEXT_PUBLIC_SHOW_DEBUG_VOICE ? "(server-side — check /api/health)" : "hidden"}</div>
          <div>SARVAM_API_KEY: (server-side — check /api/health)</div>
          <div>GEMINI_API_KEY: (server-side — check /api/health)</div>
          <div className="mt-2">
            <a href="/api/health" className="text-blue-400 underline">/api/health</a>
            {" "}→ provider status JSON
          </div>
        </div>
      </div>
    </div>
  );
}
