import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { classifyYesNo, extractSlots } from "@/src/lib/llm";

describe("Yes/No Intent & Slot Extraction (Rule-Based Fallback without API Key)", () => {
  it("classifies Hindi yes/no intents accurately", async () => {
    const yes1 = await classifyYesNo("हाँ सही है", "hi-IN");
    assert.equal(yes1.answer, "yes");

    const yes2 = await classifyYesNo("haan theek hai", "hi-IN");
    assert.equal(yes2.answer, "yes");

    const no1 = await classifyYesNo("नहीं गलत है", "hi-IN");
    assert.equal(no1.answer, "no");
  });

  it("classifies Marathi yes/no intents accurately", async () => {
    const yes1 = await classifyYesNo("होय बरोबर आहे", "mr-IN");
    assert.equal(yes1.answer, "yes");

    const no1 = await classifyYesNo("नाही बदलायचं आहे", "mr-IN");
    assert.equal(no1.answer, "no");
  });

  it("classifies English yes/no intents accurately", async () => {
    const yes1 = await classifyYesNo("yes that is correct", "en-IN");
    assert.equal(yes1.answer, "yes");

    const no1 = await classifyYesNo("no fix the landmark", "en-IN");
    assert.equal(no1.answer, "no");
  });

  it("extracts slots via rule-based fallback when GEMINI_API_KEY is absent", async () => {
    const res = await extractSlots(
      "Sector 17 Nerul mein 3 din se paani nahi aa raha hai",
      "hi-IN"
    );
    expectCategory(res.slots.issueCategory, "water");
    assert.equal(res.slots.durationDays, 3);
  });
});

function expectCategory(actual: unknown, expected: string) {
  assert.equal(actual, expected);
}
