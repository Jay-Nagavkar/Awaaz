/**
 * src/types/awaaz.ts
 * ============================================================
 * AWAAZ — Core TypeScript Types & Interfaces
 * Single source of truth for all shared data shapes.
 * DO NOT add business logic here — types only.
 * ============================================================
 */

// ============================================================
// ENUMS & LITERAL TYPES
// ============================================================

export type Language = 'en-IN' | 'hi-IN' | 'mr-IN';

export type IssueCategory =
  | 'water'
  | 'garbage'
  | 'road'
  | 'pension'
  | 'electricity'
  | 'drainage'
  | 'street_light'
  | 'other';

export type TicketStatus =
  | 'open'
  | 'assigned'
  | 'awaiting_citizen_confirmation'
  | 'confirmed_closed'
  | 'reopened_escalated'
  | 'deleted_by_citizen';

export type Urgency = 'normal' | 'high' | 'emergency';

export type ActorRole = 'citizen' | 'officer' | 'system';

export type ClusterStatus = 'active' | 'resolved' | 'escalated';

export type EscalationLevel = 0 | 1 | 2;
// 0 = Ward Officer, 1 = Asst. Commissioner, 2 = Dy. Commissioner

// ============================================================
// CONVERSATION STATE MACHINE
// ============================================================

export type ConversationStateId =
  | 'IDLE'
  | 'CONSENT_GREET'
  | 'LISTEN_ISSUE'
  | 'ASK_MISSING_FIELD'
  | 'CHECK_DUPLICATE'
  | 'READ_BACK_CONFIRM'
  | 'FIX_FIELD'
  | 'FILE_AND_RECEIPT';

export type ConversationEvent =
  | 'START'
  | 'CONSENT_GIVEN'
  | 'ISSUE_CAPTURED'
  | 'FIELD_ANSWERED'
  | 'ALL_FIELDS_FILLED'
  | 'DUPLICATE_FOUND'
  | 'NO_DUPLICATE'
  | 'USER_CONFIRMED'
  | 'USER_REJECTED'
  | 'FIELD_FIXED'
  | 'TICKET_FILED'
  | 'RESET'
  | 'ERROR';

export interface ConversationState {
  id: ConversationStateId;
  followUpCount: number; // tracks ASK_MISSING_FIELD iterations (max 3)
  detectedLanguage: Language;
  slots: SlotData;
  pendingField?: keyof SlotData;
  duplicateClusterId?: string;
  errorMessage?: string;
}

// ============================================================
// SLOT EXTRACTION
// ============================================================

/** Structured data extracted by LLM from citizen voice input */
export interface SlotData {
  issueCategory?: IssueCategory;
  landmark?: string;         // raw as spoken
  durationDays?: number;
  peopleAffected?: number;
  urgency?: Urgency;
  phoneMasked?: string;      // e.g., "******4321" — raw NEVER stored
}

/** Required fields that must be filled before filing */
export const REQUIRED_SLOTS: (keyof SlotData)[] = [
  'issueCategory',
  'landmark',
  'durationDays',
  'peopleAffected',
];

/** LLM extraction response schema */
export interface LLMExtractionResult {
  slots: SlotData;
  missingFields: (keyof SlotData)[];
  summaryEn: string;
  summaryNative: string;      // in Devanagari for hi/mr, Latin for en
  detectedLanguage: Language;
  followUpPromptNative?: string; // native-script follow-up question
  isUrgent: boolean;
  urgencyKeywords?: string[];
}

/** LLM yes/no classification result */
export interface LLMYesNoResult {
  answer: 'yes' | 'no' | 'unclear';
  confidence: number; // 0–1
}

// ============================================================
// DATABASE ENTITIES
// ============================================================

export interface Ward {
  id: string;
  name: string;
  code: string;
  city: string;
  officerName: string;
  officerEmail?: string;
  avgSlaDays: number;
  population?: number;
  areaSqKm?: number;
  createdAt: string; // ISO timestamp
}

export interface Cluster {
  id: string;
  wardId: string;
  issueCategory: IssueCategory;
  landmarkNormalized: string;
  householdCount: number;
  ticketCount: number;
  urgencyScore: number;
  status: ClusterStatus;
  createdAt: string;
  updatedAt: string;
  // Joined fields (optional, populated by queries)
  ward?: Ward;
}

export interface Ticket {
  id: string;
  ticketCode: string;          // 6-digit, e.g., "482910"
  clusterId?: string;
  wardId: string;
  language: Language;
  issueCategory: IssueCategory;
  summaryEn: string;
  summaryNative: string;       // Devanagari for hi/mr, Latin for en
  landmarkRaw: string;
  landmarkMatched?: string;
  durationDays?: number;
  peopleAffected?: number;
  urgency: Urgency;
  phoneMasked?: string;        // e.g., "******4321"
  status: TicketStatus;
  escalationLevel: EscalationLevel;
  officerMarkedFixedAt?: string;
  citizenConfirmedAt?: string;
  createdAt: string;
  updatedAt: string;
  // Joined fields (optional)
  ward?: Ward;
  cluster?: Cluster;
  events?: TicketEvent[];
}

export interface TicketEvent {
  id: string;
  ticketId: string;
  actorRole: ActorRole;
  action: string;
  previousStatus?: TicketStatus;
  newStatus?: TicketStatus;
  metadataJson?: Record<string, unknown>;
  createdAt: string;
}

// ============================================================
// API REQUEST/RESPONSE SCHEMAS (used with Zod validators)
// ============================================================

