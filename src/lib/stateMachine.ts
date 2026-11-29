/**
 * src/lib/stateMachine.ts
 * ============================================================
 * Deterministic Conversation State Machine for Awaaz Voice Flow.
 *
 * INVARIANT: The LLM NEVER controls state transitions.
 * INVARIANT: LLM only returns structured JSON slots + native-script prompts.
 * INVARIANT: Max 3 ASK_MISSING_FIELD iterations before proceeding.
 *
 * Flow:
 * IDLE → CONSENT_GREET → LISTEN_ISSUE → ASK_MISSING_FIELD (max 3)
 *   → CHECK_DUPLICATE → READ_BACK_CONFIRM → FIX_FIELD → FILE_AND_RECEIPT
 * ============================================================
 */

import type {
  ConversationState,
  ConversationStateId,
  ConversationEvent,
  Language,
  SlotData,
  IssueCategory,
} from "@/src/types/awaaz";
import { REQUIRED_SLOTS } from "@/src/types/awaaz";

// ============================================================
// INITIAL STATE
// ============================================================

export function createInitialState(language: Language = "en-IN"): ConversationState {
  return {
    id: "IDLE",
    followUpCount: 0,
    detectedLanguage: language,
    slots: {},
    pendingField: undefined,
    duplicateClusterId: undefined,
    errorMessage: undefined,
  };
}

// ============================================================
// TRANSITION TABLE
// ============================================================

type TransitionMap = Partial<
  Record<ConversationStateId, Partial<Record<ConversationEvent, ConversationStateId>>>
>;

const TRANSITIONS: TransitionMap = {
  IDLE: {
    START: "CONSENT_GREET",
    RESET: "IDLE",
  },
  CONSENT_GREET: {
    CONSENT_GIVEN: "LISTEN_ISSUE",
    RESET: "IDLE",
    ERROR: "IDLE",
  },
  LISTEN_ISSUE: {
    ISSUE_CAPTURED: "ASK_MISSING_FIELD", // may skip to CHECK_DUPLICATE if all slots filled
    RESET: "IDLE",
    ERROR: "LISTEN_ISSUE",
  },
  ASK_MISSING_FIELD: {
    FIELD_ANSWERED: "ASK_MISSING_FIELD",  // re-evaluate; may advance
    ALL_FIELDS_FILLED: "CHECK_DUPLICATE",
    RESET: "IDLE",
    ERROR: "ASK_MISSING_FIELD",
  },
  CHECK_DUPLICATE: {
    DUPLICATE_FOUND: "READ_BACK_CONFIRM", // proceed with duplicate context
    NO_DUPLICATE: "READ_BACK_CONFIRM",
    RESET: "IDLE",
    ERROR: "CHECK_DUPLICATE",
  },
  READ_BACK_CONFIRM: {
    USER_CONFIRMED: "FILE_AND_RECEIPT",
    USER_REJECTED: "FIX_FIELD",
    RESET: "IDLE",
    ERROR: "READ_BACK_CONFIRM",
  },
  FIX_FIELD: {
    FIELD_FIXED: "READ_BACK_CONFIRM",
    RESET: "IDLE",
    ERROR: "FIX_FIELD",
  },
  FILE_AND_RECEIPT: {
    RESET: "IDLE",
  },
};

// ============================================================
// TRANSITION FUNCTION
// ============================================================

export interface TransitionResult {
  state: ConversationState;
  promptKey: string;      // key into PROMPTS table
  shouldSpeak: boolean;
}

/**
 * Pure state transition function.
 * Takes the current state + event + optional payload → returns new state.
 *
 * NEVER call LLM or Supabase here. This is pure logic only.
 */
