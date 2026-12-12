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
  // Invoices are raised against a CLIENT, not a collection. When the
  // client has more than one, this collection's Billed card is really
  // showing the client's whole invoice history — and Finance, which
  // refuses to split a client's invoices across collections, shows
  // none of it. The count is what lets the tab say so.
  let siblingCollections = 1;

  let ledger: LedgerRow[] = [];
  try {
    const supabase = await getAgencySupabase();
    const { data } = await supabase
      .from("costs")
      .select("project_id, client_id, direction, amount_gbp, date_paid, category, description, cost_type")
      .eq("project_id", id)
      // A cost deleted in the Cost Tracker is gone from the figures
      // there, so it has to be gone from here too.
      .is("deleted_at", null);
    ledger = (data ?? []) as LedgerRow[];

    if (project.client_id) {
      const { count } = await supabase
        .from("projects")
        .select("id", { count: "exact", head: true })
        .eq("client_id", project.client_id);
      siblingCollections = count ?? 1;
    }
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
      siblingCollections={siblingCollections}
      withTechpack={[...withTechpack]}
      hasFabricLibrary={products.some((p) => p.fabric)}
    />
  );
}
