-- ─────────────────────────────────────────────────────────────
-- 059 — More than one account to be paid into.
--
-- agency_settings holds one bank account, spread across nine flat
-- columns: account_name, sort_code, iban and the rest. That shape
-- assumes the agency banks in one country. It no longer does — there
-- is a US account now, and a US brand was being asked to wire money
-- into a UK one, paying the fee and the spread to do it.
--
-- One JSONB column holding the list. Not a table: these are a handful
-- of rows per agency, only ever read as a set, only ever written as a
-- set, and a table would need its own policies to say the same thing
-- agency_settings already says about who may read this row.
--
-- The nine flat columns STAY, and the application keeps writing the
-- first account into them. Four places still read them, and a reader
-- on an older deploy must not suddenly find no bank details at all.
-- lib/bank-accounts.ts also reads them back when this column is empty,
-- which is what lets the invoice keep working between this file being
-- written and it being run.
--
-- Empty array rather than null, so every row answers the same shape.
--
-- SAFE TO RE-RUN.
-- ─────────────────────────────────────────────────────────────

ALTER TABLE public.agency_settings
  ADD COLUMN IF NOT EXISTS bank_accounts JSONB NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN public.agency_settings.bank_accounts IS
  'The accounts a client can be asked to pay into, in print order: [{ id, label, currency, account_name, bank_name, account_number, sort_code, routing_number, iban, swift_code, account_location, bank_address, account_created_on, note }]. The first one is mirrored into this row''s flat account_* columns for older readers. Empty means fall back to those columns — see lib/bank-accounts.ts.';

-- Seed the list from the single account already on the row, so nothing
-- has to be retyped in settings and the first save does not start from
-- a blank form. Only for rows that have an account and no list yet, so
-- a second run leaves edited lists alone.
UPDATE public.agency_settings
SET bank_accounts = jsonb_build_array(
  jsonb_strip_nulls(jsonb_build_object(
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
  ))
)
WHERE bank_accounts = '[]'::jsonb
  AND COALESCE(
        NULLIF(account_name, ''),
        NULLIF(account_number, ''),
        NULLIF(iban, ''),
        NULLIF(bank_name, '')
      ) IS NOT NULL;
