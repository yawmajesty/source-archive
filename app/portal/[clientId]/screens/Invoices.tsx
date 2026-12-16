"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Download, Landmark, Trash2 } from "lucide-react";
import { imageUrl as sizedImage } from "@/lib/image-url";
import { downloadInvoicePDF } from "@/lib/invoice-pdf";
import type { AgencySettings, Client, SavedInvoice } from "@/lib/data";
import {
  bankAccountHasDetail,
  bankAccountHeading,
  bankAccountRows,
} from "@/lib/bank-accounts";
import type { PortalProject } from "../page";
import { createInvoiceCheckout, deleteInvoice, updateInvoiceStatus } from "../actions";
import {
  Button,
  Card,
  Chip,
  EmptyLine,
  PageHead,
  StatTile,
  cx,
  money,
} from "../shell/Primitives";
import {
  invoiceDue,
  invoiceLabel,
  invoiceOutstanding,
  invoicePartPaid,
  invoiceReceived,
  invoiceTotal,
  shortDate,
} from "../shell/attention";

// ─────────────────────────────────────────────────────────────
// Invoices — handoff screen 06.
//
// The list on the left and the open one on the right, rather
// than a row of round tabs above a single document. A client
// with six quotes could previously see one at a time and had to
// guess which tab held the one they had been emailed about.
//
// Card details never touch this application: Pay by card hands
// off to the payment provider and comes back. The line under
// the buttons says so, because "pay here" on a page that is not
// the bank's is exactly what a client has been trained to
// distrust.
// ─────────────────────────────────────────────────────────────

function Row({
  invoice,
  active,
  onClick,
  styleCount,
}: {
  invoice: SavedInvoice;
  active: boolean;
  onClick: () => void;
  styleCount: number;
}) {
  const paid = invoice.status === "paid";
  const part = invoicePartPaid(invoice);
  return (
    <button
      onClick={onClick}
      className={cx(
        "flex w-full flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-3 text-left transition-colors",
        !active && "hover:bg-[var(--portal-hover)]",
      )}
      style={{
        background: active ? "var(--accent)" : undefined,
        borderTop: "1px solid var(--sep)",
      }}
    >
      <span className="min-w-0 flex-1">
        <span
          className="block truncate text-[13px] font-medium tight"
          style={{ color: active ? "#fff" : "var(--label)" }}
        >
          {invoiceLabel(invoice)}
        </span>
        <span
          className="block truncate text-[12px]"
          style={{ color: active ? "rgba(255,255,255,.8)" : "var(--label-2)" }}
        >
          {[
            invoice.invoice_kind === "production" ? "Production" : "Sampling",
            `round ${invoice.round}`,
            `${styleCount} ${styleCount === 1 ? "style" : "styles"}`,
            paid && invoice.paid_at
              ? `paid ${shortDate(invoice.paid_at)}`
              : part
                ? `${money(invoiceOutstanding(invoice))} still to pay`
                : `sent ${shortDate(invoice.created_at)}`,
          ].join(" · ")}
        </span>
      </span>
      <span
        className="tnum shrink-0 text-[13px] font-semibold"
        style={{ color: active ? "#fff" : "var(--label)" }}
      >
        {money(invoiceTotal(invoice))}
      </span>
      {paid ? (
        <Chip tone="good">Paid</Chip>
      ) : part ? (
        <Chip tone="good">Part paid</Chip>
      ) : (
        <Chip tone="warn">To pay</Chip>
      )}
    </button>
  );
}

/**
 * Every account we can be paid into, each in its own panel.
 *
 * It was one flat list of eight rows, because there was one account.
 * A client in the US reading that list had a UK sort code and an IBAN
 * and no way to settle the invoice without an international wire.
 */
