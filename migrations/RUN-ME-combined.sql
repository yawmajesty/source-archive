-- ═══════════════════════════════════════════════════════════════
-- Source Archive · everything still to run, in one paste
--
-- Supabase → SQL Editor → New query → paste all of this → Run.
--
-- Covers migrations 051, 053, 054, 055 and 056. Safe to run more than
-- once: every statement is IF NOT EXISTS or rewrites a value its own
-- WHERE clause then excludes, so a second run changes nothing.
--
-- The one that matters most is section 2. Until it runs, the cost
-- ledger holds pounds and dollars in the same column and the finance
-- page adds them together, so the totals there are not merely
-- imprecise — they are not a quantity.
-- ═══════════════════════════════════════════════════════════════


-- ── 1 of 5 · The studio's own side of a tech pack job (051) ────
-- Also re-runs 050, which has already gone in; those statements do
-- nothing the second time.

CREATE TABLE IF NOT EXISTS public.techpack_job_notes (
  id          TEXT PRIMARY KEY DEFAULT ('tjn-' || replace(gen_random_uuid()::text, '-', '')),
  agency_id   TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE CASCADE,
  job_id      TEXT NOT NULL REFERENCES public.techpack_jobs(id) ON DELETE CASCADE,
  author      TEXT NOT NULL,
  author_name TEXT,
  body        TEXT NOT NULL,
  asks_for    TEXT,
  resolved_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_techpack_notes_job
  ON public.techpack_job_notes (job_id, created_at);
CREATE INDEX IF NOT EXISTS idx_techpack_notes_open
  ON public.techpack_job_notes (agency_id, resolved_at)
  WHERE asks_for IS NOT NULL;

ALTER TABLE public.techpack_jobs ADD COLUMN IF NOT EXISTS priority       TEXT;
ALTER TABLE public.techpack_jobs ADD COLUMN IF NOT EXISTS revision_note  TEXT;
ALTER TABLE public.techpack_jobs ADD COLUMN IF NOT EXISTS revision_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.techpack_jobs ADD COLUMN IF NOT EXISTS started_at     TIMESTAMPTZ;

ALTER TABLE public.techpack_job_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tpnotes_agency_select ON public.techpack_job_notes;
DROP POLICY IF EXISTS tpnotes_agency_insert ON public.techpack_job_notes;
DROP POLICY IF EXISTS tpnotes_agency_update ON public.techpack_job_notes;
DROP POLICY IF EXISTS tpnotes_agency_delete ON public.techpack_job_notes;

CREATE POLICY tpnotes_agency_select ON public.techpack_job_notes
  FOR SELECT USING (public.is_agency_member(agency_id));
CREATE POLICY tpnotes_agency_insert ON public.techpack_job_notes
  FOR INSERT WITH CHECK (public.is_agency_member(agency_id));
CREATE POLICY tpnotes_agency_update ON public.techpack_job_notes
  FOR UPDATE USING (public.is_agency_member(agency_id))
  WITH CHECK (public.is_agency_member(agency_id));
CREATE POLICY tpnotes_agency_delete ON public.techpack_job_notes
  FOR DELETE USING (public.is_agency_member(agency_id));

ALTER TABLE public.techpack_jobs ADD COLUMN IF NOT EXISTS studio_eta        DATE;
ALTER TABLE public.techpack_jobs ADD COLUMN IF NOT EXISTS studio_eta_set_at TIMESTAMPTZ;
ALTER TABLE public.techpack_jobs ADD COLUMN IF NOT EXISTS studio_rank       TEXT;

CREATE INDEX IF NOT EXISTS idx_techpack_jobs_studio_rank
  ON public.techpack_jobs (studio_id, studio_rank);


-- ── 2 of 5 · The cost ledger, all in dollars (053) ─────────────
-- costs.amount_gbp holds US dollars despite the name. Rows written
-- before the base currency changed were never converted, so the column
-- holds both. This converts the stragglers.

CREATE TABLE IF NOT EXISTS public.costs_backup_pre_053 AS
  SELECT * FROM public.costs;

UPDATE public.costs
   SET amount_gbp = ROUND(amount::numeric, 2),
       fx_rate    = 1
 WHERE currency = 'USD'
   AND amount IS NOT NULL
   AND fx_rate <> 1;

UPDATE public.costs
   SET amount_gbp = ROUND(amount::numeric * 1.27, 2),
       fx_rate    = 1.27
 WHERE currency = 'GBP'
   AND amount IS NOT NULL
   AND fx_rate = 1;

UPDATE public.costs
   SET amount_gbp = ROUND(amount::numeric * 0.14, 2),
       fx_rate    = 0.14
 WHERE currency = 'CNY'
   AND amount IS NOT NULL
   AND fx_rate <> 0.14;

UPDATE public.costs
   SET amount_gbp = ROUND(amount::numeric * 1.09, 2),
       fx_rate    = 1.09
 WHERE currency = 'EUR'
   AND amount IS NOT NULL
   AND fx_rate <> 1.09;

COMMENT ON COLUMN public.costs.amount_gbp IS
  'US dollars, despite the name. Kept from when the ledger was in pounds; migration 053 converted the remaining pound rows. Every write converts to USD.';


-- ── 3 of 5 · A description on a product (054) ──────────────────

ALTER TABLE public.products ADD COLUMN IF NOT EXISTS description TEXT;

COMMENT ON COLUMN public.products.description IS
  'What the product is, in client-facing words. Working notes stay in notes / notes_zh.';


-- ── 4 of 5 · Bill-to details on a client (055) ─────────────────

ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS billing_details JSONB;

COMMENT ON COLUMN public.clients.billing_details IS
  'Optional bill-to details printed on invoices: company, taxLabel, taxId, address, email, reference. See lib/client-billing.ts.';


-- ── 5 of 5 · What the studio has been paid (056) ───────────────

ALTER TABLE public.techpack_jobs ADD COLUMN IF NOT EXISTS studio_payment TEXT;

CREATE INDEX IF NOT EXISTS idx_techpack_jobs_studio_payment
  ON public.techpack_jobs (agency_id, studio_payment);

COMMENT ON COLUMN public.techpack_jobs.studio_payment IS
  'What we have paid the studio for this job: unpaid, deposit, paid. Null means unpaid. Nothing to do with what the client has paid us.';


-- ═══════════════════════════════════════════════════════════════
-- Done, as far as this paste goes. Two later migrations have their
-- own paste: RUN-ME-next.sql (058 and 059).
--
-- Once the finance page looks right, the backup table from section 2
-- can go:   DROP TABLE costs_backup_pre_053;
-- ═══════════════════════════════════════════════════════════════
