-- ═══════════════════════════════════════════════════════════
-- Source Archive — everything outstanding, in order.
-- Paste the whole thing into the Supabase SQL editor and Run.
-- Safe to run more than once; already-applied steps do nothing.
--   060  project counts on the P&L
--   061  tech pack and photoshoot categories
--   062  commission partners and rates
--   063  live exchange rates
--   064  invoices paid in parts
-- ═══════════════════════════════════════════════════════════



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


-- ─────────────────────────────────────────────────────────────
-- 061 — Tech packs out of Sampling.
--
-- Every payment for an invoice used to be filed to the ledger as
-- either `production` or `sampling`, with nothing in between. A tech
-- pack quote is neither: it is a deliverable the agency sells, and
-- filing it as sampling made the sampling side of a project's P&L
-- look better than it was, by exactly what the tech packs earned.
--
-- The code now writes `techpack`. This moves the rows already written.
--
-- Two keys have to be matched, because one invoice can be booked under
-- either. Stripe files its row under the checkout session; everything
-- else files under the invoice. Every description this app writes ends
-- with the invoice's own reference — INV- plus the first eight
-- characters of the id with its dashes removed — so that is the second
-- net. See lib/payment-label.ts.
--
-- Only incoming money is touched. A cost paid OUT to a freelancer for
-- drawing a tech pack is categorised by hand and is not ours to move.
--
-- costs.category is plain text with no constraint, so the new
-- categories themselves need no migration — only this reclassification
-- does.
--
-- SAFE TO RE-RUN. Run the SELECT first if you want to see what moves.
-- ─────────────────────────────────────────────────────────────

-- What this will change, before it changes it:
--
--   SELECT c.id, c.date_paid, c.amount, c.category, c.description
--   FROM public.costs c
--   JOIN public.sampling_invoices i
--     ON c.source_ref = 'invoice:' || i.id
--    OR c.description LIKE '%INV-' || substring(replace(i.id::text, '-', '') FROM 1 FOR 8) || '%'
--   WHERE i.invoice_kind = 'techpack'
--     AND c.direction = 'in'
--     AND c.category IS DISTINCT FROM 'techpack'
--   ORDER BY c.date_paid DESC;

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


-- ─────────────────────────────────────────────────────────────
-- 063 — Real exchange rates, kept.
--
-- The Cost Tracker converted foreign currency with a list written
-- into the code and never touched since:
--
--   GBP 1.27   CNY 0.14   EUR 1.09
--
-- GBP and EUR drifted a percent or so. CNY is out by nearly seven,
-- which for an agency buying from China is the difference between a
-- margin and no margin. Every entry filed without somebody typing a
-- rate by hand has been converted at those numbers.
--
-- Rates now come from the European Central Bank's daily reference
-- rates. They are cached here, one row per (date, base), because:
--
--   1. A figure in the books has to be reproducible. The same entry
--      must convert the same way next year, so the rate that was used
--      is written onto the cost row and this table records where it
--      came from.
--   2. The ledger reads hundreds of rows. Asking a rate service per
--      row, per page load, is neither fast nor polite.
--   3. The service will be down one day. A cached rate is better than
--      no page.
--
-- Rates are stored as "one unit of BASE buys this much of X", which is
-- how the ECB publishes them. costs.fx_rate is the other direction —
-- what one unit of the foreign currency is worth in USD — because
-- that is what multiplies an amount into the base currency. The
-- inversion happens in lib/fx.ts, in one place, on purpose.
--
-- Not agency-scoped. The price of a pound on a Tuesday is not
-- anybody's private data, and one cache serves every agency.
--
-- SAFE TO RE-RUN.
-- ─────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.fx_rates (
  -- The date the rates are FOR, which is not always the date asked
  -- for: the ECB does not publish at weekends, so a Saturday resolves
  -- back to the Friday. `requested` records what was asked so a
  -- second lookup for the same Saturday is a cache hit.
  as_of       DATE NOT NULL,
  base        TEXT NOT NULL,
  rates       JSONB NOT NULL,
  source      TEXT NOT NULL DEFAULT 'ecb',
  fetched_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (as_of, base)
);

COMMENT ON TABLE public.fx_rates IS
  'Daily reference rates, cached. rates is { "GBP": 0.7797, ... } meaning one unit of base buys that much. costs.fx_rate holds the inverse — see lib/fx.ts.';

-- Which requested dates map to which published date, so a weekend or
-- a bank holiday is answered from cache rather than re-asked daily.
CREATE TABLE IF NOT EXISTS public.fx_rate_days (
  requested  DATE NOT NULL,
  base       TEXT NOT NULL,
  as_of      DATE NOT NULL,
  PRIMARY KEY (requested, base)
);

COMMENT ON TABLE public.fx_rate_days IS
  'Maps a date somebody asked about to the published date that answered it. Weekends and holidays resolve back to the previous business day.';

ALTER TABLE public.fx_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fx_rate_days ENABLE ROW LEVEL SECURITY;

