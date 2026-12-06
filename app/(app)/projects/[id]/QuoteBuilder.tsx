"use client";

import { useState, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, X, Send, CheckCircle2, FileText, Factory as FactoryIcon, Wallet, Download, Camera, Ruler, Pencil } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Client, Product, Project, SavedInvoice, InvoiceLineItem, AgencySettings } from "@/lib/data";
import { createProjectQuote, sendQuote, deleteQuote, markInvoicePaid, createBalanceInvoice, updateQuote } from "./actions";
import { downloadInvoicePDF } from "@/lib/invoice-pdf";
import { withLineImages, imageLookup } from "@/lib/invoice-images";
import { InvoiceExportDialog, InvoiceExportButton } from "@/components/invoices/InvoiceExportDialog";
import {
  TECHPACK_TIERS, DEFAULT_TECHPACK_TIER, TECHPACK_INVOICE_TITLE,
  techpackPrice, techpackLineName, isTechpackInvoice, isTechpackLine,
  type TechpackTier,
} from "@/lib/techpack-pricing";

const SERVICE_PRESETS: string[] = [
  "Design",
  "Techpacking",
  "Sourcing fee",
  "Production management",
  "Quality control",
];

// Photography is sold by the angle, not by the job: a ghost mannequin
// shot of one garment from four sides is four shots. Ghost mannequin and
// 3D are the same thing and are deliberately named as one line, because
// two names for one service is how two different prices creep in.
const PHOTO_PRESETS: Array<{ name: string; rate: number; unit: string }> = [
  { name: "Product shots — ghost mannequin / 3D", rate: 45, unit: "angle" },
  { name: "Product shots — flat lay",             rate: 25, unit: "angle" },
];

interface ServiceLine {
  id: string;
  name: string;
  amount: number;
  /** Set on the priced presets: amount is then qty × unitPrice. */
  qty?: number;
  unitPrice?: number;
  unit?: string;
}

interface Props {
  project: Project;
  client: Client;
  products: Product[];
  savedInvoices: SavedInvoice[];
  agencySettings: AgencySettings;
}

const STATUS_CFG: Record<string, { label: string; bg: string; fg: string }> = {
  draft: { label: "Draft", bg: "var(--sa-hover)", fg: "var(--sa-text-secondary)" },
  sent:  { label: "Sent",  bg: "#FAEEDA",          fg: "#633806" },
  paid:  { label: "Paid",  bg: "#EAF3DE",          fg: "#27500A" },
};

// Tech packs are their own kind of quote: priced per garment at one of
// three fixed tiers, always billed in full. See lib/techpack-pricing.ts.
type InvoiceKind = "sampling" | "production" | "techpack";

// Pick best available per-unit production price for a product.
function defaultProductionUnitPrice(p: Product): number {
  return p.client_unit_price_usd ?? p.quoted_cost_usd ?? p.target_cost_usd ?? 0;
}

function defaultProductionQty(p: Product): number {
  return p.order_qty ?? p.moq ?? 0;
}

