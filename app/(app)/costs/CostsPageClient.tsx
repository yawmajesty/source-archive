"use client";

import { useState, useMemo, useRef, useEffect } from "react";
import { motion } from "framer-motion";
import { Plus, ChevronDown, ChevronRight, Trash2, Paperclip, MoreHorizontal, ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { Panel, SegmentedControl, Toolbar } from "@/components/surface";
import {
  COST_CATEGORIES, categoryLabel, costCategoryMeta, costCategoryOptions,
} from "@/lib/cost-categories";
import { FilterSearch, FilterSelect, MoneyEmpty, Tile, usd } from "@/components/money/Money";
import { softDeleteCost, restoreCost, createCost, updateCost } from "./actions";
import { lookupRate } from "./fx-actions";
import { FxRepairPanel } from "./FxRepairPanel";
import {
  BASE_CURRENCY, CURRENCIES, describeRate, formatCurrency, isForeign, toBase,
  type FxQuote,
} from "@/lib/fx";
import { CostReceipts, StagedReceipts, uploadReceipts } from "@/components/costs/CostReceipts";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useRouter } from "next/navigation";
import type { Cost, Client, Project, Product } from "@/lib/mock-data";

interface Props {
  costs: Cost[];
  clients: Client[];
  projects: Project[];
  products: Product[];
  /**
   * Which entries have a receipt attached. Worked out once on the server
   * from a single storage listing — the alternative is one request per row,
   * and this table runs to hundreds of rows.
   */
  receiptCostIds: string[];
}

