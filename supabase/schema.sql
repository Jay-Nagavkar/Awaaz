-- ============================================================
-- AWAAZ — Supabase PostgreSQL Schema
-- Source of Truth: DO NOT modify without updating AGENT.md
-- ============================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm"; -- for fuzzy matching

-- ============================================================
-- TABLE: wards
-- Mumbai / Navi Mumbai municipal wards
-- ============================================================
CREATE TABLE IF NOT EXISTS wards (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name             TEXT NOT NULL,
  code             TEXT NOT NULL UNIQUE,         -- e.g., "K-West", "NM-04"
  city             TEXT NOT NULL DEFAULT 'Mumbai',
  officer_name     TEXT NOT NULL,
  officer_email    TEXT,
  avg_sla_days     INTEGER NOT NULL DEFAULT 7,   -- ward's historical SLA in days
  population       INTEGER,
  area_sq_km       NUMERIC(6,2),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- TABLE: clusters
-- Auto-grouped complaint clusters (same ward + category + landmark)
-- ============================================================
CREATE TABLE IF NOT EXISTS clusters (
  id                   UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ward_id              UUID NOT NULL REFERENCES wards(id) ON DELETE CASCADE,
  issue_category       TEXT NOT NULL,            -- e.g., "water", "garbage", "road", "pension", "electricity"
  landmark_normalized  TEXT NOT NULL,            -- normalized canonical form of the landmark
  household_count      INTEGER NOT NULL DEFAULT 1,
  ticket_count         INTEGER NOT NULL DEFAULT 1,
  urgency_score        NUMERIC(4,2) NOT NULL DEFAULT 1.0,
  status               TEXT NOT NULL DEFAULT 'active'
                         CHECK (status IN ('active', 'resolved', 'escalated')),
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_clusters_ward_category
  ON clusters(ward_id, issue_category, landmark_normalized);

-- ============================================================
-- TABLE: tickets
-- Core grievance record
-- ============================================================
CREATE TABLE IF NOT EXISTS tickets (
  id                       UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ticket_code              CHAR(6) NOT NULL UNIQUE,  -- 6-digit spoken digit-by-digit, e.g. "482910"
  cluster_id               UUID REFERENCES clusters(id) ON DELETE SET NULL,
  ward_id                  UUID NOT NULL REFERENCES wards(id) ON DELETE RESTRICT,
  language                 TEXT NOT NULL DEFAULT 'en-IN'
                             CHECK (language IN ('en-IN', 'hi-IN', 'mr-IN')),
  issue_category           TEXT NOT NULL
                             CHECK (issue_category IN ('water', 'garbage', 'road', 'pension', 'electricity', 'drainage', 'street_light', 'other')),
  summary_en               TEXT NOT NULL,            -- English summary (LLM generated)
  summary_native           TEXT NOT NULL,            -- Native-script summary (Devanagari for hi/mr, Latin for en)
  landmark_raw             TEXT NOT NULL,            -- Exactly as citizen spoke it
  landmark_matched         TEXT,                     -- Fuzzy-matched canonical form
  duration_days            INTEGER,                  -- "How many days has this been a problem?"
  people_affected          INTEGER,                  -- Estimated number of people affected
  urgency                  TEXT NOT NULL DEFAULT 'normal'
                             CHECK (urgency IN ('normal', 'high', 'emergency')),
  phone_masked             TEXT,                     -- e.g., "******4321" — raw NEVER stored
  status                   TEXT NOT NULL DEFAULT 'open'
                             CHECK (status IN (
                               'open',
                               'assigned',
                               'awaiting_citizen_confirmation',
                               'confirmed_closed',
                               'reopened_escalated',
                               'deleted_by_citizen'
                             )),
  escalation_level         INTEGER NOT NULL DEFAULT 0
                             CHECK (escalation_level BETWEEN 0 AND 2),
                             -- 0 = Ward Officer, 1 = Asst. Commissioner, 2 = Dy. Commissioner
  officer_marked_fixed_at  TIMESTAMPTZ,
  citizen_confirmed_at     TIMESTAMPTZ,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tickets_ward_status    ON tickets(ward_id, status);
CREATE INDEX IF NOT EXISTS idx_tickets_cluster        ON tickets(cluster_id);
CREATE INDEX IF NOT EXISTS idx_tickets_code           ON tickets(ticket_code);
CREATE INDEX IF NOT EXISTS idx_tickets_created        ON tickets(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tickets_urgency        ON tickets(urgency, status);

-- ============================================================
-- TABLE: ticket_events
-- APPEND-ONLY immutable audit trail — NO UPDATE, NO DELETE
-- ============================================================
CREATE TABLE IF NOT EXISTS ticket_events (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ticket_id       UUID NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  actor_role      TEXT NOT NULL
                    CHECK (actor_role IN ('citizen', 'officer', 'system')),
  action          TEXT NOT NULL,                -- e.g., "filed", "assigned", "marked_fixed", "confirmed_closed", "reopened", "escalated", "deleted"
  previous_status TEXT,
  new_status      TEXT,
  metadata_json   JSONB,                        -- arbitrary context (officer_id, callback_day, reason, etc.)
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_events_ticket     ON ticket_events(ticket_id, created_at);
CREATE INDEX IF NOT EXISTS idx_events_actor      ON ticket_events(actor_role, action);

-- ============================================================
-- ROW-LEVEL SECURITY (enable, then policies per role)
-- ============================================================
ALTER TABLE wards           ENABLE ROW LEVEL SECURITY;
ALTER TABLE clusters        ENABLE ROW LEVEL SECURITY;
ALTER TABLE tickets         ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticket_events   ENABLE ROW LEVEL SECURITY;

-- Public read-only on wards and clusters
CREATE POLICY "public_read_wards"    ON wards          FOR SELECT USING (true);
CREATE POLICY "public_read_clusters" ON clusters        FOR SELECT USING (true);

-- Public read on tickets (anonymized — no personal data in select)
CREATE POLICY "public_read_tickets"  ON tickets         FOR SELECT USING (true);
CREATE POLICY "public_read_events"   ON ticket_events   FOR SELECT USING (true);

-- Service role (server-side) can do everything
CREATE POLICY "service_all_wards"    ON wards          FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "service_all_clusters" ON clusters        FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "service_all_tickets"  ON tickets         FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "service_insert_events" ON ticket_events  FOR INSERT WITH CHECK (auth.role() = 'service_role');
-- NOTE: No UPDATE or DELETE policy on ticket_events — append-only enforced at DB level

-- ============================================================
-- TRIGGERS: auto-update updated_at
-- ============================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_clusters_updated_at
  BEFORE UPDATE ON clusters
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_tickets_updated_at
  BEFORE UPDATE ON tickets
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================
-- TICKET CODE GENERATOR
-- Generates a unique 6-digit numeric code
-- ============================================================
CREATE OR REPLACE FUNCTION generate_ticket_code()
RETURNS CHAR(6) AS $$
DECLARE
  code CHAR(6);
  attempts INTEGER := 0;
BEGIN
  LOOP
    code := LPAD(FLOOR(RANDOM() * 1000000)::TEXT, 6, '0');
    EXIT WHEN NOT EXISTS (SELECT 1 FROM tickets WHERE ticket_code = code);
    attempts := attempts + 1;
    IF attempts > 100 THEN
      RAISE EXCEPTION 'Could not generate unique ticket code after 100 attempts';
    END IF;
  END LOOP;
  RETURN code;
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- REALTIME: Enable for key tables
-- Run these in Supabase Dashboard → Database → Replication
-- or via: supabase realtime enable-extension
-- ============================================================
-- ALTER PUBLICATION supabase_realtime ADD TABLE tickets;
-- ALTER PUBLICATION supabase_realtime ADD TABLE clusters;
-- ALTER PUBLICATION supabase_realtime ADD TABLE ticket_events;

