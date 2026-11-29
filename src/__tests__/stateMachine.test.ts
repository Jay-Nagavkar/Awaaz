import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createInitialState,
  transition,
  getMissingFields,
  detectUrgencyKeywords,
  inferIssueCategory,
  formatCodeForSpeech,
  STORY_PRESETS,
} from "@/src/lib/stateMachine";

describe("Conversation State Machine (FSM)", () => {
  it("starts in IDLE state with empty slots", () => {
    const state = createInitialState("hi-IN");
    assert.equal(state.id, "IDLE");
    assert.equal(state.detectedLanguage, "hi-IN");
    assert.equal(state.followUpCount, 0);
  });

  it("transitions IDLE -> CONSENT_GREET -> LISTEN_ISSUE", () => {
    const s0 = createInitialState("en-IN");
    const r1 = transition(s0, "START");
    assert.equal(r1.state.id, "CONSENT_GREET");

    const r2 = transition(r1.state, "CONSENT_GIVEN");
    assert.equal(r2.state.id, "LISTEN_ISSUE");
  });

  it("asks missing fields up to max 3 follow-ups, then advances to CHECK_DUPLICATE", () => {
    let state = createInitialState("en-IN");
    state = transition(state, "START").state;
    state = transition(state, "CONSENT_GIVEN").state;

    let res = transition(state, "ISSUE_CAPTURED", {
      slots: { issueCategory: "water" },
    });
    assert.equal(res.state.id, "ASK_MISSING_FIELD");

    res = transition(res.state, "FIELD_ANSWERED", { slots: {} });
    assert.equal(res.state.id, "ASK_MISSING_FIELD");
    res = transition(res.state, "FIELD_ANSWERED", { slots: {} });
    assert.equal(res.state.id, "ASK_MISSING_FIELD");
    res = transition(res.state, "FIELD_ANSWERED", { slots: {} });
    assert.equal(res.state.id, "CHECK_DUPLICATE");
  });

  it("skips ASK_MISSING_FIELD when all required slots are already captured", () => {
    let state = createInitialState("hi-IN");
    state = transition(state, "START").state;
    state = transition(state, "CONSENT_GIVEN").state;

    const res = transition(state, "ISSUE_CAPTURED", {
      slots: {
        issueCategory: "water",
        landmark: "Sector 17 Nerul",
        durationDays: 3,
        peopleAffected: 10,
      },
    });
    assert.equal(res.state.id, "CHECK_DUPLICATE");
  });

  it("handles CHECK_DUPLICATE -> READ_BACK_CONFIRM -> FIX_FIELD -> READ_BACK_CONFIRM -> FILE_AND_RECEIPT", () => {
    let state = createInitialState("mr-IN");
    state = transition(state, "START").state;
    state = transition(state, "CONSENT_GIVEN").state;
    state = transition(state, "ISSUE_CAPTURED", {
      slots: {
        issueCategory: "garbage",
        landmark: "Vashi Station",
        durationDays: 2,
        peopleAffected: 15,
      },
    }).state;
    expectState(state.id, "CHECK_DUPLICATE");

    state = transition(state, "DUPLICATE_FOUND", { duplicateClusterId: "cluster-1" }).state;
    expectState(state.id, "READ_BACK_CONFIRM");

    state = transition(state, "USER_REJECTED").state;
    expectState(state.id, "FIX_FIELD");

    state = transition(state, "FIELD_FIXED", { slots: { durationDays: 5 } }).state;
    expectState(state.id, "READ_BACK_CONFIRM");
    assert.equal(state.slots.durationDays, 5);

    state = transition(state, "USER_CONFIRMED").state;
    expectState(state.id, "FILE_AND_RECEIPT");
  });

  it("detects urgency keywords in English, Hindi, and Marathi", () => {
    assert.ok(detectUrgencyKeywords("Live wire fallen on road", "en-IN").length > 0);
    assert.ok(detectUrgencyKeywords("खुला मैनहोल है सड़क पर", "hi-IN").length > 0);
    assert.equal(detectUrgencyKeywords("पाणी येत नाही तीन दिवसांपासून", "mr-IN").length, 0);
  });

  it("infers issue category from text", () => {
    assert.equal(inferIssueCategory("पाणी येत नाही सेक्टर 17 मध्ये"), "water");
    assert.equal(inferIssueCategory("कचरा गाडी आली नाही"), "garbage");
    assert.equal(inferIssueCategory("pension not received"), "pension");
  });

  it("formats ticket code digit-by-digit for speech", () => {
    assert.equal(formatCodeForSpeech("482910"), "4 - 8 - 2 - 9 - 1 - 0");
  });

  it("has 3 offline story presets", () => {
    assert.ok(STORY_PRESETS.water);
    assert.ok(STORY_PRESETS.pension);
    assert.ok(STORY_PRESETS.garbage);
    assert.ok(getMissingFields({ issueCategory: "water" }).length > 0);
  });
});

function expectState(actual: string, expected: string) {
  assert.equal(actual, expected);
}