function BankDetails({ settings }: { settings: AgencySettings }) {
  const accounts = settings.bank_accounts.filter(bankAccountHasDetail);

  if (accounts.length === 0) {
    return (
      <p className="mt-3 text-[12.5px]" style={{ color: "var(--label-3)" }}>
        We haven&apos;t published bank details yet. Ask us and we&apos;ll send them over.
      </p>
    );
  }

  return (
    <div className="mt-3 flex flex-col gap-2.5">
      {accounts.length > 1 ? (
        <p className="text-[12px]" style={{ color: "var(--label-2)" }}>
          Pay into whichever suits you.
        </p>
      ) : null}

      {accounts.map((a, n) => {
        const rows = bankAccountRows(a);
        return (
          <div key={a.id} className="overflow-hidden rounded-[12px]" style={{ background: "var(--fill)" }}>
            {accounts.length > 1 ? (
              <p
                className="px-3.5 pt-2.5 text-[11px] font-semibold uppercase tracking-[.08em]"
                style={{ color: "var(--label-3)" }}
              >
                {bankAccountHeading(a, n, accounts.length)}
              </p>
            ) : null}
            {rows.map(([k, v], i) => (
              <div
                key={k}
                className="flex flex-wrap items-baseline justify-between gap-2 px-3.5 py-2.5"
                style={{
                  borderTop: i === 0 && accounts.length === 1 ? undefined : "1px solid var(--sep)",
                }}
              >
                <span className="text-[12px]" style={{ color: "var(--label-2)" }}>
                  {k}
                </span>
                <span className="tnum text-[12.5px] font-medium" style={{ color: "var(--label)" }}>
                  {v}
                </span>
              </div>
            ))}
            {a.note.trim() ? (
              <p
                className="px-3.5 pb-2.5 pt-2 text-[11.5px]"
                style={{ color: "var(--label-3)", borderTop: "1px solid var(--sep)" }}
              >
                {a.note.trim()}
              </p>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

export function Invoices({
  projects,
  client,
  agencySettings,
  isAgency,
  savedInvoices,
  initialRound,
}: {
  projects: PortalProject[];
  client: Client;
  agencySettings: AgencySettings;
  isAgency: boolean;
  savedInvoices: SavedInvoice[];
  /** Which one to open — set when they arrived by pressing Pay now. */
  initialRound?: number | null;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [invoices, setInvoices] = useState<SavedInvoice[]>(savedInvoices);
  const [activeId, setActiveId] = useState<string | null>(() => {
    const byRound = initialRound != null ? savedInvoices.find((i) => i.round === initialRound) : null;
    return (byRound ?? savedInvoices.find((i) => i.status === "sent") ?? savedInvoices[0])?.id ?? null;
  });
  const [payLoading, setPayLoading] = useState(false);
  const [showBank, setShowBank] = useState(false);

  useEffect(() => setInvoices(savedInvoices), [savedInvoices]);

  const active = invoices.find((i) => i.id === activeId) ?? invoices[0] ?? null;

  const toPay = invoices.filter((i) => i.status === "sent");
  const paid = invoices.filter((i) => i.status === "paid");
  // Everything received, settled invoices and deposits alike.
  const receivedAll = invoices.reduce((s, i) => s + invoiceReceived(i), 0);
  const partCount = invoices.filter(invoicePartPaid).length;

  // What a client will owe but has not been billed for: the styles that
  // are quoted and heading for production. Named as a forecast, not a
  // demand, because no invoice exists for it yet.
  const coming = projects
    .flatMap((p) => p.products)
    .reduce((sum, product) => {
      const price = product.client_unit_price_usd;
      const qty = product.order_qty ?? product.moq;
      return price != null && qty != null ? sum + price * qty : sum;
    }, 0);

  async function changeStatus(id: string, status: string) {
    setInvoices((prev) => prev.map((inv) => (inv.id === id ? { ...inv, status } : inv)));
    await updateInvoiceStatus(id, client.id, status);
    startTransition(() => router.refresh());
  }

  async function remove(id: string, round: number) {
    if (!window.confirm(`Delete the round ${round} invoice? This cannot be undone.`)) return;
    setInvoices((prev) => prev.filter((inv) => inv.id !== id));
    await deleteInvoice(id, client.id);
    startTransition(() => router.refresh());
  }

  async function download(invoice: SavedInvoice) {
    try {
      await downloadInvoicePDF(invoice, client, agencySettings);
    } catch (err) {
      console.error("[Invoice PDF] failed:", err);
      alert(`Couldn't generate the PDF: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async function pay(invoice: SavedInvoice) {
    if (payLoading) return;
    setPayLoading(true);
    try {
      const res = await createInvoiceCheckout(invoice.id);
      if ("error" in res) {
        alert(res.error);
        setPayLoading(false);
        return;
      }
      if (!res.url) {
        alert("The payment provider returned no checkout link — try again in a moment.");
        setPayLoading(false);
        return;
      }
      window.location.assign(res.url);
    } catch (err) {
      console.error("[Stripe checkout] failed:", err);
      alert(`Couldn't start checkout: ${err instanceof Error ? err.message : String(err)}`);
      setPayLoading(false);
    }
  }

  const styleCountOf = (invoice: SavedInvoice) =>
    new Set(invoice.line_items.map((li) => li.name)).size;

  return (
    <div className="flex flex-col gap-5">
      <PageHead
        title="Invoices"
        sub={
          invoices.length === 0
            ? "Nothing billed yet."
            : [
                toPay.length > 0 ? `${toPay.length} to pay` : null,
                paid.length > 0 ? `${paid.length} paid` : null,
              ]
                .filter(Boolean)
                .join(" · ")
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatTile
          label="To pay"
          value={toPay.length > 0 ? money(toPay.reduce((s, i) => s + invoiceOutstanding(i), 0)) : "—"}
          tone={toPay.length > 0 ? "warn" : undefined}
          note={toPay.length > 0 ? `${toPay.length} ${toPay.length === 1 ? "invoice" : "invoices"}` : "Nothing outstanding"}
        />
        <StatTile
          label="Paid"
          value={
            // Deposits on invoices still outstanding count here too.
            // Money the client has sent is money they have paid, and a
            // tile that says otherwise is the one they will query.
            receivedAll > 0 ? money(receivedAll) : "—"
          }
          tone={receivedAll > 0 ? "good" : undefined}
          note={
            partCount > 0
              ? `${paid.length} settled · ${partCount} part paid`
              : paid.length > 0
                ? `${paid.length} ${paid.length === 1 ? "invoice" : "invoices"}`
                : "No payments yet"
          }
        />
        <StatTile
          label="Coming"
          value={coming > 0 ? money(coming) : "—"}
          note={coming > 0 ? "production, at today's prices" : "Nothing quoted yet"}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="All invoices" flush>
          {invoices.length === 0 ? (
            <EmptyLine>No invoices yet.</EmptyLine>
          ) : (
            <div>
              {invoices.map((inv) => (
                <Row
                  key={inv.id}
                  invoice={inv}
                  active={inv.id === active?.id}
                  styleCount={styleCountOf(inv)}
                  onClick={() => {
                    setActiveId(inv.id);
                    setShowBank(false);
                  }}
                />
              ))}
            </div>
          )}
        </Card>

        {active ? (
          <Card
            title={invoiceLabel(active)}
            action={
              active.status === "paid" ? <Chip tone="good">Paid</Chip> : <Chip tone="warn">To pay</Chip>
            }
          >
            <div className="flex flex-col">
              {active.line_items.map((li, i) => (
                <div
                  key={`${li.name}-${i}`}
                  className="flex items-center gap-3 py-2.5"
                  style={{ borderTop: i === 0 ? undefined : "1px solid var(--sep)" }}
                >
                  <span
                    className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[10px]"
                    style={{ background: "var(--fill)" }}
                  >
                    {li.image_url ? (
                      <img
                        src={sizedImage(li.image_url, 110)}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="max-h-full max-w-full object-contain"
                      />
                    ) : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium" style={{ color: "var(--label)" }}>
                      {li.name}
                    </span>
                    <span className="block truncate text-[12px]" style={{ color: "var(--label-2)" }}>
                      {[li.category, li.qty != null ? `${li.qty} units` : null]
                        .filter(Boolean)
                        .join(" · ") || "—"}
                    </span>
                  </span>
                  <span className="tnum shrink-0 text-[13px] font-medium" style={{ color: "var(--label)" }}>
                    {money(li.amount_usd)}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-3 pt-3" style={{ borderTop: "1px solid var(--sep)" }}>
              <div className="flex items-baseline justify-between">
                <span className="text-[13px]" style={{ color: "var(--label-2)" }}>
                  Total
                </span>
                <span className="tnum text-[13px]" style={{ color: "var(--label-2)" }}>
                  {money(invoiceTotal(active))}
                </span>
              </div>
              {invoicePartPaid(active) && (
                <div className="mt-1 flex items-baseline justify-between">
                  <span className="text-[13px]" style={{ color: "var(--label-2)" }}>
                    Received, thank you
                  </span>
                  <span className="tnum text-[13px]" style={{ color: "var(--green)" }}>
                    {money(invoiceReceived(active))}
                  </span>
                </div>
              )}
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-[14px] font-semibold" style={{ color: "var(--label)" }}>
                  {active.status === "paid"
                    ? "Paid"
                    : invoicePartPaid(active)
                      ? "Still to pay"
                      : "Due now"}
                </span>
                <span className="tnum text-[17px] font-semibold tighter" style={{ color: "var(--label)" }}>
                  {money(active.status === "paid" ? invoiceDue(active) : invoiceOutstanding(active))}
                </span>
              </div>
              {(active.deposit_percent ?? 100) < 100 && (
                <p className="mt-1 text-[12px]" style={{ color: "var(--label-3)" }}>
                  A {active.deposit_percent}% deposit. The balance is invoiced later.
                </p>
              )}
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {active.status !== "paid" && (
                <Button kind="primary" onClick={() => pay(active)} disabled={payLoading}>
                  {payLoading ? "Redirecting…" : `Pay ${money(invoiceOutstanding(active))} by card`}
                </Button>
              )}
              {active.status === "paid" && active.paid_at && (
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-medium"
                  style={{ background: "var(--fill)", color: "var(--green)" }}
                >
                  <CheckCircle2 size={13} /> Paid {shortDate(active.paid_at)}
                </span>
              )}
              <Button onClick={() => setShowBank((v) => !v)}>
                <Landmark size={13} strokeWidth={1.8} />
                Bank transfer details
              </Button>
              <Button onClick={() => download(active)}>
                <Download size={13} strokeWidth={1.8} />
                Download PDF
              </Button>
            </div>

            {showBank && <BankDetails settings={agencySettings} />}

            <p className="mt-3 text-[12px] leading-relaxed" style={{ color: "var(--label-3)" }}>
              Card payments are taken by the payment provider.{" "}
              {agencySettings.site_title || "We"} never sees your card number.
            </p>

            {isAgency && (
              <div
                className="mt-4 flex flex-wrap items-center gap-2 pt-3"
                style={{ borderTop: "1px solid var(--sep)" }}
              >
                <span className="text-[11px] uppercase tracking-[.08em]" style={{ color: "var(--label-3)" }}>
                  Agency only
                </span>
                <select
                  value={active.status}
                  onChange={(e) => changeStatus(active.id, e.target.value)}
                  className="rounded-full px-3 py-1.5 text-[12.5px] outline-none"
                  style={{ background: "var(--fill)", color: "var(--label)" }}
                >
                  <option value="draft">Draft</option>
                  <option value="sent">Sent</option>
                  <option value="paid">Paid</option>
                </select>
                <button
                  onClick={() => remove(active.id, active.round)}
                  className="ml-auto inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px]"
                  style={{ color: "var(--amber)", boxShadow: "inset 0 0 0 1px var(--sep)" }}
                >
                  <Trash2 size={12} /> Delete
                </button>
              </div>
            )}
          </Card>
        ) : null}
      </div>
    </div>
  );
}
