/**
 * src/lib/demoSeed.ts
 * ============================================================
 * Shared client-safe fallback seed data for Awaaz demo mode
 * when Supabase environment variables are not configured.
 * ============================================================
 */

import type { Ward, Cluster, Ticket, TicketEvent } from "@/src/types/awaaz";

const nowMinusDays = (days: number) =>
  new Date(Date.now() - days * 86_400_000).toISOString();

export const DEMO_WARDS: Ward[] = [
  {
    id: "aaaaaaaa-0001-0001-0001-000000000001",
    name: "Vashi",
    code: "NM-01",
    city: "Navi Mumbai",
    officerName: "Rajesh Pawar",
    avgSlaDays: 5,
    createdAt: nowMinusDays(30),
  },
  {
    id: "aaaaaaaa-0001-0001-0001-000000000002",
    name: "Nerul",
    code: "NM-02",
    city: "Navi Mumbai",
    officerName: "Sunita Desai",
    avgSlaDays: 7,
    createdAt: nowMinusDays(30),
  },
  {
    id: "aaaaaaaa-0001-0001-0001-000000000003",
    name: "Kharghar",
    code: "NM-03",
    city: "Navi Mumbai",
    officerName: "Mahesh Kulkarni",
    avgSlaDays: 6,
    createdAt: nowMinusDays(30),
  },
  {
    id: "aaaaaaaa-0001-0001-0001-000000000004",
    name: "Panvel",
    code: "NM-04",
    city: "Navi Mumbai",
    officerName: "Priya Sharma",
    avgSlaDays: 9,
    createdAt: nowMinusDays(30),
  },
];

export const WARD_SLA_MAP: Record<string, number> = Object.fromEntries(
  DEMO_WARDS.map((w) => [w.id, w.avgSlaDays])
);

export const DEMO_CLUSTERS: Cluster[] = [
  {
    id: "cccccccc-0001-0001-0001-000000000001",
    wardId: "aaaaaaaa-0001-0001-0001-000000000001",
    issueCategory: "water",
    landmarkNormalized: "Sector 17 Vashi",
    householdCount: 38,
    ticketCount: 12,
    urgencyScore: 3.8,
    status: "active",
    createdAt: nowMinusDays(5),
    updatedAt: nowMinusDays(1),
  },
  {
    id: "cccccccc-0001-0001-0001-000000000002",
    wardId: "aaaaaaaa-0001-0001-0001-000000000002",
    issueCategory: "garbage",
    landmarkNormalized: "Nerul Sector 21 Market",
    householdCount: 22,
    ticketCount: 8,
    urgencyScore: 2.5,
    status: "active",
    createdAt: nowMinusDays(3),
    updatedAt: nowMinusDays(1),
  },
  {
    id: "cccccccc-0001-0001-0001-000000000008",
    wardId: "aaaaaaaa-0001-0001-0001-000000000004",
    issueCategory: "garbage",
    landmarkNormalized: "Panvel Station Road",
    householdCount: 44,
    ticketCount: 14,
    urgencyScore: 4.1,
    status: "escalated",
    createdAt: nowMinusDays(9),
    updatedAt: nowMinusDays(1),
  },
];

