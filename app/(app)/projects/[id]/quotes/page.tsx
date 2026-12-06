export const dynamic = "force-dynamic";

import { notFound } from "next/navigation";
import {
  getProject,
  getProducts,
  getClient,
  getSamplingInvoices,
  getAgencySettings,
} from "@/lib/data";
import { QuotesPageClient } from "./QuotesPageClient";

/**
 * Quotes and invoices, on their own URL.
 *
 * The handoff is explicit that nothing on the collection page
 * downloads a document: every document is created, opened, sent and
 * downloaded from here. It used to be the fourth icon in a segmented
 * control on the collection page, which meant a quote had no address
 * you could send anybody.
 */
export default async function CollectionQuotesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [project, products] = await Promise.all([getProject(id), getProducts(id)]);
  if (!project) notFound();

  const [client, agencySettings] = await Promise.all([
    getClient(project.client_id),
    getAgencySettings(),
  ]);
  const savedInvoices = client ? await getSamplingInvoices(client.id, true) : [];

  return (
    <QuotesPageClient
      project={project}
      client={client}
      products={products}
      savedInvoices={savedInvoices}
      agencySettings={agencySettings}
    />
  );
}