export function QuoteBuilder({ project, client, products: allProducts, savedInvoices, agencySettings }: Props) {
  // Exclude products marked as not going to production from invoice building.
  const products = allProducts.filter((p) => !p.production_excluded_at);
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [showBuilder, setShowBuilder] = useState(false);
  const [saving, setSaving] = useState(false);
  const [kind, setKind] = useState<InvoiceKind>("sampling");

  const [selected, setSelected] = useState<Set<string>>(new Set());
  // Sampling: amounts[id] = sample fee. Production: per-product qty/unit-price drive amount.
  const [amounts, setAmounts] = useState<Record<string, number>>({});
  const [qtys, setQtys] = useState<Record<string, number>>({});
  const [unitPrices, setUnitPrices] = useState<Record<string, number>>({});
  // Tech pack only: which tier each product was put in.
  const [tiers, setTiers] = useState<Record<string, TechpackTier>>({});
  // A sampling quote can carry tech pack fees too: a client being sent
  // samples is usually being charged for the packs they were cut from,
  // and splitting that across two invoices is two things to chase.
  // These are the products on this quote that also get a tech pack.
  const [packs, setPacks] = useState<Set<string>>(new Set());
  const [packAmounts, setPackAmounts] = useState<Record<string, number>>({});
  const [depositPct, setDepositPct] = useState<number>(100);
  const [serviceLines, setServiceLines] = useState<ServiceLine[]>([]);
  // Which saved invoice is being exported in another currency, if any.
  const [exportingId, setExportingId] = useState<string | null>(null);
  // Editing a draft in place. editLines is a copy, so cancelling leaves
  // the saved quote exactly as it was.
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLines, setEditLines] = useState<InvoiceLineItem[]>([]);
  const [editDeposit, setEditDeposit] = useState(100);
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  // Why a save did nothing. A quote of styles all priced at zero
  // would otherwise look like a button that does not work.
  const [builderError, setBuilderError] = useState<string | null>(null);
  const svcIdRef = useRef(0);

  const nextRound = savedInvoices.length > 0 ? Math.max(...savedInvoices.map((i) => i.round)) + 1 : 1;

  const productsTotal = Array.from(selected).reduce((s, id) => {
    if (kind === "production") {
      const qty = qtys[id] ?? 0;
      const price = unitPrices[id] ?? 0;
      return s + qty * price;
    }
    // Sampling: a fee per unit, times however many units are being made.
    // Two of a sample costs twice one of it.
    return s + (amounts[id] ?? 0) * (qtys[id] ?? 1);
  }, 0);
  // Tech pack fees added to a sampling quote, which are per garment and
  // have nothing to do with how many samples are being made.
  const packsTotal = kind === "sampling"
    ? Array.from(packs).reduce((s, id) => s + packFeeFor(id), 0)
    : 0;
  const servicesTotal = serviceLines.reduce((s, l) => s + (l.amount || 0), 0);
  const projectTotal = productsTotal + packsTotal + servicesTotal;
  const amountDueNow = projectTotal * (depositPct / 100);
  const balanceRemaining = projectTotal - amountDueNow;

  /** The tech pack fee on a sampling quote, tier price unless edited. */
  function packFeeFor(id: string): number {
    return packAmounts[id] ?? techpackPrice(tiers[id] ?? DEFAULT_TECHPACK_TIER);
  }

  /**
   * Add or remove a tech pack on a style already on the quote. Adding one
   * starts it at the cheapest tier, the same as the tech pack builder.
   */
  function togglePack(id: string) {
    setPacks((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else {
        next.add(id);
        setTiers((t) => (t[id] ? t : { ...t, [id]: DEFAULT_TECHPACK_TIER }));
      }
      return next;
    });
  }

  function setPackTier(id: string, tier: TechpackTier) {
    setTiers((prev) => ({ ...prev, [id]: tier }));
    setPackAmounts((prev) => ({ ...prev, [id]: techpackPrice(tier) }));
  }

  function initSamplingState() {
    const withFees = products.filter((p) => (p.sample_fee_usd ?? 0) > 0);
    setSelected(new Set(withFees.map((p) => p.id)));
    setAmounts(Object.fromEntries(products.map((p) => [p.id, p.sample_fee_usd ?? 0])));
    // One of each unless told otherwise, so the sum is unchanged for
    // anybody who never touches the quantity.
    setQtys(Object.fromEntries(products.map((p) => [p.id, 1])));
    setUnitPrices({});
    // Nothing is charged for a tech pack unless it is asked for. Adding
    // them automatically would put a fee on an invoice nobody chose.
    setPacks(new Set());
    setPackAmounts({});
  }

  /**
   * Products already flagged as needing a tech pack are the ones being
   * quoted for. If nobody has flagged any, start with the whole collection
   * ticked at the cheapest tier and let it be narrowed down — the same way
   * sampling and production open.
   */
  function initTechpackState() {
    const flagged = products.filter((p) => p.needs_techpack);
    const start = flagged.length > 0 ? flagged : products;
    setSelected(new Set(start.map((p) => p.id)));
    setTiers(Object.fromEntries(products.map((p) => [p.id, DEFAULT_TECHPACK_TIER])));
    setAmounts(Object.fromEntries(products.map((p) => [p.id, techpackPrice(DEFAULT_TECHPACK_TIER)])));
    // One tech pack per garment unless told otherwise.
    setQtys(Object.fromEntries(products.map((p) => [p.id, 1])));
    setUnitPrices({});
  }

  function initProductionState() {
    const withPrice = products.filter((p) => defaultProductionUnitPrice(p) > 0 && defaultProductionQty(p) > 0);
    setSelected(new Set(withPrice.map((p) => p.id)));
    setAmounts({});
    setQtys(Object.fromEntries(products.map((p) => [p.id, defaultProductionQty(p)])));
    setUnitPrices(Object.fromEntries(products.map((p) => [p.id, defaultProductionUnitPrice(p)])));
  }

  function initStateFor(k: InvoiceKind) {
    if (k !== "sampling") { setPacks(new Set()); setPackAmounts({}); }
    if (k === "production") initProductionState();
    else if (k === "techpack") initTechpackState();
    else initSamplingState();
  }

  function openBuilder(forKind: InvoiceKind = "sampling") {
    setKind(forKind);
    setDepositPct(forKind === "production" ? 50 : 100);
    initStateFor(forKind);
    setServiceLines([]);
    setShowBuilder(true);
  }

  function switchKind(next: InvoiceKind) {
    if (next === kind) return;
    setKind(next);
    setDepositPct(next === "production" ? 50 : 100);
    initStateFor(next);
  }

  /**
   * Picking a tier ticks the product and fills in that tier's price. The
   * price stays editable afterwards, so a one-off discount does not need a
   * fourth tier inventing for it.
   */
  function setTier(id: string, tier: TechpackTier) {
    setTiers((prev) => ({ ...prev, [id]: tier }));
    setAmounts((prev) => ({ ...prev, [id]: techpackPrice(tier) }));
    setSelected((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
  }

  function toggleProduct(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
        // A tech pack belongs to a style on the quote. Leaving it behind
        // would bill for a pack on a garment that is no longer listed.
        setPacks((p) => {
          if (!p.has(id)) return p;
          const q = new Set(p);
          q.delete(id);
          return q;
        });
      } else next.add(id);
      return next;
    });
  }

  function addService(name: string) {
    svcIdRef.current += 1;
    setServiceLines((prev) => [...prev, { id: `svc-${svcIdRef.current}`, name, amount: 0 }]);
  }

  /** A photography line starts at one angle, priced at our rate. */
  function addPhotoService(preset: { name: string; rate: number; unit: string }) {
    svcIdRef.current += 1;
    setServiceLines((prev) => [
      ...prev,
      {
        id: `svc-${svcIdRef.current}`,
        name: preset.name,
        qty: 1,
        unitPrice: preset.rate,
        unit: preset.unit,
        amount: preset.rate,
      },
    ]);
  }

  /** Keeps amount and qty × unitPrice from ever disagreeing. */
  function updatePricedService(id: string, patch: { qty?: number; unitPrice?: number }) {
    setServiceLines((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        const qty = patch.qty ?? s.qty ?? 1;
        const unitPrice = patch.unitPrice ?? s.unitPrice ?? 0;
        return { ...s, qty, unitPrice, amount: qty * unitPrice };
      }),
    );
  }

  function updateService(id: string, patch: Partial<ServiceLine>) {
    setServiceLines((prev) => prev.map((s) => s.id === id ? { ...s, ...patch } : s));
  }

  function removeService(id: string) {
    setServiceLines((prev) => prev.filter((s) => s.id !== id));
  }

  /**
   * An invoice with the gaps filled from the styles as they stand.
   * Covers lines saved before a style had a photograph.
   */
  function withImages(inv: SavedInvoice): SavedInvoice {
    return { ...inv, line_items: withLineImages(inv.line_items, imageLookup(allProducts)) };
  }

  /** The shot that goes beside the line. First image, or nothing. */
  function firstImageOf(p: Product): string | null {
    return Array.isArray(p.images) && p.images.length > 0 ? p.images[0] : null;
  }

  async function handleSave() {
    const productItems: InvoiceLineItem[] = Array.from(selected).map((id) => {
      const p = products.find((p) => p.id === id)!;
      if (kind === "production") {
        const qty = qtys[id] ?? 0;
        const unit = unitPrices[id] ?? 0;
        const firstImage = firstImageOf(p);
        return {
          name: p.name,
          category: p.category,
          project_name: project.name,
          amount_usd: qty * unit,
          expected_date: null,
          kind: "product" as const,
          qty,
          unit_price_usd: unit,
          image_url: firstImage,
        };
      }
      if (kind === "techpack") {
        const tier = tiers[id] ?? DEFAULT_TECHPACK_TIER;
        const packs = Math.max(1, qtys[id] ?? 1);
        const fee = amounts[id] ?? techpackPrice(tier);
        return {
          name: techpackLineName(p.name, tier),
          category: p.category,
          project_name: project.name,
          amount_usd: packs * fee,
          expected_date: null,
          kind: "service" as const,
          // Only when there is more than one, so a single pack reads as a
          // fee rather than as "1 × $220".
          qty: packs > 1 ? packs : null,
          unit_price_usd: packs > 1 ? fee : null,
          image_url: firstImageOf(p),
        };
      }
      const sampleQty = Math.max(1, qtys[id] ?? 1);
      const sampleFee = amounts[id] ?? p.sample_fee_usd ?? 0;
      return {
        name: p.name,
        category: p.category,
        project_name: project.name,
        amount_usd: sampleQty * sampleFee,
        expected_date: p.expected_sample_date ?? null,
        kind: "product" as const,
        // Only when there is more than one, so a single sample reads as a
        // fee rather than as "1 × $150".
        qty: sampleQty > 1 ? sampleQty : null,
        unit_price_usd: sampleQty > 1 ? sampleFee : null,
        image_url: firstImageOf(p),
      };
    })
      // A style can be on the quote for its tech pack alone: set the
      // sample fee to zero and it bills the pack and nothing else,
      // rather than printing a £0.00 sample line on the invoice.
      .filter((li) => kind !== "sampling" || li.amount_usd > 0);

    // Tech pack lines on a sampling quote, written exactly as the tech
    // pack builder writes them so both read the same on an invoice.
    const packItems: InvoiceLineItem[] = kind === "sampling"
      ? Array.from(packs)
        .filter((id) => selected.has(id))
        .map((id) => {
          const p = products.find((p) => p.id === id)!;
          const tier = tiers[id] ?? DEFAULT_TECHPACK_TIER;
          return {
            name: techpackLineName(p.name, tier),
            category: p.category,
            project_name: project.name,
            amount_usd: packFeeFor(id),
            expected_date: null,
            kind: "service" as const,
            qty: null,
            unit_price_usd: null,
            image_url: firstImageOf(p),
          };
        })
      : [];
    const serviceItems: InvoiceLineItem[] = serviceLines
      .filter((l) => l.name.trim() && l.amount > 0)
      .map((l) => ({
        name: l.name.trim(),
        category: "Service",
        project_name: project.name,
        amount_usd: l.amount,
        expected_date: null,
        kind: "service" as const,
        // Photography shows its working on the invoice: "6 × $45.00".
        qty: l.unitPrice != null && (l.qty ?? 0) > 1 ? l.qty : null,
        unit_price_usd: l.unitPrice != null && (l.qty ?? 0) > 1 ? l.unitPrice : null,
      }));
    if (productItems.length === 0 && packItems.length === 0 && serviceItems.length === 0) {
      setBuilderError(
        kind === "sampling"
          ? "Nothing to invoice yet — every style is priced at zero and none has a tech pack."
          : "Nothing to invoice yet — give at least one line an amount.",
      );
      return;
    }
    setBuilderError(null);

    // What this invoice actually turned out to be, rather than which tab
    // it was built on. A sampling quote carrying only tech packs is a
    // tech pack quote, and one carrying both says so on its face.
    const hasSamples = productItems.length > 0;
    const hasPacks = packItems.length > 0;
    const resolvedKind: InvoiceKind =
      kind === "sampling" && hasPacks && !hasSamples ? "techpack" : kind;
    const resolvedTitle =
      kind === "production" ? `Production invoice`
      : resolvedKind === "techpack" ? TECHPACK_INVOICE_TITLE
      : hasPacks ? `Sampling & tech packs`
      : null;

    setSaving(true);
    await createProjectQuote({
      client_id: client.id,
      project_id: project.id,
      round: nextRound,
      line_items: [...productItems, ...packItems, ...serviceItems],
      invoice_kind: resolvedKind,
      deposit_percent: depositPct,
      title: resolvedTitle,
    });
    setSaving(false);
    setShowBuilder(false);
    startTransition(() => router.refresh());
  }

  async function handleSend(id: string) {
    await sendQuote(id, client.id, project.id);
    startTransition(() => router.refresh());
  }

  async function handleDelete(id: string, round: number) {
    if (!window.confirm(`Delete Round ${round} quote? This cannot be undone.`)) return;
    await deleteQuote(id, client.id, project.id);
    startTransition(() => router.refresh());
  }

  async function handleMarkPaid(id: string, dueAmount: number) {
    if (!window.confirm(`Mark this invoice as paid ($${dueAmount.toFixed(2)})? Use this for payments received outside Stripe (bank transfer, cash, etc.).`)) return;
    const res = await markInvoicePaid(id, client.id, project.id);
    if (!res.success) { alert(res.error ?? "Failed to mark paid"); return; }
    startTransition(() => router.refresh());
  }

  function startEdit(inv: SavedInvoice) {
    setEditingId(inv.id);
    setEditLines(inv.line_items.map((li) => ({ ...li })));
    setEditDeposit(Number(inv.deposit_percent ?? 100));
    setEditError(null);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditLines([]);
    setEditError(null);
  }

  function updateEditLine(index: number, patch: Partial<InvoiceLineItem>) {
    setEditLines((prev) =>
      prev.map((li, i) => {
        if (i !== index) return li;
        const next = { ...li, ...patch };
        // A line that shows its working — "6 × $45.00" — must never print
        // a total that disagrees with the two numbers above it.
        const changedWorking = "qty" in patch || "unit_price_usd" in patch;
        if (changedWorking && next.qty != null && next.unit_price_usd != null) {
          next.amount_usd = Math.round(next.qty * next.unit_price_usd * 100) / 100;
        }
        return next;
      }),
    );
  }

  function removeEditLine(index: number) {
    setEditLines((prev) => prev.filter((_, i) => i !== index));
  }

  function addEditLine() {
    setEditLines((prev) => [
      ...prev,
      {
        name: "",
        category: "Service",
        project_name: project.name,
        amount_usd: 0,
        expected_date: null,
        kind: "service",
      },
    ]);
  }

  async function handleSaveEdit(inv: SavedInvoice) {
    setSavingEdit(true);
    setEditError(null);
    const res = await updateQuote({
      invoice_id: inv.id,
      client_id: client.id,
      project_id: project.id,
      line_items: editLines,
      deposit_percent: inv.invoice_kind === "production" ? editDeposit : undefined,
    });
    setSavingEdit(false);
    if (!res.success) { setEditError(res.error); return; }
    setEditingId(null);
    setEditLines([]);
    startTransition(() => router.refresh());
  }

  async function handleGenerateBalance(parentId: string) {
    const res = await createBalanceInvoice(parentId, project.id);
    if (!res.success) { alert(res.error); return; }
    startTransition(() => router.refresh());
  }

  return (
    <div className="flex flex-col h-full overflow-y-auto bg-[var(--sa-bg)]">
      <div className="px-6 py-5 max-w-3xl mx-auto w-full space-y-5">
        {/* Header + New quote buttons */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-[15px] font-semibold text-[var(--sa-text-primary)]">Quotes & invoices</h2>
            <p className="text-[12px] text-[var(--sa-text-tertiary)] mt-0.5">
              Sampling quotes and production invoices for {client.name}
            </p>
          </div>
          {!showBuilder && (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                onClick={() => openBuilder("sampling")}
                className="flex items-center gap-1.5 rounded-lg border border-[var(--sa-border)] bg-[var(--sa-window)] px-3 py-1.5 text-[12px] font-medium text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)] transition-colors"
              >
                <Plus size={12} /> Sampling quote
              </button>
              <button
                onClick={() => openBuilder("techpack")}
                className="flex items-center gap-1.5 rounded-lg border border-[var(--sa-border)] bg-[var(--sa-window)] px-3 py-1.5 text-[12px] font-medium text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)] transition-colors"
              >
                <Ruler size={12} /> Tech packs
              </button>
              <button
                onClick={() => openBuilder("production")}
                className="flex items-center gap-1.5 rounded-lg bg-[var(--sa-accent)] px-3 py-1.5 text-[12px] font-medium text-white hover:opacity-90 transition-opacity"
              >
                <FactoryIcon size={12} /> Production invoice
              </button>
            </div>
          )}
        </div>

        {/* Builder panel */}
        {showBuilder && (
          <div className="rounded-xl overflow-hidden border border-[var(--sa-border)] bg-[var(--sa-window)]">
            <div className="flex flex-wrap items-start justify-between gap-2 px-5 py-3 border-b border-[var(--sa-border)] bg-[var(--sa-bg)]">
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[var(--sa-text-primary)]">
                  Round {nextRound} — New {kind === "production" ? "production invoice" : kind === "techpack" ? "tech pack quote" : "sampling quote"}
                </p>
                <p className="text-[11px] mt-0.5 text-[var(--sa-text-tertiary)]">
                  {kind === "production"
                    ? "Set quantity and unit price per product, then choose how much to invoice now"
                    : kind === "techpack"
                      ? "Tick a product, then pick Simple, Technical or Advanced"
                      : "Select products, add a tech pack to any of them, and add any services"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex items-center rounded-lg border border-[var(--sa-border)] overflow-hidden">
                  <button
                    onClick={() => switchKind("sampling")}
                    className={cn(
                      "whitespace-nowrap px-2.5 py-1 text-[11px] font-medium transition-colors",
                      kind === "sampling" ? "bg-[var(--sa-accent)] text-white" : "text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)]",
                    )}
                  >
                    Sampling
                  </button>
                  <button
                    onClick={() => switchKind("techpack")}
                    className={cn(
                      "whitespace-nowrap px-2.5 py-1 text-[11px] font-medium transition-colors border-l border-[var(--sa-border)]",
                      kind === "techpack" ? "bg-[var(--sa-accent)] text-white" : "text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)]",
                    )}
                  >
                    Tech packs
                  </button>
                  <button
                    onClick={() => switchKind("production")}
                    className={cn(
                      "whitespace-nowrap px-2.5 py-1 text-[11px] font-medium transition-colors border-l border-[var(--sa-border)]",
                      kind === "production" ? "bg-[var(--sa-accent)] text-white" : "text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)]",
                    )}
                  >
                    Production
                  </button>
                </div>
                <button onClick={() => setShowBuilder(false)} className="p-1 rounded text-[var(--sa-text-tertiary)] hover:bg-[var(--sa-hover)]">
                  <X size={14} />
                </button>
              </div>
            </div>

            {/* Products section */}
            <div className="px-5 py-4 border-b border-[var(--sa-border)]">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--sa-text-tertiary)] mb-3">
                Products in this collection
              </p>
              {products.length === 0 ? (
                <p className="text-[12px] text-[var(--sa-text-tertiary)]">No products in this collection yet.</p>
              ) : (
                <div className="rounded-lg border border-[var(--sa-border)] overflow-hidden">
                  {products.map((p, i) => (
                    <div
                      key={p.id}
                      className={cn("flex flex-wrap items-center gap-3 px-3 py-2.5 cursor-pointer",
                        selected.has(p.id) && "bg-[var(--sa-accent)]/5",
                        i < products.length - 1 && "border-b border-[var(--sa-border)]"
                      )}
                      onClick={() => toggleProduct(p.id)}
                    >
                      <input
                        type="checkbox"
                        checked={selected.has(p.id)}
                        onChange={() => toggleProduct(p.id)}
                        onClick={(e) => e.stopPropagation()}
                        style={{ accentColor: "var(--sa-accent)", width: 14, height: 14, flexShrink: 0 }}
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-[12px] font-medium text-[var(--sa-text-primary)] truncate">{p.name}</p>
                        <p className="text-[10px] text-[var(--sa-text-tertiary)]">
                          {p.category || "—"}{(p.sample_round ?? 1) > 1 ? ` · R${p.sample_round}` : ""}
                        </p>
                      </div>
                      {selected.has(p.id) && kind === "sampling" && (() => {
                        const sampleQty = qtys[p.id] ?? 1;
                        const fee = amounts[p.id] ?? 0;
                        return (
                          <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="number"
                              min="1"
                              step="1"
                              value={sampleQty}
                              onChange={(e) => setQtys((prev) => ({ ...prev, [p.id]: Math.max(1, parseInt(e.target.value) || 1) }))}
                              className="rounded border border-[var(--sa-border)] bg-[var(--sa-bg)] px-2 py-1 text-[12px] font-mono outline-none w-14 text-right text-[var(--sa-text-primary)]"
                              title="How many of this sample"
                            />
                            <span className="text-[11px] text-[var(--sa-text-tertiary)]">×</span>
                            <span className="text-[11px] text-[var(--sa-text-tertiary)]">$</span>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={fee}
                              onChange={(e) => setAmounts((prev) => ({ ...prev, [p.id]: parseFloat(e.target.value) || 0 }))}
                              title="Sample fee — set it to zero to charge only for the tech pack"
                              className="rounded border border-[var(--sa-border)] bg-[var(--sa-bg)] px-2 py-1 text-[12px] font-mono outline-none w-20 text-right text-[var(--sa-text-primary)]"
                            />
                            {sampleQty > 1 && (
                              <span className="font-mono text-[12px] font-semibold text-[var(--sa-text-primary)] w-20 text-right whitespace-nowrap">
                                ${(sampleQty * fee).toFixed(2)}
                              </span>
                            )}
                          </div>
                        );
                      })()}
                      {selected.has(p.id) && kind === "sampling" && (() => {
                        const on = packs.has(p.id);
                        const tier = tiers[p.id] ?? DEFAULT_TECHPACK_TIER;
                        return (
                          <div
                            className="flex w-full flex-wrap items-center justify-end gap-1.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {!on ? (
                              <button
                                onClick={() => togglePack(p.id)}
                                title="Charge for a tech pack on this style too"
                                className="flex items-center gap-1 rounded-full border border-dashed border-[var(--sa-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--sa-text-tertiary)] transition-colors hover:border-[var(--sa-accent)] hover:text-[var(--sa-accent)]"
                              >
                                <Plus size={10} /> Tech pack
                              </button>
                            ) : (
                              <>
                                <span className="flex items-center gap-1 text-[11px] text-[var(--sa-text-tertiary)]">
                                  <Ruler size={11} /> Tech pack
                                </span>
                                <div className="flex items-center overflow-hidden rounded-lg border border-[var(--sa-border)]">
                                  {TECHPACK_TIERS.map((t, ti) => (
                                    <button
                                      key={t.tier}
                                      onClick={() => setPackTier(p.id, t.tier)}
                                      title={`$${t.price} per tech pack`}
                                      className={cn(
                                        "whitespace-nowrap px-2 py-1 text-[11px] font-medium transition-colors",
                                        ti > 0 && "border-l border-[var(--sa-border)]",
                                        tier === t.tier
                                          ? "bg-[var(--sa-accent)] text-white"
                                          : "text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)]",
                                      )}
                                    >
                                      {t.label}
                                    </button>
                                  ))}
                                </div>
                                <span className="text-[11px] text-[var(--sa-text-tertiary)]">$</span>
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={packFeeFor(p.id)}
                                  onChange={(e) => setPackAmounts((prev) => ({ ...prev, [p.id]: parseFloat(e.target.value) || 0 }))}
                                  title="Tech pack fee"
                                  className="w-20 rounded border border-[var(--sa-border)] bg-[var(--sa-bg)] px-2 py-1 text-right text-[12px] font-mono outline-none text-[var(--sa-text-primary)]"
                                />
                                <button
                                  onClick={() => togglePack(p.id)}
                                  title="Take the tech pack off this style"
                                  className="rounded p-1 text-[var(--sa-text-tertiary)] hover:text-[var(--sa-warning)]"
                                >
                                  <X size={12} />
                                </button>
                              </>
                            )}
                          </div>
                        );
                      })()}
                      {selected.has(p.id) && kind === "production" && (() => {
                        const qty = qtys[p.id] ?? 0;
                        const unit = unitPrices[p.id] ?? 0;
                        return (
                          <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                min="0"
                                step="1"
                                value={qty}
                                onChange={(e) => setQtys((prev) => ({ ...prev, [p.id]: parseInt(e.target.value) || 0 }))}
                                className="rounded border border-[var(--sa-border)] bg-[var(--sa-bg)] px-2 py-1 text-[12px] font-mono outline-none w-20 text-right text-[var(--sa-text-primary)]"
                                placeholder="Qty"
                              />
                              <span className="text-[11px] text-[var(--sa-text-tertiary)]">×</span>
                              <span className="text-[11px] text-[var(--sa-text-tertiary)]">$</span>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={unit}
                                onChange={(e) => setUnitPrices((prev) => ({ ...prev, [p.id]: parseFloat(e.target.value) || 0 }))}
                                className="rounded border border-[var(--sa-border)] bg-[var(--sa-bg)] px-2 py-1 text-[12px] font-mono outline-none w-20 text-right text-[var(--sa-text-primary)]"
                                placeholder="Unit"
                              />
                            </div>
                            <span className="font-mono text-[12px] font-semibold text-[var(--sa-text-primary)] w-24 text-right whitespace-nowrap">
                              ${(qty * unit).toFixed(2)}
                            </span>
                          </div>
                        );
                      })()}
                      {selected.has(p.id) && kind === "techpack" && (() => {
                        const tier = tiers[p.id] ?? DEFAULT_TECHPACK_TIER;
                        const packs = Math.max(1, qtys[p.id] ?? 1);
                        const fee = amounts[p.id] ?? techpackPrice(tier);
                        return (
                          <div className="flex w-full flex-wrap items-center justify-end gap-1.5 sm:w-auto sm:shrink-0" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center overflow-hidden rounded-lg border border-[var(--sa-border)]">
                              {TECHPACK_TIERS.map((t, ti) => (
                                <button
                                  key={t.tier}
                                  onClick={() => setTier(p.id, t.tier)}
                                  title={`$${t.price} per tech pack`}
                                  className={cn(
                                    "px-2 py-1 text-[11px] font-medium transition-colors",
                                    ti > 0 && "border-l border-[var(--sa-border)]",
                                    tier === t.tier
                                      ? "bg-[var(--sa-accent)] text-white"
                                      : "text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)]",
                                  )}
                                >
                                  {t.label}
                                </button>
                              ))}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                min="1"
                                step="1"
                                value={packs}
                                onChange={(e) => setQtys((prev) => ({ ...prev, [p.id]: Math.max(1, parseInt(e.target.value) || 1) }))}
                                className="rounded border border-[var(--sa-border)] bg-[var(--sa-bg)] px-2 py-1 text-[12px] font-mono outline-none w-12 text-right text-[var(--sa-text-primary)]"
                                title="How many tech packs for this product"
                              />
                              <span className="text-[11px] text-[var(--sa-text-tertiary)]">× $</span>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={fee}
                                onChange={(e) => setAmounts((prev) => ({ ...prev, [p.id]: parseFloat(e.target.value) || 0 }))}
                                className="rounded border border-[var(--sa-border)] bg-[var(--sa-bg)] px-2 py-1 text-[12px] font-mono outline-none w-20 text-right text-[var(--sa-text-primary)]"
                              />
                              {packs > 1 && (
                                <span className="font-mono text-[12px] font-semibold text-[var(--sa-text-primary)] w-20 text-right whitespace-nowrap">
                                  ${(packs * fee).toFixed(2)}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Services section */}
            <div className="px-5 py-4 border-b border-[var(--sa-border)]">
              <div className="flex items-center justify-between mb-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--sa-text-tertiary)]">Services</p>
                <p className="text-[10px] text-[var(--sa-text-tertiary)]">Add design, techpacking and other fees</p>
              </div>
              <div className="flex flex-wrap gap-1.5 mb-3">
                {SERVICE_PRESETS.map((name) => (
                  <button
                    key={name}
                    onClick={() => addService(name)}
                    className="flex items-center gap-1 rounded-full border border-[var(--sa-border)] bg-[var(--sa-bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--sa-text-secondary)] hover:border-[var(--sa-accent)] hover:text-[var(--sa-accent)] transition-colors"
                  >
                    <Plus size={10} /> {name}
                  </button>
                ))}
                {PHOTO_PRESETS.map((preset) => (
                  <button
                    key={preset.name}
                    onClick={() => addPhotoService(preset)}
                    className="flex items-center gap-1 rounded-full border border-[var(--sa-border)] bg-[var(--sa-bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--sa-text-secondary)] hover:border-[var(--sa-accent)] hover:text-[var(--sa-accent)] transition-colors"
                  >
                    <Camera size={10} /> {preset.name.replace("Product shots — ", "")}
                    <span className="text-[var(--sa-text-tertiary)]">${preset.rate}/{preset.unit}</span>
                  </button>
                ))}
                <button
                  onClick={() => addService("")}
                  className="flex items-center gap-1 rounded-full border border-dashed border-[var(--sa-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--sa-text-tertiary)] hover:border-[var(--sa-accent)] hover:text-[var(--sa-accent)] transition-colors"
                >
                  <Plus size={10} /> Custom
                </button>
              </div>
              {serviceLines.length > 0 && (
                <div className="rounded-lg border border-[var(--sa-border)] overflow-hidden">
                  {serviceLines.map((line, i) => (
                    <div
                      key={line.id}
                      className={cn("flex flex-wrap items-center gap-2 px-3 py-2",
                        i < serviceLines.length - 1 && "border-b border-[var(--sa-border)]"
                      )}
                    >
                      <input
                        type="text"
                        placeholder="Service name"
                        value={line.name}
                        onChange={(e) => updateService(line.id, { name: e.target.value })}
                        className="flex-1 rounded border border-[var(--sa-border)] bg-[var(--sa-bg)] px-2 py-1 text-[12px] outline-none min-w-0 text-[var(--sa-text-primary)]"
                      />
                      {line.unitPrice != null ? (
                        <div className="flex items-center gap-1 shrink-0">
                          <input
                            type="number"
                            min="1"
                            step="1"
                            value={line.qty ?? 1}
                            onChange={(e) => updatePricedService(line.id, { qty: Math.max(1, parseInt(e.target.value) || 1) })}
                            className="rounded border border-[var(--sa-border)] bg-[var(--sa-bg)] px-2 py-1 text-[12px] font-mono outline-none w-14 text-right text-[var(--sa-text-primary)]"
                            title={`How many ${line.unit ?? "units"}s`}
                          />
                          <span className="text-[11px] text-[var(--sa-text-tertiary)]">× $</span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={line.unitPrice}
                            onChange={(e) => updatePricedService(line.id, { unitPrice: parseFloat(e.target.value) || 0 })}
                            className="rounded border border-[var(--sa-border)] bg-[var(--sa-bg)] px-2 py-1 text-[12px] font-mono outline-none w-16 text-right text-[var(--sa-text-primary)]"
                          />
                          <span className="font-mono text-[12px] font-semibold text-[var(--sa-text-primary)] w-20 text-right whitespace-nowrap">
                            ${line.amount.toFixed(2)}
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="text-[11px] text-[var(--sa-text-tertiary)]">$</span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={line.amount}
                            onChange={(e) => updateService(line.id, { amount: parseFloat(e.target.value) || 0 })}
                            className="rounded border border-[var(--sa-border)] bg-[var(--sa-bg)] px-2 py-1 text-[12px] font-mono outline-none w-24 text-right text-[var(--sa-text-primary)]"
                          />
                        </div>
                      )}
                      <button onClick={() => removeService(line.id)} className="p-1 rounded text-[var(--sa-text-tertiary)] hover:text-[var(--sa-warning)]">
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Deposit section (production only) */}
            {kind === "production" && (
              <div className="px-5 py-4 border-b border-[var(--sa-border)]">
                <div className="flex items-center justify-between mb-3">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--sa-text-tertiary)]">
                    <Wallet size={11} /> Invoice now
                  </p>
                  <p className="text-[10px] text-[var(--sa-text-tertiary)]">How much to bill on this invoice — balance can be sent later</p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 mb-3">
                  {[25, 30, 50, 100].map((pct) => (
                    <button
                      key={pct}
                      onClick={() => setDepositPct(pct)}
                      className={cn(
                        "rounded-full border px-3 py-1 text-[11px] font-medium transition-colors",
                        depositPct === pct
                          ? "border-[var(--sa-accent)] bg-[var(--sa-accent)] text-white"
                          : "border-[var(--sa-border)] bg-[var(--sa-bg)] text-[var(--sa-text-secondary)] hover:border-[var(--sa-accent)] hover:text-[var(--sa-accent)]",
                      )}
                    >
                      {pct === 100 ? "100% (full)" : `${pct}% deposit`}
                    </button>
                  ))}
                </div>

                {/* Custom amount — either as a percentage OR as a raw dollar
                    figure. Both inputs write to depositPct so the source of
                    truth stays a single value. */}
                <div className="flex flex-wrap items-center gap-3 mb-3 text-[11px] text-[var(--sa-text-tertiary)]">
                  <span>Or enter a custom amount:</span>
                  <div className="flex items-center gap-1">
                    <span>$</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={Number.isFinite(amountDueNow) ? amountDueNow.toFixed(2) : ""}
                      onChange={(e) => {
                        const dollars = parseFloat(e.target.value);
                        if (!Number.isFinite(dollars) || projectTotal <= 0) return;
                        const nextPct = (dollars / projectTotal) * 100;
                        setDepositPct(Math.max(0, Math.min(100, nextPct)));
                      }}
                      disabled={projectTotal <= 0}
                      className="rounded border border-[var(--sa-border)] bg-[var(--sa-bg)] px-2 py-1 text-[11px] font-mono outline-none w-28 text-right text-[var(--sa-text-primary)] disabled:opacity-50"
                    />
                  </div>
                  <span className="text-[var(--sa-text-tertiary)]">or</span>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.1"
                      value={Number(depositPct.toFixed(2))}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        if (Number.isFinite(v)) setDepositPct(Math.max(0, Math.min(100, v)));
                      }}
                      className="rounded border border-[var(--sa-border)] bg-[var(--sa-bg)] px-2 py-1 text-[11px] font-mono outline-none w-20 text-right text-[var(--sa-text-primary)]"
                    />
                    <span>%</span>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-lg border border-[var(--sa-border)] bg-[var(--sa-bg)] p-2.5">
                    <p className="text-[10px] uppercase tracking-wide text-[var(--sa-text-tertiary)]">Project total</p>
                    <p className="mt-0.5 font-mono text-[14px] font-semibold text-[var(--sa-text-primary)]">${projectTotal.toFixed(2)}</p>
                  </div>
                  <div className="rounded-lg border border-[var(--sa-accent)] bg-[var(--sa-accent)]/5 p-2.5">
                    <p className="text-[10px] uppercase tracking-wide text-[var(--sa-accent)] font-semibold">Due now ({depositPct.toFixed(depositPct % 1 === 0 ? 0 : 2)}%)</p>
                    <p className="mt-0.5 font-mono text-[14px] font-semibold text-[var(--sa-text-primary)]">${amountDueNow.toFixed(2)}</p>
                  </div>
                  <div className="rounded-lg border border-[var(--sa-border)] bg-[var(--sa-bg)] p-2.5">
                    <p className="text-[10px] uppercase tracking-wide text-[var(--sa-text-tertiary)]">Balance</p>
                    <p className="mt-0.5 font-mono text-[14px] font-semibold text-[var(--sa-text-primary)]">${balanceRemaining.toFixed(2)}</p>
                  </div>
                </div>
              </div>
            )}

            {/* Footer */}
            {builderError && (
              <p className="px-5 pt-3 text-[11.5px] text-[var(--sa-warning)]">{builderError}</p>
            )}
            <div className="flex items-center justify-between px-5 py-3 bg-[var(--sa-bg)]">
              <div>
                <span className="text-[11px] text-[var(--sa-text-tertiary)]">
                  {selected.size} {kind === "techpack" ? "tech pack" : "product"}{selected.size !== 1 ? "s" : ""}
                  {kind === "sampling" && packs.size > 0 && ` · ${packs.size} tech pack${packs.size !== 1 ? "s" : ""}`}
                  {serviceLines.length > 0 && ` · ${serviceLines.length} service${serviceLines.length !== 1 ? "s" : ""}`}
                </span>
                <span className="mx-2 text-[11px] text-[var(--sa-border)]">·</span>
                <span className="font-mono text-[13px] font-semibold text-[var(--sa-text-primary)]">
                  ${kind === "production" ? amountDueNow.toFixed(2) : projectTotal.toFixed(2)}
                </span>
                {kind === "production" && depositPct < 100 && (
                  <span className="ml-1 text-[10px] text-[var(--sa-text-tertiary)]">
                    ({depositPct.toFixed(depositPct % 1 === 0 ? 0 : 2)}% of ${projectTotal.toFixed(2)})
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => setShowBuilder(false)} className="rounded-lg border border-[var(--sa-border)] px-3 py-1.5 text-[12px] text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)] transition-colors">
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  disabled={saving || (selected.size === 0 && serviceLines.length === 0)}
                  className="rounded-lg bg-[var(--sa-accent)] px-4 py-1.5 text-[12px] font-medium text-white hover:opacity-90 disabled:opacity-50 transition-opacity"
                >
                  {saving ? "Saving…" : "Save as draft"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Saved quotes list */}
        {savedInvoices.length === 0 && !showBuilder ? (
          <div className="rounded-xl border border-[var(--sa-border)] bg-[var(--sa-window)] p-8 text-center">
            <FileText size={24} className="text-[var(--sa-text-tertiary)] mx-auto mb-2" />
            <p className="text-[13px] text-[var(--sa-text-secondary)]">No quotes yet for this client.</p>
            <p className="text-[11px] text-[var(--sa-text-tertiary)] mt-1">Click "New quote" to build one.</p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {savedInvoices.slice().sort((a, b) => b.round - a.round).map((inv) => {
              const isEditing = editingId === inv.id;
              // While editing, the heading has to agree with the rows
              // underneath it or the figure you are working towards is
              // the one you are not looking at.
              const lines = isEditing ? editLines : inv.line_items;
              const total = lines.reduce((s, li) => s + li.amount_usd, 0);
              const cfg = STATUS_CFG[inv.status] ?? STATUS_CFG.draft;
              const isProduction = inv.invoice_kind === "production";
              const isTechpack = isTechpackInvoice(inv.invoice_kind);
              // A sampling quote can carry tech pack lines. The badge says
              // so, because "Sampling" alone would not explain the total.
              const carriesPacks = !isTechpack && !isProduction
                && inv.line_items.some((li) => isTechpackLine(li.name));
              const deposit = isEditing && isProduction ? editDeposit : Number(inv.deposit_percent ?? 100);
              const dueNow = total * (deposit / 100);
              const isBalance = !!inv.parent_invoice_id;
              const isDeposit = isProduction && !isBalance && deposit < 100;
              const balanceForThis = savedInvoices.find((x) => x.parent_invoice_id === inv.id);
              const canGenerateBalance = isDeposit && inv.status === "paid" && !balanceForThis;
              return (
                <div key={inv.id} className="rounded-xl border border-[var(--sa-border)] bg-[var(--sa-window)] overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-y-2 px-5 py-3 border-b border-[var(--sa-border)] bg-[var(--sa-bg)]">
                    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
                      <span className="rounded-full px-2 py-0.5 text-[10px] font-medium leading-none" style={{ backgroundColor: cfg.bg, color: cfg.fg }}>
                        {cfg.label}
                      </span>
                      <span className={cn(
                        "flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium leading-none",
                        isProduction ? "bg-[var(--sa-accent)]/10 text-[var(--sa-accent)]" : "bg-[var(--sa-hover)] text-[var(--sa-text-secondary)]",
                      )}>
                        {isProduction
                          ? <><FactoryIcon size={9} /> Production</>
                          : isTechpack
                            ? <><Ruler size={9} /> Tech packs</>
                            : <><FileText size={9} /> Sampling</>}
                      </span>
                      {carriesPacks && (
                        <span className="flex items-center gap-1 rounded-full bg-[var(--sa-hover)] px-2 py-0.5 text-[10px] font-medium leading-none text-[var(--sa-text-secondary)]">
                          <Ruler size={9} /> + tech packs
                        </span>
                      )}
                      {isDeposit && (
                        <span className="rounded-full bg-[var(--sa-warning-bg)] px-2 py-0.5 text-[10px] font-medium text-[var(--sa-warning)] leading-none">
                          Deposit ({deposit.toFixed(deposit % 1 === 0 ? 0 : 2)}%)
                        </span>
                      )}
                      {isBalance && (
                        <span className="rounded-full bg-purple-50 dark:bg-purple-500/15 px-2 py-0.5 text-[10px] font-medium text-purple-700 dark:text-purple-300 leading-none">
                          Balance
                        </span>
                      )}
                      <div>
                        <p className="text-[13px] font-semibold text-[var(--sa-text-primary)]">
                          {isProduction
                            ? (isBalance ? "Balance" : "Production")
                            : isTechpack ? "Tech packs" : `Round ${inv.round}`}
                        </p>
                        <p className="text-[10px] text-[var(--sa-text-tertiary)]">
                          {new Date(inv.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                          {" · "}{lines.length} line item{lines.length !== 1 ? "s" : ""}
                          {inv.paid_at && ` · paid ${new Date(inv.paid_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`}
                        </p>
                      </div>
                    </div>
                    <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
                      <div className="mr-auto text-right sm:mr-0">
                        <p className="font-mono text-[14px] font-bold text-[var(--sa-text-primary)]">${(isProduction ? dueNow : total).toFixed(2)}</p>
                        {isProduction && deposit < 100 && (
                          <p className="text-[10px] text-[var(--sa-text-tertiary)]">{deposit}% of ${total.toFixed(2)}</p>
                        )}
                      </div>
                      {inv.status === "draft" && !isEditing && (
                        <button
                          onClick={() => startEdit(inv)}
                          className="flex items-center gap-1 rounded-lg border border-[var(--sa-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)] transition-colors"
                          title="Change what this draft says"
                        >
                          <Pencil size={11} /> Edit
                        </button>
                      )}
                      {inv.status === "draft" && !isEditing && (
                        <button
                          onClick={() => handleSend(inv.id)}
                          className="flex items-center gap-1 rounded-lg bg-[var(--sa-accent)] px-2.5 py-1 text-[11px] font-medium text-white hover:opacity-90 transition-opacity"
                          title="Send to client"
                        >
                          <Send size={11} /> Send
                        </button>
                      )}
                      {inv.status === "sent" && (
                        <button
                          onClick={() => handleMarkPaid(inv.id, dueNow)}
                          className="flex items-center gap-1 rounded-lg border border-[var(--sa-success)]/40 px-2.5 py-1 text-[11px] font-medium text-[var(--sa-success)] hover:bg-[var(--sa-success-bg)] transition-colors"
                          title="Mark this invoice as paid manually (bank transfer, cash, etc.)"
                        >
                          <CheckCircle2 size={11} /> Mark paid
                        </button>
                      )}
                      {canGenerateBalance && (
                        <button
                          onClick={() => handleGenerateBalance(inv.id)}
                          className="flex items-center gap-1 rounded-lg bg-purple-600 px-2.5 py-1 text-[11px] font-medium text-white hover:opacity-90 transition-opacity"
                          title="Create a follow-up invoice for the remaining balance"
                        >
                          <Plus size={11} /> Balance invoice
                        </button>
                      )}
                      {balanceForThis && (
                        <span className="flex items-center gap-1 text-[10px] text-[var(--sa-text-tertiary)]" title="A balance invoice has already been generated">
                          <CheckCircle2 size={10} /> Balance generated
                        </span>
                      )}
                      {inv.status === "paid" && !isDeposit && (
                        <span className="flex items-center gap-1 text-[11px] text-[var(--sa-success)]">
                          <CheckCircle2 size={11} /> Paid
                        </span>
                      )}
                      {inv.status !== "draft" && inv.status !== "sent" && inv.status !== "paid" && (
                        <span className="flex items-center gap-1 text-[11px] text-[var(--sa-success)]">
                          <CheckCircle2 size={11} /> Visible to client
                        </span>
                      )}
                      <button
                        onClick={() => downloadInvoicePDF(withImages(inv), client, agencySettings)}
                        className="flex items-center gap-1 rounded-lg border border-[var(--sa-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)] transition-colors"
                        title="Download PDF"
                      >
                        <Download size={11} /> PDF
                      </button>
                      <InvoiceExportButton onClick={() => setExportingId(inv.id)} />
                      <button
                        onClick={() => handleDelete(inv.id, inv.round)}
                        className="rounded p-1.5 text-[var(--sa-text-tertiary)] hover:text-[var(--sa-warning)] hover:bg-[var(--sa-warning-bg)] transition-colors"
                        title="Delete"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                  {isEditing ? (
                    <div>
                      <div className="divide-y divide-[var(--sa-border)]">
                        {editLines.map((li, i) => (
                          <div key={i} className="flex flex-wrap items-center gap-2 px-5 py-2.5">
                            <input
                              type="text"
                              value={li.name}
                              placeholder="Line description"
                              onChange={(e) => updateEditLine(i, { name: e.target.value })}
                              className="w-full min-w-0 rounded border border-[var(--sa-border)] bg-[var(--sa-bg)] px-2 py-1 text-[12px] outline-none text-[var(--sa-text-primary)] sm:flex-1"
                            />
                            <div className="ml-auto flex items-center gap-1.5">
                              {li.qty != null && li.unit_price_usd != null ? (
                                <>
                                  <input
                                    type="number"
                                    min="0"
                                    step="1"
                                    value={li.qty}
                                    onChange={(e) => updateEditLine(i, { qty: parseInt(e.target.value) || 0 })}
                                    className="w-16 rounded border border-[var(--sa-border)] bg-[var(--sa-bg)] px-2 py-1 text-right text-[12px] font-mono outline-none text-[var(--sa-text-primary)]"
                                    title="Quantity"
                                  />
                                  <span className="text-[11px] text-[var(--sa-text-tertiary)]">× $</span>
                                  <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={li.unit_price_usd}
                                    onChange={(e) => updateEditLine(i, { unit_price_usd: parseFloat(e.target.value) || 0 })}
                                    className="w-20 rounded border border-[var(--sa-border)] bg-[var(--sa-bg)] px-2 py-1 text-right text-[12px] font-mono outline-none text-[var(--sa-text-primary)]"
                                    title="Unit price"
                                  />
                                  <span className="w-20 text-right font-mono text-[12px] font-semibold text-[var(--sa-text-primary)] whitespace-nowrap">
                                    ${li.amount_usd.toFixed(2)}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <span className="text-[11px] text-[var(--sa-text-tertiary)]">$</span>
                                  <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={li.amount_usd}
                                    onChange={(e) => updateEditLine(i, { amount_usd: parseFloat(e.target.value) || 0 })}
                                    className="w-24 rounded border border-[var(--sa-border)] bg-[var(--sa-bg)] px-2 py-1 text-right text-[12px] font-mono outline-none text-[var(--sa-text-primary)]"
                                  />
                                </>
                              )}
                              <button
                                onClick={() => removeEditLine(i)}
                                className="rounded p-1 text-[var(--sa-text-tertiary)] hover:text-[var(--sa-warning)]"
                                title="Remove this line"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--sa-border)] px-5 py-3">
                        <button
                          onClick={addEditLine}
                          className="flex items-center gap-1 rounded-full border border-dashed border-[var(--sa-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--sa-text-tertiary)] hover:border-[var(--sa-accent)] hover:text-[var(--sa-accent)] transition-colors"
                        >
                          <Plus size={10} /> Add a line
                        </button>
                        {isProduction && (
                          <div className="flex items-center gap-1.5 text-[11px] text-[var(--sa-text-tertiary)]">
                            <Wallet size={11} /> Invoice now
                            <input
                              type="number"
                              min="0"
                              max="100"
                              step="0.1"
                              value={Number(editDeposit.toFixed(2))}
                              onChange={(e) => {
                                const v = parseFloat(e.target.value);
                                if (Number.isFinite(v)) setEditDeposit(Math.max(0, Math.min(100, v)));
                              }}
                              className="w-16 rounded border border-[var(--sa-border)] bg-[var(--sa-bg)] px-2 py-1 text-right text-[11px] font-mono outline-none text-[var(--sa-text-primary)]"
                            />
                            %
                          </div>
                        )}
                      </div>

                      {editError && (
                        <p className="px-5 pb-2 text-[11.5px] text-[var(--sa-warning)]">{editError}</p>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--sa-border)] bg-[var(--sa-bg)] px-5 py-3">
                        <span className="text-[11px] text-[var(--sa-text-tertiary)]">
                          Editing this draft. The client sees nothing until you send it.
                        </span>
                        <div className="ml-auto flex items-center gap-2">
                          <button
                            onClick={cancelEdit}
                            className="rounded-lg border border-[var(--sa-border)] px-3 py-1.5 text-[12px] text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)] transition-colors"
                          >
                            Cancel
                          </button>
                          <button
                            onClick={() => handleSaveEdit(inv)}
                            disabled={savingEdit || editLines.length === 0}
                            className="rounded-lg bg-[var(--sa-accent)] px-4 py-1.5 text-[12px] font-medium text-white hover:opacity-90 disabled:opacity-50 transition-opacity"
                          >
                            {savingEdit ? "Saving…" : "Save changes"}
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="divide-y divide-[var(--sa-border)]">
                      {inv.line_items.map((li, i) => (
                        <div key={i} className="flex items-center justify-between px-5 py-2">
                          <div className="min-w-0">
                            <p className="text-[12px] font-medium text-[var(--sa-text-primary)] truncate">{li.name}</p>
                            {(li.category || li.project_name) && (
                              <p className="text-[10px] text-[var(--sa-text-tertiary)] mt-0.5">
                                {[li.category, li.project_name].filter(Boolean).join(" · ")}
                              </p>
                            )}
                          </div>
                          <div className="text-right">
                            {li.qty != null && li.unit_price_usd != null && (
                              <p className="text-[10px] text-[var(--sa-text-tertiary)]">
                                {li.qty.toLocaleString()} × ${li.unit_price_usd.toFixed(2)}
                              </p>
                            )}
                            <span className="font-mono text-[12px] font-semibold text-[var(--sa-text-primary)] whitespace-nowrap">
                              ${li.amount_usd.toFixed(2)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <InvoiceExportDialog invoiceId={exportingId} onClose={() => setExportingId(null)} />
    </div>
  );
}
