"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@clerk/nextjs/server";
import { getAgencyContext } from "@/lib/agency-data";
import { getAgencyServiceSupabase } from "@/lib/supabase-agency";
import { SITE_CONTENT_ID, siteTableMissing } from "@/lib/site-content-db";
import type { SiteContent } from "@/lib/site-content";

/**
 * Saving the landing page.
 *
 * Writes with the service client, the same one the public page reads
 * with, because the row is not agency-scoped — there is one website
 * and it belongs to the studio. Permission is checked here instead:
 * you have to be a member of an agency to get through.
 *
 * Only async functions may be exported from a "use server" file. A
 * const or a type exported here is silently dropped from the client
 * bundle and arrives as undefined at runtime, which is how an outage
 * started once before — the note is in lib/stages.ts.
 */

const SETUP =
  "The website editor needs a one-time database step — run migrations/057_site_content.sql in Supabase.";

export async function saveSiteContent(
  content: SiteContent,
): Promise<{ success: true; updatedAt: string } | { success: false; error: string }> {
  const ctx = await getAgencyContext();
  if (!ctx) return { success: false, error: "Not a member of any agency" };

  const { userId } = await auth();
  const now = new Date().toISOString();

  const supabase = getAgencyServiceSupabase();
  const { error } = await supabase
    .from("site_content")
    .upsert(
      { id: SITE_CONTENT_ID, content, updated_at: now, updated_by: userId ?? null },
      { onConflict: "id" },
    );

  if (error) {
    return { success: false, error: siteTableMissing(error.message) ? SETUP : error.message };
  }

  // The landing page is what people actually see, so it has to reflect
  // the save straight away rather than on the next deploy.
  revalidatePath("/", "page");
  revalidatePath("/website");
  return { success: true, updatedAt: now };
}

/**
 * Puts the page back to the copy that ships in the code.
 *
 * Clearing the row rather than writing the defaults into it, so the
 * page goes back to tracking the code — including any wording changed
 * in a later deploy.
 */
export async function resetSiteContent(): Promise<
  { success: true } | { success: false; error: string }
> {
  const ctx = await getAgencyContext();
  if (!ctx) return { success: false, error: "Not a member of any agency" };
  if (ctx.role !== "admin") {
    return { success: false, error: "Only an admin can reset the website to its original copy" };
  }

  const supabase = getAgencyServiceSupabase();
  const { error } = await supabase
    .from("site_content")
    .upsert({ id: SITE_CONTENT_ID, content: {}, updated_at: new Date().toISOString() }, { onConflict: "id" });

  if (error) {
    return { success: false, error: siteTableMissing(error.message) ? SETUP : error.message };
  }

  revalidatePath("/", "page");
  revalidatePath("/website");
  return { success: true };
}
