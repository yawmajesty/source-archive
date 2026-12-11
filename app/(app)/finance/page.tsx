export const dynamic = "force-dynamic";

import { getFinanceReport } from "./actions";
import { getProjectMoney } from "./project-money";
import { getCommissionReport } from "./commission-data";
import { FinanceClient } from "./FinanceClient";

export const metadata = { title: "Finance — Source[Archive]" };

export default async function FinancePage() {
  const [report, projects] = await Promise.all([getFinanceReport(), getProjectMoney()]);
  // After the project money, not alongside it: every commission is a
  // percentage of a figure that report has already worked out, so
  // handing it over costs no extra reads.
  const commissions = await getCommissionReport(projects);
  return <FinanceClient report={report} projects={projects} commissions={commissions} />;
}
