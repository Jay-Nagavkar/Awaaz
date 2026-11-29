"use client";

import React from "react";
import { motion } from "framer-motion";
import { Layers, Users, Ticket as TicketIcon } from "lucide-react";
import type { Cluster } from "@/src/types/awaaz";
import { getDaysElapsed } from "@/src/lib/clock";

interface ClusterCardProps {
  cluster: Cluster;
  isHighlighted?: boolean;
}

export function ClusterCard({ cluster, isHighlighted = false }: ClusterCardProps) {
  const daysAgo = getDaysElapsed(cluster.createdAt, 0);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{
        opacity: 1,
        scale: isHighlighted ? [1, 1.03, 1] : 1,
      }}
      transition={{ duration: 0.35 }}
      className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 transition-colors ${
        isHighlighted
          ? "border-sky-400 bg-sky-50 shadow-sm"
          : "border-slate-200 bg-slate-50/70"
      }`}
    >
      <div className="flex items-start gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-100 text-sky-700">
          <Layers className="h-4 w-4" aria-hidden="true" />
        </div>
        <div>
          <p className="text-xs font-bold text-slate-900">
            {cluster.landmarkNormalized}
          </p>
          <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px] text-slate-600">
            <span className="capitalize font-medium">{cluster.issueCategory}</span>
            <span>•</span>
            <span className="inline-flex items-center gap-1">
              <Users className="h-3 w-3" aria-hidden="true" />
              {cluster.householdCount} households
            </span>
            <span>•</span>
            <span className="inline-flex items-center gap-1">
              <TicketIcon className="h-3 w-3" aria-hidden="true" />
              {cluster.ticketCount} tickets
            </span>
            <span>•</span>
            <span>{daysAgo}d</span>
          </div>
        </div>
      </div>

      <span
        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
          cluster.status === "escalated"
            ? "bg-red-100 text-red-800"
            : cluster.status === "resolved"
            ? "bg-emerald-100 text-emerald-800"
            : "bg-sky-100 text-sky-800"
        }`}
      >
        {cluster.status}
      </span>
    </motion.div>
  );
}