export function transition(
  current: ConversationState,
  event: ConversationEvent,
  payload?: {
    slots?: SlotData;
    detectedLanguage?: Language;
    duplicateClusterId?: string;
    fixedField?: keyof SlotData;
    errorMessage?: string;
  }
): TransitionResult {
  const stateTransitions = TRANSITIONS[current.id];
  if (!stateTransitions) {
    return toResult(current, "unknown", true);
  }

  let nextStateId = stateTransitions[event];

  if (!nextStateId) {
    // No valid transition — stay in current state with error
    const errState: ConversationState = {
      ...current,
      errorMessage: payload?.errorMessage ?? `Unexpected event ${event} in state ${current.id}`,
    };
    return toResult(errState, "error", true);
  }

  // Build updated state
  let next: ConversationState = {
    ...current,
    id: nextStateId,
    errorMessage: undefined,
  };

  // Apply payload transformations
  if (payload?.slots) {
    next.slots = { ...current.slots, ...payload.slots };
  }
  if (payload?.detectedLanguage) {
    next.detectedLanguage = payload.detectedLanguage;
  }
  if (payload?.duplicateClusterId !== undefined) {
    next.duplicateClusterId = payload.duplicateClusterId;
  }
  if (payload?.errorMessage) {
    next.errorMessage = payload.errorMessage;
  }

  // ---- State-specific logic ----

  // LISTEN_ISSUE → decide whether to skip ASK_MISSING_FIELD
  if (current.id === "LISTEN_ISSUE" && event === "ISSUE_CAPTURED") {
    const missing = getMissingFields(next.slots);
    if (missing.length === 0) {
      next.id = "CHECK_DUPLICATE";
      next.followUpCount = 0;
    } else {
      next.id = "ASK_MISSING_FIELD";
      next.pendingField = missing[0];
      next.followUpCount = 0;
    }
  }

  // ASK_MISSING_FIELD → decide whether to continue or advance
  if (current.id === "ASK_MISSING_FIELD") {
    if (event === "FIELD_ANSWERED" || event === "ALL_FIELDS_FILLED") {
      next.followUpCount = current.followUpCount + 1;
      const missing = getMissingFields(next.slots);

      if (missing.length === 0 || next.followUpCount >= 3) {
        // All filled or max follow-ups reached — proceed
        next.id = "CHECK_DUPLICATE";
        next.pendingField = undefined;
      } else {
        next.id = "ASK_MISSING_FIELD";
        next.pendingField = missing[0];
      }
    }
  }

  // FIX_FIELD → after fixing, go back to READ_BACK_CONFIRM
  if (current.id === "FIX_FIELD" && event === "FIELD_FIXED") {
    if (payload?.fixedField && payload.slots?.[payload.fixedField] !== undefined) {
      next.slots = { ...next.slots, ...payload.slots };
    }
    next.id = "READ_BACK_CONFIRM";
  }

  const promptKey = getPromptKey(next);
  return toResult(next, promptKey, true);
}

// ============================================================
// HELPERS
// ============================================================

function toResult(
  state: ConversationState,
  promptKey: string,
  shouldSpeak: boolean
): TransitionResult {
  return { state, promptKey, shouldSpeak };
}

/** Returns list of required fields that are still missing */
export function getMissingFields(slots: SlotData): (keyof SlotData)[] {
  return REQUIRED_SLOTS.filter((field) => {
    const val = slots[field];
    return val === undefined || val === null || val === "";
  });
}

/** Derives the prompt key for the current state */
function getPromptKey(state: ConversationState): string {
  switch (state.id) {
    case "IDLE":
      return "idle";
    case "CONSENT_GREET":
      return "consent_greet";
    case "LISTEN_ISSUE":
      return "listen_issue";
    case "ASK_MISSING_FIELD":
      return `ask_${state.pendingField ?? "unknown"}`;
    case "CHECK_DUPLICATE":
      return state.duplicateClusterId ? "duplicate_found" : "no_duplicate";
    case "READ_BACK_CONFIRM":
      return "read_back_confirm";
    case "FIX_FIELD":
      return `fix_${state.pendingField ?? "unknown"}`;
    case "FILE_AND_RECEIPT":
      return "file_and_receipt";
    default:
      return "unknown";
  }
}

// ============================================================
// STATIC PROMPTS (native script)
// INVARIANT: Text sent to Bulbul TTS MUST be in native script.
// English stays Latin; Hindi/Marathi → Devanagari.
// ============================================================

type PromptLanguageMap = Record<Language, string>;

