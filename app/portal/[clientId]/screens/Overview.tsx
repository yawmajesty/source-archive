"use client";

import { useMemo } from "react";
import type { SavedInvoice } from "@/lib/data";
import type { PortalProject, PortalProduct } from "../page";
import {
  Button,
  Card,
  EmptyLine,
  ListRow,
  PageHead,
  ProductCard,
  RowList,
  StatTile,
  money,
} from "../shell/Primitives";
import {
  invoiceOutstanding,
  invoiceReceived,
  shortDate,
  type AttentionItem,
  type UpcomingItem,
} from "../shell/attention";

// ─────────────────────────────────────────────────────────────
// Overview — handoff screen 01.
//
// The old overview was four tiles counting things nobody asked
// about (files uploaded) and then the whole product grid. It
// answered "what is in here", which a client already knows.
//
// This answers the three questions they actually arrive with, in
// the order they ask them: what needs me, how are my styles
// doing, and what is coming. The grid moved to the collection,
// which is where someone goes to browse.
// ─────────────────────────────────────────────────────────────

const PREVIEW_COUNT = 3;

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function Overview({
  projects,
  invoices,
  attention,
  upcoming,
  updates,
  agencyName,
  onOpenProduct,
  onAct,
  onOpenCollection,
}: {
  projects: PortalProject[];
  invoices: SavedInvoice[];
  attention: AttentionItem[];
  upcoming: UpcomingItem[];
  updates: { id: string; text: string; created_at: string; productName: string }[];
  agencyName: string;
  onOpenProduct: (product: PortalProduct) => void;
  onAct: (item: AttentionItem) => void;
  onOpenCollection: (projectId: string) => void;
}) {
  const products = useMemo(() => projects.flatMap((p) => p.products), [projects]);

  const inSampling = products.filter(
    (p) => p.stage === "sampling" || p.stage === "review" || p.stage === "revision",
  ).length;

  const nextDate = upcoming[0] ?? null;

  const toPay = invoices.filter((i) => i.status === "sent");
  const paid = invoices.filter((i) => i.status === "paid");
  // The balance, not the figure first asked for: a deposit already
  // wired is not still to pay. And every invoice contributes what has
  // been received on it, settled or not.
  const toPayTotal = toPay.reduce((s, i) => s + invoiceOutstanding(i), 0);
  const paidTotal = invoices.reduce((s, i) => s + invoiceReceived(i), 0);

  // The headline collection is the one with the most live work in it,
  // not simply the first row returned. A client with an archived
  // collection and a current one should land on the current one.
  const lead = useMemo(() => {
    if (projects.length === 0) return null;
    return [...projects].sort((a, b) => b.products.length - a.products.length)[0];
  }, [projects]);

  const subParts = [
    lead?.name,
    lead?.season,
    attention.length > 0
      ? `${plural(attention.length, "thing")} need${attention.length === 1 ? "s" : ""} you`
      : "Nothing needs you",
  ].filter(Boolean);

  return (
    <div className="flex flex-col gap-5">
      <PageHead title="Overview" sub={subParts.join(" · ")} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label="Styles"
          value={products.length}
          note={inSampling > 0 ? `${inSampling} in sampling` : "None in sampling"}
        />
        <StatTile
          label="Next date"
          value={nextDate ? shortDate(nextDate.date) : "—"}
          note={nextDate ? nextDate.title : "No scheduled dates"}
        />
        <StatTile
          label="To pay"
          value={toPay.length > 0 ? money(toPayTotal) : "—"}
          tone={toPay.length > 0 ? "warn" : undefined}
          note={toPay.length > 0 ? `${plural(toPay.length, "invoice")} open` : "Nothing outstanding"}
        />
        <StatTile
          label="Paid"
          value={paid.length > 0 ? money(paidTotal) : "—"}
          note={paid.length > 0 ? plural(paid.length, "invoice") : "No payments yet"}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <Card
            title="Needs you"
            action={
              attention.length > 0 ? (
                <span className="tnum text-[12px]" style={{ color: "var(--label-3)" }}>
                  {attention.length}
                </span>
              ) : null
            }
            flush
          >
            {attention.length === 0 ? (
              <EmptyLine>Nothing is waiting on you.</EmptyLine>
            ) : (
              <RowList>
                {attention.map((item) => (
                  <ListRow
                    key={item.id}
                    title={item.ask}
                    sub={item.meta}
                    right={
                      <Button
                        kind={item.kind === "invoice" ? "primary" : "glass"}
                        onClick={() => onAct(item)}
                      >
                        {item.action}
                      </Button>
                    }
                  />
                ))}
              </RowList>
            )}
          </Card>

          {lead ? (
            <Card
              title={lead.name}
              action={
                lead.products.length > PREVIEW_COUNT ? (
                  <Button kind="quiet" onClick={() => onOpenCollection(lead.id)}>
                    See all {lead.products.length} styles
                  </Button>
                ) : null
              }
            >
              {lead.products.length === 0 ? (
                <EmptyLine>No styles in this collection yet.</EmptyLine>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {lead.products.slice(0, PREVIEW_COUNT).map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      onClick={() => onOpenProduct(product)}
                    />
                  ))}
                </div>
              )}
            </Card>
          ) : null}
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <Card title={`Updates from ${agencyName}`} flush>
            {updates.length === 0 ? (
              <EmptyLine>No updates yet.</EmptyLine>
            ) : (
              <RowList>
                {updates.slice(0, 5).map((u) => (
                  <ListRow
                    key={u.id}
                    title={u.text}
                    sub={`${u.productName} · ${shortDate(u.created_at)}`}
                  />
                ))}
              </RowList>
            )}
          </Card>

          <Card title="Coming up" flush>
            {upcoming.length === 0 ? (
              <EmptyLine>No scheduled dates.</EmptyLine>
            ) : (
              <RowList>
                {upcoming.map((u) => (
                  <ListRow
                    key={u.id}
                    title={u.title}
                    sub={`${u.productName} · ${shortDate(u.date)}`}
                  />
                ))}
              </RowList>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
