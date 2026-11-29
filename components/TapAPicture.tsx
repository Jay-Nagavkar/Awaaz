"use client";

import React from "react";
import { Droplets, Trash2, Construction, FileText, Zap } from "lucide-react";
import type { IssueCategory, Language } from "@/src/types/awaaz";

interface TapAPictureProps {
  language: Language;
  selected?: IssueCategory;
  onSelect: (category: IssueCategory, label: string) => void;
  highContrast?: boolean;
}

interface PictureCard {
  category: IssueCategory;
  icon: React.ComponentType<{ className?: string }>;
  colorClass: string;
  labels: Record<Language, string>;
}

const CARDS: PictureCard[] = [
  {
    category: "water",
    icon: Droplets,
    colorClass: "bg-sky-50 border-sky-200 text-sky-900 hover:bg-sky-100",
    labels: {
      "en-IN": "Water Supply",
      "hi-IN": "पानी की समस्या",
      "mr-IN": "पाण्याची समस्या",
    },
  },
  {
    category: "garbage",
    icon: Trash2,
    colorClass: "bg-amber-50 border-amber-200 text-amber-900 hover:bg-amber-100",
    labels: {
      "en-IN": "Garbage",
      "hi-IN": "कूड़ा / कचरा",
      "mr-IN": "कचरा",
    },
  },
  {
    category: "road",
    icon: Construction,
    colorClass: "bg-rose-50 border-rose-200 text-rose-900 hover:bg-rose-100",
    labels: {
      "en-IN": "Road / Manhole",
      "hi-IN": "सड़क / मैनहोल",
      "mr-IN": "रस्ता / मॅनहोल",
    },
  },
  {
    category: "pension",
    icon: FileText,
    colorClass: "bg-indigo-50 border-indigo-200 text-indigo-900 hover:bg-indigo-100",
    labels: {
      "en-IN": "Pension / Docs",
      "hi-IN": "पेंशन / दस्तावेज़",
      "mr-IN": "निवृत्तीवेतन / कागदपत्रे",
    },
  },
  {
    category: "electricity",
    icon: Zap,
    colorClass: "bg-yellow-50 border-yellow-200 text-yellow-900 hover:bg-yellow-100",
    labels: {
      "en-IN": "Electricity",
      "hi-IN": "बिजली",
      "mr-IN": "वीज पुरवठा",
    },
  },
];

export function TapAPicture({
  language,
  selected,
  onSelect,
  highContrast = false,
}: TapAPictureProps) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-600">
          Tap a Picture (Quick Fallback)
        </p>
        <span className="text-[11px] text-slate-500">1-Tap Category</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        {CARDS.map((card) => {
          const Icon = card.icon;
          const isSelected = selected === card.category;
          const label = card.labels[language] ?? card.labels["en-IN"];

          return (
            <button
              key={card.category}
              type="button"
              onClick={() => onSelect(card.category, label)}
              className={`flex flex-col items-center justify-center gap-2 rounded-xl border p-3.5 text-center transition-all cursor-pointer ${
                highContrast
                  ? isSelected
                    ? "bg-yellow-300 text-black border-yellow-300 font-bold"
                    : "bg-black text-white border-white hover:border-yellow-300"
                  : isSelected
                  ? "ring-2 ring-slate-900 border-slate-900 bg-white shadow-sm"
                  : card.colorClass
              }`}
            >
              <Icon className="h-7 w-7" aria-hidden="true" />
              <span className="text-xs font-semibold leading-tight">{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