export const STATIC_PROMPTS: Record<string, PromptLanguageMap> = {
  consent_greet: {
    "en-IN":
      "Welcome to Awaaz. I'll help you file your civic complaint. Your voice will only be used to understand your issue — it will not be stored. Do you agree to continue?",
    "hi-IN":
      "अवाज़ में आपका स्वागत है। मैं आपकी नागरिक शिकायत दर्ज करने में मदद करूंगा। आपकी आवाज़ केवल आपकी समस्या समझने के लिए उपयोग होगी — इसे संग्रहित नहीं किया जाएगा। क्या आप जारी रखने के लिए सहमत हैं?",
    "mr-IN":
      "अवाजमध्ये आपले स्वागत आहे. मी तुमची नागरी तक्रार नोंदवण्यास मदत करेन. तुमचा आवाज फक्त तुमची समस्या समजण्यासाठी वापरला जाईल — तो साठवला जाणार नाही. तुम्ही पुढे जाण्यास सहमत आहात का?",
  },
  listen_issue: {
    "en-IN":
      "Please tell me your problem. What issue are you facing, and where?",
    "hi-IN":
      "कृपया मुझे अपनी समस्या बताइए। आप किस समस्या का सामना कर रहे हैं, और कहाँ?",
    "mr-IN":
      "कृपया मला तुमची समस्या सांगा. तुम्हाला कोणती अडचण येत आहे, आणि कुठे?",
  },
  ask_issueCategory: {
    "en-IN":
      "What type of problem is it? For example: water supply, garbage, road, pension, or electricity?",
    "hi-IN":
      "यह किस प्रकार की समस्या है? उदाहरण: पानी, कूड़ा, सड़क, पेंशन, या बिजली?",
    "mr-IN":
      "ही कोणत्या प्रकारची समस्या आहे? उदाहरण: पाणी, कचरा, रस्ता, निवृत्तीवेतन, किंवा वीज?",
  },
  ask_landmark: {
    "en-IN":
      "Where exactly is the problem? Please name a nearby landmark, street, or sector.",
    "hi-IN":
      "समस्या बिल्कुल कहाँ है? कृपया पास का कोई स्थान, गली, या सेक्टर बताइए।",
    "mr-IN":
      "समस्या नक्की कुठे आहे? कृपया जवळचे एखादे ठिकाण, रस्ता, किंवा सेक्टर सांगा.",
  },
  ask_durationDays: {
    "en-IN":
      "How many days has this problem been going on?",
    "hi-IN":
      "यह समस्या कितने दिनों से चल रही है?",
    "mr-IN":
      "ही समस्या किती दिवसांपासून सुरू आहे?",
  },
  ask_peopleAffected: {
    "en-IN":
      "Approximately how many people or households are affected by this problem?",
    "hi-IN":
      "इस समस्या से लगभग कितने लोग या परिवार प्रभावित हैं?",
    "mr-IN":
      "या समस्येमुळे अंदाजे किती लोक किंवा कुटुंबे प्रभावित आहेत?",
  },
  ask_phoneMasked: {
    "en-IN":
      "Optionally, can you share your phone number's last 4 digits so we can follow up with you?",
    "hi-IN":
      "वैकल्पिक: क्या आप अपने फोन नंबर के अंतिम 4 अंक बता सकते हैं ताकि हम आपसे संपर्क कर सकें?",
    "mr-IN":
      "पर्यायी: तुम्ही तुमच्या फोन नंबरचे शेवटचे ४ अंक सांगू शकता का जेणेकरून आम्ही तुमच्याशी संपर्क करू शकू?",
  },
  duplicate_found: {
    "en-IN":
      "Someone near you has already reported this same problem. Would you like to join their complaint? Saying yes will add your household to the group.",
    "hi-IN":
      "आपके पास किसी ने पहले से यही समस्या दर्ज की है। क्या आप उनकी शिकायत में शामिल होना चाहते हैं? हाँ कहने से आपका घर उस समूह में जुड़ जाएगा।",
    "mr-IN":
      "तुमच्या जवळ कोणाने आधीच हीच समस्या नोंदवली आहे. तुम्हाला त्यांच्या तक्रारीत सामील व्हायचे आहे का? होय म्हटल्यास तुमचे घर त्या गटात जोडले जाईल.",
  },
  read_back_confirm: {
    "en-IN":
      "Let me read back your complaint. {summary} — Is this correct? Say yes to file it, or no to change something.",
    "hi-IN":
      "मैं आपकी शिकायत दोहराता हूं। {summary} — क्या यह सही है? दर्ज करने के लिए हाँ कहें, या कुछ बदलने के लिए नहीं कहें।",
    "mr-IN":
      "मी तुमची तक्रार पुन्हा सांगतो. {summary} — हे बरोबर आहे का? दाखल करण्यासाठी होय म्हणा, किंवा काही बदलण्यासाठी नाही म्हणा.",
  },
  file_and_receipt: {
    "en-IN":
      "Your complaint has been filed. Your ticket number is {code}. I will repeat: {code_spoken}. You will receive a follow-up call in 3 days.",
    "hi-IN":
      "आपकी शिकायत दर्ज कर दी गई है। आपका टिकट नंबर है {code}। मैं दोहराता हूं: {code_spoken}। 3 दिनों में आपसे संपर्क किया जाएगा।",
    "mr-IN":
      "तुमची तक्रार दाखल झाली आहे. तुमचा तिकीट क्रमांक आहे {code}. मी पुन्हा सांगतो: {code_spoken}. ३ दिवसांत तुमच्याशी संपर्क केला जाईल.",
  },
  emergency_banner: {
    "en-IN":
      "This sounds like an emergency. Please call 112 immediately for urgent help.",
    "hi-IN":
      "यह आपातकाल जैसा लगता है। तुरंत मदद के लिए कृपया अभी 112 पर कॉल करें।",
    "mr-IN":
      "हे आणीबाणीसारखे वाटते. त्वरित मदतीसाठी कृपया आत्ता 112 वर फोन करा.",
  },
  retry_silence: {
    "en-IN":
      "I didn't hear anything. Please try speaking again.",
    "hi-IN":
      "मुझे कुछ सुनाई नहीं दिया। कृपया फिर से बोलने की कोशिश करें।",
    "mr-IN":
      "मला काही ऐकू आले नाही. कृपया पुन्हा बोलण्याचा प्रयत्न करा.",
  },
  retry_noisy: {
    "en-IN":
      "I had trouble understanding. Could you speak a bit more clearly, or use the form below?",
    "hi-IN":
      "समझने में परेशानी हुई। क्या आप थोड़ा और स्पष्ट बोल सकते हैं, या नीचे दिए फॉर्म का उपयोग करें?",
    "mr-IN":
      "समजण्यात अडचण झाली. तुम्ही थोडे अधिक स्पष्टपणे बोलू शकता का, किंवा खालील फॉर्म वापरा?",
  },
  callback_day3: {
    "en-IN":
      "Hello! I'm calling about your complaint {code}. The officer has marked it as fixed. Is the problem actually resolved?",
    "hi-IN":
      "नमस्ते! मैं आपकी शिकायत {code} के बारे में कॉल कर रहा हूं। अधिकारी ने इसे ठीक बताया है। क्या समस्या वास्तव में हल हो गई है?",
    "mr-IN":
      "नमस्कार! मी तुमच्या तक्रार {code} बद्दल फोन करत आहे. अधिकाऱ्याने ती निश्चित केल्याचे सांगितले आहे. समस्या खरोखर सुटली का?",
  },
};

