"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  BarLegend,
  Dash,
  ExpectedActual,
  Inner,
  MoneyBar,
  MoneyCard,
  PaidChip,
  Tag,
  Tile,
  Verdict,
  money,
  pct,
  usd,
} from "@/components/money/Money";
import { categoryLabel } from "@/lib/cost-categories";
import { cn } from "@/lib/utils";
import { computeProjectPnl, pnlVerdict, type LedgerRow, type StyleLine } from "@/lib/project-pnl";
import type { Product } from "@/lib/mock-data";
import type { SavedInvoice } from "@/lib/data";

// ─────────────────────────────────────────────────────────────
// One collection's money, in full.
//
// Five sections, in the order the questions get asked:
//
//   is this making money    both sides, never added together
//   billed                  every invoice raised on the collection
//   received and spent      only this collection's ledger lines
//   where the margin        which styles carry it
//   sampling and quotes     does sampling pay, and how the factory
//                           landed against target
//
// Built from the shared money parts rather than its own cards, so
// this tab, the finance page and the P&L dialog cannot drift into
// three different shapes for the same two columns again.
//
// Every figure here comes out of computeProjectPnl. The tab used to
// do its own arithmetic and disagreed with the finance page about
// what a project had made.
// ─────────────────────────────────────────────────────────────

