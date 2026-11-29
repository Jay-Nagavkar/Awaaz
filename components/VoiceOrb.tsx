"use client";

import React from "react";
import { motion } from "framer-motion";
import { Mic, MicOff, Volume2, Loader2 } from "lucide-react";
import type { OrbState } from "@/src/types/awaaz";

interface VoiceOrbProps {
  state: OrbState;
  audioLevel: number; // 0 to 1
  onPress: () => void;
  disabled?: boolean;
  label?: string;
  highContrast?: boolean;
}

const STATE_STYLES: Record<
  OrbState,
  {
    ring: string;
    core: string;
    glow: string;
    statusText: string;
  }
> = {
  idle: {
    ring: "border-slate-300 bg-slate-100/60",
    core: "bg-gradient-to-br from-slate-800 to-slate-950 text-white",
    glow: "shadow-lg shadow-slate-900/20",
    statusText: "Tap or Hold Spacebar to Talk",
  },
  listening: {
    ring: "border-emerald-400 bg-emerald-400/20",
    core: "bg-gradient-to-br from-emerald-500 to-teal-600 text-white",
    glow: "shadow-xl shadow-emerald-500/40",
    statusText: "Listening... Speak clearly",
  },
  thinking: {
    ring: "border-amber-400 bg-amber-400/20",
    core: "bg-gradient-to-br from-amber-500 to-orange-600 text-white",
    glow: "shadow-xl shadow-amber-500/35",
    statusText: "Understanding your complaint...",
  },
  speaking: {
    ring: "border-sky-400 bg-sky-400/20",
    core: "bg-gradient-to-br from-sky-500 to-indigo-600 text-white",
    glow: "shadow-xl shadow-sky-500/40",
    statusText: "Awaaz is speaking...",
  },
};

export function VoiceOrb({
  state,
  audioLevel,
  onPress,
  disabled = false,
  label,
  highContrast = false,
}: VoiceOrbProps) {
  const styles = STATE_STYLES[state];
  // Clamp audioLevel 0..1 and map to scale boost
  const clampedLevel = Math.min(1, Math.max(0, audioLevel));
  const listeningScale = state === "listening" ? 1 + clampedLevel * 0.25 : 1;

  return (
    <div className="flex flex-col items-center justify-center gap-4 select-none">
      <div className="relative flex items-center justify-center h-44 w-44">
        {/* Outer reactive ring */}
        <motion.div
          aria-hidden="true"
          className={`absolute inset-0 rounded-full border-2 ${styles.ring}`}
          animate={
            state === "idle"
              ? { scale: [1, 1.06, 1], opacity: [0.5, 0.85, 0.5] }
              : state === "listening"
              ? { scale: listeningScale + 0.14, opacity: 0.55 + clampedLevel * 0.4 }
              : state === "thinking"
              ? { rotate: 360, scale: [1, 1.08, 1] }
              : { scale: [1, 1.16, 1], opacity: [0.45, 0.9, 0.45] }
          }
          transition={
            state === "listening"
              ? { duration: 0.1, ease: "easeOut" }
              : state === "thinking"
              ? { rotate: { repeat: Infinity, duration: 2.2, ease: "linear" }, scale: { repeat: Infinity, duration: 1.4 } }
              : { repeat: Infinity, duration: state === "speaking" ? 1.1 : 2.8, ease: "easeInOut" }
          }
        />

        {/* Secondary ripple ring for listening / speaking */}
        {(state === "listening" || state === "speaking") && (
          <motion.div
            aria-hidden="true"
            className={`absolute inset-3 rounded-full border ${
              state === "listening" ? "border-emerald-400/60" : "border-sky-400/60"
            }`}
            animate={{
              scale: state === "listening" ? 1 + clampedLevel * 0.18 : [1, 1.12, 1],
              opacity: [0.7, 0.2, 0.7],
            }}
            transition={
              state === "listening"
                ? { duration: 0.08 }
                : { repeat: Infinity, duration: 0.9, ease: "easeInOut" }
            }
          />
        )}

        {/* Core interactive Orb button */}
        <motion.button
          type="button"
          onClick={onPress}
          disabled={disabled}
          aria-label={label ?? styles.statusText}
          aria-pressed={state === "listening"}
          whileTap={{ scale: 0.94 }}
          animate={{
            scale: state === "listening" ? 1 + clampedLevel * 0.08 : 1,
          }}
          transition={{ duration: 0.08 }}
          className={`relative z-10 flex h-32 w-32 items-center justify-center rounded-full cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-offset-2 focus-visible:ring-sky-500 disabled:opacity-50 disabled:cursor-not-allowed ${
            highContrast
              ? "bg-black text-yellow-300 border-4 border-yellow-300 shadow-none"
              : `${styles.core} ${styles.glow}`
          }`}
        >
          {state === "idle" && <Mic className="h-11 w-11" aria-hidden="true" />}
          {state === "listening" && (
            <motion.div
              animate={{ scale: [1, 1.12, 1] }}
              transition={{ repeat: Infinity, duration: 0.7 }}
            >
              <Mic className="h-11 w-11" aria-hidden="true" />
            </motion.div>
          )}
          {state === "thinking" && (
            <Loader2 className="h-11 w-11 animate-spin" aria-hidden="true" />
          )}
          {state === "speaking" && (
            <motion.div
              animate={{ scale: [1, 1.15, 1] }}
              transition={{ repeat: Infinity, duration: 0.6 }}
            >
              <Volume2 className="h-11 w-11" aria-hidden="true" />
            </motion.div>
          )}
          {disabled && state === "idle" && (
            <span className="sr-only">
              <MicOff className="h-4 w-4" />
            </span>
          )}
        </motion.button>
      </div>

      <p
        className={`text-sm font-medium text-center ${
          highContrast ? "text-yellow-300" : "text-slate-600"
        }`}
        aria-live="polite"
      >
        {label ?? styles.statusText}
      </p>
    </div>
  );
}
