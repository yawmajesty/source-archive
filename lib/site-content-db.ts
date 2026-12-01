// ─────────────────────────────────────────────────────────────
// Loading the landing page's content.
//
// Read with the service client, server side. The landing page is public
// and has no session to bind RLS to, and the table is deliberately
// closed to anon — so the read happens here, on the server, where the
// key never reaches a browser.
//
// Every failure path returns the shipped defaults rather than throwing.
// A marketing front door that 500s because a table is missing or a
// query timed out is worse than one showing slightly older copy, and
// this has to survive the window before migration 057 is run.
// ─────────────────────────────────────────────────────────────

import { getAgencyServiceSupabase } from "./supabase-agency";
import { DEFAULT_SITE_CONTENT, mergeSiteContent, type SiteContent } from "./site-content";

export const SITE_CONTENT_ID = "landing";

/** True when the error means migration 057 has not been run yet. */
export function siteTableMissing(message: string | undefined | null): boolean {
  if (!message) return false;
  return /site_content/.test(message) && /does not exist|schema cache|relation/i.test(message);
}

export interface LoadedSiteContent {
  content: SiteContent;
  /** The editor shows a one-time setup note when this is true. */
  setupNeeded: boolean;
  updatedAt: string | null;
}

export async function loadSiteContent(): Promise<LoadedSiteContent> {
  try {
    const supabase = getAgencyServiceSupabase();
    const { data, error } = await supabase
      .from("site_content")
      .select("content, updated_at")
      .eq("id", SITE_CONTENT_ID)
      .maybeSingle();

    if (error) {
      return {
        content: DEFAULT_SITE_CONTENT,
        setupNeeded: siteTableMissing(error.message),
        updatedAt: null,
      };
    }

    const row = data as { content?: unknown; updated_at?: string } | null;
    return {
      content: mergeSiteContent(row?.content),
      setupNeeded: false,
      updatedAt: row?.updated_at ?? null,
    };
  } catch {
    // Network, misconfigured key, anything else. The page still renders.
    return { content: DEFAULT_SITE_CONTENT, setupNeeded: false, updatedAt: null };
  }
}
