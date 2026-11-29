"use client";

import React, { useState } from "react";
import { Pencil, Check, AlertTriangle, MapPin, Calendar, Users, Tag, Trash2 } from "lucide-react";
import type { SlotData, IssueCategory, Urgency } from "@/src/types/awaaz";

interface EditableTranscriptProps {
  transcript: string;
  onTranscriptChange: (next: string) => void;
  onSubmitText: (text: string) => void;
  slots: SlotData;
  landmarkMatched?: string;
  onSlotUpdate?: (field: keyof SlotData, value: unknown) => void;
  onDeleteComplaint?: () => void;
  canDelete?: boolean;
  disabled?: boolean;
  highContrast?: boolean;
}

const CATEGORY_LABELS: Record<IssueCategory, string> = {
  water: "Water",
  garbage: "Garbage",
  road: "Road / Pothole",
  pension: "Pension / Docs",
  electricity: "Electricity",
  drainage: "Drainage",
  street_light: "Street Light",
  other: "Other",
};

const URGENCY_BADGE: Record<Urgency, string> = {
  normal: "bg-slate-100 text-slate-700 border-slate-200",
  high: "bg-amber-100 text-amber-900 border-amber-300",
  emergency: "bg-red-100 text-red-900 border-red-300 font-semibold",
};

export function EditableTranscript({
  transcript,
  onTranscriptChange,
  onSubmitText,
  slots,
  landmarkMatched,
  onSlotUpdate,
  onDeleteComplaint,
  canDelete = false,
  disabled = false,
  highContrast = false,
}: EditableTranscriptProps) {
  const [isEditing, setIsEditing] = useState(false);

  const handleSave = () => {
    setIsEditing(false);
    if (transcript.trim()) {
      onSubmitText(transcript.trim());
    }
  };

  return (
    <div
      className={`rounded-xl border p-4 space-y-3 ${
        highContrast
          ? "bg-black border-yellow-300 text-white"
          : "bg-white border-slate-200 shadow-xs"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Live Transcript (Editable)
        </span>
        <div className="flex items-center gap-2">
          {canDelete && onDeleteComplaint && (
            <button
              type="button"
              onClick={onDeleteComplaint}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
              title="Delete my complaint"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Delete Complaint
            </button>
          )}
          <button
            type="button"
            disabled={disabled}
            onClick={() => (isEditing ? handleSave() : setIsEditing(true))}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            {isEditing ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                Apply
              </>
            ) : (
              <>
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                Edit
              </>
            )}
          </button>
        </div>
      </div>

      {isEditing ? (
        <div className="space-y-2">
          <textarea
            value={transcript}
            onChange={(e) => onTranscriptChange(e.target.value)}
            rows={3}
            placeholder="Type or edit your complaint in Hindi, Marathi, or English..."
            className="w-full rounded-lg border border-slate-300 p-2.5 text-sm text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
          />
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleSave}
              disabled={!transcript.trim() || disabled}
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              Process Edited Text
            </button>
          </div>
        </div>
      ) : (
        <p
          className={`min-h-[3rem] text-sm leading-relaxed ${
            transcript
              ? highContrast
                ? "text-white"
                : "text-slate-800"
              : "text-slate-400 italic"
          }`}
        >
          {transcript || "Your spoken words will appear here. You can also click Edit to type directly."}
        </p>
      )}

      {/* Extracted Slot Chips */}
      <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
        <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700">
          <Tag className="h-3 w-3 text-slate-500" aria-hidden="true" />
          {slots.issueCategory ? CATEGORY_LABELS[slots.issueCategory] : "Category: ?"}
        </span>

        <span
          className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700"
          title={slots.landmark ? `Raw: ${slots.landmark}` : undefined}
        >
          <MapPin className="h-3 w-3 text-slate-500" aria-hidden="true" />
          {landmarkMatched ?? slots.landmark ?? "Location: ?"}
        </span>

        <button
          type="button"
          onClick={() => {
            if (!onSlotUpdate) return;
            const next = window.prompt(
              "Update duration (days):",
              slots.durationDays !== undefined ? String(slots.durationDays) : ""
            );
            if (next !== null && !Number.isNaN(Number(next)) && Number(next) >= 0) {
              onSlotUpdate("durationDays", parseInt(next, 10));
            }
          }}
          className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-100 cursor-pointer"
          title="Click to adjust days"
        >
          <Calendar className="h-3 w-3 text-slate-500" aria-hidden="true" />
          {slots.durationDays !== undefined ? `${slots.durationDays} days` : "Duration: ?"}
        </button>

        <button
          type="button"
          onClick={() => {
            if (!onSlotUpdate) return;
            const next = window.prompt(
              "Update people/households affected:",
              slots.peopleAffected !== undefined ? String(slots.peopleAffected) : ""
            );
            if (next !== null && !Number.isNaN(Number(next)) && Number(next) >= 1) {
              onSlotUpdate("peopleAffected", parseInt(next, 10));
            }
          }}
          className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-100 cursor-pointer"
          title="Click to adjust affected count"
        >
          <Users className="h-3 w-3 text-slate-500" aria-hidden="true" />
          {slots.peopleAffected !== undefined ? `~${slots.peopleAffected} affected` : "Affected: ?"}
        </button>

        {slots.urgency && (
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs ${
              URGENCY_BADGE[slots.urgency]
            }`}
          >
            {slots.urgency === "emergency" && (
              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
            )}
            Urgency: {slots.urgency}
          </span>
        )}
      </div>
    </div>
  );
}
