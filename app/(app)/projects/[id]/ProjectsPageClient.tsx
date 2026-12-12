"use client";

import { useState, useRef, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  ChevronRight, Package, ArrowRight, Plus, X, Pencil, Trash2, Check,
  LayoutList, Table2, GitBranch, Copy, Receipt, LayoutGrid, FileSpreadsheet,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { ProjectMoneyTab } from "./ProjectMoneyTab";
import { CollectionGallery } from "./CollectionGallery";
import { CollectionKanban } from "./CollectionKanban";
import { CollectionTimeline } from "./CollectionTimeline";
import { Button, Chip, Panel, PanelHeader, Toolbar } from "@/components/surface";
import { cn } from "@/lib/utils";
import { stageTint } from "@/lib/stage-tints";
import { RfqSheetDialog } from "@/components/projects/RfqSheetDialog";
import { ImportProductsDialog } from "@/components/projects/ImportProductsDialog";
import { PRODUCT_CATEGORY_GROUPS } from "@/lib/product-categories";
import { forkProductsToRound, createProductInProject, renameProject, deleteProject } from "./actions";
import type { Client, Project, Product, Factory, Stage, PriceTier } from "@/lib/mock-data";
import type { LedgerRow } from "@/lib/project-pnl";
import type { SavedInvoice, AgencySettings } from "@/lib/data";

interface ProductWithFactory {
  product: Product;
  factory: Factory | null;
}

interface Props {
  project: Project;
  client: Client | null;
  productsWithFactory: ProductWithFactory[];
  factories: Factory[];
  products: Product[];
  savedInvoices: SavedInvoice[];
  agencySettings: AgencySettings;
  /** Every cost and payment tagged to this collection. */
  ledger: LedgerRow[];
  /** How many collections this collection's client has, invoices being client-level. */
  siblingCollections?: number;
  /** Styles that already have a tech pack — drives the gallery's warning chip. */
  withTechpack: string[];
  /** Whether this client has a fabric library, so "No fabric" means something. */
  hasFabricLibrary: boolean;
}

type SortKey = "name" | "stage" | "cost";
type SortDir = "asc" | "desc";

/**
 * The five tabs from the handoff.
 *
 * They replace a segmented control of four icons — dashboard, list,
 * table, quotes — where two of those were the same data at different
 * densities and one was a document builder with no address of its own.
 * Quotes now live on their own URL; the P&L is the Money tab.
 */
type Tab = "gallery" | "table" | "kanban" | "timeline" | "money";

const TABS: Array<{ id: Tab; label: string }> = [
  { id: "gallery", label: "Gallery" },
  { id: "table", label: "Table" },
  { id: "kanban", label: "Kanban" },
  { id: "timeline", label: "Timeline" },
  { id: "money", label: "Money" },
];

/** "16 Oct to 16 Nov 2026", or just the start when there is no end. */
function dateRange(start: string | null, end: string | null): string | null {
  if (!start) return null;
  const d = (iso: string, withYear: boolean) =>
    new Date(iso).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      ...(withYear ? { year: "numeric" } : {}),
    });
  if (!end) return d(start, true);
  const sameYear = new Date(start).getFullYear() === new Date(end).getFullYear();
  return `${d(start, !sameYear)} to ${d(end, true)}`;
}

const STAGE_ORDER: Stage[] = ["brief", "sourcing", "sampling", "approved", "production", "qc", "shipped"];
const STAGES: Stage[] = STAGE_ORDER;


function fmt(v: number | null | undefined, prefix = "$") {
  if (v == null) return "—";
  return `${prefix}${v.toFixed(2)}`;
}

// Pick the representative unit price for P&L modelling:
// if volume tiers exist, use the middle tier (median by MOQ);
// otherwise fall back to the flat single price (client_unit_price_usd / quoted_cost_usd).
function representativePrice(tiers: PriceTier[] | null | undefined, fallback: number | null | undefined): number | null {
  if (tiers && tiers.length > 0) {
    const sorted = [...tiers].sort((a, b) => a.moq - b.moq);
    return sorted[Math.floor(sorted.length / 2)].unit_price_usd;
  }
  return fallback ?? null;
}

function RoundBadge({ round }: { round: number }) {
  if (round <= 1) return null;
  return (
    <span className="inline-flex items-center gap-0.5 rounded-full bg-[var(--sa-selected)] px-1.5 py-0.5 text-[9px] font-semibold text-[var(--sa-accent)] leading-none shrink-0">
      <GitBranch size={8} /> R{round}
    </span>
  );
}

