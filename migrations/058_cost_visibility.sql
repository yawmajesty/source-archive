-- ─────────────────────────────────────────────────────────────
-- 058 — Which cost lines a consulting client may see.
--
-- In a managed workspace the agency works inside the brand's own
-- workspace. Some of the numbers there are the agency's business rather
-- than the brand's -- a consulting fee, a sourcing margin -- and today
-- every number in that workspace is shared with everyone in it, so
-- there is nowhere to put one.
--
-- One JSONB column holding a flag per cost line: { "fabric": true,
-- "labor": true }. A field that is absent is HIDDEN. That default is
-- deliberate and is the whole safety of the feature: forgetting to set
-- a flag shows the client less than intended, never more. Defaulting to
-- visible would leak every new cost type ever added, silently.
--
-- The column is advisory to the database and enforced in the
-- application: lib/cost-visibility.ts strips hidden keys out of what a
-- brand is sent, server side, before it leaves. Nothing here relies on
-- the browser being well behaved.
--
-- Empty object rather than null as the default, so every row answers
-- the same shape and no caller has to handle two kinds of nothing.
--
-- Independent workspaces ignore this entirely -- there is no agency in
-- them to hide anything from.
--
-- SAFE TO RE-RUN.
-- ─────────────────────────────────────────────────────────────

ALTER TABLE public.brand_products
  ADD COLUMN IF NOT EXISTS cost_visibility JSONB NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.brand_products.cost_visibility IS
  'Managed workspaces only: which cost lines the brand may see. { "fabric": true, ... }. A field that is ABSENT is hidden — see lib/cost-visibility.ts. Enforced in the application, which strips hidden keys server-side before sending.';