/** POST /api/tickets — Create a new ticket */
export interface CreateTicketRequest {
  wardId: string;
  language: Language;
  issueCategory: IssueCategory;
  summaryEn: string;
  summaryNative: string;
  landmarkRaw: string;
  landmarkMatched?: string;
  durationDays?: number;
  peopleAffected?: number;
  urgency: Urgency;
  phoneMasked?: string;
  clusterId?: string;
  joinExistingCluster?: boolean;
}

export interface CreateTicketResponse {
  ticket: Ticket;
  isNewCluster: boolean;
  clusterId?: string;
}

/** POST /api/tickets/[id]/action — Officer or citizen action */
export interface TicketActionRequest {
  action:
    | 'assign'
    | 'request_info'
    | 'mark_fixed'
    | 'confirm_closed'
    | 'reopen'
    | 'delete';
  actorRole: ActorRole;
  note?: string;
  callbackDay?: 3 | 7 | 14;
}

export interface TicketActionResponse {
  ticket: Ticket;
  event: TicketEvent;
}

/** POST /api/llm/extract — Extract slots from transcript */
export interface ExtractSlotsRequest {
  transcript: string;
  language: Language;
  currentSlots: SlotData;
  conversationHistory?: string[];
}

/** POST /api/voice/stt — STT transcription request */
export interface STTRequest {
  audioBase64: string;        // base64-encoded audio blob
  mimeType: string;           // e.g., "audio/webm;codecs=opus"
  languageHint?: Language;    // optional hint for auto-detect
}

export interface STTResponse {
  transcript: string;
  detectedLanguage: Language;
  confidence?: number;        // 0–1 if available
  provider: 'sarvam' | 'browser_fallback';
}

/** POST /api/voice/tts — TTS synthesis request */
export interface TTSRequest {
  text: string;               // MUST be native script (Devanagari for hi/mr)
  language: Language;
  speed?: number;             // e.g., 0.9 for accessibility
  cacheKey?: string;          // for fixed phrases: use static cache
}

export interface TTSResponse {
  audioBase64: string;
  mimeType: string;           // e.g., "audio/mpeg"
  provider: 'sarvam' | 'browser_fallback';
  fromCache: boolean;
}

// ============================================================
// CLOCK / TIME-TRAVEL
// ============================================================

export type SimulatedDayOffset = 0 | 3 | 7 | 14;

export interface ClockState {
  offset: SimulatedDayOffset;
  isSimulated: boolean;       // true if offset > 0
}

/** Computed SLA information for a ticket given the current clock offset */
export interface TicketSLAStatus {
  ticketId: string;
  daysElapsed: number;        // actual days + offset
  slaDays: number;            // ward's SLA threshold
  isOverdue: boolean;
  pendingCallback: false | { day: 3 | 7; label: string };
  shouldAutoEscalate: boolean;
  escalationLevel: EscalationLevel;
}

// ============================================================
// SCOREBOARD / ANALYTICS
// ============================================================

export interface WardHonestyStats {
  wardId: string;
  wardName: string;
  wardCode: string;
  officerName: string;
  totalTickets: number;
  openTickets: number;
  officerClaimedFixed: number;    // tickets officer marked as fixed (any state after assigned)
  citizenConfirmedFixed: number;  // tickets in confirmed_closed
  escalatedCount: number;
  avgResolutionDays?: number;
  officerClaimedPct: number;      // officerClaimedFixed / totalTickets * 100
  citizenConfirmedPct: number;    // citizenConfirmedFixed / totalTickets * 100
  honestyGap: number;             // officerClaimedPct - citizenConfirmedPct (higher = more dishonest)
}

export interface ScoreboardData {
  wards: WardHonestyStats[];
  computedAt: string;             // ISO timestamp
  simulatedDayOffset: SimulatedDayOffset;
  isSimulated: boolean;
}

// ============================================================
// RATE LIMITING
// ============================================================

export interface RateLimitConfig {
  windowMs: number;      // e.g., 60_000 (1 minute)
  maxRequests: number;   // e.g., 20
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;       // Unix timestamp (ms)
}

// ============================================================
// UI STATE (client-side)
// ============================================================

export type OrbState = 'idle' | 'listening' | 'thinking' | 'speaking';

export interface VoiceSessionState {
  orbState: OrbState;
  isRecording: boolean;
  transcript: string;
  conversation: ConversationState;
  audioLevel: number;    // 0–1, used for orb animation amplitude
  errorCount: number;
  showTapAPicture: boolean;
}

/** Story preset for one-click demo */
export interface StoryPreset {
  id: 'water' | 'pension' | 'garbage';
  labelEn: string;
  labelHi: string;
  labelMr: string;
  language: Language;
  mockTranscript: string;      // what the "citizen" says
  expectedSlots: SlotData;
  wardId: string;
  iconEmoji: string;
}

// ============================================================
// PHASE 2 HOOKS (stubs — do not implement in MVP)
// ============================================================

// PHASE 2: Officer Voice Status Reply
// export interface OfficerVoiceReply { ... }

// PHASE 2: SVG Ward Hotspot Map
// export interface WardHotspot { ... }

// PHASE 2: Proof-of-Fix Photo/Voice Note
// export interface ProofOfFix { ... }

// PHASE 2: Weekly Councillor Voice Brief
// export interface CouncillorBrief { ... }

// PHASE 2: Helper/CSC Mode
// export interface CSCSession { ... }

