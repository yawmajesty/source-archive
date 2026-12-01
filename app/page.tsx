import type { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { getAgencyContext } from "@/lib/agency-data";
import { getUserWorkspaces } from "@/lib/brand-data";
import { LandingPage } from "@/components/site/LandingPage";
import { loadSiteContent } from "@/lib/site-content-db";

// The marketing front door is the apex, not the app subdomain, and both
// serve this same page — so the canonical has to say which one counts or
// they compete with each other in search. It is set here rather than in
// the root layout because NEXT_PUBLIC_APP_URL has a different job: it is
// the host for portal and tech pack links sent to clients, which belong
// on app. and must not move.
//
// The title is absolute so it does not pick up the layout's
// "%s — <site title>" template and say the name twice.
const SITE_ORIGIN = "https://sourcearchive.studio";

export const metadata: Metadata = {
  title: { absolute: "Source Archive — Design, development and production" },
  description:
    "A premium design, development and production agency for brands, influencers and companies. From first sketch to finished production.",
  alternates: { canonical: SITE_ORIGIN },
  openGraph: {
    title: "Source Archive — Design, development and production",
    description:
      "A premium design, development and production agency for brands, influencers and companies. From first sketch to finished production.",
    url: SITE_ORIGIN,
    siteName: "Source Archive",
    type: "website",
  },
};

// Root dispatcher — where a visitor goes depends on WHO they are:
//   - Agency member (any role)              → /dashboard  (the agency backend)
//   - Brand-side member with 1+ workspaces  → /app/{first-slug}
//   - Brand-side, 0 workspaces              → /onboarding (brand workspace)
//   - No memberships at all                 → /welcome    (brand or agency?)
//   - Signed-out visitors                   → the landing page, rendered here
//
// The landing page is rendered rather than redirected to, so that
// sourcearchive.studio and the bare app domain both serve the real
// page at / with no hop — a redirect on the marketing front door costs
// a round trip on every first visit and splits the canonical URL.
export default async function Home() {
  const { userId } = await auth();
  if (!userId) {
    const { content } = await loadSiteContent();
    return <LandingPage content={content} />;
  }

  const agencyCtx = await getAgencyContext();
  if (agencyCtx) redirect("/dashboard");

  const workspaces = await getUserWorkspaces();
  if (workspaces.length > 0) redirect(`/app/${workspaces[0].slug}`);

  // Truly new user with nothing. Ask rather than assume: defaulting to the
  // agency setup is what filled the database with empty one-person agencies
  // created by brand owners who had nowhere else to go.
  redirect("/welcome");
}
