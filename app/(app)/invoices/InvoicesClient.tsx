"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, ChevronRight, ExternalLink } from "lucide-react";
import { Toolbar, SegmentedControl } from "@/components/surface";
import { FilterSelect, MoneyCard, MoneyEmpty, PaidChip, Tag, usd } from "@/components/money/Money";
import { lineAmount } from "@/lib/invoice-total";
import { cn } from "@/lib/utils";
import { setInvoiceStatus, draftInvoiceChase, sendInvoiceChase, archiveClient, type InvoiceRow } from "./actions";
import { EmailDraftDialog } from "@/components/email/EmailDraftDialog";
import { ParkInvoiceDialog } from "@/components/dashboard/ParkDialog";
import { setInvoiceAside } from "@/app/(app)/dashboard/park-actions";
import { InvoiceExportDialog } from "@/components/invoices/InvoiceExportDialog";
import { RecordPaymentDialog } from "@/components/invoices/RecordPaymentDialog";
import { methodLabel, settle, settlementLine } from "@/lib/invoice-payments";

// ─────────────────────────────────────────────────────────────
// Invoices.
//
// The list of what has been raised and what has come back. Two cards:
// what is outstanding, and what has been paid recently.
//
// Two things the reskin settles.
//
// The first is the orange. "Sent" used to be painted a hard-coded
// rgba(255,149,0,.14) from before this system had one red, which made
// every invoice raised last week look like a problem. Waiting is not
// wrong: Sent is grey, and only an invoice over sixty days old earns
// the red.
//
// The second is that marking an invoice paid now writes it into the
// profit and loss and files it against a project — and nothing said
// so. A green badge is not a receipt. The paid row carries the line
// in full: which month's revenue it joined, and which project it was
// filed to, with a link to go and look.
// ─────────────────────────────────────────────────────────────

/** Red starts here, and only here. */
const OVERDUE_DAYS = 60;

type Filter = "outstanding" | "paid" | "all" | "parked";
type Sort = "oldest" | "newest" | "largest";

const SORTS: Array<{ value: Sort; label: string }> = [
  { value: "oldest", label: "oldest first" },
  { value: "newest", label: "newest first" },
  { value: "largest", label: "largest first" },
];

