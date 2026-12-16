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
