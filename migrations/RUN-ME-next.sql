-- ═══════════════════════════════════════════════════════════════
-- Source Archive · the two still to run, in one paste
--
-- Supabase → SQL Editor → New query → paste all of this → Run.
--
-- Safe to run more than once. Every statement is IF NOT EXISTS, or an
-- UPDATE whose own WHERE clause excludes the rows it already changed,
-- so a second run changes nothing.
--
-- Covers migrations 058 and 059. RUN-ME-combined.sql (051–056) is a
-- separate, earlier paste; this does not include it.
-- ═══════════════════════════════════════════════════════════════


-- ── 1 of 2 · Which cost lines a consulting client may see (058) ─
--
-- One flag per cost line. A field that is ABSENT is hidden, which is
-- the whole safety of it: forgetting a flag shows the client less than
-- intended, never more.

ALTER TABLE public.brand_products
  ADD COLUMN IF NOT EXISTS cost_visibility JSONB NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.brand_products.cost_visibility IS
  'Managed workspaces only: which cost lines the brand may see. { "fabric": true, ... }. A field that is ABSENT is hidden — see lib/cost-visibility.ts. Enforced in the application, which strips hidden keys server-side before sending.';


-- ── 2 of 2 · More than one account to be paid into (059) ───────
--
-- Until this runs, Settings can hold exactly one bank account and
-- trying to save a second one reports that the database is still on
-- the one-account layout. The account already in Settings keeps
-- working either way, and is copied into the new list below so
-- nothing has to be retyped.

ALTER TABLE public.agency_settings
  ADD COLUMN IF NOT EXISTS bank_accounts JSONB NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN public.agency_settings.bank_accounts IS
  'The accounts a client can be asked to pay into, in print order: [{ id, label, currency, account_name, bank_name, account_number, sort_code, routing_number, iban, swift_code, account_location, bank_address, account_created_on, note }]. The first one is mirrored into this row''s flat account_* columns for older readers. Empty means fall back to those columns — see lib/bank-accounts.ts.';

UPDATE public.agency_settings
SET bank_accounts = jsonb_build_array(
  jsonb_build_object(
    'id', 'acct-legacy',
    'label', COALESCE(NULLIF(account_location, ''), 'Bank details'),
    'currency', '',
    'account_name', COALESCE(account_name, ''),
    'bank_name', COALESCE(bank_name, ''),
    'account_number', COALESCE(account_number, ''),
    'sort_code', COALESCE(sort_code, ''),
    'routing_number', '',
    'iban', COALESCE(iban, ''),
    'swift_code', COALESCE(swift_code, ''),
    'account_location', COALESCE(account_location, ''),
    'bank_address', COALESCE(bank_address, ''),
    'account_created_on', COALESCE(account_created_on, ''),
    'note', ''
  )
)
WHERE bank_accounts = '[]'::jsonb
  AND COALESCE(
        NULLIF(account_name, ''),
        NULLIF(account_number, ''),
        NULLIF(iban, ''),
        NULLIF(bank_name, '')
      ) IS NOT NULL;


-- ═══════════════════════════════════════════════════════════════
-- Done. Open Settings → Invoice settings and the existing account is
-- there as a card, with "Add an account" above it.
-- ═══════════════════════════════════════════════════════════════
