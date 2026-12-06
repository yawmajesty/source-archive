export const dynamic = "force-dynamic";

import { getCommandCentre } from "./command-actions";
import { getAgencyDashboard } from "./dashboard-actions";
import { AgencyDashboard } from "./AgencyDashboard";

export const metadata = { title: "Command Centre — Source[Archive]" };

export default async function DashboardPage() {
  // In parallel: the queues (unchanged) and the money and work figures
  // the old screen could not answer at all.
  const [centre, data] = await Promise.all([getCommandCentre(), getAgencyDashboard()]);
  return <AgencyDashboard centre={centre} data={data} />;
}
