"use client";

import React from "react";
import { ShieldAlert, Clock } from "lucide-react";
import type { SimulatedDayOffset } from "@/src/types/awaaz";

interface DemoModeBadgeProps {
  dayOffset?: SimulatedDayOffset;
  isOfflineFallback?: boolean;
  className?: string;
}

export function DemoModeBadge({
  dayOffset = 0,
  isOfflineFallback = false,
  className = "",
}: DemoModeBadgeProps) {
  const showBadge =
    process.env.NEXT_PUBLIC_DEMO_MODE !== "false" ||
    dayOffset > 0 ||
    isOfflineFallback;

  if (!showBadge) return null;

  return (
    <div
      className={`inline-flex items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-900 shadow-xs ${className}`}
      role="status"
      aria-label="Simulated Demo Mode active"
    >
      <span className="relative flex h-2 w-2">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-500 opacity-75" />
        <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-600" />
      </span>
      <ShieldAlert className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
      <span>Simulated Demo Mode</span>
      {dayOffset > 0 && (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-200/80 px-2 py-0.5 text-[11px] font-semibold text-amber-950">
          <Clock className="h-3 w-3" aria-hidden="true" />
          Day +{dayOffset}
        </span>
      )}
      {isOfflineFallback && (
        <span className="rounded-full bg-amber-200/80 px-2 py-0.5 text-[11px] font-semibold text-amber-950">
          Local Seed
        </span>
      )}
    </div>
  );
}
