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
