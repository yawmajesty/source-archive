-- ─────────────────────────────────────────────────────────────
-- 056 — Whether the studio has been paid for a tech pack.
--
-- Jobs go on the board whether or not the studio has been paid, which
-- is the point: the work is tracked from the moment it is agreed. But
-- there was nowhere to record that pre-e.studio is owed for eleven of
-- them, so it lived in somebody's head.
--
-- Three states, as free text rather than an enum, matching how
-- invoice_kind and status are already stored on this schema: 'unpaid',
-- 'deposit', 'paid'. Null means unpaid and is the default for every
-- row that already exists.
--
-- SAFE TO RE-RUN.
-- ─────────────────────────────────────────────────────────────

ALTER TABLE public.techpack_jobs ADD COLUMN IF NOT EXISTS studio_payment TEXT;

CREATE INDEX IF NOT EXISTS idx_techpack_jobs_studio_payment
  ON public.techpack_jobs (agency_id, studio_payment);

COMMENT ON COLUMN public.techpack_jobs.studio_payment IS
  'What we have paid the studio for this job: unpaid, deposit, paid. Null means unpaid. Nothing to do with what the client has paid us.';
