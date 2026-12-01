-- ─────────────────────────────────────────────────────────────
-- 057 — What the public landing page says.
--
-- sourcearchive.studio is served by this app, and until now every word
-- and every picture on it lived in code. That meant a developer for a
-- new case study or a changed phone number, which is the wrong shape
-- for a marketing site the agency should be able to keep current.
--
-- One row, one JSONB document, matching the SiteContent shape in
-- lib/site-content.ts. One row rather than a table per section because
-- the page is edited and published as a whole, and a row per field
-- would turn one save into forty.
--
-- The stored document is an OVERRIDE, not a replacement: the page
-- merges it over the defaults compiled into the code. So the site keeps
-- working before this migration is run, with a half-filled row, and
-- with fields added to the code later that nobody has filled in yet.
--
-- Not agency-scoped. There is one public website, and it belongs to the
-- studio rather than to any agency row — which is why the id is a fixed
-- string and not a foreign key.
--
-- RLS is on with no policy for anon. The landing page reads this with
-- the service client, server side, so nothing is exposed to the browser.
--
-- SAFE TO RE-RUN.
-- ─────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.site_content (
  id          TEXT PRIMARY KEY,
  content     JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by  TEXT
);

COMMENT ON TABLE public.site_content IS
  'Editable content for the public landing page. One row, id = ''landing''. Stored as an override merged over the defaults in lib/site-content.ts.';

-- The single row. ON CONFLICT so re-running never wipes real content.
INSERT INTO public.site_content (id, content)
VALUES ('landing', '{}'::jsonb)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.site_content ENABLE ROW LEVEL SECURITY;

-- Only agency members may read or write through a normal client. The
-- public page does not use one -- it reads with the service role, server
-- side -- so it is unaffected by this.
DROP POLICY IF EXISTS site_content_member_read ON public.site_content;
CREATE POLICY site_content_member_read ON public.site_content
  FOR SELECT USING (EXISTS (SELECT 1 FROM public.agency_members m WHERE m.user_id = auth.jwt() ->> 'sub'));

DROP POLICY IF EXISTS site_content_member_write ON public.site_content;
CREATE POLICY site_content_member_write ON public.site_content
  FOR UPDATE USING (EXISTS (SELECT 1 FROM public.agency_members m WHERE m.user_id = auth.jwt() ->> 'sub'));