// ── Add Product Modal ─────────────────────────────────────────────────────────
function AddProductModal({ projectId, factories, onClose }: {
  projectId: string;
  factories: Factory[];
  onClose: () => void;
}) {
  const router = useRouter();
  const nameRef = useRef<HTMLInputElement>(null);
  const categoryRef = useRef<HTMLInputElement>(null);
  const stageRef = useRef<HTMLSelectElement>(null);
  const factoryRef = useRef<HTMLSelectElement>(null);
  const moqRef = useRef<HTMLInputElement>(null);
  const targetCostRef = useRef<HTMLInputElement>(null);
  const clientPriceRef = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSave() {
    const name = nameRef.current?.value.trim();
    if (!name) { setError("Name is required"); return; }

    setSaving(true);
    setError(null);

    const res = await createProductInProject({
      project_id: projectId,
      name,
      category: categoryRef.current?.value.trim() || null,
      stage: stageRef.current?.value || "brief",
      factory_id: factoryRef.current?.value || null,
      moq: parseInt(moqRef.current?.value || "0") || 0,
      target_cost_usd: parseFloat(targetCostRef.current?.value || "0") || 0,
      quoted_cost_usd: parseFloat(clientPriceRef.current?.value || "0") || null,
    });

    setSaving(false);
    if (!res.success) { setError(res.error); return; }
    router.refresh();
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        transition={{ type: "spring", stiffness: 400, damping: 30 }}
        className="relative z-10 w-full max-w-md rounded-2xl bg-[var(--sa-window)] border border-[var(--sa-border)] shadow-2xl"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--sa-border)]">
          <h2 className="text-[15px] font-semibold text-[var(--sa-text-primary)]">Add Product</h2>
          <button onClick={onClose} className="rounded-lg p-1 hover:bg-[var(--sa-hover)] transition-colors">
            <X size={16} className="text-[var(--sa-text-tertiary)]" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-3">
          <div>
            <label className="block text-[11px] font-medium text-[var(--sa-text-secondary)] mb-1">Name *</label>
            <input ref={nameRef} autoFocus
              className="w-full rounded-lg border border-[var(--sa-border)] bg-[var(--sa-bg)] px-3 py-2 text-[13px] text-[var(--sa-text-primary)] outline-none focus:border-[var(--sa-accent)] transition-colors"
              placeholder="e.g. Ceramic Mug"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[var(--sa-text-secondary)] mb-1">Category</label>
            {/* A list, not a constraint: a collection ships hang tags,
                poly bags and labels as well as garments, and the field
                still takes anything typed into it. */}
            <input ref={categoryRef} list="product-category-options"
              className="w-full rounded-lg border border-[var(--sa-border)] bg-[var(--sa-bg)] px-3 py-2 text-[13px] text-[var(--sa-text-primary)] outline-none focus:border-[var(--sa-accent)] transition-colors"
              placeholder="e.g. Hoodies & sweats, Hang tags, Packaging"
            />
            <datalist id="product-category-options">
              {PRODUCT_CATEGORY_GROUPS.map((g) =>
                g.options.map((o) => <option key={o} value={o}>{g.label}</option>),
              )}
            </datalist>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[var(--sa-text-secondary)] mb-1">Stage</label>
              <select ref={stageRef} defaultValue="brief"
                className="w-full rounded-lg border border-[var(--sa-border)] bg-[var(--sa-bg)] px-3 py-2 text-[13px] text-[var(--sa-text-primary)] outline-none focus:border-[var(--sa-accent)] transition-colors"
              >
                {STAGES.map((s) => (
                  <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[var(--sa-text-secondary)] mb-1">Factory</label>
              <select ref={factoryRef}
                className="w-full rounded-lg border border-[var(--sa-border)] bg-[var(--sa-bg)] px-3 py-2 text-[13px] text-[var(--sa-text-primary)] outline-none focus:border-[var(--sa-accent)] transition-colors"
              >
                <option value="">— None —</option>
                {factories.map((f) => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[var(--sa-text-secondary)] mb-1">MOQ</label>
              <input ref={moqRef} type="number" min="0"
                className="w-full rounded-lg border border-[var(--sa-border)] bg-[var(--sa-bg)] px-3 py-2 text-[13px] text-[var(--sa-text-primary)] outline-none focus:border-[var(--sa-accent)] transition-colors"
                placeholder="500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[var(--sa-text-secondary)] mb-1">Target Cost</label>
              <input ref={targetCostRef} type="number" min="0" step="0.01"
                className="w-full rounded-lg border border-[var(--sa-border)] bg-[var(--sa-bg)] px-3 py-2 text-[13px] text-[var(--sa-text-primary)] outline-none focus:border-[var(--sa-accent)] transition-colors"
                placeholder="0.00"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[var(--sa-text-secondary)] mb-1">Client Price</label>
              <input ref={clientPriceRef} type="number" min="0" step="0.01"
                className="w-full rounded-lg border border-[var(--sa-border)] bg-[var(--sa-bg)] px-3 py-2 text-[13px] text-[var(--sa-text-primary)] outline-none focus:border-[var(--sa-accent)] transition-colors"
                placeholder="0.00"
              />
            </div>
          </div>

          {error && <p className="text-[12px] text-[var(--sa-warning)]">{error}</p>}
        </div>

        <div className="flex justify-end gap-2 px-5 py-4 border-t border-[var(--sa-border)]">
          <button onClick={onClose}
            className="rounded-lg px-4 py-2 text-[13px] text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)] transition-colors"
          >
            Cancel
          </button>
          <button onClick={handleSave} disabled={saving}
            className="rounded-lg bg-[var(--sa-accent)] px-4 py-2 text-[13px] font-medium text-white hover:opacity-90 transition-opacity disabled:opacity-50"
          >
            {saving ? "Saving…" : "Add Product"}
          </button>
        </div>
      </motion.div>
    </div>
  );
}

// ── Product preview (right panel) ────────────────────────────────────────────
// ── Table view with multi-select ─────────────────────────────────────────────
function CollectionTable({
  productsWithFactory,
  projectId,
  projectName,
  onOpenProduct,
}: {
  productsWithFactory: ProductWithFactory[];
  projectId: string;
  projectName: string;
  onOpenProduct: (id: string) => void;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [forking, startFork] = useTransition();
  const [viewTab, setViewTab] = useState<"products" | "sampling" | "production">("products");


  const allIds = productsWithFactory.map((i) => i.product.id);
  const allSelected = allIds.length > 0 && allIds.every((id) => selected.has(id));

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(allIds));
  }

  function toggleOne(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function handleFork() {
    const ids = Array.from(selected);
    startFork(async () => {
      await forkProductsToRound(ids, projectId);
      setSelected(new Set());
      router.refresh();
    });
  }

  // Exclude products marked as "not going to production" from all P&L totals.
  const includedRows = productsWithFactory.filter(({ product: p }) => !p.production_excluded_at);

  // Sampling totals
  const samplingItems = includedRows.filter(
    ({ product: p }) => p.sample_fee_usd != null || p.sample_cost_usd != null
  );
  const totalFee    = samplingItems.reduce((s, { product: p }) => s + (p.sample_fee_usd  ?? 0), 0);
  const totalCost   = samplingItems.reduce((s, { product: p }) => s + (p.sample_cost_usd ?? 0), 0);
  const totalMargin = totalFee - totalCost;

  // Production P&L rows — per-product projected revenue/cost/margin
  const productionRows = includedRows.map(({ product: p }) => {
    const qty = p.order_qty ?? p.moq ?? 0;
    // Revenue side: client tier -> client_unit_price_usd -> quoted_cost_usd
    // (the last is what users typically type into the "Quoted cost" field —
    // it's semantically the price we quote the client).
    const clientUnit = representativePrice(p.price_tiers, p.client_unit_price_usd ?? p.quoted_cost_usd);
    // Cost side: internal (supplier) tier -> internal target cost.
    const supplierUnit = representativePrice(p.internal_price_tiers, p.target_cost_usd);
    const unitMargin = clientUnit != null && supplierUnit != null ? clientUnit - supplierUnit : null;
    const lineRevenue = clientUnit != null && qty > 0 ? clientUnit * qty : null;
    const lineCost = supplierUnit != null && qty > 0 ? supplierUnit * qty : null;
    const lineMargin = lineRevenue != null && lineCost != null ? lineRevenue - lineCost : null;
    return { product: p, qty, clientUnit, supplierUnit, unitMargin, lineRevenue, lineCost, lineMargin };
  });
  const prodTotalRevenue = productionRows.reduce((s, r) => s + (r.lineRevenue ?? 0), 0);
  const prodTotalCost    = productionRows.reduce((s, r) => s + (r.lineCost ?? 0), 0);
  const prodTotalMargin  = prodTotalRevenue - prodTotalCost;
  const prodMarginPct    = prodTotalRevenue > 0 ? (prodTotalMargin / prodTotalRevenue) * 100 : null;

  return (
    <div className="flex flex-col h-full">
      {/* Sub-tab strip + actions */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 panel-border-b bg-[var(--sa-window)] shrink-0">
        <div className="flex items-center gap-0.5 rounded-lg bg-[var(--sa-bg)] p-0.5 border border-[var(--sa-border)]">
          {(["products", "sampling", "production"] as const).map((t) => (
            <button key={t} onClick={() => setViewTab(t)}
              className={cn("rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors capitalize",
                viewTab === t ? "bg-[var(--sa-window)] text-[var(--sa-text-primary)] shadow-sm" : "text-[var(--sa-text-tertiary)] hover:text-[var(--sa-text-secondary)]"
              )}
            >
              {t === "products" ? "Products" : t === "sampling" ? "Sampling P&L" : "Production P&L"}
            </button>
          ))}
        </div>

        {viewTab === "products" && selected.size > 0 && (
          <button
            onClick={handleFork}
            disabled={forking}
            className="flex items-center gap-1.5 rounded-lg bg-[var(--sa-accent)] px-3 py-1.5 text-[11px] font-semibold text-white hover:opacity-90 transition-colors disabled:opacity-60"
          >
            <Copy size={11} />
            {forking ? "Creating…" : `Round 2 sampling (${selected.size})`}
          </button>
        )}
      </div>

      {viewTab === "products" ? (
        <div className="flex-1 overflow-auto">
          <table className="w-full border-collapse text-[12px]">
            <thead className="sticky top-0 z-10 bg-[var(--sa-window)] border-b border-[var(--sa-border)]">
              <tr>
                <th className="px-3 py-2 text-left w-8">
                  <input type="checkbox" checked={allSelected} onChange={toggleAll}
                    className="rounded border-[var(--sa-border)] accent-[var(--sa-accent)]"
                  />
                </th>
                {["Product", "Round", "Stage", "Sample cost", "Client sample fee", "Prod. cost", "Client unit price", "Sample lead", "Prod. lead", ""].map((h) => (
                  <th key={h} className="px-3 py-2 text-left text-[9px] font-semibold uppercase tracking-wide text-[var(--sa-text-tertiary)] whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {productsWithFactory.map(({ product: p, factory }) => {
                const isSelected = selected.has(p.id);
                const round = p.sample_round ?? 1;
                return (
                  <tr
                    key={p.id}
                    className={cn(
                      "border-b border-[var(--sa-border)] hover:bg-[var(--sa-hover)] transition-colors cursor-pointer",
                      isSelected && "bg-[var(--sa-selected)]/60"
                    )}
                    onClick={() => toggleOne(p.id)}
                  >
                    <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" checked={isSelected} onChange={() => toggleOne(p.id)}
                        className="rounded border-[var(--sa-border)] accent-[var(--sa-accent)]"
                      />
                    </td>
                    <td className="px-3 py-2.5 max-w-[140px]">
                      <p className="font-medium text-[var(--sa-text-primary)] truncate">{p.name}</p>
                      {p.category && <p className="text-[10px] text-[var(--sa-text-tertiary)] truncate">{p.category}</p>}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1">
                        <span className="text-[var(--sa-text-secondary)]">R{round}</span>
                        {round > 1 && <GitBranch size={10} className="text-[var(--sa-accent)]" />}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="inline-flex items-center gap-1.5">
                        <span className={cn("inline-flex items-center rounded-full bg-[var(--sa-chip)] font-medium whitespace-nowrap capitalize text-[var(--sa-text-secondary)]", "gap-1.5", "px-2 py-0.5 text-[10px] font-medium capitalize")}><span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: stageTint(p.stage) }} />
                          {p.stage}
                        </span>
                        {p.production_excluded_at && (
                          <span
                            className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--sa-warning)]"
                            title={`Excluded from P&L${p.production_excluded_reason ? ` · ${p.production_excluded_reason}` : ""}`}
                            aria-label="Excluded from P&L"
                          />
                        )}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[var(--sa-text-secondary)]">{fmt(p.sample_cost_usd)}</td>
                    <td className="px-3 py-2.5 font-mono text-[var(--sa-text-primary)]">{fmt(p.sample_fee_usd)}</td>
                    <td className="px-3 py-2.5 font-mono text-[var(--sa-text-secondary)]">{fmt(p.target_cost_usd)}</td>
                    <td className="px-3 py-2.5 font-mono text-[var(--sa-text-secondary)]">{fmt(p.client_unit_price_usd)}</td>
                    <td className="px-3 py-2.5 text-[var(--sa-text-secondary)]">
                      {p.sample_lead_time_days != null ? `${p.sample_lead_time_days}d` : "—"}
                    </td>
                    <td className="px-3 py-2.5 text-[var(--sa-text-secondary)]">{p.lead_time_days ? `${p.lead_time_days}d` : "—"}</td>
                    <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => onOpenProduct(p.id)}
                        className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-[var(--sa-text-tertiary)] hover:bg-[var(--sa-hover)] hover:text-[var(--sa-accent)] transition-colors whitespace-nowrap"
                      >
                        Open <ArrowRight size={10} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {productsWithFactory.length === 0 && (
            <div className="flex items-center justify-center py-16 text-[13px] text-[var(--sa-text-tertiary)]">No products yet</div>
          )}
        </div>
      ) : viewTab === "sampling" ? (
        /* Sampling P&L table */
        <div className="flex-1 overflow-auto">
          <table className="w-full border-collapse text-[12px]">
            <thead className="sticky top-0 z-10 bg-[var(--sa-window)] border-b border-[var(--sa-border)]">
              <tr>
                {["#", "Product", "Round", "Stage", "Expected sample", "Sample cost", "Client fee", "Margin", "Prod. cost", "Client price", "Prod. lead"].map((h) => (
                  <th key={h} className="px-3 py-2 text-left text-[9px] font-semibold uppercase tracking-wide text-[var(--sa-text-tertiary)] whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {productsWithFactory.map(({ product: p }, i) => {
                const fee    = p.sample_fee_usd  ?? 0;
                const cost   = p.sample_cost_usd ?? 0;
                const margin = fee - cost;
                const round  = p.sample_round ?? 1;
                return (
                  <tr key={p.id} className={cn("border-b border-[var(--sa-border)] hover:bg-[var(--sa-hover)] transition-colors", i % 2 === 1 && "bg-[var(--sa-bg)]/40")}>
                    <td className="px-3 py-2.5 text-[var(--sa-text-tertiary)]">{i + 1}</td>
                    <td className="px-3 py-2.5 font-medium text-[var(--sa-text-primary)] max-w-[140px]">
                      <p className="truncate">{p.name}</p>
                      {p.category && <p className="text-[10px] text-[var(--sa-text-tertiary)]">{p.category}</p>}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1">
                        <span className="text-[var(--sa-text-secondary)]">R{round}</span>
                        {round > 1 && <GitBranch size={10} className="text-[var(--sa-accent)]" />}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="inline-flex items-center gap-1.5">
                        <span className={cn("inline-flex items-center rounded-full bg-[var(--sa-chip)] font-medium whitespace-nowrap capitalize text-[var(--sa-text-secondary)]", "gap-1.5", "px-2 py-0.5 text-[10px] font-medium capitalize")}><span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: stageTint(p.stage) }} />
                          {p.stage}
                        </span>
                        {p.production_excluded_at && (
                          <span
                            className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--sa-warning)]"
                            title={`Excluded from P&L${p.production_excluded_reason ? ` · ${p.production_excluded_reason}` : ""}`}
                            aria-label="Excluded from P&L"
                          />
                        )}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-[var(--sa-text-secondary)] whitespace-nowrap">
                      {(p as any).expected_sample_date
                        ? new Date((p as any).expected_sample_date).toLocaleDateString("en-GB", { day: "numeric", month: "short" })
                        : "—"}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[var(--sa-text-secondary)]">{p.sample_cost_usd != null ? `$${cost.toFixed(2)}` : "—"}</td>
                    <td className="px-3 py-2.5 font-mono text-[var(--sa-text-primary)]">{p.sample_fee_usd != null ? `$${fee.toFixed(2)}` : "—"}</td>
                    <td className={cn("px-3 py-2.5 font-mono font-semibold",
                      p.sample_fee_usd == null && p.sample_cost_usd == null ? "text-[var(--sa-text-tertiary)]"
                      : margin >= 0 ? "text-[var(--sa-success)]" : "text-[var(--sa-danger)]"
                    )}>
                      {p.sample_fee_usd != null || p.sample_cost_usd != null ? `${margin >= 0 ? "+" : ""}$${margin.toFixed(2)}` : "—"}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[var(--sa-text-secondary)]">{fmt(p.target_cost_usd)}</td>
                    <td className="px-3 py-2.5 font-mono text-[var(--sa-text-secondary)]">{fmt(p.client_unit_price_usd)}</td>
                    <td className="px-3 py-2.5 text-[var(--sa-text-secondary)]">{p.lead_time_days ? `${p.lead_time_days}d` : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
            {(samplingItems.length > 0) && (
              <tfoot className="border-t-2 border-[var(--sa-border-strong)] bg-[var(--sa-bg)]">
                <tr>
                  <td colSpan={5} className="px-3 py-3 text-[11px] font-semibold text-[var(--sa-text-secondary)]">Collection total</td>
                  <td className="px-3 py-3 font-mono text-[13px] font-bold text-[var(--sa-text-primary)]">${totalCost.toFixed(2)}</td>
                  <td className="px-3 py-3 font-mono text-[13px] font-bold text-[var(--sa-text-primary)]">${totalFee.toFixed(2)}</td>
                  <td className={cn("px-3 py-3 font-mono text-[13px] font-bold",
                    totalMargin >= 0 ? "text-[var(--sa-success)]" : "text-[var(--sa-danger)]"
                  )}>
                    {totalFee > 0 || totalCost > 0 ? `${totalMargin >= 0 ? "+" : ""}$${totalMargin.toFixed(2)}` : "—"}
                  </td>
                  <td colSpan={3} />
                </tr>
              </tfoot>
            )}
          </table>
          {productsWithFactory.length === 0 && (
            <div className="flex items-center justify-center py-16 text-[13px] text-[var(--sa-text-tertiary)]">No products yet</div>
          )}
        </div>
      ) : (
        /* Production P&L table */
        <div className="flex-1 overflow-auto">
          <table className="w-full border-collapse text-[12px]">
            <thead className="sticky top-0 z-10 bg-[var(--sa-window)] border-b border-[var(--sa-border)]">
              <tr>
                {["#", "Product", "Stage", "Qty", "Client unit", "Supplier unit", "Unit margin", "Margin %", "Revenue", "Cost", "Total margin"].map((h) => (
                  <th key={h} className="px-3 py-2 text-left text-[9px] font-semibold uppercase tracking-wide text-[var(--sa-text-tertiary)] whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {productionRows.map(({ product: p, qty, clientUnit, supplierUnit, unitMargin, lineRevenue, lineCost, lineMargin }, i) => {
                const marginPct = clientUnit != null && clientUnit > 0 && unitMargin != null ? (unitMargin / clientUnit) * 100 : null;
                const hasAnyValue = lineRevenue != null || lineCost != null;
                return (
                  <tr key={p.id} className={cn("border-b border-[var(--sa-border)] hover:bg-[var(--sa-hover)] transition-colors", i % 2 === 1 && "bg-[var(--sa-bg)]/40")}>
                    <td className="px-3 py-2.5 text-[var(--sa-text-tertiary)]">{i + 1}</td>
                    <td className="px-3 py-2.5 font-medium text-[var(--sa-text-primary)] max-w-[160px]">
                      <p className="truncate">{p.name}</p>
                      {p.category && <p className="text-[10px] text-[var(--sa-text-tertiary)]">{p.category}</p>}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="inline-flex items-center gap-1.5">
                        <span className={cn("inline-flex items-center rounded-full bg-[var(--sa-chip)] font-medium whitespace-nowrap capitalize text-[var(--sa-text-secondary)]", "gap-1.5", "px-2 py-0.5 text-[10px] font-medium capitalize")}><span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: stageTint(p.stage) }} />
                          {p.stage}
                        </span>
                        {p.production_excluded_at && (
                          <span
                            className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--sa-warning)]"
                            title={`Excluded from P&L${p.production_excluded_reason ? ` · ${p.production_excluded_reason}` : ""}`}
                            aria-label="Excluded from P&L"
                          />
                        )}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[var(--sa-text-secondary)] whitespace-nowrap">
                      {qty > 0 ? qty.toLocaleString() : "—"}
                      {p.order_qty == null && p.moq != null && qty > 0 && (
                        <span className="ml-1 text-[9px] text-[var(--sa-text-tertiary)]" title="Using MOQ — order qty not set">MOQ</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[var(--sa-text-primary)]">{clientUnit != null ? `$${clientUnit.toFixed(2)}` : "—"}</td>
                    <td className="px-3 py-2.5 font-mono text-[var(--sa-text-secondary)]">{supplierUnit != null ? `$${supplierUnit.toFixed(2)}` : "—"}</td>
                    <td className={cn("px-3 py-2.5 font-mono font-semibold",
                      unitMargin == null ? "text-[var(--sa-text-tertiary)]"
                      : unitMargin >= 0 ? "text-[var(--sa-success)]" : "text-[var(--sa-danger)]"
                    )}>
                      {unitMargin != null ? `${unitMargin >= 0 ? "+" : ""}$${unitMargin.toFixed(2)}` : "—"}
                    </td>
                    <td className={cn("px-3 py-2.5 font-mono",
                      marginPct == null ? "text-[var(--sa-text-tertiary)]"
                      : marginPct >= 0 ? "text-[var(--sa-success)]" : "text-[var(--sa-danger)]"
                    )}>
                      {marginPct != null ? `${marginPct >= 0 ? "+" : ""}${marginPct.toFixed(1)}%` : "—"}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[var(--sa-text-primary)]">{lineRevenue != null ? `$${lineRevenue.toLocaleString("en-US", { maximumFractionDigits: 0 })}` : "—"}</td>
                    <td className="px-3 py-2.5 font-mono text-[var(--sa-text-secondary)]">{lineCost != null ? `$${lineCost.toLocaleString("en-US", { maximumFractionDigits: 0 })}` : "—"}</td>
                    <td className={cn("px-3 py-2.5 font-mono font-semibold",
                      !hasAnyValue || lineMargin == null ? "text-[var(--sa-text-tertiary)]"
                      : lineMargin >= 0 ? "text-[var(--sa-success)]" : "text-[var(--sa-danger)]"
                    )}>
                      {lineMargin != null ? `${lineMargin >= 0 ? "+" : ""}$${lineMargin.toLocaleString("en-US", { maximumFractionDigits: 0 })}` : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            {productionRows.length > 0 && (prodTotalRevenue > 0 || prodTotalCost > 0) && (
              <tfoot className="border-t-2 border-[var(--sa-border-strong)] bg-[var(--sa-bg)]">
                <tr>
                  <td colSpan={7} className="px-3 py-3 text-[11px] font-semibold text-[var(--sa-text-secondary)]">Collection total</td>
                  <td className={cn("px-3 py-3 font-mono text-[13px] font-bold",
                    prodMarginPct == null ? "text-[var(--sa-text-tertiary)]"
                    : prodMarginPct >= 0 ? "text-[var(--sa-success)]" : "text-[var(--sa-danger)]"
                  )}>
                    {prodMarginPct != null ? `${prodMarginPct >= 0 ? "+" : ""}${prodMarginPct.toFixed(1)}%` : "—"}
                  </td>
                  <td className="px-3 py-3 font-mono text-[13px] font-bold text-[var(--sa-text-primary)]">${prodTotalRevenue.toLocaleString("en-US", { maximumFractionDigits: 0 })}</td>
                  <td className="px-3 py-3 font-mono text-[13px] font-bold text-[var(--sa-text-primary)]">${prodTotalCost.toLocaleString("en-US", { maximumFractionDigits: 0 })}</td>
                  <td className={cn("px-3 py-3 font-mono text-[13px] font-bold",
                    prodTotalMargin >= 0 ? "text-[var(--sa-success)]" : "text-[var(--sa-danger)]"
                  )}>
                    {`${prodTotalMargin >= 0 ? "+" : ""}$${prodTotalMargin.toLocaleString("en-US", { maximumFractionDigits: 0 })}`}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
          {productsWithFactory.length === 0 && (
            <div className="flex items-center justify-center py-16 text-[13px] text-[var(--sa-text-tertiary)]">No products yet</div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Main page component ───────────────────────────────────────────────────────
export function ProjectsPageClient({ project, client, productsWithFactory, factories, products, savedInvoices, agencySettings, ledger, siblingCollections = 1, withTechpack, hasFabricLibrary }: Props) {
  const router = useRouter();
  const [showRfq, setShowRfq] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [showAddProduct, setShowAddProduct] = useState(false);
  // The finance page links straight at a collection's money, so the
  // tab is readable from the URL. Initial state only: once the page is
  // open the tab strip owns it, and re-reading the param on every
  // render would fight anyone who clicked another tab.
  const params = useSearchParams();
  const [tab, setTab] = useState<Tab>(() => {
    const asked = params?.get("tab");
    return TABS.some((t) => t.id === asked) ? (asked as Tab) : "gallery";
  });

  // Rename
  const [projectName, setProjectName] = useState(project.name);
  const [editingName, setEditingName] = useState(false);
  const [nameValue, setNameValue] = useState(project.name);
  const nameInputRef = useRef<HTMLInputElement>(null);

  function startRename() {
    setNameValue(projectName);
    setEditingName(true);
    setTimeout(() => { nameInputRef.current?.focus(); nameInputRef.current?.select(); }, 0);
  }

  async function commitRename() {
    const trimmed = nameValue.trim();
    if (!trimmed || trimmed === projectName) { setEditingName(false); return; }
    await renameProject(project.id, trimmed);
    setProjectName(trimmed);
    setEditingName(false);
    router.refresh();
  }

  function onNameKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter") commitRename();
    if (e.key === "Escape") setEditingName(false);
  }

  async function handleDelete() {
    if (!window.confirm(`Delete "${projectName}"? All products in this collection will also be deleted.`)) return;
    await deleteProject(project.id);
    router.push(client ? `/clients/${client.id}` : "/");
  }

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortKey(key); setSortDir("asc"); }
  }

  const sorted = [...productsWithFactory].sort((a, b) => {
    let cmp = 0;
    if (sortKey === "name") cmp = a.product.name.localeCompare(b.product.name);
    else if (sortKey === "stage") cmp = STAGE_ORDER.indexOf(a.product.stage) - STAGE_ORDER.indexOf(b.product.stage);
    else if (sortKey === "cost") cmp = (a.product.quoted_cost_usd ?? a.product.target_cost_usd ?? 0) - (b.product.quoted_cost_usd ?? b.product.target_cost_usd ?? 0);
    return sortDir === "asc" ? cmp : -cmp;
  });

  function openProduct(id: string) {
    router.push(`/products/${id}`);
  }

  function SortBtn({ k, label }: { k: SortKey; label: string }) {
    const active = sortKey === k;
    return (
      <button
        type="button"
        onClick={() => toggleSort(k)}
        aria-pressed={active}
        className={cn(
          "inline-flex h-[26px] items-center gap-0.5 rounded-full px-2.5 text-[11.5px] transition-colors",
          "focus-visible:ring-2 focus-visible:ring-[var(--sa-accent)] focus-visible:outline-none",
          active
            ? "bg-[var(--sa-selected)] font-medium text-[var(--sa-selected-text)]"
            : "text-[var(--sa-text-tertiary)] hover:bg-[var(--sa-hover)] hover:text-[var(--sa-text-secondary)]",
        )}
      >
        {label}
        {active && <span className="text-[10px]">{sortDir === "asc" ? "↑" : "↓"}</span>}
      </button>
    );
  }
  return (
    <>
      {showRfq && (
        <RfqSheetDialog
          projectId={project.id}
          projectName={projectName}
          styleCount={products.length}
          onClose={() => setShowRfq(false)}
        />
      )}
      {showImport && (
        <ImportProductsDialog
          projectId={project.id}
          existing={products.map((p) => ({ name: p.name, style_no: p.style_no ?? null }))}
          onClose={() => setShowImport(false)}
        />
      )}

      {/* One scroll container with the toolbar floating inside it, so the
          page runs underneath the bar rather than beside a fixed strip. */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-[var(--sa-bg)]">
        <Toolbar
          back={client ? `/clients/${client.id}` : "/clients"}
          crumbs={[
            { label: "Clients", href: "/clients" },
            ...(client ? [{ label: client.name, href: `/clients/${client.id}` }] : []),
            { label: projectName },
          ]}
          actions={
            <>
              <Button onClick={() => setShowImport(true)} title="Import styles from a spreadsheet">
                <Upload size={13} />
                <span className="hidden lg:inline">Import</span>
              </Button>
              <Button onClick={() => setShowRfq(true)} title="Build an RFQ sheet for the factory">
                <FileSpreadsheet size={13} />
                <span className="hidden lg:inline">RFQ sheet</span>
              </Button>
              {/* The handoff: documents are never produced from this page.
                  This navigates; it does not open a dialog or download. */}
              <Link
                href={`/projects/${project.id}/quotes`}
                className="sa-glass-btn inline-flex h-[34px] shrink-0 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium text-[var(--sa-text-primary)] hover:bg-[var(--sa-hover)]"
              >
                <Receipt size={13} />
                <span className="hidden lg:inline">Quotes &amp; invoices</span>
              </Link>
              <Button kind="primary" onClick={() => setShowAddProduct(true)}>
                <Plus size={13} strokeWidth={2.5} />
                <span className="hidden sm:inline">Add style</span>
              </Button>
              <Button
                kind="quiet"
                onClick={handleDelete}
                title="Delete this collection"
                className="w-[34px] px-0 text-[var(--sa-text-tertiary)] hover:text-[var(--sa-danger)]"
              >
                <Trash2 size={14} />
              </Button>
            </>
          }
        />

        <div className="flex flex-col gap-4 px-4 pt-4 pb-24 sm:px-6 md:pb-8">
          {/* ── Title block ── */}
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              {editingName ? (
                <div className="flex min-w-0 items-center gap-1.5">
                  <input
                    ref={nameInputRef}
                    value={nameValue}
                    onChange={(e) => setNameValue(e.target.value)}
                    onKeyDown={onNameKeyDown}
                    onBlur={commitRename}
                    className="min-w-0 rounded-[var(--sa-r-field)] border border-[var(--sa-accent)] bg-[var(--sa-window)] px-2 py-1 text-[22px] font-semibold text-[var(--sa-text-primary)] outline-none"
                  />
                  <button
                    onClick={commitRename}
                    aria-label="Save the name"
                    className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--sa-success)] hover:bg-[var(--sa-success-bg)]"
                  >
                    <Check size={14} />
                  </button>
                </div>
              ) : (
                <button
                  onClick={startRename}
                  title="Rename this collection"
                  className="group flex min-w-0 items-center gap-2 rounded-lg text-left"
                >
                  <h1 className="truncate text-[22px] leading-tight font-semibold text-[var(--sa-text-primary)]">
                    {projectName}
                  </h1>
                  <Pencil
                    size={12}
                    className="shrink-0 text-[var(--sa-text-tertiary)] opacity-0 transition-opacity group-hover:opacity-100"
                  />
                </button>
              )}

              {project.season && <Chip>{project.season}</Chip>}
              <Chip tone={project.status === "active" ? "good" : "neutral"} className="capitalize">
                {project.status.replace("_", " ")}
              </Chip>
            </div>

            <p className="truncate text-[12.5px] text-[var(--sa-text-tertiary)]">
              {[
                client?.name,
                dateRange(project.start_date, project.target_completion),
                `${products.length} ${products.length === 1 ? "style" : "styles"}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>

          {/* ── Tabs ── */}
          <div
            role="tablist"
            aria-label="Collection views"
            className="-mb-px flex gap-5 overflow-x-auto border-b border-[var(--sa-border)]"
          >
            {TABS.map((t) => {
              const on = t.id === tab;
              return (
                <button
                  key={t.id}
                  role="tab"
                  aria-selected={on}
                  onClick={() => setTab(t.id)}
                  className={cn(
                    "shrink-0 border-b-2 pb-2.5 text-[13px] font-medium whitespace-nowrap transition-colors",
                    "focus-visible:ring-2 focus-visible:ring-[var(--sa-accent)] focus-visible:outline-none",
                    on
                      ? "border-[var(--sa-text-primary)] text-[var(--sa-text-primary)]"
                      : "border-transparent text-[var(--sa-text-tertiary)] hover:text-[var(--sa-text-secondary)]",
                  )}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* ── Body ── */}
          {tab === "gallery" && (
            <CollectionGallery
              products={products}
              withTechpack={withTechpack}
              hasFabricLibrary={hasFabricLibrary}
              onAddStyle={() => setShowAddProduct(true)}
            />
          )}

          {tab === "table" && (
            <Panel>
              <PanelHeader
                title="Styles"
                count={sorted.length}
                right={
                  <div className="flex shrink-0 items-center gap-1">
                    <span className="mr-1 hidden text-[11px] text-[var(--sa-text-tertiary)] sm:inline">
                      Sort
                    </span>
                    <SortBtn k="name" label="Name" />
                    <SortBtn k="stage" label="Stage" />
                    <SortBtn k="cost" label="Cost" />
                  </div>
                }
              />
              <div className="overflow-x-auto">
                <CollectionTable
                  productsWithFactory={sorted}
                  projectId={project.id}
                  projectName={projectName}
                  onOpenProduct={openProduct}
                />
              </div>
            </Panel>
          )}

          {tab === "kanban" && (
            <CollectionKanban products={products} onOpenProduct={openProduct} />
          )}

          {tab === "timeline" && (
            <CollectionTimeline products={products} onOpenProduct={openProduct} />
          )}

          {tab === "money" && (
            <ProjectMoneyTab
              products={products}
              invoices={savedInvoices}
              ledger={ledger}
              siblingCollections={siblingCollections}
              clientName={client?.name ?? null}
              onOpenProduct={openProduct}
            />
          )}
        </div>
      </div>

      <AnimatePresence>
        {showAddProduct && (
          <AddProductModal
            projectId={project.id}
            factories={factories}
            onClose={() => setShowAddProduct(false)}
          />
        )}
      </AnimatePresence>
    </>
  );
}
