"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import type {
  Language,
  OrbState,
  ConversationState,
  SlotData,
  Ticket,
  Cluster,
  IssueCategory,
  StoryPreset,
} from "@/src/types/awaaz";
import {
  createInitialState,
  transition,
  getStatePrompt,
  STATIC_PROMPTS,
  STORY_PRESETS,
  detectUrgencyKeywords,
  formatCodeForSpeech,
  inferIssueCategory,
} from "@/src/lib/stateMachine";
import { matchLandmark } from "@/src/lib/landmarks";
import { findMatchingCluster } from "@/src/lib/clustering";

// ============================================================
// BROWSER SPEECH API TYPES
// ============================================================

interface BrowserSpeechRecognition extends EventTarget {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onresult: ((event: any) => void) | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onerror: ((event: any) => void) | null;
  onend: (() => void) | null;
}

function getSpeechRecognitionCtor(): (new () => BrowserSpeechRecognition) | null {
  if (typeof window === "undefined") return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const w = window as any;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

// ============================================================
// HOOK OPTIONS & RETURN TYPE
// ============================================================

export interface UseVoiceSessionOptions {
  initialLanguage?: Language;
  clusters?: Cluster[];
  onTicketFiled?: (ticket: Ticket) => void;
  onTicketDeleted?: (ticketId: string) => void;
}

export interface VoiceSessionHook {
  orbState: OrbState;
  language: Language;
  setLanguage: (lang: Language) => void;
  conversation: ConversationState;
  transcript: string;
  setTranscript: (text: string) => void;
  assistantMessage: string;
  audioLevel: number;
  errorCount: number;
  showTapAPicture: boolean;
  setShowTapAPicture: (show: boolean) => void;
  emergencyDetected: boolean;
  emergencyKeywords: string[];
  landmarkMatched?: string;
  matchedWardId?: string;
  matchedCluster?: Cluster;
  filedTicket: Ticket | null;
  isProcessing: boolean;
  ttsProvider: "sarvam" | "browser_fallback";
  sttProvider: "sarvam" | "browser_fallback";

  // Actions
  startOrToggleVoice: () => void;
  startRecording: () => void;
  stopRecording: () => void;
  processTranscriptInput: (text: string) => Promise<void>;
  confirmYes: () => Promise<void>;
  confirmNo: () => Promise<void>;
  joinDuplicateCluster: (join: boolean) => Promise<void>;
  selectTapAPicture: (category: IssueCategory, label: string) => Promise<void>;
  updateSlot: (field: keyof SlotData, value: unknown) => void;
  runStoryPreset: (presetId: StoryPreset["id"]) => Promise<void>;
  runSameTicketLanguageTest: (lang: Language) => Promise<void>;
  deleteFiledComplaint: () => Promise<void>;
  resetSession: () => void;
  speakText: (text: string, lang?: Language, cacheKey?: string) => Promise<void>;
}

const DEFAULT_WARD_ID = "aaaaaaaa-0001-0001-0001-000000000001"; // Vashi

// ============================================================
// HOOK IMPLEMENTATION
// ============================================================

export function useVoiceSession(
  options: UseVoiceSessionOptions = {}
): VoiceSessionHook {
  const {
    initialLanguage = "en-IN",
    clusters = [],
    onTicketFiled,
    onTicketDeleted,
  } = options;

  const [language, setLanguageState] = useState<Language>(initialLanguage);
  const [orbState, setOrbState] = useState<OrbState>("idle");
  const [conversation, setConversation] = useState<ConversationState>(() =>
    createInitialState(initialLanguage)
  );
  const [transcript, setTranscript] = useState("");
  const [assistantMessage, setAssistantMessage] = useState(
    "Tap the orb or hold Spacebar to start filing your civic complaint."
  );
  const [audioLevel, setAudioLevel] = useState(0);
  const [errorCount, setErrorCount] = useState(0);
  const [showTapAPicture, setShowTapAPicture] = useState(false);
  const [emergencyDetected, setEmergencyDetected] = useState(false);
  const [emergencyKeywords, setEmergencyKeywords] = useState<string[]>([]);
  const [landmarkMatched, setLandmarkMatched] = useState<string | undefined>();
  const [matchedWardId, setMatchedWardId] = useState<string | undefined>();
  const [matchedCluster, setMatchedCluster] = useState<Cluster | undefined>();
  const [filedTicket, setFiledTicket] = useState<Ticket | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [ttsProvider, setTtsProvider] = useState<"sarvam" | "browser_fallback">("sarvam");
  const [sttProvider, setSttProvider] = useState<"sarvam" | "browser_fallback">("sarvam");

  // Refs for audio recording + VAD
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number>(0);
  const currentAudioRef = useRef<HTMLAudioElement | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const conversationRef = useRef(conversation);
  conversationRef.current = conversation;

  const languageRef = useRef(language);
  languageRef.current = language;

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      audioCtxRef.current?.close().catch(() => {});
      currentAudioRef.current?.pause();
      recognitionRef.current?.abort();
    };
  }, []);

  // ============================================================
  // TTS (Tier 1: Sarvam Bulbul -> Tier 2: Browser SpeechSynthesis)
  // ============================================================

  const speakBrowserFallback = useCallback((text: string, lang: Language): Promise<void> => {
    return new Promise((resolve) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        resolve();
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang;
      utterance.rate = 0.9;
      utterance.onend = () => resolve();
      utterance.onerror = () => resolve();
      window.speechSynthesis.speak(utterance);
    });
  }, []);

  const speakText = useCallback(
    async (text: string, lang: Language = languageRef.current, cacheKey?: string) => {
      if (!text.trim()) return;
      setAssistantMessage(text);
      setOrbState("speaking");

      try {
        const res = await fetch("/api/voice/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, language: lang, speed: 0.9, cacheKey }),
        });

        if (res.ok) {
          const data = await res.json();
          if (data.provider === "sarvam" && data.audioBase64) {
            setTtsProvider("sarvam");
            await new Promise<void>((resolve) => {
              const audio = new Audio(`data:${data.mimeType};base64,${data.audioBase64}`);
              currentAudioRef.current = audio;
              audio.onended = () => resolve();
              audio.onerror = () => resolve();
              audio.play().catch(() => resolve());
            });
            setOrbState("idle");
            return;
          }
        }
      } catch {
        // Fall through to browser synthesis
      }

      setTtsProvider("browser_fallback");
      await speakBrowserFallback(text, lang);
      setOrbState("idle");
    },
    [speakBrowserFallback]
  );

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    setConversation((prev) => ({ ...prev, detectedLanguage: lang }));
  }, []);

  // ============================================================
  // FILE TICKET HELPER
  // ============================================================

  const fileComplaint = useCallback(
    async (
      slots: SlotData,
      lang: Language,
      summaryEn: string,
      summaryNative: string,
      joinClusterId?: string
    ) => {
      setIsProcessing(true);
      setOrbState("thinking");

      const rawLandmark = slots.landmark ?? "Navi Mumbai";
      const lmMatch = matchLandmark(rawLandmark);
      const wardId = lmMatch?.wardId ?? matchedWardId ?? DEFAULT_WARD_ID;
      const canonicalLandmark = lmMatch?.canonical ?? landmarkMatched ?? rawLandmark;

      const payload = {
        wardId,
        language: lang,
        issueCategory: slots.issueCategory ?? "other",
        summaryEn,
        summaryNative,
        landmarkRaw: rawLandmark,
        landmarkMatched: canonicalLandmark,
        durationDays: slots.durationDays ?? 1,
        peopleAffected: slots.peopleAffected ?? 1,
        urgency: slots.urgency ?? "normal",
        phoneMasked: slots.phoneMasked,
        clusterId: joinClusterId,
        joinExistingCluster: Boolean(joinClusterId),
      };

      let ticket: Ticket | null = null;

      try {
        const res = await fetch("/api/tickets", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          const data = await res.json();
          ticket = data.ticket as Ticket;
        }
      } catch {
        // Fall back to local simulated ticket if DB isn't connected
      }

      if (!ticket) {
        const fallbackCode = String(Math.floor(100000 + Math.random() * 900000));
        const now = new Date().toISOString();
        ticket = {
          id: crypto.randomUUID ? crypto.randomUUID() : `local-${Date.now()}`,
          ticketCode: fallbackCode,
          clusterId: joinClusterId,
          wardId,
          language: lang,
          issueCategory: payload.issueCategory,
          summaryEn,
          summaryNative,
          landmarkRaw: rawLandmark,
          landmarkMatched: canonicalLandmark,
          durationDays: payload.durationDays,
          peopleAffected: payload.peopleAffected,
          urgency: payload.urgency,
          phoneMasked: payload.phoneMasked,
          status: "open",
          escalationLevel: 0,
          createdAt: now,
          updatedAt: now,
        };
      }

      setFiledTicket(ticket);
      const nextState: ConversationState = {
        ...conversationRef.current,
        id: "FILE_AND_RECEIPT",
        detectedLanguage: lang,
        slots,
      };
      setConversation(nextState);
      onTicketFiled?.(ticket);

      const receiptPrompt = getStatePrompt(nextState, {
        code: ticket.ticketCode,
        codeSpoken: formatCodeForSpeech(ticket.ticketCode),
      });

      setIsProcessing(false);
      await speakText(receiptPrompt, lang);
    },
    [landmarkMatched, matchedWardId, onTicketFiled, speakText]
  );

  // ============================================================
  // PROCESS TRANSCRIPT THROUGH FSM + LLM
  // ============================================================

  const processTranscriptInput = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text) return;

      // Check voice delete command
      if (
        /delete my complaint|मेरी शिकायत हटा|माझी तक्रार हटव/i.test(text) &&
        filedTicket
      ) {
        await deleteFiledComplaint();
        return;
      }

      setTranscript(text);
      setIsProcessing(true);
      setOrbState("thinking");

      const curr = conversationRef.current;
      const activeLang = curr.detectedLanguage ?? languageRef.current;

      // Immediate urgency keyword check
      const urgentHits = detectUrgencyKeywords(text, activeLang);
      if (urgentHits.length > 0) {
        setEmergencyDetected(true);
        setEmergencyKeywords(urgentHits);
      }

      try {
        // State 1: CONSENT_GREET → expect yes/no
        if (curr.id === "CONSENT_GREET") {
          const res = await fetch("/api/llm/extract", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              transcript: text,
              language: activeLang,
              mode: "yesno",
              yesNoContext: "citizen giving consent to record/transcribe civic issue",
            }),
          });
          const yn = res.ok ? await res.json() : { answer: "yes" };
          if (yn.answer === "no") {
            const reset = createInitialState(activeLang);
            setConversation(reset);
            setIsProcessing(false);
            await speakText(
              activeLang === "hi-IN"
                ? "कोई बात नहीं। आप जब चाहें दोबारा शुरू कर सकते हैं।"
                : activeLang === "mr-IN"
                ? "हरकत नाही. तुम्ही हवे तेव्हा पुन्हा सुरू करू शकता."
                : "No problem. You can restart anytime.",
              activeLang
            );
            return;
          }
          const tRes = transition(curr, "CONSENT_GIVEN");
          setConversation(tRes.state);
          setIsProcessing(false);
          await speakText(getStatePrompt(tRes.state), activeLang, tRes.promptKey);
          return;
        }

        // State 2: CHECK_DUPLICATE → expect yes/no
        if (curr.id === "CHECK_DUPLICATE" && matchedCluster) {
          const res = await fetch("/api/llm/extract", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              transcript: text,
              language: activeLang,
              mode: "yesno",
              yesNoContext: "citizen confirming whether to join existing nearby cluster",
            }),
          });
          const yn = res.ok ? await res.json() : { answer: "yes" };
          const shouldJoin = yn.answer === "yes";
          const tRes = transition(
            curr,
            shouldJoin ? "DUPLICATE_FOUND" : "NO_DUPLICATE",
            { duplicateClusterId: shouldJoin ? matchedCluster.id : undefined }
          );
          setConversation(tRes.state);
          const summary =
            `${curr.slots.issueCategory ?? "Issue"} at ${landmarkMatched ?? curr.slots.landmark ?? "area"}` +
            ` (${curr.slots.durationDays ?? "?"} days, ~${curr.slots.peopleAffected ?? "?"} people)`;
          setIsProcessing(false);
          await speakText(getStatePrompt(tRes.state, { summary }), activeLang);
          return;
        }

        // State 3: READ_BACK_CONFIRM → expect yes/no
        if (curr.id === "READ_BACK_CONFIRM") {
          const res = await fetch("/api/llm/extract", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              transcript: text,
              language: activeLang,
              mode: "yesno",
              yesNoContext: "citizen confirming read-back summary to file ticket",
            }),
          });
          const yn = res.ok ? await res.json() : { answer: "yes" };

          if (yn.answer === "yes") {
            const summaryEn = `${curr.slots.issueCategory ?? "issue"} at ${
              landmarkMatched ?? curr.slots.landmark ?? "area"
            } for ${curr.slots.durationDays ?? "?"} days affecting ${
              curr.slots.peopleAffected ?? "?"
            } people.`;
            setIsProcessing(false);
            await fileComplaint(
              curr.slots,
              activeLang,
              summaryEn,
              summaryEn,
              curr.duplicateClusterId
            );
            return;
          }

          if (yn.answer === "no") {
            const tRes = transition(curr, "USER_REJECTED");
            setConversation(tRes.state);
            setIsProcessing(false);
            await speakText(
              activeLang === "hi-IN"
                ? "कृपया बताएं कौन-सी जानकारी बदलनी है — स्थान, दिन, या प्रभावित लोग?"
                : activeLang === "mr-IN"
                ? "कृपया सांगा कोणती माहिती बदलायची आहे — ठिकाण, दिवस, किंवा प्रभावित लोक?"
                : "Which detail should I fix — location, days, or people affected?",
              activeLang
            );
            return;
          }
        }

        // State 4: LISTEN_ISSUE / ASK_MISSING_FIELD / FIX_FIELD / IDLE → extract slots via LLM
        const extractRes = await fetch("/api/llm/extract", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            transcript: text,
            language: activeLang,
            currentSlots: curr.slots,
            mode: "extract",
          }),
        });

        let extractedSlots: SlotData = { ...curr.slots };
        let detectedLang: Language = activeLang;
        let summaryNative = text;
        let lmCanonical: string | undefined;
        let lmWardId: string | undefined;

        if (extractRes.ok) {
          const data = await extractRes.json();
          extractedSlots = { ...curr.slots, ...data.slots };
          detectedLang = data.detectedLanguage ?? activeLang;
          summaryNative = data.summaryNative ?? text;
          lmCanonical = data.landmarkMatched;
          lmWardId = data.landmarkWardId;
          if (data.isUrgent) {
            setEmergencyDetected(true);
            if (Array.isArray(data.urgencyKeywords)) {
              setEmergencyKeywords((prev) =>
                Array.from(new Set([...prev, ...data.urgencyKeywords]))
              );
            }
          }
        } else {
          // Local rule fallback if API unavailable
          if (!extractedSlots.issueCategory) {
            extractedSlots.issueCategory = inferIssueCategory(text);
          }
          if (!extractedSlots.landmark) {
            extractedSlots.landmark = text.slice(0, 80);
          }
        }

        if (extractedSlots.landmark && !lmCanonical) {
          const localLm = matchLandmark(extractedSlots.landmark);
          if (localLm) {
            lmCanonical = localLm.canonical;
            lmWardId = localLm.wardId;
          }
        }

        if (lmCanonical) setLandmarkMatched(lmCanonical);
        if (lmWardId) setMatchedWardId(lmWardId);
        if (detectedLang !== languageRef.current) setLanguageState(detectedLang);

        // Determine FSM transition
        const activeState =
          curr.id === "IDLE" || curr.id === "FILE_AND_RECEIPT"
            ? { ...curr, id: "LISTEN_ISSUE" as const, detectedLanguage: detectedLang }
            : { ...curr, detectedLanguage: detectedLang };

        const event =
          activeState.id === "LISTEN_ISSUE"
            ? "ISSUE_CAPTURED"
            : activeState.id === "FIX_FIELD"
            ? "FIELD_FIXED"
            : "FIELD_ANSWERED";

        const tRes = transition(activeState, event, {
          slots: extractedSlots,
          detectedLanguage: detectedLang,
        });

        let finalState = tRes.state;

        // If we just landed on CHECK_DUPLICATE, check active clusters
        if (finalState.id === "CHECK_DUPLICATE") {
          const targetWard = lmWardId ?? matchedWardId ?? DEFAULT_WARD_ID;
          const targetCat = finalState.slots.issueCategory ?? "other";
          const targetLm = lmCanonical ?? finalState.slots.landmark ?? "";

          const dup = findMatchingCluster(clusters, targetWard, targetCat, targetLm);
          if (dup.matched && dup.cluster) {
            setMatchedCluster(dup.cluster);
            setConversation(finalState);
            setIsProcessing(false);
            await speakText(
              STATIC_PROMPTS.duplicate_found[detectedLang],
              detectedLang,
              "duplicate_found"
            );
            return;
          } else {
            // No duplicate found → skip straight to READ_BACK_CONFIRM
            const skipRes = transition(finalState, "NO_DUPLICATE");
            finalState = skipRes.state;
          }
        }

        setConversation(finalState);
        setIsProcessing(false);

        if (finalState.id === "READ_BACK_CONFIRM") {
          const prompt = getStatePrompt(finalState, { summary: summaryNative });
          await speakText(prompt, detectedLang);
        } else {
          await speakText(getStatePrompt(finalState), detectedLang, tRes.promptKey);
        }
      } catch (err) {
        console.error("[useVoiceSession] processTranscriptInput error:", err);
        const nextErrCount = errorCount + 1;
        setErrorCount(nextErrCount);
        if (nextErrCount >= 2) {
          setShowTapAPicture(true);
        }
        setIsProcessing(false);
        await speakText(
          STATIC_PROMPTS.retry_noisy[activeLang],
          activeLang,
          "retry_noisy"
        );
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [clusters, errorCount, fileComplaint, filedTicket, landmarkMatched, matchedCluster, matchedWardId, speakText]
  );

  // ============================================================
  // RECORDING (MediaRecorder + Web Audio VAD -> /api/voice/stt)
  // ============================================================

  const stopRecording = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    setAudioLevel(0);

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }

    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const startBrowserRecognition = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setErrorCount((c) => {
        const next = c + 1;
        if (next >= 2) setShowTapAPicture(true);
        return next;
      });
      setOrbState("idle");
      setAssistantMessage(
        "Microphone recognition unavailable in this browser. Please click Edit to type or use Tap-a-Picture."
      );
      return;
    }

    setSttProvider("browser_fallback");
    const rec = new Ctor();
    rec.lang = languageRef.current;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.continuous = false;

    let finalStr = "";
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    rec.onresult = (event: any) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        if (res.isFinal) {
          finalStr += res[0].transcript + " ";
        } else {
          interim += res[0].transcript;
        }
      }
      setTranscript((finalStr + interim).trim());
    };

    rec.onerror = () => {
      setOrbState("idle");
      setErrorCount((c) => {
        const next = c + 1;
        if (next >= 2) setShowTapAPicture(true);
        return next;
      });
      speakText(STATIC_PROMPTS.retry_silence[languageRef.current], languageRef.current, "retry_silence");
    };

    rec.onend = () => {
      recognitionRef.current = null;
      if (finalStr.trim()) {
        processTranscriptInput(finalStr.trim());
      } else {
        setOrbState("idle");
      }
    };

    recognitionRef.current = rec;
    setOrbState("listening");
    rec.start();
  }, [processTranscriptInput, speakText]);

  const startRecording = useCallback(async () => {
    if (orbState === "listening" || isProcessing) return;

    // If IDLE, advance to CONSENT_GREET first or start listening directly
    if (conversationRef.current.id === "IDLE") {
      const tRes = transition(conversationRef.current, "START");
      setConversation(tRes.state);
    }

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      startBrowserRecognition();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      // Setup Web Audio AnalyserNode for live audioLevel & VAD
      const audioCtx = new AudioContext();
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analyserRef.current = analyser;

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      let silenceStart = performance.now();
      let heardSpeech = false;

      const tickVAD = () => {
        analyser.getByteFrequencyData(dataArray);
        const avg = dataArray.reduce((sum, v) => sum + v, 0) / dataArray.length;
        const normalized = Math.min(1, avg / 90);
        setAudioLevel(normalized);

        if (normalized > 0.12) {
          heardSpeech = true;
          silenceStart = performance.now();
        } else {
          const silentMs = performance.now() - silenceStart;
          if (heardSpeech && silentMs > 2200) {
            stopRecording();
            return;
          }
          if (!heardSpeech && silentMs > 5000) {
            stopRecording();
            return;
          }
        }
        rafRef.current = requestAnimationFrame(tickVAD);
      };

      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";
      const recorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        cancelAnimationFrame(rafRef.current);
        setAudioLevel(0);
        audioCtx.close().catch(() => {});

        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        if (blob.size < 800 || !heardSpeech) {
          const nextErr = errorCount + 1;
          setErrorCount(nextErr);
          if (nextErr >= 2) setShowTapAPicture(true);
          await speakText(
            STATIC_PROMPTS.retry_silence[languageRef.current],
            languageRef.current,
            "retry_silence"
          );
          return;
        }

        setOrbState("thinking");
        try {
          const buffer = await blob.arrayBuffer();
          const base64 = btoa(
            new Uint8Array(buffer).reduce((data, byte) => data + String.fromCharCode(byte), "")
          );

          const res = await fetch("/api/voice/stt", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              audioBase64: base64,
              mimeType,
              languageHint: languageRef.current,
            }),
          });

          if (res.ok) {
            const sttData = await res.json();
            if (sttData.provider === "sarvam" && sttData.transcript?.trim()) {
              setSttProvider("sarvam");
              await processTranscriptInput(sttData.transcript);
              return;
            }
          }
        } catch {
          // Fall through to browser recognition
        }

        // Tier 2 fallback: prompt user with Browser SpeechRecognition
        setSttProvider("browser_fallback");
        setOrbState("idle");
        setAssistantMessage(
          "Sarvam STT unavailable — tap again to use browser voice or click Edit to type."
        );
      };

      recorder.start(250);
      setOrbState("listening");
      rafRef.current = requestAnimationFrame(tickVAD);
    } catch {
      startBrowserRecognition();
    }
  }, [errorCount, isProcessing, orbState, processTranscriptInput, speakText, startBrowserRecognition, stopRecording]);

  const startOrToggleVoice = useCallback(() => {
    if (orbState === "listening") {
      stopRecording();
    } else if (orbState === "idle") {
      startRecording();
    }
  }, [orbState, startRecording, stopRecording]);

  // ============================================================
  // HOLD SPACEBAR TO TALK
  // ============================================================

  useEffect(() => {
    let spaceHeld = false;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      e.preventDefault();
      if (!spaceHeld && orbState === "idle") {
        spaceHeld = true;
        startRecording();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== "Space") return;
      if (spaceHeld) {
        spaceHeld = false;
        stopRecording();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [orbState, startRecording, stopRecording]);

  // ============================================================
  // UI ACTION HELPERS (YES/NO, TAP-A-PICTURE, PRESETS, DELETE)
  // ============================================================

  const confirmYes = useCallback(async () => {
    await processTranscriptInput(
      languageRef.current === "hi-IN" ? "हाँ" : languageRef.current === "mr-IN" ? "होय" : "Yes"
    );
  }, [processTranscriptInput]);

  const confirmNo = useCallback(async () => {
    await processTranscriptInput(
      languageRef.current === "hi-IN" ? "नहीं" : languageRef.current === "mr-IN" ? "नाही" : "No"
    );
  }, [processTranscriptInput]);

  const joinDuplicateCluster = useCallback(
    async (join: boolean) => {
      const curr = conversationRef.current;
      const activeLang = curr.detectedLanguage ?? languageRef.current;
      const tRes = transition(curr, join ? "DUPLICATE_FOUND" : "NO_DUPLICATE", {
        duplicateClusterId: join ? matchedCluster?.id : undefined,
      });
      setConversation(tRes.state);
      const summary = `${curr.slots.issueCategory ?? "Issue"} at ${
        landmarkMatched ?? curr.slots.landmark ?? "area"
      }, ${curr.slots.durationDays ?? "?"} days, ~${curr.slots.peopleAffected ?? "?"} affected`;
      await speakText(getStatePrompt(tRes.state, { summary }), activeLang);
    },
    [landmarkMatched, matchedCluster, speakText]
  );

  const selectTapAPicture = useCallback(
    async (category: IssueCategory, label: string) => {
      setShowTapAPicture(false);
      const curr = conversationRef.current;
      const activeLang = curr.detectedLanguage ?? languageRef.current;
      const updatedSlots: SlotData = { ...curr.slots, issueCategory: category };
      const nextState: ConversationState = {
        ...curr,
        id: "ASK_MISSING_FIELD",
        pendingField: updatedSlots.landmark ? "durationDays" : "landmark",
        slots: updatedSlots,
      };
      setConversation(nextState);
      setTranscript(`${label} issue selected`);
      await speakText(getStatePrompt(nextState), activeLang);
    },
    [speakText]
  );

  const updateSlot = useCallback((field: keyof SlotData, value: unknown) => {
    setConversation((prev) => ({
      ...prev,
      slots: { ...prev.slots, [field]: value },
    }));
  }, []);

  /** Tier 3 Instant Scripted Story Presets */
  const runStoryPreset = useCallback(
    async (presetId: StoryPreset["id"]) => {
      const preset = STORY_PRESETS[presetId];
      setFiledTicket(null);
      setEmergencyDetected(false);
      setEmergencyKeywords([]);
      setLanguageState(preset.language);
      setTranscript(preset.mockTranscript);

      const lm = matchLandmark(preset.expectedSlots.landmark);
      if (lm) {
        setLandmarkMatched(lm.canonical);
        setMatchedWardId(lm.wardId);
      } else {
        setMatchedWardId(preset.wardId);
      }

      const dup = findMatchingCluster(
        clusters,
        lm?.wardId ?? preset.wardId,
        preset.expectedSlots.issueCategory,
        lm?.canonical ?? preset.expectedSlots.landmark
      );

      if (dup.matched && dup.cluster) {
        setMatchedCluster(dup.cluster);
      } else {
        setMatchedCluster(undefined);
      }

      const nextState: ConversationState = {
        id: "READ_BACK_CONFIRM",
        followUpCount: 0,
        detectedLanguage: preset.language,
        slots: { ...preset.expectedSlots },
        duplicateClusterId: dup.cluster?.id,
      };
      setConversation(nextState);

      const summaryNative =
        preset.language === "hi-IN"
          ? `${lm?.canonical ?? preset.expectedSlots.landmark} में ${preset.labelHi} की समस्या, ${preset.expectedSlots.durationDays} दिनों से, ${preset.expectedSlots.peopleAffected} लोग प्रभावित।`
          : preset.language === "mr-IN"
          ? `${lm?.canonical ?? preset.expectedSlots.landmark} मध्ये ${preset.labelMr} ची समस्या, ${preset.expectedSlots.durationDays} दिवसांपासून.`
          : `${preset.labelEn} at ${lm?.canonical ?? preset.expectedSlots.landmark} for ${preset.expectedSlots.durationDays} days.`;

      await speakText(getStatePrompt(nextState, { summary: summaryNative }), preset.language);
    },
    [clusters, speakText]
  );

  /** Same-Ticket Language Test: Hindi, Marathi, or English → exact same normalized schema + cluster */
  const runSameTicketLanguageTest = useCallback(
    async (lang: Language) => {
      const sampleByLang: Record<Language, { text: string; summaryNative: string }> = {
        "hi-IN": {
          text: "वाशी सेक्टर 17 में 5 दिनों से पानी नहीं आ रहा है, 150 परिवार परेशान हैं",
          summaryNative: "वाशी सेक्टर 17 में पानी की समस्या, 5 दिनों से, 150 परिवार प्रभावित।",
        },
        "mr-IN": {
          text: "वाशी सेक्टर १७ मध्ये ५ दिवसांपासून पाणी येत नाही, १५० कुटुंबे प्रभावित आहेत",
          summaryNative: "वाशी सेक्टर १७ मध्ये पाण्याची समस्या, ५ दिवसांपासून, १५० कुटुंबे प्रभावित.",
        },
        "en-IN": {
          text: "No water supply in Sector 17 Vashi for 5 days, 150 families affected",
          summaryNative: "Water supply issue at Sector 17 Vashi for 5 days, 150 families affected.",
        },
      };

      const sample = sampleByLang[lang];
      setFiledTicket(null);
      setLanguageState(lang);
      setTranscript(sample.text);
      setLandmarkMatched("Sector 17 Vashi");
      setMatchedWardId(DEFAULT_WARD_ID);

      const slots: SlotData = {
        issueCategory: "water",
        landmark: "Sector 17 Vashi",
        durationDays: 5,
        peopleAffected: 150,
        urgency: "high",
      };

      const dup = findMatchingCluster(clusters, DEFAULT_WARD_ID, "water", "Sector 17 Vashi");
      setMatchedCluster(dup.cluster);

      const nextState: ConversationState = {
        id: "READ_BACK_CONFIRM",
        followUpCount: 0,
        detectedLanguage: lang,
        slots,
        duplicateClusterId: dup.cluster?.id,
      };
      setConversation(nextState);

      await speakText(getStatePrompt(nextState, { summary: sample.summaryNative }), lang);
    },
    [clusters, speakText]
  );

  const deleteFiledComplaint = useCallback(async () => {
    if (!filedTicket) return;
    try {
      await fetch(`/api/tickets/${filedTicket.id}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", actorRole: "citizen" }),
      });
    } catch {
      // Ignore if local fallback ticket
    }
    onTicketDeleted?.(filedTicket.id);
    setFiledTicket(null);
    const activeLang = languageRef.current;
    const reset = createInitialState(activeLang);
    setConversation(reset);
    setTranscript("");
    await speakText(
      activeLang === "hi-IN"
        ? "आपकी शिकायत हटा दी गई है।"
        : activeLang === "mr-IN"
        ? "तुमची तक्रार हटवण्यात आली आहे."
        : "Your complaint has been deleted.",
      activeLang
    );
  }, [filedTicket, onTicketDeleted, speakText]);

  const resetSession = useCallback(() => {
    stopRecording();
    currentAudioRef.current?.pause();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setOrbState("idle");
    setConversation(createInitialState(languageRef.current));
    setTranscript("");
    setAssistantMessage("Tap the orb or hold Spacebar to start filing your civic complaint.");
    setErrorCount(0);
    setShowTapAPicture(false);
    setEmergencyDetected(false);
    setEmergencyKeywords([]);
    setLandmarkMatched(undefined);
    setMatchedWardId(undefined);
    setMatchedCluster(undefined);
    setFiledTicket(null);
  }, [stopRecording]);

  return {
    orbState,
    language,
    setLanguage,
    conversation,
    transcript,
    setTranscript,
    assistantMessage,
    audioLevel,
    errorCount,
    showTapAPicture,
    setShowTapAPicture,
    emergencyDetected,
    emergencyKeywords,
    landmarkMatched,
    matchedWardId,
    matchedCluster,
    filedTicket,
    isProcessing,
    ttsProvider,
    sttProvider,
    startOrToggleVoice,
    startRecording,
    stopRecording,
    processTranscriptInput,
    confirmYes,
    confirmNo,
    joinDuplicateCluster,
    selectTapAPicture,
    updateSlot,
    runStoryPreset,
    runSameTicketLanguageTest,
    deleteFiledComplaint,
    resetSession,
    speakText,
  };
}