function when(d: string | null | undefined): string {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function ProjectMoneyTab({
  products,
  invoices,
  ledger,
  siblingCollections = 1,
  clientName,
  onOpenProduct,
}: {
  products: Product[];
  invoices: SavedInvoice[];
  ledger: LedgerRow[];
  /** Collections belonging to this one's client. Invoices are client-level. */
  siblingCollections?: number;
  clientName?: string | null;
  onOpenProduct: (id: string) => void;
}) {
  const pnl = useMemo(
    () => computeProjectPnl({ products, invoices, ledger }),
    [products, invoices, ledger],
  );
  const verdict = pnlVerdict(pnl);

  const [showAllStyles, setShowAllStyles] = useState(false);
  const [showAllLines, setShowAllLines] = useState(false);

  // Biggest contributor first: on a twenty-style collection, four of
  // them are usually the whole margin.
  const byMargin = useMemo(
    () => [...pnl.styles].filter((s) => !s.excluded).sort((a, b) => b.margin - a.margin),
    [pnl.styles],
  );
  const styles = showAllStyles ? byMargin : byMargin.slice(0, 6);

  const movements = useMemo(
    () => [...ledger].sort((a, b) => String(b.date_paid ?? "").localeCompare(String(a.date_paid ?? ""))),
    [ledger],
  );
  const lines = showAllLines ? movements : movements.slice(0, 8);

  const live = invoices.filter((i) => i.status !== "draft");
  const billed = live.reduce((s, i) => s + dueOn(i), 0);

  // An invoice is raised against a client, never a collection, so
  // there is no honest way to say which of a client's collections one
  // belongs to. This tab shows them all; Finance shows none. Rather
  // than let the two quietly disagree, the one that shows them says
  // what it is showing.
  const invoicesAreClientWide = siblingCollections > 1 && live.length > 0;

  const sampling = pnl.styles.filter((s) => s.sampleFee != null || s.sampleCost != null);
  const sampleFees = sampling.reduce((s, x) => s + (x.sampleFee ?? 0), 0);
  const sampleCosts = sampling.reduce((s, x) => s + (x.sampleCost ?? 0), 0);
  const sampleNet = sampleFees - sampleCosts;

  const quoted = pnl.styles.filter((s) => s.targetUnit != null);
  // Only styles the factory has actually quoted can be totalled, and
  // only at the quantity they will be made in.
  const priced = quoted.filter((s) => s.quotedUnit != null && s.qty > 0);
  const withQuote = priced.length;
  const quotedTarget = priced.reduce((t, s) => t + (s.targetUnit ?? 0) * s.qty, 0);
  const quotedActual = priced.reduce((t, s) => t + (s.quotedUnit ?? 0) * s.qty, 0);
  const quotedSpread = quotedActual - quotedTarget;

  const arrivedPct = pnl.expectedRevenue > 0 ? Math.round((pnl.collected ?? 0) * 100) : null;

  return (
    <div className="flex flex-col gap-4">
      {/* ── 1. Is this making money ── */}
      <MoneyCard
        title="Is this making money"
        action={<Verdict label={verdict.label} tone={verdict.tone} title={verdict.detail} />}
      >
        <ExpectedActual
          size="lg"
          left={{
            caption: "Expected, from the styles",
            rows: [
              ["Revenue", money(pnl.expectedRevenue)],
              ["Cost", money(pnl.expectedCost)],
            ],
            total: {
              label: "Margin",
              value: money(pnl.expectedMargin),
              pct: pct(pnl.expectedMarginPct),
            },
            // Green on only one side of a card: expected margin is a
            // plan, not an achievement, so it earns colour only when
            // the plan is a loss.
            good: pnl.expectedMargin < 0 ? false : null,
          }}
          right={{
            caption: "Actual so far, from the bank",
            rows: [
              ["Received", money(pnl.received, { zeroIsDash: true })],
              ["Spent", money(pnl.spent, { zeroIsDash: true })],
            ],
            total: { label: "Net", value: money(pnl.net), pct: pct(pnl.netPct) },
            good: pnl.received === 0 && pnl.spent === 0 ? null : pnl.net >= 0,
          }}
        />

        {pnl.expectedRevenue > 0 && (
          <div className="mt-3.5 flex flex-col gap-2">
            <MoneyBar
              invoiced={pnl.invoicedTotal / pnl.expectedRevenue}
              arrived={pnl.collected ?? 0}
              label={`${arrivedPct}% of the expected revenue has arrived`}
            />
            <p className="text-[12.5px] text-[var(--sa-text-tertiary)]">
              {arrivedPct}% of the expected revenue has arrived ·{" "}
              {pnl.invoicedOutstanding > 0
                ? `${usd(pnl.invoicedOutstanding)} invoiced and unpaid`
                : "nothing unpaid"}{" "}
              · {usd(pnl.toInvoice)} not billed yet
              {pnl.unpricedStyles > 0 && (
                <>
                  {" · "}
                  <span style={{ color: "var(--sa-danger)" }}>
                    {pnl.unpricedStyles} style{pnl.unpricedStyles === 1 ? "" : "s"} with no price
                  </span>
                </>
              )}
            </p>
            <BarLegend />
          </div>
        )}
      </MoneyCard>

      {/* ── 2 and 3, side by side: what was billed, what moved ── */}
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <MoneyCard
          title="Billed"
          action={
            <Link href="/invoices" className={LINK}>
              Quotes &amp; invoices
            </Link>
          }
          bodyClassName="p-0"
        >
          {invoicesAreClientWide && (
            <p className="border-b border-[var(--sa-border)] bg-[var(--sa-bg)] px-4 py-2.5 text-[12px] leading-snug text-[var(--sa-text-tertiary)]">
              Invoices are raised against the client, not the collection.{" "}
              {clientName ?? "This client"} has {siblingCollections} collections, so everything
              below covers all of them — which is why Finance leaves these figures out of this
              collection&rsquo;s. What has actually moved, on the right, is this collection only.
            </p>
          )}
          {live.length === 0 ? (
            <p className="px-4 py-4 text-[12.5px] text-[var(--sa-text-tertiary)]">
              Nothing invoiced on this collection yet.
              {pnl.toInvoice > 0 && <> The styles are priced at {usd(pnl.toInvoice)}.</>}
            </p>
          ) : (
            <>
              <ul>
                {live.map((inv) => {
                  const total = (inv.line_items ?? []).reduce((s, l) => s + (l.amount_usd ?? 0), 0);
                  const deposit = inv.deposit_percent ?? 100;
                  const paid = inv.status === "paid";
                  return (
                    <li
                      key={inv.id}
                      className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[var(--sa-border)] px-4 py-2.5 first:border-t-0"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium text-[var(--sa-text-primary)]">
                          {inv.title ?? `Round ${inv.round} ${inv.invoice_kind ?? "sampling"}`}
                        </span>
                        <span className="block truncate text-[12px] text-[var(--sa-text-tertiary)]">
                          {paid ? `Paid ${when(inv.paid_at)}` : `Raised ${when(inv.created_at)}`}
                          {deposit > 0 && deposit < 100 && <> · {deposit}% deposit of {usd(total)}</>}
                        </span>
                      </span>
                      <span className="sa-nums shrink-0 text-[13px] font-semibold text-[var(--sa-text-primary)]">
                        {usd(dueOn(inv))}
                      </span>
                      <PaidChip paid={paid} />
                    </li>
                  );
                })}
              </ul>
              <p className="flex flex-wrap items-baseline gap-x-3 border-t border-[var(--sa-border)] bg-[var(--sa-bg)] px-4 py-2.5 text-[12.5px] text-[var(--sa-text-tertiary)]">
                <span className="sa-nums">
                  Billed {usd(billed)} · received {usd(pnl.invoicedPaid)}
                </span>
                <span className="sa-nums ml-auto font-semibold text-[var(--sa-text-primary)]">
                  {pnl.invoicedOutstanding > 0
                    ? `${usd(pnl.invoicedOutstanding)} owed to us`
                    : "Nothing owed"}
                </span>
              </p>
            </>
          )}
        </MoneyCard>

        <MoneyCard
          title="Received and spent"
          action={
            <Link href="/costs" className={LINK}>
              Open in Cost Tracker
            </Link>
          }
          bodyClassName="p-0"
        >
          {movements.length === 0 ? (
            <p className="px-4 py-4 text-[12.5px] text-[var(--sa-text-tertiary)]">
              Nothing has moved against this collection. Costs and payments filed to it appear here.
            </p>
          ) : (
            <>
              <ul>
                {lines.map((row, i) => {
                  const amount = Number(row.amount_gbp) || 0;
                  const incoming = row.direction === "in";
                  return (
                    <li
                      key={`${row.description}-${i}`}
                      className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[var(--sa-border)] px-4 py-2.5 first:border-t-0"
                    >
                      <span className="sa-nums w-[54px] shrink-0 text-[12px] text-[var(--sa-text-tertiary)]">
                        {when(row.date_paid)}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[13px] text-[var(--sa-text-primary)]">
                        {row.description || <Dash />}
                      </span>
                      {/* The chip is the first thing to go at 390px: it
                          costs the description more room than it is worth. */}
                      {row.category && (
                        <span className="hidden sm:inline-flex">
                          <Tag>{categoryLabel(row.category)}</Tag>
                        </span>
                      )}
                      <span
                        className="sa-nums shrink-0 text-[13px] font-semibold"
                        style={{ color: incoming ? "var(--sa-success)" : "var(--sa-text-primary)" }}
                      >
                        {incoming ? "+" : "-"}
                        {usd(amount)}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <div className="flex flex-wrap items-center gap-x-3 border-t border-[var(--sa-border)] px-4 py-2.5 text-[12px] text-[var(--sa-text-tertiary)]">
                <span>Only this collection&apos;s ledger lines, newest first.</span>
                {movements.length > 8 && (
                  <button
                    type="button"
                    onClick={() => setShowAllLines((v) => !v)}
                    className={cn(LINK, "ml-auto")}
                  >
                    {showAllLines ? "Show the last 8" : `Show all ${movements.length}`}
                  </button>
                )}
              </div>
            </>
          )}
        </MoneyCard>
      </div>

      {/* ── 4. Where the margin comes from ── */}
      <MoneyCard title="Where the margin comes from" bodyClassName="p-0">
        {byMargin.length === 0 ? (
          <p className="px-4 py-4 text-[12.5px] text-[var(--sa-text-tertiary)]">No styles yet.</p>
        ) : (
          <>
            {/* A six-column table does not fit 390px, and a card that
                scrolls sideways hides the margin, which is the column
                the whole section exists for. The phone gets the same
                figures as a list. */}
            <ul className="sm:hidden">
              {styles.map((s) => (
                <StyleLineMobile key={s.id} style={s} onOpen={() => onOpenProduct(s.id)} />
              ))}
              <li className="flex items-baseline gap-3 border-t border-[var(--sa-border)] bg-[var(--sa-bg)] px-4 py-2.5">
                <span className="flex-1 text-[13px] font-semibold text-[var(--sa-text-primary)]">
                  Total
                </span>
                <span className="sa-nums text-[12.5px] text-[var(--sa-text-tertiary)]">
                  {pnl.units.toLocaleString()} units · {money(pnl.expectedRevenue)}
                </span>
                <span className="sa-nums text-[13px] font-semibold text-[var(--sa-text-primary)]">
                  {money(pnl.expectedMargin)}
                </span>
              </li>
            </ul>
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[560px] text-[13px]">
                <thead>
                  <tr>
                    <th className={cn(TH, "text-left")}>Style</th>
                    <th className={TH}>Units</th>
                    <th className={TH}>Revenue</th>
                    <th className={TH}>Cost</th>
                    <th className={TH}>Margin</th>
                    <th className={TH}>%</th>
                  </tr>
                </thead>
                <tbody>
                  {styles.map((s) => (
                    <StyleRow key={s.id} style={s} onOpen={() => onOpenProduct(s.id)} />
                  ))}
                  {/* The total is the point of the table: without it,
                      the margin on the card above has nothing to
                      reconcile against. */}
                  <tr className="bg-[var(--sa-bg)]">
                    <td className={cn(TD, "text-left font-semibold")}>Total</td>
                    <td className={cn(TD, "font-semibold")}>{pnl.units.toLocaleString()}</td>
                    <td className={cn(TD, "font-semibold")}>{money(pnl.expectedRevenue)}</td>
                    <td className={cn(TD, "font-semibold")}>{money(pnl.expectedCost)}</td>
                    <td className={cn(TD, "font-semibold")}>{money(pnl.expectedMargin)}</td>
                    <td className={cn(TD, "font-semibold")}>{pct(pnl.expectedMarginPct) ?? <Dash />}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            {byMargin.length > 6 && (
              <button
                type="button"
                onClick={() => setShowAllStyles((v) => !v)}
                className={cn(LINK, "block border-t border-[var(--sa-border)] px-4 py-2.5")}
              >
                {showAllStyles ? "Show the top 6" : `Show all ${byMargin.length} styles`}
              </button>
            )}
          </>
        )}
      </MoneyCard>

      {/* ── 5. Sampling, and how the factory landed ── */}
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <MoneyCard title="Sampling">
          {sampling.length === 0 ? (
            <p className="text-[12.5px] text-[var(--sa-text-tertiary)]">
              No sample fees or costs recorded. Set them on a style and this says whether sampling
              is paying for itself.
            </p>
          ) : (
            <div className="flex flex-col gap-2.5">
              <div className="flex flex-wrap gap-2.5">
                <Tile label="Fees charged" value={money(sampleFees, { zeroIsDash: true })} />
                <Tile label="What it cost us" value={money(sampleCosts, { zeroIsDash: true })} />
              </div>
              <Inner caption="Sample P&L" className="py-3.5">
                <p
                  className="sa-nums text-[22px] leading-tight font-semibold"
                  style={{
                    color:
                      sampleNet > 0
                        ? "var(--sa-success)"
                        : sampleNet < 0
                          ? "var(--sa-danger)"
                          : "var(--sa-text-primary)",
                  }}
                >
                  {money(sampleNet)}
                </p>
                <p className="mt-0.5 text-[12px] text-[var(--sa-text-tertiary)]">
                  across {sampling.length} style{sampling.length === 1 ? "" : "s"}
                  {sampleFees > 0 && ` · ${Math.round((sampleNet / sampleFees) * 100)}% of the fee`}
                </p>
              </Inner>
            </div>
          )}
        </MoneyCard>

        <MoneyCard title="Supplier quotes against target" bodyClassName="p-0">
          {quoted.length === 0 ? (
            <p className="px-4 py-4 text-[12.5px] text-[var(--sa-text-tertiary)]">
              No target costs set yet. Set one on a style and this says how the factory&apos;s quote
              landed against it.
            </p>
          ) : (
            <>
              <ul>
                {quoted.map((s) => (
                  <QuoteRow key={s.id} style={s} />
                ))}
              </ul>
              {/* The per-style lines say where it went wrong; this says
                  how much it costs the collection in total. */}
              {quotedTarget > 0 && (
                <p className="sa-nums border-t border-[var(--sa-border)] bg-[var(--sa-bg)] px-4 py-2.5 text-[12.5px] text-[var(--sa-text-tertiary)]">
                  Across {withQuote} style{withQuote === 1 ? "" : "s"}: target {usd(quotedTarget)} ·
                  quoted {usd(quotedActual)} ·{" "}
                  <span
                    className="font-semibold"
                    style={{
                      color:
                        quotedSpread > 0
                          ? "var(--sa-danger)"
                          : quotedSpread < 0
                            ? "var(--sa-success)"
                            : "var(--sa-text-primary)",
                    }}
                  >
                    {quotedSpread === 0
                      ? "on target"
                      : `${usd(Math.abs(quotedSpread))} ${quotedSpread > 0 ? "over" : "under"}`}
                  </span>
                </p>
              )}
            </>
          )}
        </MoneyCard>
      </div>
    </div>
  );
}

const LINK = "text-[12.5px] font-medium text-[var(--sa-accent)] hover:underline";

const TH =
  "px-3 pb-2 pt-3 text-right text-[10.5px] font-semibold tracking-[0.07em] text-[var(--sa-text-tertiary)] uppercase whitespace-nowrap";
const TD = "sa-nums border-t border-[var(--sa-border)] px-3 py-2.5 text-right whitespace-nowrap";

/** What is actually due on an invoice: a deposit is not its total. */
function dueOn(inv: SavedInvoice): number {
  const total = (inv.line_items ?? []).reduce((s, l) => s + (l.amount_usd ?? 0), 0);
  const deposit = inv.deposit_percent ?? 100;
  return deposit > 0 && deposit <= 100 ? total * (deposit / 100) : total;
}

function StyleRow({ style, onOpen }: { style: StyleLine; onOpen: () => void }) {
  return (
    <tr className="hover:bg-[var(--sa-hover)]">
      <td className={cn(TD, "max-w-[240px] text-left")}>
        {/* The name is the control, not the row: a row that is one big
            button swallows the text selection somebody needs to copy a
            figure out of it. */}
        <button
          type="button"
          onClick={onOpen}
          className="block max-w-full truncate text-left font-medium text-[var(--sa-text-primary)] hover:text-[var(--sa-accent)]"
        >
          {style.name}
        </button>
      </td>
      <td className={TD}>{style.qty > 0 ? style.qty.toLocaleString() : <Dash />}</td>
      <td className={TD}>{money(style.revenue, { zeroIsDash: true })}</td>
      <td className={TD}>{money(style.cost, { zeroIsDash: true })}</td>
      <td className={TD}>
        {style.unpriced ? (
          // Not a zero. A style nobody has priced has no margin, and a
          // "$0" in this column reads as one that earns nothing.
          <span className="text-[12.5px] font-medium" style={{ color: "var(--sa-danger)" }}>
            {style.qty <= 0 ? "No quantity set" : "No client price set"}
          </span>
        ) : (
          <span
            className="font-semibold"
            style={{ color: style.margin >= 0 ? "var(--sa-text-primary)" : "var(--sa-danger)" }}
          >
            {money(style.margin)}
          </span>
        )}
      </td>
      <td className={cn(TD, "text-[var(--sa-text-tertiary)]")}>
        {style.unpriced ? <Dash /> : (pct(style.marginPct) ?? <Dash />)}
      </td>
    </tr>
  );
}

function StyleLineMobile({ style, onOpen }: { style: StyleLine; onOpen: () => void }) {
  return (
    <li className="flex flex-col gap-0.5 border-t border-[var(--sa-border)] px-4 py-2.5 first:border-t-0">
      <div className="flex items-baseline gap-3">
        <button
          type="button"
          onClick={onOpen}
          className="min-w-0 flex-1 truncate text-left text-[13px] font-medium text-[var(--sa-text-primary)]"
        >
          {style.name}
        </button>
        {style.unpriced ? (
          <span className="shrink-0 text-[12.5px] font-medium" style={{ color: "var(--sa-danger)" }}>
            {style.qty <= 0 ? "No quantity" : "No price"}
          </span>
        ) : (
          <span
            className="sa-nums shrink-0 text-[13px] font-semibold"
            style={{ color: style.margin >= 0 ? "var(--sa-text-primary)" : "var(--sa-danger)" }}
          >
            {money(style.margin)}
          </span>
        )}
      </div>
      {/* The right-hand side already says when a style has no quantity
          or no price; this line does not repeat it. */}
      <p className="sa-nums text-[12px] text-[var(--sa-text-tertiary)]">
        {[
          style.qty > 0 ? `${style.qty.toLocaleString()} units` : null,
          style.revenue > 0 ? `${money(style.revenue)} revenue` : null,
          style.cost > 0 ? `${money(style.cost)} cost` : null,
          !style.unpriced ? pct(style.marginPct) : null,
        ]
          .filter(Boolean)
          .join(" · ") || "Nothing priced on this style yet"}
      </p>
    </li>
  );
}

function QuoteRow({ style }: { style: StyleLine }) {
  const spread = style.targetSpreadUnit;
  const quoted = style.quotedUnit;

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[var(--sa-border)] px-4 py-2.5 first:border-t-0">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium text-[var(--sa-text-primary)]">
          {style.name}
        </span>
        <span className="sa-nums block truncate text-[12px] text-[var(--sa-text-tertiary)]">
          Target {usd(style.targetUnit, { cents: true })}
          {quoted != null ? ` · quoted ${usd(quoted, { cents: true })}` : " · no quote yet"}
        </span>
      </span>
      {spread == null ? (
        <Tag>Waiting</Tag>
      ) : Math.abs(spread) < 0.005 ? (
        <span className="shrink-0 text-[12.5px] font-semibold text-[var(--sa-text-primary)]">
          On target
        </span>
      ) : (
        // Over target is the bad direction: this is the cost side, so a
        // quote above plan eats the margin.
        <span
          className="sa-nums shrink-0 text-[12.5px] font-semibold"
          style={{ color: spread > 0 ? "var(--sa-danger)" : "var(--sa-success)" }}
        >
          {usd(Math.abs(spread), { cents: true })} {spread > 0 ? "over" : "under"}
        </span>
      )}
    </li>
  );
}