export function InvoicesClient({ invoices: initial }: { invoices: InvoiceRow[] }) {
  const [invoices, setInvoices] = useState(initial);
  const [filter, setFilter] = useState<Filter>("outstanding");
  const [clientId, setClientId] = useState<string>("all");
  const [sort, setSort] = useState<Sort>("oldest");
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [paying, setPaying] = useState<string | null>(null);

  // Arriving from the dashboard opens the invoice that was clicked.
  useEffect(() => {
    const hash = window.location.hash.replace("#inv-", "");
    if (!hash) return;
    setFilter("all");
    setOpen(hash);
    requestAnimationFrame(() => {
      document.getElementById(`inv-${hash}`)?.scrollIntoView({ block: "center" });
    });
  }, []);

  // An inactive client's unpaid invoice isn't chaseable work — it stays
  // in All, and stops shouting from Outstanding.
  const outstanding = invoices.filter(
    (i) => i.status !== "paid" && i.status !== "parked" && !i.client_inactive,
  );
  // What is still owed, which is not the same as what was asked for.
  // An invoice with a deposit against it asks for a share of its total,
  // and a deposit already received is not owed by anybody.
  const owed = outstanding.reduce((s, i) => s + settle(i.due, i.paidSoFar).remaining, 0);
  const partCount = invoices.filter((i) => settle(i.due, i.paidSoFar).partial).length;
  const paidCount = invoices.filter((i) => i.status === "paid").length;
  const parkedCount = invoices.filter((i) => i.status === "parked").length;

  const clients = useMemo(() => {
    const seen = new Map<string, string>();
    for (const i of invoices) if (!seen.has(i.client_id)) seen.set(i.client_id, i.client_name);
    return [
      { value: "all", label: "all" },
      ...[...seen].sort((a, b) => a[1].localeCompare(b[1])).map(([id, name]) => ({ value: id, label: name })),
    ];
  }, [invoices]);

  const shown = useMemo(() => {
    const base =
      filter === "all"
        ? invoices
        : filter === "paid"
          ? invoices.filter((i) => i.status === "paid")
          : filter === "parked"
            ? invoices.filter((i) => i.status === "parked")
            : outstanding;
    const byClient = clientId === "all" ? base : base.filter((i) => i.client_id === clientId);
    const list = [...byClient];
    list.sort((a, b) => {
      if (sort === "largest") return b.total - a.total;
      const at = new Date(a.created_at).getTime();
      const bt = new Date(b.created_at).getTime();
      return sort === "oldest" ? at - bt : bt - at;
    });
    return list;
  }, [invoices, filter, clientId, sort, outstanding]);

  // Outstanding is one card and paid is another, because they are read
  // for different reasons: one is a to-do list, the other is a receipt.
  const unpaid = shown.filter((i) => i.status !== "paid");
  const settled = shown.filter((i) => i.status === "paid");

  async function patch(id: string, status: "draft" | "sent" | "paid") {
    setBusy(id);
    setError(null);
    setNotice(null);
    const res = await setInvoiceStatus(id, status);
    setBusy(null);
    if (!res.success) {
      setError(res.error ?? "Could not update");
      return;
    }
    setInvoices((prev) =>
      prev.map((i) =>
        i.id === id ? { ...i, status, paid_at: status === "paid" ? new Date().toISOString() : null } : i,
      ),
    );
    // The booked line only exists once the server has written it.
    if (status === "paid") router.refresh();
  }

  // The morning digest links here with ?chase=<id>. It opens the draft and
  // never sends: mail scanners and link previews fetch URLs in emails, so a
  // link that sent on its own would chase clients nobody meant to chase.
  const params = useSearchParams();
  const router = useRouter();
  const [chasing, setChasing] = useState<string | null>(null);
  const [chaseNote, setChaseNote] = useState<string | null>(null);
  const [parking, setParking] = useState<string | null>(null);

  useEffect(() => {
    const chase = params.get("chase");
    if (chase) setChasing(chase);
    const park = params.get("park");
    if (park) setParking(park);
  }, [params]);

  function closePark() {
    setParking(null);
    router.replace("/invoices");
  }

  function closeChase() {
    setChasing(null);
    router.replace("/invoices");
  }

  const payingInvoice = paying ? (invoices.find((i) => i.id === paying) ?? null) : null;

  const row = (inv: InvoiceRow) => (
    <InvoiceLine
      key={inv.id}
      inv={inv}
      open={open === inv.id}
      busy={busy === inv.id}
      onToggle={() => setOpen(open === inv.id ? null : inv.id)}
      onPdf={() => {
        setError(null);
        setNotice(null);
        setExportingId(inv.id);
      }}
      onChase={() => {
        setError(null);
        setNotice(null);
        setChasing(inv.id);
      }}
      onPark={() => {
        setError(null);
        setNotice(null);
        setParking(inv.id);
      }}
      onStatus={(s) => patch(inv.id, s)}
      onPayment={() => {
        setError(null);
        setNotice(null);
        setPaying(inv.id);
      }}
      onUnpark={async () => {
        setBusy(inv.id);
        setError(null);
        setNotice(null);
        const res = await setInvoiceAside(inv.id, false);
        setBusy(null);
        if (!res.success) {
          setError(res.error);
          return;
        }
        setNotice("Back in what you're chasing.");
        router.refresh();
      }}
      onArchiveClient={async () => {
        if (
          !confirm(
            `Mark ${inv.client_name} inactive? Their invoices drop out of Outstanding and their work stops competing for attention. Nothing is deleted.`,
          )
        )
          return;
        setBusy(inv.id);
        setError(null);
        setNotice(null);
        const res = await archiveClient(inv.client_id);
        setBusy(null);
        if (!res.success) {
          setError(res.error ?? "Could not update");
          return;
        }
        setInvoices((prev) =>
          prev.map((x) => (x.client_id === inv.client_id ? { ...x, client_inactive: true } : x)),
        );
        setNotice(`${inv.client_name} is now inactive. Reactivate them on their client page.`);
      }}
    />
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <InvoiceExportDialog invoiceId={exportingId} onClose={() => setExportingId(null)} />
      {payingInvoice && (
        <RecordPaymentDialog
          invoiceId={payingInvoice.id}
          title={payingInvoice.title || `Invoice · round ${payingInvoice.round ?? 1}`}
          clientName={payingInvoice.client_name}
          due={payingInvoice.due}
          payments={payingInvoice.payments}
          onClose={() => setPaying(null)}
          onDone={(message) => {
            setNotice(message);
            router.refresh();
          }}
        />
      )}
      {parking && (
        <ParkInvoiceDialog
          invoiceId={parking}
          onClose={closePark}
          onDone={(msg) => {
            setChaseNote(msg);
            router.refresh();
          }}
        />
      )}
      {chasing && (
        <EmailDraftDialog
          title="Chase this invoice"
          intro="Firm, not a solicitor's letter: it states the amount, links them to the portal to pay, and asks for a date if timing is the problem. Change anything before it goes."
          sendLabel="Send the chase"
          loadDraft={() => draftInvoiceChase(chasing)}
          send={(subject, body) => sendInvoiceChase({ invoiceId: chasing, subject, body })}
          onClose={closeChase}
          onSent={(to) => setChaseNote(`Chase sent to ${to}`)}
        />
      )}

      <div className="shrink-0">
        <Toolbar
          back="/finance"
          crumbs={[{ label: "Finance", href: "/finance" }, { label: "Invoices" }]}
          actions={
            <Link href="/projects" className="mac-button mac-button-primary shrink-0">
              Raise an invoice
            </Link>
          }
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 pt-4 pb-12 sm:px-6">
          <header>
            <h1 className="text-[24px] leading-tight font-semibold tracking-[-0.01em] text-[var(--sa-text-primary)]">
              Invoices
            </h1>
            <p className="mt-0.5 text-[13px] text-[var(--sa-text-tertiary)]">
              {outstanding.length > 0
                ? `${outstanding.length} outstanding · ${usd(owed)} owed to us${
                    partCount > 0 ? ` · ${partCount} part paid` : ""
                  }`
                : "Nothing outstanding"}
            </p>
          </header>

          {(chaseNote || error || notice) && (
            <p
              className="rounded-[var(--sa-r-panel)] border border-[var(--sa-border)] bg-[var(--sa-window)] px-3.5 py-2.5 text-[12.5px]"
              style={{ color: error ? "var(--sa-danger)" : "var(--sa-success)" }}
            >
              {error ?? notice ?? chaseNote}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl
              value={filter}
              onChange={setFilter}
              options={[
                { value: "outstanding", label: `Outstanding ${outstanding.length}` },
                { value: "paid", label: `Paid ${paidCount}` },
                { value: "all", label: "All" },
                ...(parkedCount > 0
                  ? [{ value: "parked" as Filter, label: `Set aside ${parkedCount}` }]
                  : []),
              ]}
            />
            <FilterSelect label="Client" value={clientId} options={clients} onChange={setClientId} />
            <FilterSelect label="Sort" value={sort} options={SORTS} onChange={setSort} />
          </div>

          {shown.length === 0 ? (
            <MoneyEmpty
              title={filter === "outstanding" ? "Everything has been paid" : "Nothing here"}
              line={
                filter === "outstanding"
                  ? "No invoice is waiting on a client. New ones are raised from a project's quote."
                  : "Nothing matches these filters. Widen them, or raise an invoice from a project."
              }
              actions={
                <Link href="/projects" className="mac-button mac-button-primary">
                  Raise an invoice
                </Link>
              }
            />
          ) : (
            <>
              {unpaid.length > 0 && (
                <MoneyCard
                  title={filter === "parked" ? "Set aside" : "Outstanding"}
                  note="Age is counted from the day raised. There are no due dates."
                  bodyClassName="p-0"
                >
                  <ul>{unpaid.map(row)}</ul>
                </MoneyCard>
              )}
              {settled.length > 0 && (
                <MoneyCard title="Paid" bodyClassName="p-0">
                  <ul>{settled.map(row)}</ul>
                </MoneyCard>
              )}
            </>
          )}

          <p className="text-[12px] leading-relaxed text-[var(--sa-text-tertiary)]">
            Sent is neutral. Red is only for invoices over {OVERDUE_DAYS} days old. Marking one paid
            writes it into the P&amp;L and files it against its project, and the row says so. An
            invoice can be paid in parts — record the deposit and it stays outstanding for the
            balance, which is also the figure a chase will ask for.
          </p>
        </div>
      </div>
    </div>
  );
}

// ── One invoice ──────────────────────────────────────────────

function InvoiceLine({
  inv,
  open,
  busy,
  onToggle,
  onPdf,
  onChase,
  onPark,
  onUnpark,
  onStatus,
  onPayment,
  onArchiveClient,
}: {
  inv: InvoiceRow;
  open: boolean;
  busy: boolean;
  onToggle: () => void;
  onPdf: () => void;
  onChase: () => void;
  onPark: () => void;
  onUnpark: () => void;
  onStatus: (s: "draft" | "sent" | "paid") => void;
  onPayment: () => void;
  onArchiveClient: () => void;
}) {
  const overdue = inv.status !== "paid" && inv.status !== "parked" && inv.ageDays > OVERDUE_DAYS;
  // Where this invoice stands. The same arithmetic the server does, so
  // the row and the books cannot read differently.
  const state = settle(inv.due, inv.paidSoFar);
  const link = "text-[12.5px] font-medium text-[var(--sa-accent)] hover:underline";

  return (
    <li id={`inv-${inv.id}`} className="border-t border-[var(--sa-border)] first:border-t-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className="flex min-w-[200px] flex-1 items-center gap-1.5 text-left"
        >
          {open ? (
            <ChevronDown size={14} className="shrink-0 text-[var(--sa-text-tertiary)]" />
          ) : (
            <ChevronRight size={14} className="shrink-0 text-[var(--sa-text-tertiary)]" />
          )}
          <span className="min-w-0">
            <span className="block truncate text-[14px] font-semibold text-[var(--sa-text-primary)]">
              {inv.title || `Invoice · round ${inv.round ?? 1}`}
            </span>
            <span className="block truncate text-[12.5px] text-[var(--sa-text-tertiary)]">
              {inv.client_name}
              {inv.status === "paid" && inv.paid_at
                ? ` · paid ${new Date(inv.paid_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`
                : ` · raised ${inv.ageDays} ${inv.ageDays === 1 ? "day" : "days"} ago`}
            </span>
            {/* Half paid is a thing an invoice can be, and the row has
                to say so — otherwise a deposit that landed looks like
                nothing arrived and the client gets chased for the lot. */}
            {state.partial && (
              <span className="mt-0.5 block">
                <span className="block truncate text-[12px]" style={{ color: "var(--sa-success)" }}>
                  {settlementLine(state, (n) => usd(n))}
                </span>
                <span
                  aria-hidden
                  className="mt-1 block h-[3px] w-full max-w-[220px] overflow-hidden rounded-full bg-[var(--sa-border)]"
                >
                  <span
                    className="block h-full rounded-full"
                    style={{ width: `${state.percent}%`, background: "var(--sa-success)" }}
                  />
                </span>
              </span>
            )}

            {/* The receipt, in words. A badge turning green does not say
                where the money went; this does. */}
            {inv.status === "paid" && inv.booked && (
              <span
                className="block truncate text-[12px]"
                style={{ color: "var(--sa-success)" }}
              >
                {inv.booked.month ? `Added to ${inv.booked.month} revenue` : "Added to revenue"}
                {inv.booked.projectName ? ` · filed to ${inv.booked.projectName}` : " · no project on it yet"}
              </span>
            )}
          </span>
        </button>

        {/* Figure and status travel together: split across a wrap they
            read as two unrelated things. */}
        <span className="flex shrink-0 items-center gap-2.5">
        <span className="inline-flex flex-col items-end leading-tight">
          <span className="sa-nums text-[15px] font-semibold text-[var(--sa-text-primary)]">
            {usd(inv.total)}
          </span>
          {/* A production invoice raised for the whole run asks for a
              deposit of it, and a part-paid one asks for less again.
              Both used to show only the full total, which is the figure
              nobody is actually waiting on. */}
          {inv.status !== "paid" && Math.abs(state.remaining - inv.total) > 0.005 && (
            <span className="sa-nums text-[11px] text-[var(--sa-text-tertiary)]">
              {usd(state.remaining)} owed
            </span>
          )}
        </span>

        {inv.status === "paid" ? (
          <PaidChip paid />
        ) : overdue ? (
          <span
            className="shrink-0 rounded-full px-2.5 py-[3px] text-[12px] font-semibold whitespace-nowrap text-white"
            style={{ background: "var(--sa-danger)" }}
            title={`Raised ${inv.ageDays} days ago`}
          >
            Over {OVERDUE_DAYS} days
          </span>
        ) : (
          <Tag>{inv.status === "parked" ? "Set aside" : inv.status === "draft" ? "Draft" : "Sent"}</Tag>
        )}

        {inv.client_inactive && <Tag>Inactive client</Tag>}
        </span>

        <span className="flex shrink-0 items-center gap-3">
          {inv.status !== "paid" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onStatus("paid")}
              className="mac-button h-[30px] disabled:opacity-50"
            >
              Mark paid
            </button>
          )}
          {inv.status !== "paid" && inv.status !== "draft" && (
            <button type="button" onClick={onPayment} className={link}>
              {state.partial ? "Another payment" : "Part payment"}
            </button>
          )}
          {inv.status === "sent" && (
            <button type="button" onClick={onChase} className={link}>
              Chase
            </button>
          )}
          <button type="button" onClick={onPdf} className={link}>
            PDF
          </button>
          {inv.status === "paid" && inv.booked?.projectId && (
            <Link href={`/projects/${inv.booked.projectId}`} className={link}>
              Open project
            </Link>
          )}
        </span>
      </div>

      {open && (
        <div className="border-t border-[var(--sa-border)] bg-[var(--sa-bg)] px-4 py-3">
          {inv.failures.length > 0 && (
            <div
              className="mb-3 rounded-[var(--sa-r-panel)] px-3 py-2"
              style={{ background: "rgba(220,47,18,0.06)", border: "1px solid rgba(220,47,18,0.22)" }}
            >
              <p className="text-[12px] font-semibold" style={{ color: "var(--sa-danger)" }}>
                Stripe refused {inv.failures.length === 1 ? "a payment" : `${inv.failures.length} payments`} on
                this invoice
              </p>
              {inv.failures.slice(0, 3).map((f, i) => (
                <p key={i} className="mt-0.5 text-[12px] leading-snug text-[var(--sa-text-secondary)]">
                  {f}
                </p>
              ))}
            </div>
          )}

          {inv.line_items.length === 0 ? (
            <p className="text-[12.5px] text-[var(--sa-text-tertiary)]">No line items on this invoice.</p>
          ) : (
            <ul className="flex flex-col">
              {inv.line_items.map((li, i) => (
                <li key={i} className="flex items-baseline gap-3 py-1">
                  <span className="min-w-0 flex-1 text-[12.5px] text-[var(--sa-text-primary)]">
                    {String(li.name ?? li.description ?? "Item")}
                    {li.category ? (
                      <span className="ml-1.5 text-[12px] text-[var(--sa-text-tertiary)]">
                        {String(li.category)}
                      </span>
                    ) : null}
                  </span>
                  <span className="sa-nums shrink-0 text-[12.5px] text-[var(--sa-text-secondary)]">
                    {usd(lineAmount(li), { cents: true })}
                  </span>
                </li>
              ))}
              <li className="mt-1 flex items-baseline justify-between border-t border-[var(--sa-border)] pt-1.5">
                <span className="text-[12.5px] font-medium text-[var(--sa-text-primary)]">Total</span>
                <span className="sa-nums text-[14px] font-semibold text-[var(--sa-text-primary)]">
                  {usd(inv.total, { cents: true })}
                </span>
              </li>
              {/* Only where it says something the total does not: a
                  deposit percentage, or money already in. */}
              {Math.abs(inv.due - inv.total) > 0.005 && (
                <li className="flex items-baseline justify-between py-0.5">
                  <span className="text-[12.5px] text-[var(--sa-text-secondary)]">
                    This invoice asks for
                  </span>
                  <span className="sa-nums text-[12.5px] text-[var(--sa-text-secondary)]">
                    {usd(inv.due, { cents: true })}
                  </span>
                </li>
              )}
              {inv.paidSoFar > 0 && (
                <>
                  <li className="flex items-baseline justify-between py-0.5">
                    <span className="text-[12.5px] text-[var(--sa-text-secondary)]">Received</span>
                    <span
                      className="sa-nums text-[12.5px] font-medium"
                      style={{ color: "var(--sa-success)" }}
                    >
                      {usd(inv.paidSoFar, { cents: true })}
                    </span>
                  </li>
                  <li className="flex items-baseline justify-between py-0.5">
                    <span className="text-[12.5px] font-medium text-[var(--sa-text-primary)]">
                      Still owed
                    </span>
                    <span className="sa-nums text-[12.5px] font-semibold text-[var(--sa-text-primary)]">
                      {usd(state.remaining, { cents: true })}
                    </span>
                  </li>
                </>
              )}
            </ul>
          )}

          {/* Each payment, dated. The invoice list is where somebody
              goes to answer "did the deposit come in, and when", and
              an answer that needs the bank statement open beside it is
              not an answer. */}
          {inv.payments.length > 0 && (
            <ul className="mt-3 border-t border-[var(--sa-border)] pt-2">
              {inv.payments.map((p) => (
                <li key={p.id} className="flex items-baseline gap-3 py-1">
                  <span className="min-w-0 flex-1 text-[12.5px] text-[var(--sa-text-primary)]">
                    {new Date(`${p.paid_on}T12:00:00Z`).toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                    <span className="ml-1.5 text-[12px] text-[var(--sa-text-tertiary)]">
                      {[methodLabel(p.method), p.note].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span
                    className="sa-nums shrink-0 text-[12.5px] font-medium"
                    style={{ color: "var(--sa-success)" }}
                  >
                    +{usd(p.amount_usd, { cents: true })}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {inv.status === "sent" && (
              <button type="button" onClick={onPark} className="mac-button h-[30px]">
                Stop chasing
              </button>
            )}
            {inv.status === "parked" && (
              <button
                type="button"
                disabled={busy}
                onClick={onUnpark}
                className="mac-button h-[30px] disabled:opacity-50"
              >
                Start chasing again
              </button>
            )}
            {inv.status === "draft" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onStatus("sent")}
                className="mac-button h-[30px] disabled:opacity-50"
              >
                Mark as sent
              </button>
            )}
            {inv.status === "paid" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onStatus("sent")}
                className="mac-button h-[30px] disabled:opacity-50"
              >
                Not actually paid
              </button>
            )}
            {/* Available on a paid invoice too, because this is also the
                way back out of a payment typed wrong. */}
            {inv.status !== "draft" && (
              <button type="button" onClick={onPayment} className="mac-button h-[30px]">
                {inv.payments.length > 0 ? "Payments received" : "Record a payment"}
              </button>
            )}
            {!inv.client_inactive && (
              <button
                type="button"
                disabled={busy}
                onClick={onArchiveClient}
                className="mac-button h-[30px] disabled:opacity-50"
              >
                Client is inactive
              </button>
            )}
            <span className="flex-1" />
            <Link
              href={`/clients/${inv.client_id}`}
              className="text-[12.5px] text-[var(--sa-text-secondary)] hover:text-[var(--sa-accent)]"
            >
              The client
            </Link>
            <a
              href={`/portal/${inv.client_id}`}
              target="_blank"
              rel="noopener noreferrer"
              className={cn("flex items-center gap-1 text-[12.5px] text-[var(--sa-text-secondary)] hover:text-[var(--sa-accent)]")}
            >
              <ExternalLink size={11} /> As they see it
            </a>
          </div>
        </div>
      )}
    </li>
  );
}
