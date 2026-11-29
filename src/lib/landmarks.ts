/**
 * src/lib/landmarks.ts
 * ============================================================
 * Fuzzy landmark matching for Navi Mumbai / Mumbai civic wards.
 * Citizen speech (Hindi/Marathi/English/Hinglish) → canonical landmark name.
 *
 * Uses Fuse.js for fuzzy matching. The seeded landmark list covers all
 * locations referenced in supabase/seed.sql.
 *
 * INVARIANT: Never throw on bad input — always return a best-guess or null.
 * ============================================================
 */

import Fuse from "fuse.js";

// ============================================================
// LANDMARK DATA
// ============================================================

export interface LandmarkEntry {
  canonical: string;        // The normalized form stored in DB
  wardId: string;           // References wards.id from seed.sql
  wardCode: string;
  aliases: string[];        // All known variations (Hindi/Marathi/English/Hinglish)
  issueCategories?: string[]; // common issue types at this landmark (optional hint)
}

/** Ward IDs from seed.sql */
const WARD = {
  VASHI:   "aaaaaaaa-0001-0001-0001-000000000001",
  NERUL:   "aaaaaaaa-0001-0001-0001-000000000002",
  KHARGHAR:"aaaaaaaa-0001-0001-0001-000000000003",
  PANVEL:  "aaaaaaaa-0001-0001-0001-000000000004",
} as const;

