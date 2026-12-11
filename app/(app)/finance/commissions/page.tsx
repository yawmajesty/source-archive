export const dynamic = "force-dynamic";

import { getProjectMoney } from "../project-money";
import { getCommissionReport } from "../commission-data";
import { CommissionsClient } from "./CommissionsClient";

export const metadata = { title: "Commission — Source[Archive]" };

export default async function CommissionsPage() {
  // Every commission is a percentage of a figure this report already
  // works out, so it is loaded first and handed over rather than the
  // profit being computed a second time.
  const projects = await getProjectMoney();
  const report = await getCommissionReport(projects);
  return <CommissionsClient report={report} projects={projects.all} />;
}