export const DEMO_TICKETS: Ticket[] = [
  {
    id: "tttttttt-0001-0001-0001-000000000001",
    ticketCode: "482910",
    clusterId: "cccccccc-0001-0001-0001-000000000001",
    wardId: "aaaaaaaa-0001-0001-0001-000000000001",
    language: "hi-IN",
    issueCategory: "water",
    summaryEn: "No water supply in Sector 17 Vashi for 5 days. ~150 families affected.",
    summaryNative: "वाशी सेक्टर 17 में 5 दिनों से पानी नहीं आ रहा है। लगभग 150 परिवार प्रभावित हैं।",
    landmarkRaw: "sector 17 ke paas vashi mein",
    landmarkMatched: "Sector 17 Vashi",
    durationDays: 5,
    peopleAffected: 150,
    urgency: "high",
    phoneMasked: "******7823",
    status: "open",
    escalationLevel: 0,
    createdAt: nowMinusDays(5),
    updatedAt: nowMinusDays(5),
  },
  {
    id: "tttttttt-0001-0001-0001-000000000003",
    ticketCode: "751203",
    clusterId: "cccccccc-0001-0001-0001-000000000001",
    wardId: "aaaaaaaa-0001-0001-0001-000000000001",
    language: "en-IN",
    issueCategory: "water",
    summaryEn: "No water supply since last week in Sector 17 Vashi. 38 flats affected.",
    summaryNative: "No water supply since last week in Sector 17 Vashi. 38 flats affected.",
    landmarkRaw: "Sector 17 Vashi near market",
    landmarkMatched: "Sector 17 Vashi",
    durationDays: 7,
    peopleAffected: 190,
    urgency: "high",
    phoneMasked: "******9012",
    status: "awaiting_citizen_confirmation",
    escalationLevel: 0,
    officerMarkedFixedAt: nowMinusDays(1),
    createdAt: nowMinusDays(7),
    updatedAt: nowMinusDays(1),
  },
  {
    id: "tttttttt-0001-0001-0001-000000000004",
    ticketCode: "628341",
    clusterId: "cccccccc-0001-0001-0001-000000000002",
    wardId: "aaaaaaaa-0001-0001-0001-000000000002",
    language: "hi-IN",
    issueCategory: "garbage",
    summaryEn: "Garbage not collected near Sector 21 market for 3 days.",
    summaryNative: "सेक्टर 21 बाजार के पास 3 दिनों से कूड़ा नहीं उठाया गया।",
    landmarkRaw: "sector 21 market ke bahar kuda pada hai",
    landmarkMatched: "Nerul Sector 21 Market",
    durationDays: 3,
    peopleAffected: 80,
    urgency: "high",
    phoneMasked: "******5612",
    status: "open",
    escalationLevel: 0,
    createdAt: nowMinusDays(3),
    updatedAt: nowMinusDays(3),
  },
  {
    id: "tttttttt-0001-0001-0001-000000000005",
    ticketCode: "394820",
    clusterId: "cccccccc-0001-0001-0001-000000000002",
    wardId: "aaaaaaaa-0001-0001-0001-000000000002",
    language: "en-IN",
    issueCategory: "garbage",
    summaryEn: "Overflowing garbage bins near Nerul Sector 21 market.",
    summaryNative: "Overflowing garbage bins near Nerul Sector 21 market.",
    landmarkRaw: "Nerul market sector 21",
    landmarkMatched: "Nerul Sector 21 Market",
    durationDays: 3,
    peopleAffected: 60,
    urgency: "normal",
    phoneMasked: "******4401",
    status: "confirmed_closed",
    escalationLevel: 0,
    officerMarkedFixedAt: nowMinusDays(1),
    citizenConfirmedAt: nowMinusDays(0),
    createdAt: nowMinusDays(5),
    updatedAt: nowMinusDays(0),
  },
  {
    id: "tttttttt-0001-0001-0001-000000000006",
    ticketCode: "573918",
    wardId: "aaaaaaaa-0001-0001-0001-000000000003",
    language: "mr-IN",
    issueCategory: "road",
    summaryEn: "Large pothole on Sector 7 main road causing accidents.",
    summaryNative: "खारघर सेक्टर ७ मुख्य रस्त्यावर मोठा खड्डा आहे. आधीच २ दुचाकी पडल्या आहेत.",
    landmarkRaw: "kharghar sector 7 road",
    landmarkMatched: "Kharghar Sector 7 Main Road",
    durationDays: 8,
    peopleAffected: 500,
    urgency: "emergency",
    phoneMasked: "******6789",
    status: "reopened_escalated",
    escalationLevel: 1,
    officerMarkedFixedAt: nowMinusDays(3),
    createdAt: nowMinusDays(8),
    updatedAt: nowMinusDays(2),
  },
  {
    id: "tttttttt-0001-0001-0001-000000000009",
    ticketCode: "293741",
    wardId: "aaaaaaaa-0001-0001-0001-000000000004",
    language: "hi-IN",
    issueCategory: "pension",
    summaryEn: "Widow pension stopped abruptly for 68-year-old woman in Panvel Old Town.",
    summaryNative: "पनवेल पुराने शहर में 68 वर्षीय विधवा की पेंशन अचानक बंद हो गई।",
    landmarkRaw: "panvel purane gaon mein pension band ho gayi",
    landmarkMatched: "Panvel Old Town",
    durationDays: 60,
    peopleAffected: 1,
    urgency: "high",
    phoneMasked: "******8899",
    status: "awaiting_citizen_confirmation",
    escalationLevel: 0,
    officerMarkedFixedAt: nowMinusDays(2),
    createdAt: nowMinusDays(10),
    updatedAt: nowMinusDays(2),
  },
  {
    id: "tttttttt-0001-0001-0001-000000000018",
    ticketCode: "819374",
    wardId: "aaaaaaaa-0001-0001-0001-000000000003",
    language: "hi-IN",
    issueCategory: "road",
    summaryEn: "Open manhole on Kharghar Sector 15 road near school. Emergency.",
    summaryNative: "खारघर सेक्टर 15 स्कूल के पास खुला मैनहोल। आपात — बच्चा लगभग गिर गया।",
    landmarkRaw: "kharghar sector 15 school ke paas khula manhole",
    landmarkMatched: "Kharghar Sector 15 School Road",
    durationDays: 1,
    peopleAffected: 400,
    urgency: "emergency",
    phoneMasked: "******2219",
    status: "assigned",
    escalationLevel: 0,
    createdAt: nowMinusDays(1),
    updatedAt: nowMinusDays(1),
  },
];