function formatDate(d: string) {
  return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

const STAGE_COLORS: Record<string, string> = {
  brief: "bg-[var(--sa-text-tertiary)]", sourcing: "bg-[var(--sa-accent)]", sampling: "bg-[var(--sa-warning)]",
  approved: "bg-[var(--sa-success)]", production: "bg-[var(--sa-accent)]", qc: "bg-[var(--sa-warning)]", shipped: "bg-[var(--sa-success)]",
};

function ProductDrillDown({ products }: { products: Product[] }) {
  if (!products.length) return <p className="text-[12px] text-[var(--sa-text-tertiary)] py-2">No products in this collection.</p>;
  return (
    <div className="rounded-xl border border-[var(--sa-border)] overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[11px]">
          <thead>
            <tr className="bg-[var(--sa-window)] border-b border-[var(--sa-border)]">
              {["Product", "Stage", "Target", "Quoted", "Margin", "Sample fee", "Sample cost", "Sample P&L"].map((h) => (
                <th key={h} className="px-3 py-2 text-left font-semibold uppercase tracking-wide text-[var(--sa-text-tertiary)] whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {products.map((p, i) => {
              const unitMargin = p.quoted_cost_usd != null && p.target_cost_usd != null ? p.quoted_cost_usd - p.target_cost_usd : null;
              const marginPct = unitMargin != null && p.target_cost_usd != null && p.target_cost_usd > 0 ? (unitMargin / p.target_cost_usd) * 100 : null;
              const sampleFee = p.sample_fee_usd ?? 0;
              const sampleCost = p.sample_cost_usd ?? 0;
              const sampleMargin = (p.sample_fee_usd != null || p.sample_cost_usd != null) ? sampleFee - sampleCost : null;
              return (
                <tr key={p.id} className={cn("border-b border-[var(--sa-border)] last:border-0", i % 2 === 1 ? "bg-[var(--sa-bg)]/40" : "bg-[var(--sa-window)]")}>
                  <td className="px-3 py-2 font-medium text-[var(--sa-text-primary)] max-w-[180px] truncate">{p.name}</td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-1.5">
                      <span className={cn("inline-block h-1.5 w-1.5 rounded-full", STAGE_COLORS[p.stage] ?? "bg-[var(--sa-text-tertiary)]")} />
                      <span className="capitalize text-[var(--sa-text-secondary)]">{p.stage}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2 font-mono text-[var(--sa-text-secondary)]">{p.target_cost_usd != null ? `$${p.target_cost_usd.toFixed(2)}` : "—"}</td>
                  <td className="px-3 py-2 font-mono text-[var(--sa-text-secondary)]">{p.quoted_cost_usd != null ? `$${p.quoted_cost_usd.toFixed(2)}` : "—"}</td>
                  <td className={cn("px-3 py-2 font-mono", marginPct == null ? "text-[var(--sa-text-tertiary)]" : marginPct >= 0 ? "text-[var(--sa-success)]" : "text-[var(--sa-danger)]")}>
                    {marginPct != null ? `${marginPct >= 0 ? "+" : ""}${marginPct.toFixed(1)}%` : "—"}
                  </td>
                  <td className="px-3 py-2 font-mono text-[var(--sa-text-secondary)]">{sampleFee > 0 ? `$${sampleFee.toFixed(2)}` : "—"}</td>
                  <td className="px-3 py-2 font-mono text-[var(--sa-text-secondary)]">{sampleCost > 0 ? `$${sampleCost.toFixed(2)}` : "—"}</td>
                  <td className={cn("px-3 py-2 font-mono font-semibold", sampleMargin == null ? "text-[var(--sa-text-tertiary)]" : sampleMargin >= 0 ? "text-[var(--sa-success)]" : "text-[var(--sa-danger)]")}>
                    {sampleMargin != null ? `${sampleMargin >= 0 ? "+" : ""}$${sampleMargin.toFixed(2)}` : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
          {products.length > 1 && (() => {
            const totalSampleFees = products.reduce((s, p) => s + (p.sample_fee_usd ?? 0), 0);
            const totalSampleCosts = products.reduce((s, p) => s + (p.sample_cost_usd ?? 0), 0);
            const totalSampleMargin = totalSampleFees - totalSampleCosts;
            const hasSampling = products.some(p => p.sample_fee_usd != null || p.sample_cost_usd != null);
            if (!hasSampling) return null;
            return (
              <tfoot className="border-t-2 border-[var(--sa-border-strong)] bg-[var(--sa-bg)]">
                <tr>
                  <td colSpan={5} className="px-3 py-2 text-[11px] font-semibold text-[var(--sa-text-secondary)]">Sampling totals</td>
                  <td className="px-3 py-2 font-mono text-[11px] font-semibold text-[var(--sa-text-primary)]">${totalSampleFees.toFixed(2)}</td>
                  <td className="px-3 py-2 font-mono text-[11px] font-semibold text-[var(--sa-text-primary)]">${totalSampleCosts.toFixed(2)}</td>
                  <td className={cn("px-3 py-2 font-mono text-[11px] font-bold", totalSampleMargin >= 0 ? "text-[var(--sa-success)]" : "text-[var(--sa-danger)]")}>
                    {totalSampleMargin >= 0 ? "+" : ""}${totalSampleMargin.toFixed(2)}
                  </td>
                </tr>
              </tfoot>
            );
          })()}
        </table>
      </div>
    </div>
  );
}

function PLView({ costs, projects, clients, products }: { costs: Cost[]; projects: Project[]; clients: Client[]; products: Product[] }) {
  const [selectedProjId, setSelectedProjId] = useState<string | null>(null);
  const fmt = (v: number) => `$${v.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
  const usd = (v: number, sign = false) => `${sign && v > 0 ? "+" : ""}$${Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}${sign && v < 0 ? " loss" : ""}`;

  const byProject = projects.map((proj) => {
    const pc = costs.filter((c) => c.project_id === proj.id);
    const pp = products.filter((p) => p.project_id === proj.id);
    const revenue    = pc.filter((c) => c.direction === "in").reduce((s, c) => s + c.amount_gbp, 0);
    const cogs       = pc.filter((c) => c.direction === "out" && c.cost_type === "cogs").reduce((s, c) => s + c.amount_gbp, 0);
    // Everything out that is not a cost of the goods, rather than only
    // rows literally marked "operating". A row carrying anything else
    // — or nothing — fell into neither bucket and vanished from the
    // net here while still counting against the collection everywhere
    // else. revenue - cogs - operating is now always received - spent.
    const operating  = pc.filter((c) => c.direction === "out" && c.cost_type !== "cogs").reduce((s, c) => s + c.amount_gbp, 0);
    const gross      = revenue - cogs;
    const net        = gross - operating;
    const margin     = revenue > 0 ? (gross / revenue) * 100 : null;
    const sampleFees  = pp.reduce((s, p) => s + (p.sample_fee_usd ?? 0), 0);
    const sampleCosts = pp.reduce((s, p) => s + (p.sample_cost_usd ?? 0), 0);
    const sampleMargin = sampleFees - sampleCosts;
    const clientName = clients.find((c) => c.id === proj.client_id)?.name ?? "";
    return { proj, clientName, revenue, cogs, operating, gross, net, margin, sampleFees, sampleCosts, sampleMargin, products: pp };
  }).filter((r) => r.revenue + r.cogs + r.operating + r.sampleFees + r.sampleCosts > 0);

  const totals = byProject.reduce((acc, r) => ({
    revenue: acc.revenue + r.revenue, cogs: acc.cogs + r.cogs,
    operating: acc.operating + r.operating, gross: acc.gross + r.gross, net: acc.net + r.net,
    sampleFees: acc.sampleFees + r.sampleFees, sampleCosts: acc.sampleCosts + r.sampleCosts,
    sampleMargin: acc.sampleMargin + r.sampleMargin,
  }), { revenue: 0, cogs: 0, operating: 0, gross: 0, net: 0, sampleFees: 0, sampleCosts: 0, sampleMargin: 0 });

  const TH = ({ c, right }: { c: string; right?: boolean }) => (
    <th className={cn("px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-[var(--sa-text-tertiary)] whitespace-nowrap", right ? "text-right" : "text-left")}>{c}</th>
  );
  const TD = ({ v, bold, pos }: { v: string; bold?: boolean; pos?: boolean }) => {
    const val = parseFloat(v.replace(/[^-\d.]/g, ""));
    return (
      <td className={cn("px-3 py-3 font-mono text-[12px] text-right whitespace-nowrap",
        bold ? "font-semibold text-[var(--sa-text-primary)]" : "text-[var(--sa-text-secondary)]",
        pos && (val < 0 ? "text-[var(--sa-danger)]" : "text-[var(--sa-success)]")
      )}>{v}</td>
    );
  };

  return (
    <div className="px-6 pb-6 flex flex-col gap-5 overflow-y-auto">
      {/* Summary cards — 8 across */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4">
        {[
          { label: "Revenue",      value: fmt(totals.revenue),      sub: "Agency fees in",            pos: false },
          { label: "COGS",         value: fmt(totals.cogs),         sub: "Billable production costs",  pos: false },
          { label: "Gross profit", value: fmt(totals.gross),        sub: totals.revenue > 0 ? `${((totals.gross/totals.revenue)*100).toFixed(0)}% margin` : "—", pos: true },
          { label: "Operating",    value: fmt(totals.operating),    sub: "Internal overhead",          pos: false },
          { label: "Net profit",   value: fmt(totals.net),          sub: "After all costs",            pos: true },
          { label: "Sample fees",  value: usd(totals.sampleFees),   sub: "Charged to clients (USD)",   pos: false },
          { label: "Sample costs", value: usd(totals.sampleCosts),  sub: "Internal sample spend (USD)", pos: false },
          { label: "Sample P&L",   value: usd(totals.sampleMargin, true), sub: totals.sampleFees > 0 ? `${((totals.sampleMargin/totals.sampleFees)*100).toFixed(0)}% margin` : "—", pos: true },
        ].map(({ label, value, sub, pos }) => {
          const val = parseFloat(value.replace(/[^-\d.]/g, ""));
          return (
            <div key={label} className="rounded-xl border border-[var(--sa-border)] bg-[var(--sa-window)] p-4">
              <p className="text-[10px] uppercase tracking-wider text-[var(--sa-text-tertiary)]">{label}</p>
              <p className={cn("mt-1 font-mono text-[16px] font-semibold", pos ? (val < 0 ? "text-[var(--sa-danger)]" : "text-[var(--sa-success)]") : "text-[var(--sa-text-primary)]")}>{value}</p>
              <p className="text-[10px] text-[var(--sa-text-tertiary)] mt-0.5">{sub}</p>
            </div>
          );
        })}
      </div>

      {/* Per-collection table with drill-down */}
      <div className="rounded-xl border border-[var(--sa-border)] overflow-hidden bg-[var(--sa-window)]">
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-[var(--sa-border)] bg-[var(--sa-bg)]">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sa-text-secondary)]">By Collection</span>
          <span className="text-[10px] text-[var(--sa-text-tertiary)]">Click a row to drill down into products</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead className="bg-[var(--sa-bg)] border-b border-[var(--sa-border)]">
              <tr>
                <TH c="" /><TH c="Collection" /><TH c="Client" />
                <TH c="Revenue" right /><TH c="COGS" right /><TH c="Gross" right /><TH c="GM%" right />
                <TH c="Sample P&L" right /><TH c="Operating" right /><TH c="Net" right />
              </tr>
            </thead>
            {byProject.map(({ proj, clientName, revenue, cogs, gross, operating, net, margin, sampleMargin, products: projProducts }, i) => (
              <tbody key={proj.id}>
                <tr
                  onClick={() => setSelectedProjId(selectedProjId === proj.id ? null : proj.id)}
                  className={cn("border-b border-[var(--sa-border)] cursor-pointer transition-colors",
                    selectedProjId === proj.id ? "bg-[var(--sa-selected)]" : i % 2 === 1 ? "bg-[var(--sa-bg)]/50 hover:bg-[var(--sa-hover)]" : "hover:bg-[var(--sa-hover)]"
                  )}
                >
                  <td className="px-3 py-3">
                    <motion.div animate={{ rotate: selectedProjId === proj.id ? 90 : 0 }} transition={{ duration: 0.15 }}>
                      <ChevronRight size={13} className="text-[var(--sa-text-tertiary)]" />
                    </motion.div>
                  </td>
                  <td className="px-3 py-3 text-[12px] font-medium text-[var(--sa-text-primary)] whitespace-nowrap">{proj.name}</td>
                  <td className="px-3 py-3 text-[12px] text-[var(--sa-text-secondary)] whitespace-nowrap">{clientName}</td>
                  <TD v={fmt(revenue)} />
                  <TD v={fmt(cogs)} />
                  <TD v={fmt(gross)} pos />
                  <td className={cn("px-3 py-3 font-mono text-[12px] text-right", margin !== null && margin < 0 ? "text-[var(--sa-danger)]" : "text-[var(--sa-success)]")}>
                    {margin !== null ? `${margin.toFixed(0)}%` : "—"}
                  </td>
                  <td className={cn("px-3 py-3 font-mono text-[12px] text-right font-semibold",
                    sampleMargin === 0 && projProducts.every(p => p.sample_fee_usd == null && p.sample_cost_usd == null)
                      ? "text-[var(--sa-text-tertiary)]"
                      : sampleMargin >= 0 ? "text-[var(--sa-success)]" : "text-[var(--sa-danger)]"
                  )}>
                    {projProducts.some(p => p.sample_fee_usd != null || p.sample_cost_usd != null) ? usd(sampleMargin, true) : "—"}
                  </td>
                  <TD v={fmt(operating)} />
                  <TD v={fmt(net)} pos bold />
                </tr>
                {selectedProjId === proj.id && (
                  <tr>
                    <td colSpan={10} className="bg-[var(--sa-bg)] px-4 py-3 border-b border-[var(--sa-border)]">
                      <ProductDrillDown products={projProducts} />
                    </td>
                  </tr>
                )}
              </tbody>
            ))}
            <tfoot className="bg-[var(--sa-bg)] border-t-2 border-[var(--sa-border-strong)]">
              <tr>
                <td colSpan={3} className="px-4 py-3 text-[12px] font-semibold text-[var(--sa-text-secondary)]">Total</td>
                <TD v={fmt(totals.revenue)} bold />
                <TD v={fmt(totals.cogs)} bold />
                <TD v={fmt(totals.gross)} pos bold />
                <td className={cn("px-3 py-3 font-mono text-[12px] text-right font-semibold", totals.revenue > 0 && (totals.gross/totals.revenue) < 0 ? "text-[var(--sa-danger)]" : "text-[var(--sa-success)]")}>
                  {totals.revenue > 0 ? `${((totals.gross/totals.revenue)*100).toFixed(0)}%` : "—"}
                </td>
                <td className={cn("px-3 py-3 font-mono text-[12px] text-right font-bold", totals.sampleMargin >= 0 ? "text-[var(--sa-success)]" : "text-[var(--sa-danger)]")}>
                  {usd(totals.sampleMargin, true)}
                </td>
                <TD v={fmt(totals.operating)} bold />
                <TD v={fmt(totals.net)} pos bold />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Cost Tracker.
//
// The ledger, and deliberately only the ledger. Finance is the
// dashboard now; this is where a cost gets filed, corrected and
// receipted, so it is built to be scanned rather than admired:
// one row a line, figures right-aligned and tabular, direction
// carried by the sign and the colour rather than by an icon.
//
// Grouped by month with the month's own subtotal in its header,
// because "what did December actually cost" is the question this
// screen gets asked, and it used to require adding the rows up by
// eye. Project grouping went with it — the project filter and the
// client · project column answer the same question without
// fragmenting the chronology.
//
// The by-project view is still here, one tab across, because the
// product-level detail in it has no other home on this screen.
// ─────────────────────────────────────────────────────────────

export function CostsPageClient({ costs, clients, projects, products, receiptCostIds }: Props) {
  const router = useRouter();
  const [tab, setTab] = useState<"ledger" | "projects">("ledger");
  const [search, setSearch] = useState("");
  const [flow, setFlow] = useState<"all" | "in" | "out">("all");
  const [filterProject, setFilterProject] = useState<string>("all");
  const [filterClient, setFilterClient] = useState<string>("all");
  const [filterCategory, setFilterCategory] = useState<string>("all");
  // Everything, from the first paint. This opened on the last 90 days,
  // which is a filter nobody chose: the four tiles above the ledger
  // totalled only the rows that window happened to include, and
  // "Show older entries" made every figure jump. A total should be the
  // whole truth until somebody narrows it on purpose.
  const [range, setRange] = useState<"90" | "365" | "all">("all");
  const [showDeleted, setShowDeleted] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editingCost, setEditingCost] = useState<Cost | null>(null);
  const [deletingCost, setDeletingCost] = useState<Cost | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [receiptsFor, setReceiptsFor] = useState<Cost | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);

  const hasReceipt = useMemo(() => new Set(receiptCostIds), [receiptCostIds]);
  const deletedCount = costs.filter((c) => c.deleted_at).length;

  const projectName = useMemo(() => new Map(projects.map((p) => [p.id, p.name])), [projects]);
  const clientName = useMemo(() => new Map(clients.map((c) => [c.id, c.name])), [clients]);

  /** The client on an entry, directly or through its project. */
  function clientOf(c: Cost): string | null {
    if (c.client_id) return c.client_id;
    const p = projects.find((x) => x.id === c.project_id);
    return p?.client_id ?? null;
  }

  async function handleConfirmDelete() {
    if (!deletingCost) return;
    setDeleting(true);
    const res = await softDeleteCost(deletingCost.id, deleteReason || null);
    setDeleting(false);
    if (!res.success) {
      alert(`Couldn't delete: ${res.error ?? "unknown error"}`);
      return;
    }
    setDeletingCost(null);
    setDeleteReason("");
    router.refresh();
  }

  async function handleRestore(cost: Cost) {
    setRestoringId(cost.id);
    const res = await restoreCost(cost.id);
    setRestoringId(null);
    if (!res.success) {
      alert(`Couldn't restore: ${res.error ?? "unknown error"}`);
      return;
    }
    router.refresh();
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const cutoff =
      range === "all" ? null : Date.now() - Number(range) * 86_400_000;

    return costs
      .filter((c) => (showDeleted ? Boolean(c.deleted_at) : !c.deleted_at))
      .filter((c) => (flow === "all" ? true : c.direction === flow))
      .filter((c) => filterProject === "all" || c.project_id === filterProject)
      .filter((c) => filterCategory === "all" || c.category === filterCategory)
      .filter((c) => filterClient === "all" || clientOf(c) === filterClient)
      .filter((c) => (cutoff === null ? true : new Date(c.date_paid).getTime() >= cutoff))
      .filter((c) => {
        if (!q) return true;
        const cid = clientOf(c);
        return [
          c.description,
          c.paid_by,
          categoryLabel(c.category),
          c.project_id ? projectName.get(c.project_id) : "",
          cid ? clientName.get(cid) : "",
          String(Math.round(c.amount_gbp)),
          // The figure on the invoice is the one people remember, so a
          // yuan entry has to be findable by its yuan amount too.
          isForeign(c.currency) ? String(Math.round(c.amount)) : "",
          isForeign(c.currency) ? c.currency : "",
        ]
          .filter(Boolean)
          .some((s) => String(s).toLowerCase().includes(q));
      })
      .sort((a, b) => b.date_paid.localeCompare(a.date_paid));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [costs, search, flow, filterProject, filterCategory, filterClient, range, showDeleted, projects, projectName, clientName]);

  /**
   * Whether anything is narrowing the ledger right now.
   *
   * Drives the caption under each total, so a figure never claims to
   * be the whole picture while a filter is quietly trimming it — and
   * never hedges when it is in fact everything.
   */
  const filtersOn =
    search.trim() !== "" ||
    flow !== "all" ||
    filterProject !== "all" ||
    filterCategory !== "all" ||
    filterClient !== "all" ||
    range !== "all";

  function clearFilters() {
    setSearch("");
    setFlow("all");
    setFilterProject("all");
    setFilterCategory("all");
    setFilterClient("all");
    setRange("all");
  }

  const scope = filtersOn ? "in this view" : "everything, all time";

  const received = filtered.filter((c) => c.direction === "in").reduce((s, c) => s + c.amount_gbp, 0);
  const spent = filtered.filter((c) => c.direction === "out").reduce((s, c) => s + c.amount_gbp, 0);
  const noReceipt = filtered.filter((c) => c.direction === "out" && !hasReceipt.has(c.id));
  const noReceiptTotal = noReceipt.reduce((s, c) => s + c.amount_gbp, 0);

  /** Newest month first, each with what it took in and what it cost. */
  const months = useMemo(() => {
    const map = new Map<string, Cost[]>();
    for (const c of filtered) {
      const key = c.date_paid.slice(0, 7);
      const rows = map.get(key) ?? [];
      rows.push(c);
      map.set(key, rows);
    }
    return [...map.entries()].map(([key, rows]) => ({
      key,
      label: new Date(`${key}-15T12:00:00Z`).toLocaleDateString("en-GB", {
        month: "long",
        year: "numeric",
      }),
      rows,
      received: rows.filter((c) => c.direction === "in").reduce((s, c) => s + c.amount_gbp, 0),
      spent: rows.filter((c) => c.direction === "out").reduce((s, c) => s + c.amount_gbp, 0),
    }));
  }, [filtered]);

  // Only the categories actually in use, in the list's own order
  // rather than whatever order the rows happened to arrive in.
  const inUse = new Set(costs.map((c) => String(c.category)));
  const categories = [
    ...COST_CATEGORIES.map((c) => c.key).filter((k) => inUse.has(k)),
    ...[...inUse].filter((k) => !costCategoryMeta(k)).sort(),
  ];

  /**
   * The current view, as a file.
   *
   * Built in the browser from the rows already on screen rather than
   * asked of the server, so what downloads is exactly what is being
   * looked at — filters, date range and all.
   */
  function exportCsv() {
    const head = ["Date", "Direction", "Description", "Category", "Client", "Project", "Amount USD", "Currency", "Original amount", "Rate used", "Paid by", "Receipt"];
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [head.map(esc).join(",")];
    for (const c of filtered) {
      const cid = clientOf(c);
      lines.push(
        [
          c.date_paid,
          c.direction === "in" ? "received" : "spent",
          c.description,
          categoryLabel(c.category),
          cid ? (clientName.get(cid) ?? "") : "",
          c.project_id ? (projectName.get(c.project_id) ?? "") : "",
          (c.direction === "in" ? 1 : -1) * c.amount_gbp,
          c.currency,
          c.amount,
          c.fx_rate,
          c.paid_by,
          hasReceipt.has(c.id) ? "yes" : "no",
        ]
          .map(esc)
          .join(","),
      );
    }
    const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `cost-tracker-${todayLocal()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="shrink-0">
        <Toolbar
          back="/finance"
          crumbs={[{ label: "Finance", href: "/finance" }, { label: "Cost Tracker" }]}
          actions={
            <div className="flex shrink-0 items-center gap-2">
              <button type="button" onClick={exportCsv} className="mac-button">
                Export
              </button>
              <button
                type="button"
                onClick={() => setShowModal(true)}
                className="mac-button mac-button-primary"
              >
                Add entry
              </button>
            </div>
          }
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 pt-4 pb-12 sm:px-6">
          <header className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-[24px] leading-tight font-semibold tracking-[-0.01em] text-[var(--sa-text-primary)]">
                Cost Tracker
              </h1>
              <p className="mt-0.5 text-[13px] text-[var(--sa-text-tertiary)]">
                {tab === "ledger"
                  ? "The ledger. Every dollar received and spent, newest first."
                  : "The same entries, grouped by project, with the styles underneath."}
              </p>
            </div>
            <SegmentedControl
              value={tab}
              onChange={setTab}
              options={[
                { value: "ledger", label: "Ledger" },
                { value: "projects", label: "By project" },
              ]}
            />
          </header>

          {tab === "projects" ? (
            <PLView costs={costs} projects={projects} clients={clients} products={products} />
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <FilterSearch
                  value={search}
                  onChange={setSearch}
                  placeholder="Search description, client, amount"
                  className="w-full sm:w-[280px]"
                />
                <SegmentedControl
                  value={flow}
                  onChange={setFlow}
                  options={[
                    { value: "all", label: "All" },
                    { value: "in", label: "Received" },
                    { value: "out", label: "Spent" },
                  ]}
                />
                <FilterSelect
                  label="Category"
                  value={filterCategory}
                  onChange={setFilterCategory}
                  options={[
                    { value: "all", label: "all" },
                    ...categories.map((c) => ({ value: c, label: categoryLabel(c) })),
                  ]}
                />
                <FilterSelect
                  label="Client"
                  value={filterClient}
                  onChange={setFilterClient}
                  options={[
                    { value: "all", label: "all" },
                    ...clients.map((c) => ({ value: c.id, label: c.name })),
                  ]}
                />
                <FilterSelect
                  label="Project"
                  value={filterProject}
                  onChange={setFilterProject}
                  options={[
                    { value: "all", label: "all" },
                    ...projects.map((p) => ({ value: p.id, label: p.name })),
                  ]}
                />
                <FilterSelect
                  label="Showing"
                  value={range}
                  onChange={setRange}
                  options={[
                    { value: "all", label: "everything" },
                    { value: "90", label: "last 90 days" },
                    { value: "365", label: "last 12 months" },
                  ]}
                />
                {/* Only while something is narrowing the figures, so
                    the way back is next to what caused it. */}
                {filtersOn && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="text-[12.5px] font-medium text-[var(--sa-accent)] hover:underline"
                  >
                    Clear filters
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-2.5">
                <Tile label="Received" value={usd(received)} note={scope} tone={received > 0 ? "good" : undefined} />
                <Tile label="Spent" value={usd(spent)} note={scope} />
                <Tile
                  label="Net"
                  value={usd(received - spent)}
                  note="received less spent"
                  tone={received - spent > 0 ? "good" : received - spent < 0 ? "bad" : undefined}
                />
                <Tile
                  label="No receipt"
                  value={`${noReceipt.length} ${noReceipt.length === 1 ? "entry" : "entries"}`}
                  note={`${usd(noReceiptTotal)} spent`}
                />
              </div>

              {/* Only while there is something to put right, and never
                  over the deleted list, where nothing is being fixed. */}
              {!showDeleted && <FxRepairPanel />}

              {showDeleted && (
                <p className="rounded-[var(--sa-r-panel)] border border-[var(--sa-border)] bg-[var(--sa-window)] px-3.5 py-2.5 text-[12.5px] text-[var(--sa-text-secondary)]">
                  You are looking at deleted entries. They are out of every total on every screen.{" "}
                  <button
                    type="button"
                    onClick={() => setShowDeleted(false)}
                    className="font-medium text-[var(--sa-accent)] hover:underline"
                  >
                    Back to the ledger
                  </button>
                </p>
              )}

              {filtered.length === 0 ? (
                <MoneyEmpty
                  title={showDeleted ? "Nothing has been deleted" : "No entries match"}
                  line={
                    showDeleted
                      ? "Deleted entries are kept here so a mistake can be undone."
                      : "Widen the filters or the date range, or file the first entry."
                  }
                  actions={
                    <button
                      type="button"
                      onClick={() => setShowModal(true)}
                      className="mac-button mac-button-primary"
                    >
                      Add entry
                    </button>
                  }
                />
              ) : (
                <Panel>
                  {/* Column headers, desktop only — on a phone the row
                      reads as two lines of sentence and needs none. */}
                  <div className={cn(LEDGER_GRID, "hidden px-4 py-2.5 sm:grid")}>
                    <span className={CH}>Paid</span>
                    <span className={CH}>Description</span>
                    <span className={CH}>Category</span>
                    <span className={CH}>Client · Project</span>
                    <span className={CH}>Receipt</span>
                    <span className={cn(CH, "text-right")}>Amount</span>
                    <span />
                  </div>

                  {months.map((m) => (
                    <div key={m.key}>
                      <div className="flex items-center gap-3 border-t border-[var(--sa-border)] bg-[var(--sa-bg)] px-4 py-2">
                        <span className="text-[12.5px] font-semibold text-[var(--sa-text-primary)]">
                          {m.label}
                        </span>
                        <span className="sa-nums ml-auto text-right text-[12px] text-[var(--sa-text-tertiary)]">
                          {m.received > 0 && (
                            <>
                              received{" "}
                              <span style={{ color: "var(--sa-success)" }}>+{usd(m.received)}</span>
                            </>
                          )}
                          {m.received > 0 && m.spent > 0 ? " · " : ""}
                          {m.spent > 0 && <>spent -{usd(m.spent)}</>}
                        </span>
                      </div>
                      {m.rows.map((cost) => (
                        <LedgerRow
                          key={cost.id}
                          cost={cost}
                          client={(() => {
                            const cid = clientOf(cost);
                            return cid ? (clientName.get(cid) ?? null) : null;
                          })()}
                          project={cost.project_id ? (projectName.get(cost.project_id) ?? null) : null}
                          hasReceipt={hasReceipt.has(cost.id)}
                          menuOpen={menuFor === cost.id}
                          restoring={restoringId === cost.id}
                          onMenu={() => setMenuFor(menuFor === cost.id ? null : cost.id)}
                          onCloseMenu={() => setMenuFor(null)}
                          onReceipt={() => { setMenuFor(null); setReceiptsFor(cost); }}
                          onEdit={() => { setMenuFor(null); setEditingCost(cost); }}
                          onDelete={() => { setMenuFor(null); setDeletingCost(cost); setDeleteReason(""); }}
                          onRestore={() => { setMenuFor(null); handleRestore(cost); }}
                        />
                      ))}
                    </div>
                  ))}
                </Panel>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <span className="flex-1" />
                {deletedCount > 0 && !showDeleted && (
                  <button
                    type="button"
                    onClick={() => setShowDeleted(true)}
                    className="text-[12.5px] text-[var(--sa-text-tertiary)] hover:text-[var(--sa-accent)]"
                  >
                    Deleted entries · {deletedCount}
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Add Entry */}
      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="max-w-lg bg-[var(--sa-window)]">
          <DialogHeader>
            <DialogTitle className="text-[var(--sa-text-primary)]">Add an entry</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 pt-2">
            <AddCostForm
              projects={projects}
              products={products}
              clients={clients}
              onClose={() => setShowModal(false)}
            />
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Entry */}
      <Dialog open={!!editingCost} onOpenChange={(open) => { if (!open) setEditingCost(null); }}>
        <DialogContent className="max-w-lg bg-[var(--sa-window)]">
          <DialogHeader>
            <DialogTitle className="text-[var(--sa-text-primary)]">Edit this entry</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 pt-2">
            {editingCost && (
              <EditCostForm
                /* Keyed so opening a second entry builds a fresh form.
                   Without it React could reuse the boxes, and a form
                   still holding the previous entry's amount is a wrong
                   figure waiting to be saved. */
                key={editingCost.id}
                cost={editingCost}
                projects={projects}
                products={products}
                clients={clients}
                onClose={() => setEditingCost(null)}
              />
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Receipts */}
      <Dialog open={!!receiptsFor} onOpenChange={(open) => { if (!open) setReceiptsFor(null); }}>
        <DialogContent className="max-w-md bg-[var(--sa-window)]">
          <DialogHeader>
            <DialogTitle className="text-[var(--sa-text-primary)]">Receipt</DialogTitle>
          </DialogHeader>
          {receiptsFor && (
            <div className="grid min-w-0 gap-3 pt-1">
              <div className="rounded-[var(--sa-r-panel)] border border-[var(--sa-border)] bg-[var(--sa-bg)] px-3 py-2 text-[12.5px]">
                <p className="font-medium text-[var(--sa-text-primary)]">
                  {receiptsFor.description || "(no description)"}
                </p>
                <p className="sa-nums mt-0.5 text-[12px] text-[var(--sa-text-tertiary)]">
                  {formatDate(receiptsFor.date_paid)} ·{" "}
                  {receiptsFor.direction === "in" ? "+" : "-"}
                  {usd(receiptsFor.amount_gbp)} · {receiptsFor.paid_by}
                </p>
              </div>
              {/* Keyed on the entry so switching rows without closing the
                  dialog reloads the list instead of showing the last one. */}
              <CostReceipts key={receiptsFor.id} costId={receiptsFor.id} />
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <Dialog
        open={!!deletingCost}
        onOpenChange={(open) => { if (!open && !deleting) { setDeletingCost(null); setDeleteReason(""); } }}
      >
        <DialogContent className="max-w-md bg-[var(--sa-window)]">
          <DialogHeader>
            <DialogTitle className="text-[var(--sa-text-primary)]">Delete this entry?</DialogTitle>
          </DialogHeader>
          {deletingCost && (
            <div className="grid gap-3 pt-1">
              <div className="rounded-[var(--sa-r-panel)] border border-[var(--sa-border)] bg-[var(--sa-bg)] px-3 py-2 text-[12.5px]">
                <p className="font-medium text-[var(--sa-text-primary)]">
                  {deletingCost.description || "(no description)"}
                </p>
                <p className="sa-nums mt-0.5 text-[12px] text-[var(--sa-text-tertiary)]">
                  {formatDate(deletingCost.date_paid)} ·{" "}
                  {deletingCost.direction === "in" ? "+" : "-"}
                  {usd(deletingCost.amount_gbp)}
                </p>
              </div>
              <p className="text-[12.5px] text-[var(--sa-text-secondary)]">
                It comes out of every total on every screen, but it is kept, so this can be undone.
                Deleted entries are at the bottom of the ledger.
              </p>
              <div>
                <label className="mb-1 block text-[11px] font-semibold tracking-[0.07em] text-[var(--sa-text-tertiary)] uppercase">
                  Why, if you want a note
                </label>
                <input
                  value={deleteReason}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  placeholder="Duplicate entry, wrong amount, posted by mistake…"
                  className="w-full rounded-[var(--sa-r-field)] border border-[var(--sa-border)] bg-[var(--sa-bg)] px-3 py-2 text-[13px] text-[var(--sa-text-primary)] outline-none focus:border-[var(--sa-accent)]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  onClick={() => { setDeletingCost(null); setDeleteReason(""); }}
                  disabled={deleting}
                  className="mac-button disabled:opacity-50"
                >
                  Keep it
                </button>
                <button
                  onClick={handleConfirmDelete}
                  disabled={deleting}
                  className="rounded-full px-3.5 text-[12.5px] font-medium text-white disabled:opacity-50"
                  style={{ background: "var(--sa-danger)", height: "var(--sa-control-h)" }}
                >
                  {deleting ? "Deleting…" : "Delete it"}
                </button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ── One line of the ledger ───────────────────────────────────

const LEDGER_GRID =
  "grid grid-cols-[58px_minmax(0,1fr)_118px_minmax(0,250px)_86px_112px_26px] items-center gap-3";

const CH = "text-[10.5px] font-semibold tracking-[0.07em] text-[var(--sa-text-tertiary)] uppercase";

function LedgerRow({
  cost,
  client,
  project,
  hasReceipt,
  menuOpen,
  restoring,
  onMenu,
  onCloseMenu,
  onReceipt,
  onEdit,
  onDelete,
  onRestore,
}: {
  cost: Cost;
  client: string | null;
  project: string | null;
  hasReceipt: boolean;
  menuOpen: boolean;
  restoring: boolean;
  onMenu: () => void;
  onCloseMenu: () => void;
  onReceipt: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onRestore: () => void;
}) {
  const deleted = Boolean(cost.deleted_at);
  const incoming = cost.direction === "in";
  // An entry paid in yuan is a yuan entry. Showing only the converted
  // dollar figure meant the ledger said -$9,576 while the edit box said
  // 68400, and people retyped the dollar figure into a box that then
  // multiplied it by the rate again.
  const foreign = isForeign(cost.currency);
  const amount = (
    <span className="inline-flex flex-col items-end leading-tight">
      <span
        className={cn("sa-nums text-[13px] font-semibold", deleted && "line-through")}
        style={{ color: incoming ? "var(--sa-success)" : "var(--sa-text-primary)" }}
      >
        {incoming ? "+" : "-"}
        {usd(cost.amount_gbp)}
      </span>
      {foreign && (
        <span
          className={cn("sa-nums text-[11px] text-[var(--sa-text-tertiary)]", deleted && "line-through")}
          title={`Paid in ${cost.currency} and converted at ${cost.fx_rate}`}
        >
          {formatCurrency(cost.amount, cost.currency)}
        </span>
      )}
    </span>
  );
  const where = [client, project].filter(Boolean).join(" · ") || "Not a project";

  const menu = menuOpen ? (
    <>
      {/* A plain backdrop rather than a focus trap: this menu holds
          three things and closing it must never be the hard part. */}
      <button
        type="button"
        aria-label="Close the menu"
        onClick={onCloseMenu}
        className="fixed inset-0 z-40 cursor-default"
      />
      <div className="absolute top-full right-0 z-50 mt-1 min-w-[170px] overflow-hidden rounded-[var(--sa-r-panel)] border border-[var(--sa-border)] bg-[var(--sa-window)] py-1 shadow-lg">
        <button type="button" onClick={onReceipt} className={MENU_ITEM}>
          {hasReceipt ? "See the receipt" : "Attach a receipt"}
        </button>
        {deleted ? (
          <button type="button" disabled={restoring} onClick={onRestore} className={MENU_ITEM}>
            {restoring ? "Putting it back…" : "Put it back"}
          </button>
        ) : (
          <>
            <button type="button" onClick={onEdit} className={MENU_ITEM}>
              Edit this entry
            </button>
            <button
              type="button"
              onClick={onDelete}
              className={cn(MENU_ITEM, "text-[var(--sa-danger)]")}
            >
              Delete it
            </button>
          </>
        )}
      </div>
    </>
  ) : null;

  const receiptCell = (
    <button
      type="button"
      onClick={onReceipt}
      className={cn(
        "flex items-center gap-1.5 text-[12.5px] whitespace-nowrap",
        hasReceipt
          ? "font-medium text-[var(--sa-accent)] hover:underline"
          : "text-[var(--sa-text-tertiary)] hover:text-[var(--sa-accent)]",
      )}
    >
      {hasReceipt && <Paperclip size={11} />}
      {hasReceipt ? "Receipt" : "Add receipt"}
    </button>
  );

  return (
    <div
      className={cn(
        "border-t border-[var(--sa-border)] hover:bg-[var(--sa-hover)]",
        deleted && "opacity-60",
      )}
    >
      {/* Desktop: one line, 38px. */}
      <div className={cn(LEDGER_GRID, "hidden min-h-[38px] px-4 py-1 sm:grid")}>
        <span className="sa-nums text-[12px] text-[var(--sa-text-tertiary)]">
          {shortDate(cost.date_paid)}
        </span>
        <span
          className={cn("truncate text-[13px] text-[var(--sa-text-primary)]", deleted && "line-through")}
          title={deleted && cost.deleted_reason ? `Deleted: ${cost.deleted_reason}` : cost.description}
        >
          {cost.description}
        </span>
        <span className="min-w-0">
          <span className="inline-block max-w-full truncate rounded-full bg-[var(--sa-chip)] px-2 py-[2px] text-[11.5px] font-medium text-[var(--sa-text-secondary)]">
            {categoryLabel(cost.category)}
          </span>
        </span>
        <span className="truncate text-[12.5px] text-[var(--sa-text-tertiary)]" title={where}>
          {where}
        </span>
        <span>{receiptCell}</span>
        <span className="text-right">{amount}</span>
        <span className="relative flex justify-end">
          <button
            type="button"
            aria-label="More for this entry"
            aria-expanded={menuOpen}
            onClick={onMenu}
            className="rounded-full px-1 text-[var(--sa-text-tertiary)] hover:text-[var(--sa-text-primary)]"
          >
            <MoreHorizontal size={15} />
          </button>
          {menu}
        </span>
      </div>

      {/* Phone: two lines, and nothing scrolls sideways. */}
      <div className="flex flex-col gap-1 px-4 py-2.5 sm:hidden">
        <div className="flex items-baseline gap-2">
          <span
            className={cn("min-w-0 flex-1 truncate text-[13px] text-[var(--sa-text-primary)]", deleted && "line-through")}
          >
            {cost.description}
          </span>
          {amount}
          <span className="relative flex">
            <button
              type="button"
              aria-label="More for this entry"
              aria-expanded={menuOpen}
              onClick={onMenu}
              className="text-[var(--sa-text-tertiary)]"
            >
              <MoreHorizontal size={15} />
            </button>
            {menu}
          </span>
        </div>
        {/* One sentence, not a row of chips: the separators belong
            inside the text so a wrap never strands a lone "·". */}
        <div className="flex flex-wrap items-center gap-x-1.5 text-[12px] text-[var(--sa-text-tertiary)]">
          <span className="sa-nums min-w-0">
            {shortDate(cost.date_paid)} · <span>{categoryLabel(cost.category)}</span> ·{" "}
            {where} ·
          </span>
          {receiptCell}
        </div>
      </div>
    </div>
  );
}

const MENU_ITEM =
  "block w-full px-3 py-1.5 text-left text-[12.5px] text-[var(--sa-text-primary)] hover:bg-[var(--sa-hover)] disabled:opacity-50";

/**
 * Today where the person is sitting.
 *
 * toISOString() is UTC, so filing an entry late in the evening west of
 * Greenwich dated it tomorrow — and an entry that lands in the next
 * month puts it in the wrong month's figures.
 */
function todayLocal(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "09 Dec" — the day is what a ledger is scanned by. */
function shortDate(d: string) {
  return new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
}

/**
 * Currency, amount, and what it comes to in dollars.
 *
 * The rate is fetched for the entry's OWN date, not today's. A
 * factory invoice paid in March was worth what it was worth in March,
 * and a ledger that re-converts itself every morning cannot be
 * reconciled against anything.
 *
 * It arrives filled in and stays editable, because a bank does not
 * give you the European Central Bank's reference rate — it gives you
 * that rate minus a spread. Whatever is in the box when the entry is
 * saved is what gets written onto the row, for good.
 */
function CurrencyFields({
  currency,
  onCurrency,
  amount,
  onAmount,
  rate,
  onRate,
  date,
  keepRate = false,
}: {
  currency: string;
  onCurrency: (v: string) => void;
  amount: string;
  onAmount: (v: string) => void;
  rate: string;
  onRate: (v: string) => void;
  date: string;
  /**
   * Leave the rate alone on first load.
   *
   * Set when editing an entry whose rate was set deliberately. Opening
   * a year-old invoice to fix a typo must not quietly re-convert it at
   * a rate nobody asked for — the live figure is still shown beside
   * it, with a button, so changing it stays a decision.
   */
  keepRate?: boolean;
}) {
  const [quote, setQuote] = useState<FxQuote | null>(null);
  const [loading, setLoading] = useState(false);
  // Once somebody types their own rate, stop overwriting it — until
  // they pick a different currency, where the old number would be
  // nonsense rather than a preference. An entry being edited starts
  // in that state, because its rate is already somebody's answer.
  const typed = useRef(keepRate);

  const foreign = currency !== BASE_CURRENCY;

  useEffect(() => {
    if (!foreign) {
      setQuote(null);
      onRate("1");
      return;
    }
    let cancelled = false;
    setLoading(true);
    lookupRate(currency, date)
      .then((q) => {
        if (cancelled) return;
        setQuote(q);
        if (!typed.current && q.rate > 0) onRate(String(Number(q.rate.toFixed(6))));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // onRate is recreated each render by both callers; depending on it
    // would refetch on every keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currency, date, foreign]);

  const amt = parseFloat(amount);
  const r = parseFloat(rate);
  const converted = Number.isFinite(amt) && Number.isFinite(r) ? toBase(amt, r) : null;
  const live = quote && quote.rate > 0 ? Number(quote.rate.toFixed(6)) : null;
  // A hair's difference is a rounding artefact, not a disagreement.
  const offLive = live != null && Number.isFinite(r) && Math.abs(r - live) > live * 0.0005;

  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Currency">
          <SelectField
            value={currency}
            onChange={(e) => {
              typed.current = false;
              onCurrency(e.target.value);
            }}
          >
            {CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.label}
              </option>
            ))}
          </SelectField>
        </Field>
        {/* The currency is in the label, not just the box beside it. The
            ledger shows dollars; this box holds whatever was actually
            paid. Saying so here is what stops somebody typing the dollar
            figure into a field that is about to multiply it by the rate. */}
        <Field label={foreign ? `Amount paid, in ${currency} *` : "Amount *"}>
          <Input
            type="number"
            min="0"
            step="0.01"
            value={amount}
            onChange={(e) => onAmount(e.target.value)}
            placeholder="0.00"
          />
        </Field>
      </div>

      {foreign && (
        <Field label={`Rate on ${date || "the day it was paid"}`}>
          <Input
            type="number"
            min="0"
            step="0.000001"
            value={rate}
            onChange={(e) => {
              typed.current = true;
              onRate(e.target.value);
            }}
            placeholder={live != null ? String(live) : ""}
          />
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] leading-snug text-[var(--sa-text-tertiary)]">
            {loading ? (
              <span>Looking up the rate…</span>
            ) : quote?.stale ? (
              <span className="text-[var(--sa-danger)]">
                Could not reach the rate service. This is an estimate — check it against your
                bank before saving.
              </span>
            ) : quote ? (
              <>
                <span>
                  {describeRate(currency, quote.rate)} · European Central Bank, {quote.asOf}
                </span>
                {offLive && (
                  <button
                    type="button"
                    onClick={() => {
                      typed.current = false;
                      onRate(String(live));
                    }}
                    className="font-medium text-[var(--sa-accent)] hover:underline"
                  >
                    Use this rate
                  </button>
                )}
              </>
            ) : null}
          </p>
          {converted != null && Number.isFinite(amt) && amt > 0 && (
            <p className="sa-nums mt-1.5 rounded-lg bg-[var(--sa-chip)] px-3 py-2 text-[12.5px] text-[var(--sa-text-primary)]">
              {formatCurrency(amt, currency)} ={" "}
              <span className="font-semibold">{usd(converted)}</span>
              <span className="text-[var(--sa-text-tertiary)]"> in the books</span>
            </p>
          )}
        </Field>
      )}
    </>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-[11px] font-semibold uppercase tracking-wide text-[var(--sa-text-tertiary)]">
        {label}
      </label>
      {children}
    </div>
  );
}

function Input({ ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cn(
        "rounded-lg border border-[var(--sa-border)] bg-[var(--sa-bg)] px-3 py-2 text-[13px] text-[var(--sa-text-primary)] placeholder:text-[var(--sa-text-tertiary)] outline-none focus:border-[var(--sa-accent)] transition-colors",
        props.className
      )}
    />
  );
}

/**
 * The category picker, grouped, from lib/cost-categories.ts.
 *
 * All three forms used to carry their own inline array, and they
 * disagreed: the payment form offered four categories, the cost form
 * seven, and `agency_fee` was in the type but in neither, so nothing
 * could ever be filed as one.
 */
function CategoryField({
  value,
  onChange,
  income,
}: {
  value: string;
  onChange: (value: string) => void;
  income?: boolean;
}) {
  const hint = costCategoryMeta(value)?.hint;
  return (
    <Field label="Category">
      <SelectField value={value} onChange={(e) => onChange(e.target.value)}>
        {costCategoryOptions({ income }).map((g) => (
          <optgroup key={g.group} label={g.group}>
            {g.items.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </optgroup>
        ))}
        {/* An entry filed before this list existed keeps its own
            category rather than being silently moved to Sampling by
            the picker defaulting to the first option. */}
        {value && !costCategoryMeta(value) && (
          <optgroup label="Already on this entry">
            <option value={value}>{categoryLabel(value)}</option>
          </optgroup>
        )}
      </SelectField>
      {hint && (
        <p className="mt-1 text-[11px] leading-snug text-[var(--sa-text-tertiary)]">{hint}</p>
      )}
    </Field>
  );
}

function SelectField({ children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className="rounded-lg border border-[var(--sa-border)] bg-[var(--sa-bg)] px-3 py-2 text-[13px] text-[var(--sa-text-primary)] outline-none focus:border-[var(--sa-accent)] transition-colors"
    >
      {children}
    </select>
  );
}

function AddCostForm({ projects, products, clients, onClose }: {
  projects: Project[];
  products: Product[];
  clients: Client[];
  onClose: () => void;
}) {
  const router = useRouter();
  const [direction, setDirection] = useState<"out" | "in">("out");
  const [projectId, setProjectId] = useState("");
  const [clientId, setClientId] = useState("");
  const [productId, setProductId] = useState("");
  const [category, setCategory] = useState("sampling");
  const [currency, setCurrency] = useState("USD");
  const [amount, setAmount] = useState("");
  const [fxRate, setFxRate] = useState("");
  const [description, setDescription] = useState("");
  const [paidBy, setPaidBy] = useState("");
  const [date, setDate] = useState(todayLocal());
  const [billable, setBillable] = useState(false);
  const [costType, setCostType] = useState<"cogs" | "operating">("operating");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Held back rather than uploaded as they are picked: the upload is
  // authorized against the expense, and cancelling this form should not
  // leave files in storage with nothing pointing at them.
  const [receiptFiles, setReceiptFiles] = useState<File[]>([]);

  const filteredProducts = products.filter((p) => !projectId || p.project_id === projectId);

  async function handleSave() {
    const amt = parseFloat(amount);
    if (!description.trim()) { setError("Give the entry a description."); return; }
    // A number box with min="0" does not stop a pasted "-500", and a
    // negative spend adds to the profit instead of taking from it.
    // Whether money came in or went out is the direction, never the sign.
    if (!Number.isFinite(amt) || amt <= 0) {
      setError("Enter an amount above zero. Received or spent is set separately.");
      return;
    }
    if (direction === "out" && !projectId) { setError("Project is required for expenses."); return; }

    setSaving(true);
    setError(null);

    // No silent 1. A blank rate on a foreign entry used to convert
    // yuan to dollars one for one, which overstated the cost fifty
    // times over and nothing on screen said so.
    const fx = parseFloat(fxRate);
    if (currency !== BASE_CURRENCY && (!Number.isFinite(fx) || fx <= 0)) {
      setError(`Enter the rate for ${currency}, or switch the currency to ${BASE_CURRENCY}.`);
      setSaving(false);
      return;
    }
    const rate = currency === BASE_CURRENCY ? 1 : fx;
    const amtGbp = toBase(amt, rate);

    const costId = `cost-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const res = await createCost({
      id: costId,
      project_id: projectId || null,
      client_id: clientId || null,
      product_id: productId || null,
      category,
      description: description.trim(),
      amount: amt,
      currency,
      fx_rate: rate,
      amount_gbp: amtGbp,
      direction,
      cost_type: direction === "in" ? "operating" : costType,
      billable_to_client: direction === "in" ? false : billable,
      paid_by: paidBy.trim() || (direction === "in" ? "Client" : "Agency"),
      date_paid: date,
    });

    if (!res.success) { setSaving(false); setError(res.error); return; }

    if (receiptFiles.length > 0) {
      const sent = await uploadReceipts(costId, receiptFiles);
      if (sent.error) {
        // The entry is saved and the number is right; only the file failed.
        // Rolling back a correct expense over a failed photo would be worse,
        // so the form stays open and says exactly what happened.
        setSaving(false);
        setError(`Entry saved, but the receipt didn't upload: ${sent.error}`);
        setReceiptFiles([]);
        router.refresh();
        return;
      }
    }

    setSaving(false);
    router.refresh();
    onClose();
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Spent or received — the same two words the rest of the money
          side uses, and no red on either. Spending is not an error:
          red is for a loss, an overdue invoice or a payment that
          failed, and painting the Spent button with it said filing a
          cost was something going wrong. */}
      <div className="flex overflow-hidden rounded-full bg-[var(--sa-chip)] p-0.5">
        {(["out", "in"] as const).map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => setDirection(d)}
            className={cn(
              "flex flex-1 items-center justify-center gap-1.5 rounded-full py-1.5 text-[12.5px] font-medium transition-colors",
              direction === d
                ? "bg-[var(--sa-window)] text-[var(--sa-text-primary)] shadow-sm"
                : "text-[var(--sa-text-secondary)] hover:text-[var(--sa-text-primary)]",
            )}
          >
            {d === "out" ? <ArrowUpRight size={13} /> : <ArrowDownLeft size={13} />}
            {d === "out" ? "Spent" : "Received"}
          </button>
        ))}
      </div>

      {direction === "out" ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Project *">
              <SelectField value={projectId} onChange={(e) => { setProjectId(e.target.value); setProductId(""); }}>
                <option value="">Select project…</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </SelectField>
            </Field>
            <Field label="Product">
              <SelectField value={productId} onChange={(e) => setProductId(e.target.value)}>
                <option value="">All products</option>
                {filteredProducts.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </SelectField>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <CategoryField value={category} onChange={setCategory} />
            <Field label="Type">
              <SelectField value={costType} onChange={(e) => setCostType(e.target.value as "cogs" | "operating")}>
                <option value="operating">Operating</option>
                <option value="cogs">COGS</option>
              </SelectField>
            </Field>
          </div>
        </>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Client">
            <SelectField value={clientId} onChange={(e) => setClientId(e.target.value)}>
              <option value="">Select client…</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </SelectField>
          </Field>
          <CategoryField value={category} onChange={setCategory} income />
        </div>
      )}

      <Field label="Description *">
        <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder={direction === "in" ? "e.g. Sample invoice R1 payment" : "e.g. DHL sample shipment — R1"} />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Date">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Paid by">
          <Input value={paidBy} onChange={(e) => setPaidBy(e.target.value)} placeholder={direction === "in" ? "Client" : "Agency"} />
        </Field>
      </div>

      <CurrencyFields
        currency={currency}
        onCurrency={setCurrency}
        amount={amount}
        onAmount={setAmount}
        rate={fxRate}
        onRate={setFxRate}
        date={date}
      />

      {direction === "out" && (
        <div className="flex items-center gap-2">
          <input type="checkbox" id="billable" checked={billable} onChange={(e) => setBillable(e.target.checked)} className="rounded accent-[var(--sa-accent)]" />
          <label htmlFor="billable" className="text-[13px] text-[var(--sa-text-secondary)]">Billable to client</label>
        </div>
      )}

      <Field label="Receipt">
        <StagedReceipts files={receiptFiles} onChange={setReceiptFiles} />
      </Field>

      {error && <p className="text-[12px] text-[var(--sa-danger)]">{error}</p>}

      <div className="flex gap-2 pt-1">
        <button onClick={onClose} className="flex-1 rounded-lg border border-[var(--sa-border)] py-2 text-[13px] text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)] transition-colors">
          Cancel
        </button>
        <button
          onClick={handleSave}
          disabled={saving}
          className={cn("flex-1 rounded-lg py-2 text-[13px] font-medium text-white hover:opacity-90 transition-opacity disabled:opacity-50",
            direction === "in" ? "bg-[var(--sa-success)]" : "bg-[var(--sa-accent)]"
          )}
        >
          {saving ? "Filing…" : direction === "in" ? "File this payment" : "File this cost"}
        </button>
      </div>
    </div>
  );
}

