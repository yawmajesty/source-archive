import { auth, currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { getClients } from "@/lib/data";
import { getAgencyContext } from "@/lib/agency-data";
import { db } from "@/lib/mock-data";
import { Sidebar } from "@/components/layout/Sidebar";

export const revalidate = 30;

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  // Agency membership is now the auth gate — publicMetadata.role is
  // legacy and only used inside individual actions. A user with no
  // agency goes through /onboarding-agency to create one.
  const agencyCtx = await getAgencyContext();
  if (!agencyCtx) redirect("/welcome");

  // The workshop is its own surface. Makers have no reason to see client
  // records, costing or factories, so they never reach the agency backend at
  // all — this is the route half of the gate; RLS is the other half.
  if (agencyCtx.role === "maker") redirect("/workshop");

  const [clients, user] = await Promise.all([getClients(), currentUser()]);

  const now = new Date();
  const overdueMilestones = db.milestones.filter(
    (m) => !m.completed_at && new Date(m.due_date) < now
  ).length;

  const pendingApprovals = db.samples.filter(
    (s) => s.status === "received" && !s.approved_at
  ).length;

  // The sidebar floats 10px off the edges, so the shell carries the gap
  // rather than each panel faking it with a margin.
  return (
    <div className="app-shell flex gap-2.5 overflow-hidden bg-[var(--sa-bg)] md:p-2.5">
      <Sidebar
        clients={clients}
        overdueMilestones={overdueMilestones}
        pendingApprovals={pendingApprovals}
        userEmail={user?.emailAddresses[0]?.emailAddress ?? null}
      />
      {/* The phone bar floats at top:10px and is 48px tall, so the page
          needs 58px of clearance plus a little air. On a desktop the
          sidebar sits beside the page and nothing overlaps. */}
      <main className="flex min-w-0 flex-1 flex-col overflow-hidden pt-[66px] md:pt-0">
        {children}
      </main>
    </div>
  );
}