export const LANDMARKS: LandmarkEntry[] = [
  // ---- VASHI ----
  {
    canonical: "Sector 17 Vashi",
    wardId: WARD.VASHI,
    wardCode: "NM-01",
    aliases: [
      "sector 17 vashi", "sector seventeen vashi", "vashi sector 17",
      "vashi sector satrah", "vashi sector satra",
      "sector 17 ke paas vashi mein", "vashi seventeen",
      "सेक्टर 17 वाशी", "सेक्टर सतरा वाशी",
    ],
    issueCategories: ["water"],
  },
  {
    canonical: "Vashi Plot 23 CIDCO Colony",
    wardId: WARD.VASHI,
    wardCode: "NM-01",
    aliases: [
      "plot 23 cidco colony vashi", "cidco colony vashi", "cidco plot 23",
      "plot 23 vashi", "cidco colony plot 23", "vashi cidco",
      "cidco plot 23 ke paas", "सीआईडीसीओ कॉलोनी वाशी",
      "प्लॉट 23 वाशी",
    ],
    issueCategories: ["electricity"],
  },
  {
    canonical: "Vashi Sector 9",
    wardId: WARD.VASHI,
    wardCode: "NM-01",
    aliases: [
      "sector 9 vashi", "vashi sector 9", "sector nine vashi",
      "vashi sector nau", "sector 9 vashi near building",
      "वाशी सेक्टर 9", "वाशी सेक्टर नौ",
    ],
    issueCategories: ["water", "electricity"],
  },
  {
    canonical: "Vashi Sector 7",
    wardId: WARD.VASHI,
    wardCode: "NM-01",
    aliases: [
      "sector 7 vashi", "vashi sector 7", "sector seven vashi",
      "वाशी सेक्टर 7",
    ],
  },
  {
    canonical: "Vashi Market",
    wardId: WARD.VASHI,
    wardCode: "NM-01",
    aliases: [
      "vashi market", "vashi bazaar", "vashi bazar",
      "sector 10 vashi market", "वाशी बाज़ार", "वाशी मार्केट",
    ],
    issueCategories: ["garbage"],
  },

  // ---- NERUL ----
  {
    canonical: "Nerul Sector 21 Market",
    wardId: WARD.NERUL,
    wardCode: "NM-02",
    aliases: [
      "nerul market sector 21", "sector 21 market nerul", "nerul sector 21",
      "sector 21 nerul market", "nerul bazar sector 21",
      "nerul sector 21 ke bahar", "nerul sector ikavis market",
      "नेरुळ सेक्टर 21 बाजार", "नेरुळ मार्केट",
      "nerul sector ikav ees", "nerul sector ekees",
    ],
    issueCategories: ["garbage"],
  },
  {
    canonical: "Nerul Sector 6 Ramabai Nagar",
    wardId: WARD.NERUL,
    wardCode: "NM-02",
    aliases: [
      "ramabai nagar nerul", "nerul ramabai nagar", "sector 6 nerul",
      "nerul sector 6", "ramabai nagar sector 6",
      "nerul sector 6 ramabai", "nerul ramabai nagar paani nahi",
      "नेरुळ रामाबाई नगर", "रामाबाई नगर नेरुळ",
      "nerul sector chhe ramabai", "sector 6 ramabai",
    ],
    issueCategories: ["water"],
  },
  {
    canonical: "Nerul Sector 25 Park",
    wardId: WARD.NERUL,
    wardCode: "NM-02",
    aliases: [
      "nerul sector 25 park", "sector 25 nerul", "nerul park sector 25",
      "nerul sector 25 near park", "sector pachhis nerul",
      "नेरुळ सेक्टर 25 पार्क", "nerul twenty five sector",
    ],
    issueCategories: ["street_light"],
  },
  {
    canonical: "Nerul Station",
    wardId: WARD.NERUL,
    wardCode: "NM-02",
    aliases: [
      "nerul station", "nerul railway station", "nerul station area",
      "नेरुळ स्टेशन",
    ],
  },

  // ---- KHARGHAR ----
  {
    canonical: "Kharghar Sector 7 Main Road",
    wardId: WARD.KHARGHAR,
    wardCode: "NM-03",
    aliases: [
      "kharghar sector 7 road", "sector 7 kharghar", "kharghar sector 7 main road",
      "kharghar road sector 7", "kharghar sector saat road",
      "kharghar sector saat sadak", "kharghar sadak sector 7",
      "खारघर सेक्टर 7 रोड", "खारघर सेक्टर सात",
      "खारघर सेक्टर 7 मुख्य रस्ता",
    ],
    issueCategories: ["road"],
  },
  {
    canonical: "Kharghar Sector 12 Nala",
    wardId: WARD.KHARGHAR,
    wardCode: "NM-03",
    aliases: [
      "kharghar sector 12 nala", "nala sector 12 kharghar", "kharghar nala",
      "kharghar sector 12", "sector 12 kharghar drainage",
      "kharghar sector barah nala", "kharghar sector 12 drain",
      "खारघर सेक्टर 12 नाला", "खारघर नाला",
      "kharghar nala tupphalat", "kharghar sector bara nala",
    ],
    issueCategories: ["drainage"],
  },
  {
    canonical: "Kharghar Sector 15 School Road",
    wardId: WARD.KHARGHAR,
    wardCode: "NM-03",
    aliases: [
      "kharghar sector 15 school", "sector 15 school kharghar",
      "kharghar school road sector 15", "sector 15 kharghar near school",
      "kharghar pandhara sector school", "खारघर सेक्टर 15 शाळा",
      "खारघर स्कूल", "kharghar school near manhole",
    ],
    issueCategories: ["road"],
  },
  {
    canonical: "Kharghar Sector 7",
    wardId: WARD.KHARGHAR,
    wardCode: "NM-03",
    aliases: [
      "kharghar sector 7", "sector 7 kharghar area",
      "खारघर सेक्टर ७",
    ],
  },
  {
    canonical: "Kharghar Central Park",
    wardId: WARD.KHARGHAR,
    wardCode: "NM-03",
    aliases: [
      "kharghar central park", "central park kharghar", "kharghar park",
      "खारघर सेंट्रल पार्क",
    ],
  },

  // ---- PANVEL ----
  {
    canonical: "Panvel Old Town",
    wardId: WARD.PANVEL,
    wardCode: "NM-04",
    aliases: [
      "panvel old town", "panvel juna gaon", "panvel purana gaon",
      "panvel old area", "panvel gaon", "panvel old city",
      "panvel juna gavat", "panvel juna gavat pension",
      "पनवेल जुना गाव", "पनवेल जुने शहर", "पनवेल पुराना गांव",
      "panvel purane gaon",
    ],
    issueCategories: ["pension"],
  },
  {
    canonical: "Panvel Station Road",
    wardId: WARD.PANVEL,
    wardCode: "NM-04",
    aliases: [
      "panvel station road", "station road panvel", "panvel station area",
      "panvel station ke paas", "panvel railway station road",
      "station road panvel near bus stop",
      "पनवेल स्टेशन रोड", "पनवेल स्टेशन",
    ],
    issueCategories: ["garbage"],
  },
  {
    canonical: "Panvel Hill Road",
    wardId: WARD.PANVEL,
    wardCode: "NM-04",
    aliases: [
      "panvel hill road", "hill road panvel", "panvel tekdi road",
      "पनवेल हिल रोड", "panvel drain hill road",
    ],
    issueCategories: ["drainage"],
  },
  {
    canonical: "Panvel Market",
    wardId: WARD.PANVEL,
    wardCode: "NM-04",
    aliases: [
      "panvel market", "panvel bazaar", "panvel bazar",
      "पनवेल बाज़ार", "पनवेल मार्केट",
    ],
    issueCategories: ["garbage", "water"],
  },
];