-- Any signed-in member may read a rate; nothing here is private. Only
-- the server writes, through the service role, which bypasses RLS.
DROP POLICY IF EXISTS fx_rates_member_read ON public.fx_rates;
CREATE POLICY fx_rates_member_read ON public.fx_rates
  FOR SELECT USING (EXISTS (SELECT 1 FROM public.agency_members m WHERE m.user_id = auth.jwt() ->> 'sub'));

DROP POLICY IF EXISTS fx_rate_days_member_read ON public.fx_rate_days;
CREATE POLICY fx_rate_days_member_read ON public.fx_rate_days
  FOR SELECT USING (EXISTS (SELECT 1 FROM public.agency_members m WHERE m.user_id = auth.jwt() ->> 'sub'));


-- ─────────────────────────────────────────────────────────────
-- 064 — An invoice can be paid in parts.
--
-- Until now an invoice was paid or it was not. That is not how a
-- production run gets paid: a deposit lands, the goods are made, the
-- balance lands weeks later. There was nowhere to put the deposit, so
-- the choice was to mark the whole invoice paid — booking money that
-- had not arrived — or to leave it unpaid and have the books show
-- nothing of a payment that had.
--
-- One row per payment received. The invoice's own status stays what it
-- always was: 'sent' while any balance remains, 'paid' once the
-- payments add up to what was due. Nothing downstream has to learn a
-- new word for half-paid, and an invoice with a balance is still
-- outstanding, which it is.
--
-- Each payment also writes its own line in the cost ledger, keyed on
-- 'payment:' || id, so the profit and loss follows from the ledger the
-- way every other pound and dollar in here does.
--
-- invoice_id takes whatever type sampling_invoices.id actually is,
-- read from the catalogue rather than assumed, so this cannot create a
-- table whose foreign key silently will not build.
--
-- SAFE TO RE-RUN.
-- ─────────────────────────────────────────────────────────────

DO $$
DECLARE
  inv_type TEXT;
BEGIN
  SELECT format_type(a.atttypid, a.atttypmod)
    INTO inv_type
    FROM pg_attribute a
   WHERE a.attrelid = 'public.sampling_invoices'::regclass
     AND a.attname = 'id'
     AND a.attnum > 0
     AND NOT a.attisdropped;

  IF inv_type IS NULL THEN
    RAISE EXCEPTION 'sampling_invoices.id not found — migration 064 cannot run';
  END IF;

  EXECUTE format($f$
    CREATE TABLE IF NOT EXISTS public.invoice_payments (
      id          TEXT PRIMARY KEY DEFAULT ('pay-' || replace(gen_random_uuid()::text, '-', '')),
      agency_id   TEXT NOT NULL REFERENCES public.agencies(id) ON DELETE CASCADE,
      invoice_id  %s NOT NULL REFERENCES public.sampling_invoices(id) ON DELETE CASCADE,
      -- Dollars, like every other figure in the books. A payment is
      -- always positive: money going the other way is a refund, which
      -- is a different thing and not this table's job.
      amount_usd  NUMERIC(12,2) NOT NULL CHECK (amount_usd > 0),
      -- The day the money actually landed, which is routinely not the
      -- day somebody got round to recording it.
      paid_on     DATE NOT NULL DEFAULT CURRENT_DATE,
      -- Free text to match invoice_kind and status on this schema:
      -- transfer, card, cash, other.
      method      TEXT NOT NULL DEFAULT 'transfer',
      note        TEXT,
      -- The ledger row this payment wrote, so removing a payment can
      -- take its money back out of the books.
      cost_id     TEXT,
      recorded_by TEXT,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  $f$, inv_type);
END $$;

COMMENT ON TABLE public.invoice_payments IS
  'Money received against one invoice, one row per payment. The invoice is ''paid'' once these add up to what was due (total x deposit_percent); until then it stays ''sent'' with a balance. Each row writes a cost entry with source_ref = ''payment:'' || id — see lib/invoice-payments.ts.';

CREATE INDEX IF NOT EXISTS idx_invoice_payments_agency
  ON public.invoice_payments (agency_id);
CREATE INDEX IF NOT EXISTS idx_invoice_payments_invoice
  ON public.invoice_payments (invoice_id);

ALTER TABLE public.invoice_payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS invoice_payments_agency_select ON public.invoice_payments;
DROP POLICY IF EXISTS invoice_payments_agency_insert ON public.invoice_payments;
DROP POLICY IF EXISTS invoice_payments_agency_update ON public.invoice_payments;
DROP POLICY IF EXISTS invoice_payments_agency_delete ON public.invoice_payments;

CREATE POLICY invoice_payments_agency_select ON public.invoice_payments
  FOR SELECT USING (public.is_agency_member(agency_id));
CREATE POLICY invoice_payments_agency_insert ON public.invoice_payments
  FOR INSERT WITH CHECK (public.is_agency_member(agency_id));
CREATE POLICY invoice_payments_agency_update ON public.invoice_payments
  FOR UPDATE USING (public.is_agency_member(agency_id))
  WITH CHECK (public.is_agency_member(agency_id));
CREATE POLICY invoice_payments_agency_delete ON public.invoice_payments
  FOR DELETE USING (public.is_agency_member(agency_id));
