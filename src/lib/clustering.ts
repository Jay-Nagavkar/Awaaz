/**
 * src/lib/clustering.ts
 * ============================================================
 * Rule-based auto-cluster grouping for Awaaz.
 *
 * Groups tickets sharing: ward_id + issue_category + landmark_matched
 * within a configurable time window.
 *
 * INVARIANT: Clustering is purely additive — it never deletes or modifies tickets.
 * INVARIANT: A ticket can join at most one cluster.
 * ============================================================
 */

import type { Cluster, Ticket, IssueCategory } from "@/src/types/awaaz";

// ============================================================
// CLUSTER MATCH CONFIG
// ============================================================

export interface ClusterMatchConfig {
  /** Max days between tickets to be considered same cluster */
  windowDays: number;
  /** Similarity threshold for landmark matching (0-1, higher = stricter) */
  landmarkSimilarityThreshold: number;
}

const DEFAULT_CONFIG: ClusterMatchConfig = {
  windowDays: 14,
  landmarkSimilarityThreshold: 0.8,
};

// ============================================================
// CLUSTER MATCH LOGIC
// ============================================================

export interface ClusterMatchResult {
  matched: boolean;
  cluster?: Cluster;
  score: number; // 0–1 confidence
  reason?: string;
}

/**
 * Finds an existing active cluster that matches the given ticket attributes.
 * Returns the best matching cluster or null.
 *
 * Rules (all must match):
 * 1. Same wardId
 * 2. Same issueCategory
 * 3. Landmark is similar (normalized string comparison)
 * 4. Cluster was created within windowDays
 * 5. Cluster status is 'active'
 */
export function findMatchingCluster(
  clusters: Cluster[],
  wardId: string,
  issueCategory: IssueCategory,
  landmarkMatched: string,
  config: ClusterMatchConfig = DEFAULT_CONFIG
): ClusterMatchResult {
  const activeClusters = clusters.filter(
    (c) =>
      c.wardId === wardId &&
      c.issueCategory === issueCategory &&
      c.status === "active" &&
      isWithinWindow(c.createdAt, config.windowDays)
  );

  if (!activeClusters.length) {
    return { matched: false, score: 0 };
  }

  // Find best landmark match
  let bestCluster: Cluster | undefined;
  let bestScore = 0;

  for (const cluster of activeClusters) {
    const score = landmarkSimilarity(
      normalizeLandmarkForCluster(cluster.landmarkNormalized),
      normalizeLandmarkForCluster(landmarkMatched)
    );

    if (score > bestScore) {
      bestScore = score;
      bestCluster = cluster;
    }
  }

  if (
    bestCluster &&
    bestScore >= config.landmarkSimilarityThreshold
  ) {
    return {
      matched: true,
      cluster: bestCluster,
      score: bestScore,
      reason: `Matched cluster: ${bestCluster.landmarkNormalized} (${Math.round(bestScore * 100)}% similar)`,
    };
  }

  return { matched: false, score: bestScore };
}

/**
 * Determines whether a new ticket should trigger cluster creation
 * or simply be filed standalone.
 */
export function shouldCreateCluster(existingClusterTickets: Ticket[]): boolean {
  // Create a cluster when 2+ tickets share the same ward+category+landmark
  return existingClusterTickets.length >= 1;
}

/**
 * Builds the payload for creating a new cluster from a ticket.
 */
export function buildNewClusterPayload(
  ticket: Ticket,
  landmarkNormalized: string
): Omit<Cluster, "id" | "createdAt" | "updatedAt" | "ward"> {
  return {
    wardId: ticket.wardId,
    issueCategory: ticket.issueCategory,
    landmarkNormalized,
    householdCount: ticket.peopleAffected ?? 1,
    ticketCount: 1,
    urgencyScore: urgencyToScore(ticket.urgency),
    status: "active",
  };
}

/**
 * Builds the SQL update payload for incrementing a cluster's ticket count.
 */
export function buildClusterIncrementPayload(
  cluster: Cluster,
  newTicket: Ticket
): { householdCount: number; ticketCount: number; urgencyScore: number } {
  const newHouseholds = cluster.householdCount + (newTicket.peopleAffected ?? 1);
  const newTicketCount = cluster.ticketCount + 1;

  // Urgency score = weighted average (more tickets = stronger signal)
  const newUrgencyScore =
    (cluster.urgencyScore * cluster.ticketCount + urgencyToScore(newTicket.urgency)) /
    newTicketCount;

  return {
    householdCount: newHouseholds,
    ticketCount: newTicketCount,
    urgencyScore: parseFloat(newUrgencyScore.toFixed(2)),
  };
}

// ============================================================
// SIMILARITY HELPERS
// ============================================================

/** Normalize landmark for cluster matching (remove sectors/numbers for broader matching) */
function normalizeLandmarkForCluster(landmark: string): string {
  return landmark
    .toLowerCase()
    .replace(/sector \d+/gi, "sector")   // "sector 17" → "sector" for similarity
    .replace(/plot \d+/gi, "plot")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Simple Jaccard-like similarity for landmark strings.
 * Splits into word tokens, computes overlap / union.
 */
function landmarkSimilarity(a: string, b: string): number {
  const setA = new Set(a.split(" ").filter((w) => w.length > 2));
  const setB = new Set(b.split(" ").filter((w) => w.length > 2));

  if (setA.size === 0 && setB.size === 0) return 1;
  if (setA.size === 0 || setB.size === 0) return 0;

  let intersection = 0;
  for (const word of setA) {
    if (setB.has(word)) intersection++;
  }

  const union = setA.size + setB.size - intersection;
  return intersection / union;
}

/** Is the given ISO timestamp within `days` days of now? */
function isWithinWindow(isoTimestamp: string, days: number): boolean {
  const created = new Date(isoTimestamp);
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);
  return created >= cutoff;
}

/** Maps urgency string to numeric score for urgency_score column */
function urgencyToScore(urgency: string): number {
  switch (urgency) {
    case "emergency": return 5.0;
    case "high": return 3.0;
    default: return 1.0;
  }
}

// ============================================================
// CLUSTER DISPLAY HELPERS
// ============================================================

export interface ClusterSummary {
  clusterId: string;
  label: string;              // "38 households • 5 days"
  issueEmoji: string;
  urgencyBadge: string;
  wardCode: string;
  status: Cluster["status"];
}

const ISSUE_EMOJI: Record<string, string> = {
  water: "💧",
  garbage: "🗑️",
  road: "🚧",
  pension: "🧾",
  electricity: "⚡",
  drainage: "🌊",
  street_light: "💡",
  other: "📋",
};

export function buildClusterSummary(
  cluster: Cluster,
  daysAgo: number
): ClusterSummary {
  return {
    clusterId: cluster.id,
    label: `${cluster.householdCount} households • ${daysAgo} days`,
    issueEmoji: ISSUE_EMOJI[cluster.issueCategory] ?? "📋",
    urgencyBadge:
      cluster.urgencyScore >= 4
        ? "🔴 Emergency"
        : cluster.urgencyScore >= 2.5
        ? "🟡 High"
        : "🟢 Normal",
    wardCode: cluster.ward?.code ?? "",
    status: cluster.status,
  };
}