function EditCostForm({ cost, projects, products, clients, onClose }: {
  cost: Cost;
  projects: Project[];
  products: Product[];
  clients: Client[];
  onClose: () => void;
}) {
  const router = useRouter();
  const [category, setCategory] = useState<string>(cost.category);
  const [description, setDescription] = useState(cost.description);
  const [amount, setAmount] = useState(String(cost.amount));
  const [currency, setCurrency] = useState<string>(cost.currency);
  const [fxRate, setFxRate] = useState(String(cost.fx_rate));
  const [paidBy, setPaidBy] = useState(cost.paid_by);
  const [date, setDate] = useState(cost.date_paid);
  const [billable, setBillable] = useState(cost.billable_to_client);
  const [costType, setCostType] = useState<"cogs" | "operating">(cost.cost_type);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredProducts = products.filter((p) => !cost.project_id || p.project_id === cost.project_id);

  async function handleSave() {
    const amt = parseFloat(amount);
    if (!description.trim()) { setError("Give the entry a description."); return; }
    // A number box with min="0" does not stop a pasted "-500", and a
    // negative spend adds to the profit instead of taking from it.
    // Whether money came in or went out is the direction, never the sign.
    if (!Number.isFinite(amt) || amt <= 0) {
      setError("Enter an amount above zero. Received or spent is set separately.");
      return;
    }

    setSaving(true);
    setError(null);

    // This used to read a blank box as 1, so opening a yuan entry,
    // changing the description and saving turned ¥10,000 into
    // $10,000. Nothing on screen said it had happened.
    const fx = parseFloat(fxRate);
    if (currency !== BASE_CURRENCY && (!Number.isFinite(fx) || fx <= 0)) {
      setError(`Enter the rate for ${currency}, or switch the currency to ${BASE_CURRENCY}.`);
      setSaving(false);
      return;
    }
    const rate = currency === BASE_CURRENCY ? 1 : fx;
    const amtGbp = toBase(amt, rate);

    const res = await updateCost(cost.id, {
      category,
      description: description.trim(),
      amount: amt,
      currency,
      fx_rate: rate,
      amount_gbp: amtGbp,
      cost_type: costType,
      billable_to_client: billable,
      paid_by: paidBy.trim(),
      date_paid: date,
    });

    setSaving(false);
    if (!res.success) { setError(res.error); return; }
    router.refresh();
    onClose();
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        <CategoryField value={category} onChange={setCategory} income={cost.direction === "in"} />
        {cost.direction === "out" && (
          <Field label="Type">
            <SelectField value={costType} onChange={(e) => setCostType(e.target.value as "cogs" | "operating")}>
              <option value="operating">Operating</option>
              <option value="cogs">COGS</option>
            </SelectField>
          </Field>
        )}
      </div>

      <Field label="Description">
        <Input value={description} onChange={(e) => setDescription(e.target.value)} />
      </Field>

      <CurrencyFields
        currency={currency}
        onCurrency={setCurrency}
        amount={amount}
        onAmount={setAmount}
        rate={fxRate}
        onRate={setFxRate}
        date={date}
        /* Never re-rate an entry just because somebody opened it. Opening
           a yuan entry used to swap the rate under them, so saving an
           unrelated typo moved the figure in the ledger and nothing had
           said it would. The live rate is still shown beside the box with
           a button, and the panel at the top of the page does these in
           bulk — both of which are a decision rather than a side effect. */
        keepRate
      />

      <div className="grid grid-cols-2 gap-3">
        <Field label="Date">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Paid by">
          <Input value={paidBy} onChange={(e) => setPaidBy(e.target.value)} />
        </Field>
      </div>

      {cost.direction === "out" && (
        <div className="flex items-center gap-2">
          <input type="checkbox" id="edit-billable" checked={billable} onChange={(e) => setBillable(e.target.checked)} className="rounded accent-[var(--sa-accent)]" />
          <label htmlFor="edit-billable" className="text-[13px] text-[var(--sa-text-secondary)]">Billable to client</label>
        </div>
      )}

      {/* Attached files save themselves as they are added, so they are not
          waiting on Save Changes below. */}
      <Field label="Receipt">
        <CostReceipts costId={cost.id} />
      </Field>

      {error && <p className="text-[12px] text-[var(--sa-danger)]">{error}</p>}

      <div className="flex gap-2 pt-1">
        <button onClick={onClose} className="flex-1 rounded-lg border border-[var(--sa-border)] py-2 text-[13px] text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)] transition-colors">
          Cancel
        </button>
        <button onClick={handleSave} disabled={saving} className="flex-1 rounded-lg bg-[var(--sa-accent)] py-2 text-[13px] font-medium text-white hover:opacity-90 transition-opacity disabled:opacity-50">
          {saving ? "Saving…" : "Save Changes"}
        </button>
      </div>
    </div>
  );
}
