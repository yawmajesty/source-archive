// ─────────────────────────────────────────────────────────────
// Loading the landing page's content.
//
// Read server side with the service role. The landing page is public
// and has no session to bind RLS to, and the table is deliberately
// closed to anon — so the read happens here, where the key never
// reaches a browser.
//
// Two things here exist because of a real bug, and should not be
// quietly tidied away:
//
// 1. The client is built here with `cache: "no-store"` rather than
//    reusing getAgencyServiceSupabase(). supabase-js reads through
//    fetch, and Next caches fetch responses in its data cache. The
//    first render after a deploy cached an empty row, and every edit
//    saved afterwards went into the database and never appeared on
//    the site — the page re-rendered each time and kept being handed
//    the same stale response. The content of a page people edit has
//    to be read fresh every time, by definition.
//
// 2. Failures are logged, not swallowed. The fallback to the shipped
//    defaults is right — a marketing front door that 500s over a
//    missing table is worse than one showing older copy — but a
//    silent fallback looks identical to "nothing was ever saved",
//    which is exactly the wrong signal when something is broken.
// ─────────────────────────────────────────────────────────────

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_SITE_CONTENT, mergeSiteContent, type SiteContent } from "./site-content";

export const SITE_CONTENT_ID = "landing";

/** True when the error means migration 057 has not been run yet. */
export function siteTableMissing(message: string | undefined | null): boolean {
  if (!message) return false;
  return /site_content/.test(message) && /does not exist|schema cache|relation/i.test(message);
}

/**
 * A service client whose reads are never cached by the framework.
 *
 * Not the shared getAgencyServiceSupabase(): that one is used by
 * webhooks and the portal, where caching has never caused a problem,
 * and widening its behaviour to fix this page would be a bigger change
 * than the bug warrants.
 */
export function getSiteSupabase(): SupabaseClient {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");

  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }),
    },
  });
}

export interface LoadedSiteContent {
  content: SiteContent;
  /** The editor shows a one-time setup note when this is true. */
  setupNeeded: boolean;
  updatedAt: string | null;
}

export async function loadSiteContent(): Promise<LoadedSiteContent> {
  try {
    const { data, error } = await getSiteSupabase()
      .from("site_content")
      .select("content, updated_at")
      .eq("id", SITE_CONTENT_ID)
      .maybeSingle();

    if (error) {
      const missing = siteTableMissing(error.message);
      if (!missing) {
        console.error("[site-content] read failed, serving defaults:", error.message);
      }
      return { content: DEFAULT_SITE_CONTENT, setupNeeded: missing, updatedAt: null };
    }

    const row = data as { content?: unknown; updated_at?: string } | null;
    return {
      content: mergeSiteContent(row?.content),
      setupNeeded: false,
      updatedAt: row?.updated_at ?? null,
    };
  } catch (e) {
    // Missing key, network, anything else. The page still renders.
    console.error("[site-content] read threw, serving defaults:", e);
    return { content: DEFAULT_SITE_CONTENT, setupNeeded: false, updatedAt: null };
  }
}
