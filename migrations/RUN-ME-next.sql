-- ═══════════════════════════════════════════════════════════
-- Source Archive — everything outstanding, in order.
-- Paste the whole thing into the Supabase SQL editor and Run.
-- Safe to run more than once.
-- ═══════════════════════════════════════════════════════════

ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS counts_in_pnl BOOLEAN NOT NULL DEFAULT TRUE;
COMMENT ON COLUMN public.projects.counts_in_pnl IS
  'False leaves this project out of profit-and-loss totals and the project ranking — for in-house or personal work that is not the company''s money. The project, its styles and its ledger rows are untouched; see app/(app)/finance/project-money.ts.';

UPDATE public.costs c
SET category = 'techpack'
FROM public.sampling_invoices i
WHERE i.invoice_kind = 'techpack'
  AND c.direction = 'in'
  AND c.category IS DISTINCT FROM 'techpack'
  AND (
    c.source_ref = 'invoice:' || i.id
    OR c.description LIKE '%INV-' || substring(replace(i.id::text, '-', '') FROM 1 FOR 8) || '%'
  );

CREATE TABLE IF NOT EXISTS public.commission_partners (
  id           TEXT PRIMARY KEY DEFAULT ('cp-' || replace(gen_random_uuid()::text, '-', '')),
  agency_id    TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  email        TEXT,
  note         TEXT,
  default_rate NUMERIC(5,2),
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
CREATE TABLE IF NOT EXISTS public.project_commissions (
  id          TEXT PRIMARY KEY DEFAULT ('pcm-' || replace(gen_random_uuid()::text, '-', '')),
  agency_id   TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE CASCADE,
  project_id  TEXT NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  partner_id  TEXT NOT NULL REFERENCES public.commission_partners(id) ON DELETE CASCADE,
  rate        NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (rate >= 0 AND rate <= 100),
  note        TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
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
