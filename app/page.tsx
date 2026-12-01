import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { getAgencyContext } from "@/lib/agency-data";
import { getUserWorkspaces } from "@/lib/brand-data";
import { LandingPage } from "@/components/site/LandingPage";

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
  if (!userId) return <LandingPage />;

  const agencyCtx = await getAgencyContext();
  if (agencyCtx) redirect("/dashboard");

  const workspaces = await getUserWorkspaces();
  if (workspaces.length > 0) redirect(`/app/${workspaces[0].slug}`);

  // Truly new user with nothing. Ask rather than assume: defaulting to the
  // agency setup is what filled the database with empty one-person agencies
  // created by brand owners who had nowhere else to go.
  redirect("/welcome");
}
