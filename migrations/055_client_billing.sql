-- ─────────────────────────────────────────────────────────────
-- 055 — Who the invoice is billed to.
--
-- clients.name is what we call them. Their accountant needs the
-- registered company, the tax number and the address, and an invoice
-- without those is one their bookkeeper sends back.
--
-- One JSONB column rather than six, because the fields differ by country
-- -- EIN, VAT, ABN, company number -- and nobody should need another
-- hand-run migration the first time a client turns out to be somewhere
-- that uses a different one.
--
-- Entirely optional. A client with no billing details invoices exactly
-- as before.
--
-- SAFE TO RE-RUN.
-- ─────────────────────────────────────────────────────────────

ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS billing_details JSONB;

COMMENT ON COLUMN public.clients.billing_details IS
  'Optional bill-to details printed on invoices: company, taxLabel, taxId, address, email, reference. See lib/client-billing.ts.';