/**
 * Returns the native-script prompt for the current state and language.
 * Replaces {summary} and {code} placeholders.
 */
export function getStatePrompt(
  state: ConversationState,
  overrides?: { summary?: string; code?: string; codeSpoken?: string }
): string {
  const promptKey = getPromptKey(state);
  const lang = state.detectedLanguage;
  const template = STATIC_PROMPTS[promptKey]?.[lang] ?? STATIC_PROMPTS[promptKey]?.["en-IN"] ?? "";

  let result = template;
  if (overrides?.summary) result = result.replace("{summary}", overrides.summary);
  if (overrides?.code) result = result.replace("{code}", overrides.code);
  if (overrides?.codeSpoken) result = result.replace("{code_spoken}", overrides.codeSpoken);

  return result;
}

/**
 * Formats a 6-digit ticket code for digit-by-digit TTS reading.
 * "482910" → "4 - 8 - 2 - 9 - 1 - 0" (pauses for TTS)
 */
export function formatCodeForSpeech(code: string): string {
  return code.split("").join(" - ");
}

/**
 * URGENCY KEYWORDS in all three languages.
 * If any of these appear in the transcript, trigger the emergency banner.
 */
export const URGENCY_KEYWORDS: Record<Language, string[]> = {
  "en-IN": [
    "open manhole", "manhole", "live wire", "electric wire", "gas leak",
    "flood", "building collapse", "fire", "accident", "emergency", "urgent", "dangerous",
    "child fell", "someone fell",
  ],
  "hi-IN": [
    "खुला मैनहोल", "मैनहोल", "लाइव वायर", "बिजली का तार", "गैस लीक",
    "बाढ़", "इमारत गिर", "आग", "दुर्घटना", "आपात", "खतरनाक",
    "बच्चा गिरा",
  ],
  "mr-IN": [
    "उघडा मॅनहोल", "मॅनहोल", "लाइव वायर", "वीजेचा तार", "गॅस गळती",
    "पूर", "इमारत कोसळ", "आग", "अपघात", "आणीबाणी", "धोकादायक",
    "मूल पडले",
  ],
};

