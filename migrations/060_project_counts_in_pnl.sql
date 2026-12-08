-- ─────────────────────────────────────────────────────────────
-- 060 — Projects that are not the company's money.
--
-- Not every collection in here is a job. Some are the owner's own
-- work: figures paid, work done in-house, no client and no margin.
-- They sit in the profit and loss alongside real jobs and make the
-- totals mean something they do not mean — a loss that is not a loss,
-- or revenue that never came from anybody.
--
-- A flag, not a delete. The project stays, its styles stay, its costs
-- stay in the ledger where they belong; it is simply left out of the
-- figures the business is judged by, and the finance page says so
-- rather than hiding it.
--
-- Default true: an existing project counts, which is what it did
-- yesterday. Only something switched off by hand changes.
--
-- SAFE TO RE-RUN.
-- ─────────────────────────────────────────────────────────────

ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS counts_in_pnl BOOLEAN NOT NULL DEFAULT TRUE;

COMMENT ON COLUMN public.projects.counts_in_pnl IS
  'False leaves this project out of profit-and-loss totals and the project ranking — for in-house or personal work that is not the company''s money. The project, its styles and its ledger rows are untouched; see app/(app)/finance/project-money.ts.';
