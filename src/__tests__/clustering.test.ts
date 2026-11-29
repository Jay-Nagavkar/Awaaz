import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { findMatchingCluster } from "@/src/lib/clustering";
import { matchLandmark } from "@/src/lib/landmarks";
import { DEMO_CLUSTERS } from "@/src/lib/demoSeed";

describe("Clustering & Fuzzy Landmark Matching", () => {
  it("matches Hindi/Marathi/English landmark aliases", () => {
    const m1 = matchLandmark("नेरुल सेक्टर 17");
    assert.notEqual(m1, null);

    const m2 = matchLandmark("Vashi Railway Station");
    assert.notEqual(m2, null);
  });

  it("finds matching community cluster for same ward, category, and landmark", () => {
    const firstCluster = DEMO_CLUSTERS[0];
    const result = findMatchingCluster(
      DEMO_CLUSTERS,
      firstCluster.wardId,
      firstCluster.issueCategory,
      firstCluster.landmarkNormalized
    );
    assert.equal(result.matched, true);
    assert.equal(result.cluster?.id, firstCluster.id);
  });

  it("does not match cluster when issue category differs", () => {
    const firstCluster = DEMO_CLUSTERS[0];
    const result = findMatchingCluster(
      DEMO_CLUSTERS,
      firstCluster.wardId,
      firstCluster.issueCategory === "water" ? "pension" : "water",
      firstCluster.landmarkNormalized
    );
    assert.equal(result.matched, false);
  });
});
