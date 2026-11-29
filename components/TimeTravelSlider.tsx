"use client";

import React from "react";
import { Clock, PhoneOutgoing, AlertTriangle } from "lucide-react";
import type { SimulatedDayOffset } from "@/src/types/awaaz";
import { SLIDER_LABELS } from "@/src/lib/clock";

interface TimeTravelSliderProps {
  offset: SimulatedDayOffset;
  onChange: (next: SimulatedDayOffset) => void;
  pendingCallbacksCount?: number;
  escalatedCount?: number;
}

const STEPS: SimulatedDayOffset[] = [0, 3, 7, 14];

export function TimeTravelSlider({
  offset,
  onChange,
  pendingCallbacksCount = 0,
  escalatedCount = 0,
}: TimeTravelSliderProps) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-800">
            <Clock className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Time-Travel Simulator
              </span>
              {offset > 0 && (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                  Simulated +{offset}d
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">{SLIDER_LABELS[offset]}</p>
          </div>
        </div>

        {/* Step Buttons */}
        <div
          className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-1 gap-1"
          role="radiogroup"
          aria-label="Simulated day offset"
        >
          {STEPS.map((step) => {
            const active = offset === step;
            return (
              <button
                key={step}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onChange(step)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? "bg-slate-900 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900 hover:bg-white/60"
                }`}
              >
                Day {step}
              </button>
            );
          })}
        </div>

        {/* Dynamic Derived Counters */}
        <div className="flex items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 border border-sky-200 px-2.5 py-1 font-medium text-sky-900">
            <PhoneOutgoing className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
            {pendingCallbacksCount} Callbacks
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2.5 py-1 font-medium text-rose-900">
            <AlertTriangle className="h-3.5 w-3.5 text-rose-600" aria-hidden="true" />
            {escalatedCount} Escalated
          </span>
        </div>
      </div>
    </div>
  );
}
