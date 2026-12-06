"use client";

import { useEffect, useState } from "react";
import { Receipt, Pencil, Check, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  BILLING_FIELDS, TAX_LABELS, EMPTY_BILLING, hasBilling, billingLines,
  type ClientBilling as Billing,
} from "@/lib/client-billing";
import { getClientBilling, saveClientBilling } from "@/app/(app)/clients/billing-actions";

/**
 * Bill-to details for a client.
 *
 * Optional throughout. Most clients never need it; the ones who do are
 * the ones whose bookkeeper sends the invoice back without a tax number
 * on it, and then you fill this in once and every invoice carries it.
 */
export function ClientBilling({ clientId, clientName }: { clientId: string; clientName: string }) {
  const [billing, setBilling] = useState<Billing>(EMPTY_BILLING);
  const [draft, setDraft] = useState<Billing>(EMPTY_BILLING);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [setupNeeded, setSetupNeeded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    getClientBilling(clientId).then((res) => {
      if (!alive) return;
      setBilling(res.billing);
      setDraft(res.billing);
      setSetupNeeded(res.setupNeeded);
      setLoading(false);
    });
    return () => { alive = false; };
  }, [clientId]);

  async function save() {
    setSaving(true);
    setError(null);
    const res = await saveClientBilling(clientId, draft);
    setSaving(false);
    if (!res.success) { setError(res.error); return; }
    setBilling(draft);
    setEditing(false);
  }

  const lines = billingLines(billing, clientName);

  return (
    <section className="rounded-xl border border-[var(--sa-border)] bg-[var(--sa-window)]">
      <div className="flex items-center gap-2 border-b border-[var(--sa-border)] px-4 py-3">
        <Receipt size={14} className="shrink-0 text-[var(--sa-text-tertiary)]" />
        <h3 className="min-w-0 flex-1 text-[13px] font-semibold text-[var(--sa-text-primary)]">
          Invoice details
        </h3>
        {!editing && !loading && !setupNeeded && (
          <button
            onClick={() => { setDraft(billing); setEditing(true); }}
            title="Edit the bill-to details"
            className="flex shrink-0 items-center gap-1 text-[11.5px] text-[var(--sa-text-tertiary)] transition-colors hover:text-[var(--sa-accent)]"
          >
            <Pencil size={11} /> {hasBilling(billing) ? "Edit" : "Add"}
          </button>
        )}
      </div>

      <div className="px-4 py-3.5">
        {loading ? (
          <p className="text-[12.5px] text-[var(--sa-text-tertiary)]">Loading…</p>
        ) : setupNeeded ? (
          <p className="text-[12.5px] leading-relaxed text-[var(--sa-text-tertiary)]">
            Invoice details need a one-time database step — run{" "}
            <code className="rounded bg-[var(--sa-hover)] px-1 py-0.5 text-[11.5px]">migrations/055_client_billing.sql</code>{" "}
            in Supabase and this panel starts working.
          </p>
        ) : editing ? (
          <div className="flex flex-col gap-3">
            {BILLING_FIELDS.map((f) => (
              <label key={f.key} className="flex min-w-0 flex-col gap-1">
                <span className="text-[10px] uppercase tracking-wide text-[var(--sa-text-tertiary)]">{f.label}</span>
                {f.key === "taxId" ? (
                  <div className="flex gap-1.5">
                    <input
                      list="tax-label-options"
                      value={draft.taxLabel}
                      onChange={(e) => setDraft({ ...draft, taxLabel: e.target.value })}
                      placeholder="EIN"
                      className="w-28 shrink-0 rounded border border-[var(--sa-border)] bg-[var(--sa-bg)] px-2 py-1.5 text-[12.5px] text-[var(--sa-text-primary)] outline-none focus:border-[var(--sa-accent)]"
                    />
                    <datalist id="tax-label-options">
                      {TAX_LABELS.map((t) => <option key={t} value={t} />)}
                    </datalist>
                    <input
                      value={draft.taxId}
                      onChange={(e) => setDraft({ ...draft, taxId: e.target.value })}
                      placeholder={f.placeholder}
                      className="min-w-0 flex-1 rounded border border-[var(--sa-border)] bg-[var(--sa-bg)] px-2 py-1.5 text-[12.5px] text-[var(--sa-text-primary)] outline-none focus:border-[var(--sa-accent)]"
                    />
                  </div>
                ) : f.multiline ? (
                  <textarea
                    rows={3}
                    value={draft[f.key]}
                    onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
                    placeholder={f.placeholder}
                    className="resize-y rounded border border-[var(--sa-border)] bg-[var(--sa-bg)] px-2 py-1.5 text-[12.5px] leading-relaxed text-[var(--sa-text-primary)] outline-none focus:border-[var(--sa-accent)]"
                  />
                ) : (
                  <input
                    value={draft[f.key]}
                    onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
                    placeholder={f.placeholder}
                    className="rounded border border-[var(--sa-border)] bg-[var(--sa-bg)] px-2 py-1.5 text-[12.5px] text-[var(--sa-text-primary)] outline-none focus:border-[var(--sa-accent)]"
                  />
                )}
              </label>
            ))}

            {error && <p className="text-[11.5px] text-[var(--sa-warning)]">{error}</p>}

            <div className="flex items-center gap-2">
              <button
                onClick={save}
                disabled={saving}
                className="flex items-center gap-1 rounded-lg bg-[var(--sa-accent)] px-3 py-1.5 text-[12px] font-medium text-white hover:opacity-90 disabled:opacity-50"
              >
                <Check size={12} /> {saving ? "Saving…" : "Save"}
              </button>
              <button
                onClick={() => { setEditing(false); setDraft(billing); setError(null); }}
                className="flex items-center gap-1 rounded-lg border border-[var(--sa-border)] px-3 py-1.5 text-[12px] text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)]"
              >
                <X size={12} /> Cancel
              </button>
            </div>
          </div>
        ) : lines.length > 0 ? (
          <>
            <div className={cn("text-[12.5px] leading-relaxed text-[var(--sa-text-primary)]")}>
              {lines.map((l, i) => <div key={i}>{l}</div>)}
            </div>
            <p className="mt-2 text-[11px] text-[var(--sa-text-tertiary)]">
              Printed as the Bill to block on every invoice for this client.
            </p>
          </>
        ) : (
          <p className="text-[12.5px] leading-relaxed text-[var(--sa-text-tertiary)]">
            Nothing set. Invoices show <span className="text-[var(--sa-text-secondary)]">{clientName}</span> and the
            date. Add a registered company, tax number and address here when a client needs them for their accounts —
            it is never required to raise a quote.
          </p>
        )}
      </div>
    </section>
  );
}