// ============================================================
// FUSE.JS SETUP
// ============================================================

/** Flattened list for fuzzy search — one entry per alias */
interface FlatAlias {
  alias: string;
  landmark: LandmarkEntry;
}

function buildFlatList(): FlatAlias[] {
  const flat: FlatAlias[] = [];
  for (const lm of LANDMARKS) {
    // Add canonical itself
    flat.push({ alias: lm.canonical.toLowerCase(), landmark: lm });
    for (const alias of lm.aliases) {
      flat.push({ alias: alias.toLowerCase(), landmark: lm });
    }
  }
  return flat;
}

const flatList = buildFlatList();

const fuse = new Fuse(flatList, {
  keys: ["alias"],
  threshold: 0.45,       // 0 = perfect match, 1 = match anything
  distance: 200,
  includeScore: true,
  minMatchCharLength: 3,
});

// ============================================================
// PUBLIC API
// ============================================================

export interface MatchResult {
  canonical: string;
  wardId: string;
  wardCode: string;
  score: number;           // 0 = perfect match, 1 = worst
  issueCategories?: string[];
}

/**
 * Fuzzy-matches a spoken landmark string to a canonical entry.
 * Returns the best match (score < threshold) or null if no match found.
 *
 * @param input - Raw spoken text (Hindi/Marathi/English/Hinglish)
 * @returns MatchResult or null
 */
export function matchLandmark(input: string): MatchResult | null {
  if (!input || input.trim().length < 2) return null;

  const normalized = normalizeLandmark(input);
  const results = fuse.search(normalized);

  if (!results.length) return null;

  const best = results[0];
  if (!best || !best.item || (best.score ?? 1) > 0.45) return null;

  const { landmark } = best.item;
  return {
    canonical: landmark.canonical,
    wardId: landmark.wardId,
    wardCode: landmark.wardCode,
    score: best.score ?? 1,
    issueCategories: landmark.issueCategories,
  };
}

/**
 * Normalizes a raw spoken landmark string:
 * - Lowercase
 * - Remove filler words common in spoken Hindi/Marathi/English
 * - Normalize digits (Hindi numerals → Arabic)
 */
export function normalizeLandmark(raw: string): string {
  let s = raw.toLowerCase().trim();

  // Normalize Hindi/Marathi numerals to Arabic
  const hindiNumerals: Record<string, string> = {
    "०":"0","१":"1","२":"2","३":"3","४":"4",
    "५":"5","६":"6","७":"7","८":"8","९":"9",
  };
  s = s.replace(/[०-९]/g, (c) => hindiNumerals[c] ?? c);

  // Remove common filler words (spoken Hindi/Marathi/English)
  const fillers = [
    "ke paas", "ke bahar", "ke andar", "mein", "men", "near",
    "around", "beside", "in", "at", "the", "a", "an",
    "aahe", "ahe", "kadhe", "javaL",
    "wala", "wali", "wale", "waala", "waali",
  ];
  for (const filler of fillers) {
    s = s.replace(new RegExp(`\\b${filler}\\b`, "gi"), "").trim();
  }

  // Collapse multiple spaces
  s = s.replace(/\s+/g, " ").trim();

  return s;
}

/**
 * Returns all landmarks for a given ward (useful for slot prompts).
 */
export function getLandmarksByWard(wardId: string): LandmarkEntry[] {
  return LANDMARKS.filter((lm) => lm.wardId === wardId);
}

/**
 * Returns all canonical landmark names (for autocomplete/display).
 */
export function getAllCanonicalNames(): string[] {
  return LANDMARKS.map((lm) => lm.canonical);
}

