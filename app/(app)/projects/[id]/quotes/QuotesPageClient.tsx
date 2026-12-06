"use client";

import { FileSpreadsheet } from "lucide-react";
import { Toolbar } from "@/components/surface";
import { QuoteBuilder } from "../QuoteBuilder";
import type { Client, Project, Product } from "@/lib/mock-data";
import type { SavedInvoice, AgencySettings } from "@/lib/data";

/**
 * The page chrome around the quote builder.
 *
 * The builder itself is unchanged — splitting it into the handoff's
 * five steps is phase 3 and a refactor of its own. What changes here is
 * that it has an address: a toolbar with a breadcrumb back to the
 * collection, and the production invoice download, which used to sit on
 * the collection page where the handoff says no download may live.
 */
export function QuotesPageClient({
  project,
  client,
  products,
  savedInvoices,
  agencySettings,
}: {
  project: Project;
  client: Client | null;
  products: Product[];
  savedInvoices: SavedInvoice[];
  agencySettings: AgencySettings;
}) {
  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--sa-bg)]">
      <div className="shrink-0">
        <Toolbar
          back={`/projects/${project.id}`}
          crumbs={[
            { label: "Clients", href: "/clients" },
            ...(client ? [{ label: client.name, href: `/clients/${client.id}` }] : []),
            { label: project.name, href: `/projects/${project.id}` },
            { label: "Quotes & invoices" },
          ]}
          actions={
            <a
              href={`/api/projects/${project.id}/production-invoice`}
              title="Download the production invoice as .xlsx (approved styles only)"
              className="sa-glass-btn inline-flex h-[34px] shrink-0 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium text-[var(--sa-text-primary)] hover:bg-[var(--sa-hover)]"
            >
              <FileSpreadsheet size={13} />
              <span className="hidden sm:inline">Production invoice</span>
            </a>
          }
        />
      </div>

      <div className="min-h-0 flex-1 overflow-hidden">
        {client ? (
          <QuoteBuilder
            project={project}
            client={client}
            products={products}
            savedInvoices={savedInvoices}
            agencySettings={agencySettings}
          />
        ) : (
          <div className="flex h-full items-center justify-center px-6 text-center text-[13px] text-[var(--sa-text-tertiary)]">
            No client is linked to this collection, so there is nobody to quote.
          </div>
        )}
      </div>
    </div>
  );
}