export function buildFallbackEvents(ticket: Ticket): TicketEvent[] {
  const events: TicketEvent[] = [
    {
      id: `evt-${ticket.id}-1`,
      ticketId: ticket.id,
      actorRole: "citizen",
      action: "filed",
      newStatus: "open",
      metadataJson: { language: ticket.language, channel: "voice", urgency: ticket.urgency },
      createdAt: ticket.createdAt,
    },
  ];
  if (ticket.status !== "open") {
    events.push({
      id: `evt-${ticket.id}-2`,
      ticketId: ticket.id,
      actorRole: "officer",
      action: "assigned",
      previousStatus: "open",
      newStatus: "assigned",
      metadataJson: { note: "Assigned to ward field team" },
      createdAt: ticket.createdAt,
    });
  }
  if (ticket.officerMarkedFixedAt) {
    events.push({
      id: `evt-${ticket.id}-3`,
      ticketId: ticket.id,
      actorRole: "officer",
      action: "marked_fixed",
      previousStatus: "assigned",
      newStatus: "awaiting_citizen_confirmation",
      metadataJson: { note: "Officer marked issue resolved — awaiting citizen voice audit" },
      createdAt: ticket.officerMarkedFixedAt,
    });
  }
  if (ticket.status === "confirmed_closed" && ticket.citizenConfirmedAt) {
    events.push({
      id: `evt-${ticket.id}-4`,
      ticketId: ticket.id,
      actorRole: "citizen",
      action: "confirmed_closed",
      previousStatus: "awaiting_citizen_confirmation",
      newStatus: "confirmed_closed",
      metadataJson: { callback_day: 3, response: "yes", simulated: true },
      createdAt: ticket.citizenConfirmedAt,
    });
  }
  if (ticket.status === "reopened_escalated") {
    events.push({
      id: `evt-${ticket.id}-4`,
      ticketId: ticket.id,
      actorRole: "citizen",
      action: "reopened",
      previousStatus: "awaiting_citizen_confirmation",
      newStatus: "reopened_escalated",
      metadataJson: { callback_day: 3, response: "no", reason: "Issue still unresolved on ground" },
      createdAt: ticket.updatedAt,
    });
    events.push({
      id: `evt-${ticket.id}-5`,
      ticketId: ticket.id,
      actorRole: "system",
      action: "escalated",
      previousStatus: "reopened_escalated",
      newStatus: "reopened_escalated",
      metadataJson: { escalation_level: ticket.escalationLevel, escalated_to: "Asst. Commissioner" },
      createdAt: ticket.updatedAt,
    });
  }
  return events;
}
