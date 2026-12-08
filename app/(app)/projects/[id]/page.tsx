export const dynamic = 'force-dynamic';

import { notFound } from "next/navigation";
import { getProject, getProducts, getClient, getFactories, getSamplingInvoices, getAgencySettings } from "@/lib/data";
import { ProjectsPageClient } from "./ProjectsPageClient";
import { techpackCoverage } from "./techpack-coverage";
import { getAgencySupabase } from "@/lib/supabase-agency";
import type { LedgerRow } from "@/lib/project-pnl";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function ProjectPage({ params }: Props) {
  const { id } = await params;
  const [project, products, factories] = await Promise.all([
    getProject(id),
    getProducts(id),
    getFactories(),
  ]);

  if (!project) notFound();

  const [client, agencySettings, withTechpack] = await Promise.all([
    getClient(project.client_id),
    getAgencySettings(),
    techpackCoverage(products.map((p) => p.id)),
  ]);
  const savedInvoices = client ? await getSamplingInvoices(client.id, true) : [];

  // Every line of the ledger tagged to this collection, so the Money
  // tab can show what has actually moved rather than only what the
  // styles are priced at. Read here rather than in the client, because
  // the cost table is behind RLS and the page already has a session.
  let ledger: LedgerRow[] = [];
  try {
    const supabase = await getAgencySupabase();
    const { data } = await supabase
      .from("costs")
      .select("project_id, client_id, direction, amount_gbp, date_paid, category, description, cost_type")
      .eq("project_id", id);
    ledger = (data ?? []) as LedgerRow[];
  } catch {
    // A missing ledger makes the Money tab thinner, not broken.
    ledger = [];
  }

  // Attach factory info to products
  const productsWithFactory = products.map((p) => ({
    product: p,
    factory: p.factory_id ? factories.find((f) => f.id === p.factory_id) ?? null : null,
  }));

  return (
    <ProjectsPageClient
      project={project}
      client={client}
      productsWithFactory={productsWithFactory}
      factories={factories}
      products={products}
      savedInvoices={savedInvoices}
      agencySettings={agencySettings}
      ledger={ledger}
      withTechpack={[...withTechpack]}
      hasFabricLibrary={products.some((p) => p.fabric)}
    />
  );
}
