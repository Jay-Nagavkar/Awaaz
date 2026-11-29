"use client";

import React, { useEffect, useRef } from "react";

interface WaveformProps {
  audioLevel: number; // 0 to 1
  isActive: boolean;
  color?: string;
  barCount?: number;
  height?: number;
}

export function Waveform({
  audioLevel,
  isActive,
  color = "#10b981",
  barCount = 28,
  height = 44,
}: WaveformProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const levelRef = useRef(audioLevel);
  const activeRef = useRef(isActive);

  useEffect(() => {
    levelRef.current = audioLevel;
  }, [audioLevel]);

  useEffect(() => {
    activeRef.current = isActive;
  }, [isActive]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId = 0;
    let phase = 0;

    const render = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const level = activeRef.current ? Math.max(0.08, levelRef.current) : 0.04;
      phase += activeRef.current ? 0.16 : 0.04;

      const totalGap = (barCount - 1) * 4;
      const barWidth = Math.max(2, (w - totalGap) / barCount);

      for (let i = 0; i < barCount; i++) {
        const centerDist = Math.abs(i - (barCount - 1) / 2) / (barCount / 2);
        const envelope = 1 - centerDist * 0.55;
        const wave = Math.abs(Math.sin(phase + i * 0.45));
        const barH = Math.max(4, Math.min(h - 4, (level * 0.75 + wave * level * 0.6) * envelope * h));

        const x = i * (barWidth + 4);
        const y = (h - barH) / 2;

        ctx.fillStyle = activeRef.current ? color : "#cbd5e1";
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barH, barWidth / 2);
        ctx.fill();
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [barCount, color]);

  return (
    <div className="w-full flex items-center justify-center" aria-hidden="true">
      <canvas
        ref={canvasRef}
        width={280}
        height={height}
        className="w-full max-w-[280px] h-11"
      />
    </div>
  );
}