/**
 * Checks transcript for urgency keywords.
 * Returns matched keywords or empty array.
 */
export function detectUrgencyKeywords(
  transcript: string,
  language: Language
): string[] {
  const lower = transcript.toLowerCase();
  const keywords = [
    ...URGENCY_KEYWORDS[language],
    ...URGENCY_KEYWORDS["en-IN"], // always check English too (Hinglish)
  ];
  return keywords.filter((kw) => lower.includes(kw.toLowerCase()));
}

/**
 * Maps spoken issue category strings to IssueCategory enum.
 */
export function inferIssueCategory(text: string): IssueCategory | undefined {
  const lower = text.toLowerCase();
  if (/water|pani|paani|पानी|पाणी|tap|nala/.test(lower)) return "water";
  if (/garbage|kuda|कूड़ा|kachara|कचरा|waste|dustbin/.test(lower)) return "garbage";
  if (/road|sadak|सड़क|rasta|रस्ता|pothole|manhole|gadda/.test(lower)) return "road";
  if (/pension|पेंशन|निवृत्तीवेतन|old age|widow/.test(lower)) return "pension";
  if (/electric|bijli|बिजली|वीज|power|current|light/.test(lower)) return "electricity";
  if (/drain|nali|नाली|नाला|sewage|flood/.test(lower)) return "drainage";
  if (/street.*light|lamp|lamppost/.test(lower)) return "street_light";
  return undefined;
}

/** STORY PRESETS for 3 one-click demo scenarios */
export const STORY_PRESETS = {
  water: {
    id: "water" as const,
    labelEn: "Water Shortage",
    labelHi: "पानी की कमी",
    labelMr: "पाण्याची कमतरता",
    language: "hi-IN" as Language,
    mockTranscript:
      "sector 17 vashi mein 5 din se pani nahi aa raha hai, 150 families hain yahan",
    expectedSlots: {
      issueCategory: "water" as IssueCategory,
      landmark: "sector 17 ke paas vashi mein",
      durationDays: 5,
      peopleAffected: 150,
      urgency: "high" as const,
    },
    wardId: "aaaaaaaa-0001-0001-0001-000000000001",
    iconEmoji: "💧",
  },
  pension: {
    id: "pension" as const,
    labelEn: "Pending Pension",
    labelHi: "पेंशन रुकी हुई",
    labelMr: "निवृत्तीवेतन थांबलेले",
    language: "mr-IN" as Language,
    mockTranscript:
      "panvel juna gavat 3 mahinyapasun pension milat nahi ek 72 varsha vriddha",
    expectedSlots: {
      issueCategory: "pension" as IssueCategory,
      landmark: "panvel juna gavat",
      durationDays: 90,
      peopleAffected: 1,
      urgency: "high" as const,
    },
    wardId: "aaaaaaaa-0001-0001-0001-000000000004",
    iconEmoji: "🧾",
  },
  garbage: {
    id: "garbage" as const,
    labelEn: "Garbage Overflow",
    labelHi: "कूड़े का अंबार",
    labelMr: "कचरा भरलेला",
    language: "hi-IN" as Language,
    mockTranscript:
      "panvel station road ke paas 9 din se kuda nahi utha, bahut buri bdboo aa rahi hai 440 log hain",
    expectedSlots: {
      issueCategory: "garbage" as IssueCategory,
      landmark: "panvel station road kuda bahut jyada",
      durationDays: 9,
      peopleAffected: 440,
      urgency: "high" as const,
    },
    wardId: "aaaaaaaa-0001-0001-0001-000000000004",
    iconEmoji: "🗑️",
  },
} as const;

