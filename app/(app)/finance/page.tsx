export const dynamic = "force-dynamic";

import { getFinanceReport } from "./actions";
import { getProjectMoney } from "./project-money";
import { FinanceClient } from "./FinanceClient";

export const metadata = { title: "Finance — Source[Archive]" };

export default async function FinancePage() {
  const [report, projects] = await Promise.all([getFinanceReport(), getProjectMoney()]);
  return <FinanceClient report={report} projects={projects} />;
}
