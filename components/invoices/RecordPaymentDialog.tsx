"use client";

// ─────────────────────────────────────────────────────────────
// Recording money that has come in against an invoice.
//
// An invoice was paid or it was not, and a production run is not paid
// like that: a deposit lands, the goods are made, the balance lands
// weeks later. With nowhere to put the deposit the only options were
// to mark the whole thing paid, which books money that has not
// arrived, or to leave it unpaid, which leaves a real payment out of
// the books. Both make the accounts wrong, and the second one gets a
// client chased for a figure they have already partly wired.
//
// The figures are stated in full before anything is saved — asked
// for, already in, and what this payment leaves owing — because the
// whole point of the screen is to stop somebody typing a number into a
// box and finding out afterwards what it did.
// ─────────────────────────────────────────────────────────────

import { useEffect, useMemo, useState } from "react";
import { X, Trash2 } from "lucide-react";
import { usd } from "@/components/money/Money";
import { cn } from "@/lib/utils";
import {
  PAYMENT_METHODS,
  methodLabel,
  settle,
  sumPayments,
  type InvoicePayment,
} from "@/lib/invoice-payments";
import { recordPayment, removePayment } from "@/app/(app)/invoices/payment-actions";

/** Today where the person is, not in UTC — a payment must not land yesterday. */
function todayLocal(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function shortDate(iso: string): string {
  if (!iso) return "";
  const d = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function RecordPaymentDialog({
  invoiceId,
  title,
  clientName,
  due,
  payments,
  onClose,
  onDone,
}: {
  invoiceId: string;
  title: string;
  clientName: string;
  /** What the invoice asks for, after any deposit percentage. */
  due: number;
  /** What has been received so far, oldest first. */
  payments: InvoicePayment[];
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const alreadyIn = useMemo(() => sumPayments(payments), [payments]);
  const before = useMemo(() => settle(due, alreadyIn), [due, alreadyIn]);

  const [amount, setAmount] = useState(() =>
    before.remaining > 0 ? String(before.remaining) : "",
  );
  const [paidOn, setPaidOn] = useState(todayLocal);
  const [method, setMethod] = useState<string>("transfer");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, busy]);

  const entered = Number(amount);
  const valid = Number.isFinite(entered) && entered > 0;
  // What the books would say the moment this is saved. Shown before
  // saving rather than after, which is the entire point.
  const after = settle(due, alreadyIn + (valid ? entered : 0));

  async function save() {
    if (!valid) {
      setError("Enter an amount above zero.");
      return;
    }
    setBusy(true);
    setError(null);
    const res = await recordPayment({
      invoiceId,
      amountUsd: entered,
      paidOn,
      method,
      note: note.trim() || null,
    });
    setBusy(false);
    if (!res.success) {
      setError(res.error ?? "Could not save the payment.");
      return;
    }
    onDone(
      res.settled
        ? `${usd(entered)} recorded. ${title} is paid in full.`
        : `${usd(entered)} recorded. ${usd(res.remaining ?? after.remaining)} still owed on ${title}.`,
    );
    onClose();
  }

  async function drop(paymentId: string, figure: number) {
    if (
      !confirm(
        `Remove the ${usd(figure)} payment? It comes out of the books as well as off this invoice. Nothing else changes.`,
      )
    )
      return;
    setRemoving(paymentId);
    setError(null);
    const res = await removePayment(paymentId);
    setRemoving(null);
    if (!res.success) {
      setError(res.error ?? "Could not remove that payment.");
      return;
    }
    onDone(`${usd(figure)} payment removed from ${title}.`);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-6"
      onClick={() => !busy && onClose()}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-[480px] flex-col overflow-hidden rounded-t-2xl bg-[var(--sa-window)] shadow-xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-start gap-3 border-b border-[var(--sa-border)] px-5 py-3.5">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-semibold text-[var(--sa-text-primary)]">
              Record a payment
            </p>
            <p className="truncate text-[12px] text-[var(--sa-text-tertiary)]">
              {clientName} · {title}
            </p>
          </div>
          <button
            onClick={() => !busy && onClose()}
            aria-label="Close"
            className="shrink-0 rounded-md p-1 text-[var(--sa-text-tertiary)] hover:bg-[var(--sa-hover)] hover:text-[var(--sa-text-primary)]"
          >
            <X size={15} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {/* Where this invoice stands, before anything is typed. */}
          <div className="rounded-lg border border-[var(--sa-border)] bg-[var(--sa-bg)] px-3.5 py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <span className="text-[12px] text-[var(--sa-text-tertiary)]">Invoice asks for</span>
              <span className="sa-nums text-[13px] font-semibold text-[var(--sa-text-primary)]">
                {usd(due, { cents: true })}
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <span className="text-[12px] text-[var(--sa-text-tertiary)]">Received so far</span>
              <span
                className="sa-nums text-[13px] font-semibold"
                style={{ color: alreadyIn > 0 ? "var(--sa-success)" : "var(--sa-text-tertiary)" }}
              >
                {alreadyIn > 0 ? usd(alreadyIn, { cents: true }) : "—"}
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-[var(--sa-border)] pt-1.5">
              <span className="text-[12px] font-medium text-[var(--sa-text-primary)]">
                Still owed
              </span>
              <span className="sa-nums text-[14px] font-semibold text-[var(--sa-text-primary)]">
                {usd(before.remaining, { cents: true })}
              </span>
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <label
                htmlFor="pay-amount"
                className="text-[11px] font-semibold tracking-wide text-[var(--sa-text-tertiary)] uppercase"
              >
                Amount received, in dollars *
              </label>
              <input
                id="pay-amount"
                type="number"
                step="0.01"
                inputMode="decimal"
                value={amount}
                autoFocus
                onChange={(e) => setAmount(e.target.value)}
                className="rounded-lg border border-[var(--sa-border)] bg-[var(--sa-bg)] px-3 py-2 text-[13px] text-[var(--sa-text-primary)] transition-colors outline-none placeholder:text-[var(--sa-text-tertiary)] focus:border-[var(--sa-accent)]"
              />
              {/* The two figures somebody actually means when they say
                  "they paid some of it". Typing them out by hand is how
                  a 4,500 becomes a 450. */}
              {before.remaining > 0 && (
                <div className="mt-0.5 flex flex-wrap gap-1.5">
                  <Quick
                    label={`Half · ${usd(round2(before.remaining / 2))}`}
                    onClick={() => setAmount(String(round2(before.remaining / 2)))}
                  />
                  <Quick
                    label={`All of it · ${usd(before.remaining)}`}
                    onClick={() => setAmount(String(before.remaining))}
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="pay-date"
                  className="text-[11px] font-semibold tracking-wide text-[var(--sa-text-tertiary)] uppercase"
                >
                  Day it landed *
                </label>
                <input
                  id="pay-date"
                  type="date"
                  value={paidOn}
                  onChange={(e) => setPaidOn(e.target.value)}
                  className="rounded-lg border border-[var(--sa-border)] bg-[var(--sa-bg)] px-3 py-2 text-[13px] text-[var(--sa-text-primary)] transition-colors outline-none focus:border-[var(--sa-accent)]"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="pay-method"
                  className="text-[11px] font-semibold tracking-wide text-[var(--sa-text-tertiary)] uppercase"
                >
                  How it came in
                </label>
                <select
                  id="pay-method"
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
                  className="rounded-lg border border-[var(--sa-border)] bg-[var(--sa-bg)] px-3 py-2 text-[13px] text-[var(--sa-text-primary)] transition-colors outline-none focus:border-[var(--sa-accent)]"
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label
                htmlFor="pay-note"
                className="text-[11px] font-semibold tracking-wide text-[var(--sa-text-tertiary)] uppercase"
              >
                Note
              </label>
              <input
                id="pay-note"
                type="text"
                value={note}
                placeholder="Deposit for the production run"
                onChange={(e) => setNote(e.target.value)}
                className="rounded-lg border border-[var(--sa-border)] bg-[var(--sa-bg)] px-3 py-2 text-[13px] text-[var(--sa-text-primary)] transition-colors outline-none placeholder:text-[var(--sa-text-tertiary)] focus:border-[var(--sa-accent)]"
              />
            </div>
          </div>

          {/* What saving will do, in a sentence, before it is saved. */}
          {valid && (
            <p className="mt-3 rounded-lg border border-[var(--sa-border)] bg-[var(--sa-bg)] px-3.5 py-2.5 text-[12.5px] leading-snug text-[var(--sa-text-secondary)]">
              {after.settled ? (
                <>
                  This settles the invoice.{" "}
                  <strong className="font-semibold text-[var(--sa-text-primary)]">
                    {usd(entered)}
                  </strong>{" "}
                  goes into the books against this collection and the invoice is marked paid.
                  {after.overpaid > 0 && (
                    <>
                      {" "}
                      That is {usd(after.overpaid)} more than it asked for — recorded as it stands,
                      since that is what the bank will show.
                    </>
                  )}
                </>
              ) : (
                <>
                  <strong className="font-semibold text-[var(--sa-text-primary)]">
                    {usd(entered)}
                  </strong>{" "}
                  goes into the books. The invoice stays outstanding with{" "}
                  <strong className="font-semibold text-[var(--sa-text-primary)]">
                    {usd(after.remaining)}
                  </strong>{" "}
                  still owed, and a chase will ask for that figure rather than the whole thing.
                </>
              )}
            </p>
          )}

          {/* What is already against it, and the way back out of a typo. */}
          {payments.length > 0 && (
            <div className="mt-4">
              <p className="text-[11px] font-semibold tracking-wide text-[var(--sa-text-tertiary)] uppercase">
                Already received
              </p>
              <ul className="mt-1.5 flex flex-col">
                {payments.map((p) => (
                  <li
                    key={p.id}
                    className="flex items-center gap-2 border-t border-[var(--sa-border)] py-1.5 first:border-t-0"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] text-[var(--sa-text-primary)]">
                        {shortDate(p.paid_on)} · {methodLabel(p.method)}
                      </span>
                      {(p.note || p.recorded_by) && (
                        <span className="block truncate text-[11.5px] text-[var(--sa-text-tertiary)]">
                          {[p.note, p.recorded_by ? `recorded by ${p.recorded_by}` : null]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      )}
                    </span>
                    <span className="sa-nums shrink-0 text-[12.5px] font-semibold text-[var(--sa-text-primary)]">
                      {usd(p.amount_usd, { cents: true })}
                    </span>
                    <button
                      type="button"
                      disabled={removing === p.id || busy}
                      onClick={() => drop(p.id, p.amount_usd)}
                      aria-label={`Remove the ${usd(p.amount_usd)} payment`}
                      className="shrink-0 rounded-md p-1 text-[var(--sa-text-tertiary)] hover:bg-[var(--sa-hover)] hover:text-[var(--sa-danger)] disabled:opacity-40"
                    >
                      <Trash2 size={13} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {error && (
            <p className="mt-3 text-[12.5px]" style={{ color: "var(--sa-danger)" }}>
              {error}
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2 border-t border-[var(--sa-border)] px-5 py-3">
          {/* Hidden on a phone: three lines of explanation squeezing the
              two buttons it explains is the wrong trade on a small
              screen. */}
          <p className="hidden min-w-0 flex-1 text-[11.5px] leading-snug text-[var(--sa-text-tertiary)] sm:block">
            Every payment is its own line in the cost tracker, dated the day it landed.
          </p>
          <span className="flex-1 sm:hidden" />
          <button
            type="button"
            onClick={() => !busy && onClose()}
            className="mac-button h-[30px] shrink-0"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy || !valid}
            onClick={save}
            className={cn("mac-button mac-button-primary h-[30px] shrink-0 disabled:opacity-50")}
          >
            {busy ? "Saving…" : "Record it"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Quick({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-full border border-[var(--sa-border)] px-2.5 py-[3px] text-[11.5px] text-[var(--sa-text-secondary)] transition-colors hover:bg-[var(--sa-hover)] hover:text-[var(--sa-text-primary)]"
    >
      {label}
    </button>
  );
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
