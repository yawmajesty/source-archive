export const dynamic = "force-dynamic";

import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { getAgencyContext } from "@/lib/agency-data";
import { loadSiteContent } from "@/lib/site-content-db";
import { getPublicOrigin } from "@/lib/url";
import { WebsiteEditor } from "./WebsiteEditor";

export const metadata = { title: "Website — Source[Archive]" };

/**
 * The public landing page, editable.
 *
 * Open to any agency member rather than admins only — Sam adds the
 * project photographs, and gating that behind an admin account would
 * just mean the pictures never go up. Resetting the whole site back to
 * its original copy is the one admin-only action, and that is enforced
 * in the action, not here.
 */
export default async function WebsitePage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  const ctx = await getAgencyContext();
  if (!ctx) redirect("/welcome");

  const { content, setupNeeded, updatedAt } = await loadSiteContent();

  // The apex is the marketing front door, so that is where "View the
  // site" goes. The app origin is the fallback for a preview deploy,
  // where the apex would show production rather than what you just saved.
  const origin = getPublicOrigin();
  const siteUrl = origin.includes("vercel.app") ? origin : "https://sourcearchive.studio";

  return (
    <div className="mx-auto w-full max-w-[900px] px-4 py-6">
      <WebsiteEditor
        initial={content}
        setupNeeded={setupNeeded}
        updatedAt={updatedAt}
        isAdmin={ctx.role === "admin"}
        siteUrl={siteUrl}
      />
    </div>
  );
}
