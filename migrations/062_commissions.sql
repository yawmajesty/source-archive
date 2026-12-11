-- ─────────────────────────────────────────────────────────────
-- 062 — Commission on a collection's profit.
--
-- Work comes in through people: an introducer, a former colleague, a
-- designer who brings a brand along. They are owed a share of what the
-- job makes, and until now that share lived in somebody's head and in
-- a WhatsApp thread. It was never in the figures, so the finance page
-- showed a profit the agency did not actually keep.
--
-- Two tables, because the two things change at different rates. A
-- partner is a person you work with for years. A commission is one
-- deal on one collection, struck once and then left alone.
--
--   commission_partners   — who earns, and their usual rate
--   project_commissions   — the deal: this person, this collection, N%
--
-- The rate is a percentage of the collection's PROFIT, not its
-- revenue: money received less money spent. A job that loses money
-- owes no commission, and nothing is ever clawed back.
--
-- Paying a commission is an ordinary ledger entry, filed under the
-- 'commission' category against the collection, with
-- source_ref = 'commission:<project_commissions.id>'. That is what
-- makes a payment countable: what is owed is what has been earned
-- less what those rows add up to.
--
-- It also means commission has to be taken OUT of the profit the
-- commission is calculated on, or the two chase each other down —
-- paying 10% reduces the profit, which reduces the 10%. See
-- commissionSpent in lib/project-pnl.ts, which is what holds that
-- line.
--
-- Nothing here is agency-wide settings: a partner belongs to one
-- agency and is read only by its members.
--
-- SAFE TO RE-RUN.
-- ─────────────────────────────────────────────────────────────

-- ── Who earns ────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.commission_partners (
  id           TEXT PRIMARY KEY DEFAULT ('cp-' || replace(gen_random_uuid()::text, '-', '')),
  agency_id    TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  email        TEXT,
  note         TEXT,
  -- The rate you normally give this person, filled in when they are
  -- added to a collection. Nullable: plenty of arrangements are struck
  -- one job at a time.
  default_rate NUMERIC(5,2),
  -- Archived rather than deleted. A partner who has been paid is part
  -- of the record, and deleting them would take the history with them.
  archived_at  TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.commission_partners IS
  'People owed a share of what a collection makes. default_rate is a percentage of profit, used to prefill when they are added to a project.';

CREATE INDEX IF NOT EXISTS idx_commission_partners_agency
  ON public.commission_partners (agency_id);

DROP TRIGGER IF EXISTS trg_commission_partners_updated ON public.commission_partners;
CREATE TRIGGER trg_commission_partners_updated
  BEFORE UPDATE ON public.commission_partners
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ── The deal ─────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.project_commissions (
  id          TEXT PRIMARY KEY DEFAULT ('pcm-' || replace(gen_random_uuid()::text, '-', '')),
  agency_id   TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE CASCADE,
  project_id  TEXT NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  partner_id  TEXT NOT NULL REFERENCES public.commission_partners(id) ON DELETE CASCADE,
  -- Percent of the collection's profit. 0 is allowed and means a
  -- recorded arrangement that pays nothing on this one.
  rate        NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (rate >= 0 AND rate <= 100),
  note        TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- One rate per person per collection. Two rows would silently pay
  -- twice.
  UNIQUE (project_id, partner_id)
);

COMMENT ON TABLE public.project_commissions IS
  'One person''s cut of one collection. rate is a percentage of profit received less spent, excluding commission already paid. Payments are cost rows with source_ref = ''commission:'' || id.';

CREATE INDEX IF NOT EXISTS idx_project_commissions_agency
  ON public.project_commissions (agency_id);
CREATE INDEX IF NOT EXISTS idx_project_commissions_project
  ON public.project_commissions (project_id);
CREATE INDEX IF NOT EXISTS idx_project_commissions_partner
  ON public.project_commissions (partner_id);

DROP TRIGGER IF EXISTS trg_project_commissions_updated ON public.project_commissions;
CREATE TRIGGER trg_project_commissions_updated
  BEFORE UPDATE ON public.project_commissions
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ── Who may see it ───────────────────────────────────────────
-- Same shape as every other agency-scoped table: members of the
-- owning agency, nobody else. What the agency pays out is not
-- something a client portal should ever be able to reach.

ALTER TABLE public.commission_partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_commissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cpartners_agency_select ON public.commission_partners;
DROP POLICY IF EXISTS cpartners_agency_insert ON public.commission_partners;
DROP POLICY IF EXISTS cpartners_agency_update ON public.commission_partners;
DROP POLICY IF EXISTS cpartners_agency_delete ON public.commission_partners;

CREATE POLICY cpartners_agency_select ON public.commission_partners
  FOR SELECT USING (public.is_agency_member(agency_id));
CREATE POLICY cpartners_agency_insert ON public.commission_partners
  FOR INSERT WITH CHECK (public.is_agency_member(agency_id));
CREATE POLICY cpartners_agency_update ON public.commission_partners
  FOR UPDATE USING (public.is_agency_member(agency_id))
  WITH CHECK (public.is_agency_member(agency_id));
CREATE POLICY cpartners_agency_delete ON public.commission_partners
  FOR DELETE USING (public.is_agency_member(agency_id));

DROP POLICY IF EXISTS pcomm_agency_select ON public.project_commissions;
DROP POLICY IF EXISTS pcomm_agency_insert ON public.project_commissions;
DROP POLICY IF EXISTS pcomm_agency_update ON public.project_commissions;
DROP POLICY IF EXISTS pcomm_agency_delete ON public.project_commissions;

CREATE POLICY pcomm_agency_select ON public.project_commissions
  FOR SELECT USING (public.is_agency_member(agency_id));
CREATE POLICY pcomm_agency_insert ON public.project_commissions
  FOR INSERT WITH CHECK (public.is_agency_member(agency_id));
CREATE POLICY pcomm_agency_update ON public.project_commissions
  FOR UPDATE USING (public.is_agency_member(agency_id))
  WITH CHECK (public.is_agency_member(agency_id));
CREATE POLICY pcomm_agency_delete ON public.project_commissions
  FOR DELETE USING (public.is_agency_member(agency_id));
