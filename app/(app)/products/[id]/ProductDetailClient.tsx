"use client";

import { mediaKindFor } from "@/lib/product-media";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft, ChevronDown, ChevronRight, Package,
  CheckCircle, Plus, Upload, Edit2, X, Trash2, Image as ImageIcon,
  FileText, TrendingUp, TrendingDown, DollarSign, Video, Sparkles,
} from "lucide-react";
import { StageTrack } from "@/components/shared/StageTrack";
import { StatusBadge, SampleStatusBadge } from "@/components/shared/StatusBadge";
import { UpdateItem } from "@/components/shared/UpdateItem";
import { addProductUpdate, setUpdateVisibility } from "./update-actions";
import { ProductHero } from "@/components/products/ProductHero";
import { TrafficDot } from "@/components/shared/TrafficLight";
import { cn } from "@/lib/utils";
import { createTask } from "../../tasks/actions";
import { uploadFile } from "@/lib/storage";
import type { Product, Factory, Milestone, Update, Sample, Cost, Project, Client, Stage, BomItem, DocumentItem, PriceTier, CompositionTier, ProductionVariant, ProductionSize, ProductPriceHistoryEntry, Task } from "@/lib/mock-data";
import { autoTagProduct, updateAutoTags, updateProductFields, deleteProductRow, createSampleForProduct, updateProductImages, updateProductDocuments, recordAgencyProductMedia } from "./actions";
import { imageUrl as sizedImage } from "@/lib/image-url";
import { Lightbox } from "@/components/shared/Lightbox";
import { TechPackPanel } from "@/components/products/TechPackPanel";
import { PriceChangeNotice } from "@/components/products/PriceChangeNotice";
import { pricesDiffer } from "@/lib/price-notify";
import { ProductDates } from "@/components/products/ProductDates";
import type { ProductJobSummary } from "@/app/(app)/techpacks/production-actions";

const STAGES: Stage[] = ["brief", "sourcing", "sampling", "approved", "production", "qc", "shipped"];
const CURRENCIES = ["USD", "GBP", "EUR", "CNY"];

interface Props {
  product: Product;
  factory: Factory | null;
  factories: Factory[];
  milestones: Milestone[];
  updates: Update[];
  samples: Sample[];
  costs: Cost[];
  project: Project | null;
  client: Client | null;
  priceHistory: ProductPriceHistoryEntry[];
  /** Tasks hung on this product — the Dates card treats the dated ones as its own. */
  tasks: Task[];
  /** The outsourced tech pack request, if there is one. */
  techpackJob: ProductJobSummary | null;
  /** Rendered at the end of the main column — the production log release desk. */
  productionLog?: React.ReactNode;
  /** Rendered at the top of the right column — the stage control. */
  stageSelector?: React.ReactNode;
}

function EditProductDrawer({
  product, factories, onClose, onSaved,
}: {
  product: Product; factories: Factory[]; onClose: () => void; onSaved: (p: Partial<Product>) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // Never use String(value) on a possibly-null field — it produces the literal
  // string "null" which contaminates the input and corrupts saves.
  const numStr = (v: number | null | undefined) => (v != null ? String(v) : "");
  const [form, setForm] = useState({
    name: product.name,
    category: product.category,
    stage: product.stage as Stage,
    factory_id: product.factory_id ?? "",
    moq: numStr(product.moq),
    order_qty: numStr(product.order_qty),
    target_cost_usd: numStr(product.target_cost_usd),
    quoted_cost_usd: numStr(product.quoted_cost_usd),
    quoted_cost_currency: product.quoted_cost_currency,
    lead_time_days: numStr(product.lead_time_days),
    colorways: product.colorways.join(", "),
    notes: product.notes ?? "",
    // What the RFQ sheet reads.
    style_no: product.style_no ?? "",
    size_range: product.size_range ?? "",
    fabric: product.fabric ?? "",
    composition_gsm: product.composition_gsm ?? "",
    notes_zh: product.notes_zh ?? "",
  });

  const inputCls = "w-full rounded-lg border border-[var(--sa-border)] bg-[var(--sa-bg)] px-3 py-2 text-[13px] text-[var(--sa-text-primary)] outline-none focus:border-[var(--sa-accent)] transition-colors";
  const labelCls = "block text-[10px] uppercase tracking-wide font-semibold text-[var(--sa-text-tertiary)] mb-1";

  function set(k: string, v: string) { setForm((f) => ({ ...f, [k]: v })); }

  async function handleSave() {
    if (!form.name.trim()) { setError("Name is required"); return; }
    setSaving(true); setError("");
    // Parse a numeric field. Empty / invalid input becomes null instead of 0
    // so we don't silently overwrite real prices with zero.
    const parseNum = (raw: string): number | null => {
      const t = raw.trim();
      if (!t) return null;
      const n = Number(t);
      return Number.isFinite(n) ? n : null;
    };
    const updates: any = {
      name: form.name.trim(),
      category: form.category.trim(),
      stage: form.stage,
      factory_id: form.factory_id || null,
      moq: parseNum(form.moq),
      order_qty: parseNum(form.order_qty),
      target_cost_usd: parseNum(form.target_cost_usd),
      quoted_cost_usd: parseNum(form.quoted_cost_usd),
      quoted_cost_currency: form.quoted_cost_currency,
      lead_time_days: parseNum(form.lead_time_days),
      colorways: form.colorways.split(",").map((s) => s.trim()).filter(Boolean),
      notes: form.notes?.trim() ?? "",
      style_no: form.style_no.trim() || null,
      size_range: form.size_range.trim() || null,
      fabric: form.fabric.trim() || null,
      composition_gsm: form.composition_gsm.trim() || null,
      notes_zh: form.notes_zh.trim() || null,
    };
    const res = await updateProductFields(product.id, updates as Record<string, unknown>);
    setSaving(false);
    if (!res.success) { setError(res.error); return; }
    onSaved(updates);
    onClose();
  }

  return (
    <>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onClose} className="fixed inset-0 z-40 bg-black/30" />
      <motion.aside
        initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }}
        transition={{ type: "spring", stiffness: 300, damping: 30 }}
        className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col bg-[var(--sa-window)] shadow-xl"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--sa-border)]">
          <h2 className="text-[15px] font-semibold text-[var(--sa-text-primary)]">Edit Product</h2>
          <button onClick={onClose} className="rounded-md p-1.5 text-[var(--sa-text-tertiary)] hover:bg-[var(--sa-hover)]"><X size={16} /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          <div><label className={labelCls}>Product name *</label><input className={inputCls} value={form.name} onChange={(e) => set("name", e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className={labelCls}>Category</label><input className={inputCls} value={form.category} onChange={(e) => set("category", e.target.value)} /></div>
            <div>
              <label className={labelCls}>Stage</label>
              <select className={inputCls} value={form.stage} onChange={(e) => set("stage", e.target.value)}>
                {STAGES.map((s) => <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className={labelCls}>Factory</label>
            <select className={inputCls} value={form.factory_id} onChange={(e) => set("factory_id", e.target.value)}>
              <option value="">Not assigned</option>
              {factories.map((f) => <option key={f.id} value={f.id}>{f.name} — {f.city}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className={labelCls}>MOQ (units)</label><input className={inputCls} type="number" value={form.moq} onChange={(e) => set("moq", e.target.value)} /></div>
            <div><label className={labelCls}>Order qty</label><input className={inputCls} type="number" value={form.order_qty} onChange={(e) => set("order_qty", e.target.value)} placeholder="TBD" /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className={labelCls}>Target cost (USD) · our internal target</label><input className={inputCls} type="number" step="0.01" value={form.target_cost_usd} onChange={(e) => set("target_cost_usd", e.target.value)} /></div>
            <div><label className={labelCls}>Price to client · what we quote</label><input className={inputCls} type="number" step="0.01" value={form.quoted_cost_usd} onChange={(e) => set("quoted_cost_usd", e.target.value)} placeholder="TBD" /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Price currency</label>
              <select className={inputCls} value={form.quoted_cost_currency} onChange={(e) => set("quoted_cost_currency", e.target.value)}>
                {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div><label className={labelCls}>Lead time (days)</label><input className={inputCls} type="number" value={form.lead_time_days} onChange={(e) => set("lead_time_days", e.target.value)} /></div>
          </div>
          <div><label className={labelCls}>Colorways (comma separated)</label><input className={inputCls} value={form.colorways} onChange={(e) => set("colorways", e.target.value)} placeholder="White, Black, Navy" /></div>
          <div><label className={labelCls}>Notes</label><textarea className={inputCls + " resize-none"} rows={3} value={form.notes} onChange={(e) => set("notes", e.target.value)} /></div>

          <div className="border-t border-[var(--sa-border)] pt-3">
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-[var(--sa-text-tertiary)]">
              For the RFQ sheet
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div><label className={labelCls}>Style no.</label><input className={inputCls} value={form.style_no} onChange={(e) => set("style_no", e.target.value)} placeholder="SA-1001" /></div>
              <div><label className={labelCls}>Size</label><input className={inputCls} value={form.size_range} onChange={(e) => set("size_range", e.target.value)} placeholder="S / M / L / XL" /></div>
              <div><label className={labelCls}>Fabric</label><input className={inputCls} value={form.fabric} onChange={(e) => set("fabric", e.target.value)} placeholder="Brushed cotton twill" /></div>
              <div><label className={labelCls}>Composition &amp; GSM</label><input className={inputCls} value={form.composition_gsm} onChange={(e) => set("composition_gsm", e.target.value)} placeholder="100% cotton · 320gsm" /></div>
            </div>
            <div className="mt-3">
              <label className={labelCls}>Notes in Chinese</label>
              <textarea className={inputCls + " resize-none"} rows={2} value={form.notes_zh} onChange={(e) => set("notes_zh", e.target.value)} placeholder="明线用同色线。" />
              <p className="mt-1 text-[11px] text-[var(--sa-text-tertiary)]">
                Sits above the English note in the same cell, so the factory reads both.
              </p>
            </div>
          </div>
          {error && <p className="text-[12px] text-[var(--sa-warning)]">{error}</p>}
        </div>
        <div className="flex gap-2 px-5 py-4 border-t border-[var(--sa-border)]">
          <button onClick={onClose} className="flex-1 rounded-lg border border-[var(--sa-border)] py-2 text-[13px] text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)] transition-colors">Cancel</button>
          <button onClick={handleSave} disabled={saving} className="flex-1 rounded-lg bg-[var(--sa-accent)] py-2 text-[13px] font-medium text-white hover:opacity-90 disabled:opacity-60 transition-opacity">
            {saving ? "Saving…" : "Save Changes"}
          </button>
        </div>
      </motion.aside>
    </>
  );
}

const EXCLUSION_REASONS = [
  "Sample didn't meet standard",
  "Did not qualify for production",
  "Not ready",
  "Not added to production",
  "Cancelled by client",
] as const;

function ExcludeProductModal({
  productName, saving, onCancel, onConfirm,
}: {
  productName: string;
  saving: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [selected, setSelected] = useState<string>(EXCLUSION_REASONS[0]);
  const [custom, setCustom] = useState("");
  const usingCustom = selected === "__custom__";
  const reason = usingCustom ? custom.trim() : selected;
  const canSubmit = !!reason && !saving;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onCancel} className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.96 }}
        className="relative z-10 w-full max-w-md rounded-2xl bg-[var(--sa-window)] border border-[var(--sa-border)] shadow-2xl p-6"
      >
        <h2 className="text-[15px] font-semibold text-[var(--sa-text-primary)] mb-1">Exclude from production</h2>
        <p className="text-[12px] text-[var(--sa-text-secondary)] mb-1">
          <span className="font-semibold text-[var(--sa-text-primary)]">{productName}</span> will be removed from all P&L totals,
          financial estimates, and the client portal until restored.
        </p>
        <p className="text-[11px] text-[var(--sa-text-tertiary)] mb-4">
          The product itself is kept — you can restore it at any time.
        </p>

        <div className="flex flex-col gap-1.5 mb-4">
          {EXCLUSION_REASONS.map((r) => (
            <label key={r} className={cn(
              "flex items-center gap-2.5 rounded-lg border px-3 py-2 cursor-pointer transition-colors",
              selected === r ? "border-[var(--sa-accent)] bg-[var(--sa-accent)]/5" : "border-[var(--sa-border)] hover:bg-[var(--sa-hover)]",
            )}>
              <input
                type="radio"
                name="exclude-reason"
                value={r}
                checked={selected === r}
                onChange={() => setSelected(r)}
                className="accent-[var(--sa-accent)]"
              />
              <span className="text-[12px] text-[var(--sa-text-primary)]">{r}</span>
            </label>
          ))}
          <label className={cn(
            "flex items-center gap-2.5 rounded-lg border px-3 py-2 cursor-pointer transition-colors",
            usingCustom ? "border-[var(--sa-accent)] bg-[var(--sa-accent)]/5" : "border-[var(--sa-border)] hover:bg-[var(--sa-hover)]",
          )}>
            <input
              type="radio"
              name="exclude-reason"
              value="__custom__"
              checked={usingCustom}
              onChange={() => setSelected("__custom__")}
              className="accent-[var(--sa-accent)]"
            />
            <span className="text-[12px] text-[var(--sa-text-primary)] shrink-0">Other:</span>
            <input
              type="text"
              value={custom}
              onChange={(e) => {
                setCustom(e.target.value);
                if (!usingCustom) setSelected("__custom__");
              }}
              placeholder="Custom reason…"
              className="flex-1 rounded border border-[var(--sa-border)] bg-[var(--sa-bg)] px-2 py-1 text-[12px] outline-none focus:border-[var(--sa-accent)] text-[var(--sa-text-primary)]"
            />
          </label>
        </div>

        <div className="flex gap-2">
          <button
            onClick={onCancel}
            className="flex-1 rounded-lg border border-[var(--sa-border)] py-2 text-[13px] text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)] transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={() => canSubmit && onConfirm(reason)}
            disabled={!canSubmit}
            className="flex-1 rounded-lg bg-[var(--sa-warning)] py-2 text-[13px] font-medium text-white hover:opacity-90 disabled:opacity-50 transition-opacity"
          >
            {saving ? "Saving…" : "Exclude"}
          </button>
        </div>
      </motion.div>
    </div>
  );
}

/**
 * The uploader. The list itself lives on the page now, because the hero
 * gallery at the top shows the same images and an upload has to appear
 * in both — two copies of the state meant uploading a photo left the
 * gallery showing the old set until a reload.
 */
function MediaSection({ productId, images, onChange }: {
  productId: string;
  images: string[];
  onChange: (next: string[]) => void;
}) {
  const [viewing, setViewing] = useState<number | null>(null);
  const setImages = onChange;
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    setUploading(true);
    setUploadError(null);
    const newUrls: string[] = [];
    for (const file of files) {
      const path = `${productId}/${Date.now()}-${file.name}`;
      const { url, error } = await uploadFile("product-media", path, file);
      if (error) { setUploadError(error); }
      else if (url) { newUrls.push(url); }
    }
    if (newUrls.length) {
      // Record attribution first — recordAgencyProductMedia re-derives
      // products.images from product_media, so it keeps both in step.
      const media = await recordAgencyProductMedia(
        productId,
        newUrls.map((u) => ({ url: u, kind: mediaKindFor(u) })),
      );
      if (!media.success) {
        // Fall back to the plain images write so an upload is never lost.
        const updated = [...images, ...newUrls];
        const res = await updateProductImages(productId, updated);
        if (!res.success) { setUploadError(`Saved to storage but DB update failed: ${res.error}`); }
        else { setImages(updated); }
      } else {
        setImages([...images, ...newUrls]);
      }
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
  }

  async function removeImage(url: string) {
    const updated = images.filter((u) => u !== url);
    await updateProductImages(productId, updated);
    setImages(updated);
  }

  return (
    <div>
      {images.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-3">
          {images.map((url) => (
            <div key={url} className="group relative aspect-square rounded-xl overflow-hidden border border-[var(--sa-border)] bg-[var(--sa-bg)]">
              <button
                type="button"
                onClick={() => setViewing(images.indexOf(url))}
                aria-label="View the full image"
                className="block h-full w-full cursor-zoom-in"
              >
                <img loading="lazy" decoding="async" src={sizedImage(url, 300)} alt="" className="h-full w-full object-cover" />
              </button>
              <button
                onClick={() => removeImage(url)}
                className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/50 text-white hover:bg-[var(--sa-warning)] transition-colors opacity-0 group-hover:opacity-100"
              >
                <Trash2 size={11} />
              </button>
            </div>
          ))}
        </div>
      )}
      {viewing !== null && (
        <Lightbox
          items={images.map((u) => ({ url: u }))}
          startIndex={viewing}
          onClose={() => setViewing(null)}
        />
      )}
      {images.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-[var(--sa-border)] py-8 mb-3">
          <ImageIcon size={24} className="text-[var(--sa-text-tertiary)]" />
          <p className="text-[12px] text-[var(--sa-text-tertiary)]">No images yet</p>
        </div>
      )}
      <input ref={fileRef} type="file" accept="image/*,video/*" multiple className="hidden" onChange={handleUpload} />
      <button
        onClick={() => fileRef.current?.click()}
        disabled={uploading}
        className="flex items-center gap-1.5 rounded-lg border border-[var(--sa-border)] px-3 py-1.5 text-[12px] text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)] transition-colors disabled:opacity-60"
      >
        <Upload size={12} /> {uploading ? "Uploading…" : "Upload images / video"}
      </button>
      {uploadError && <p className="mt-2 text-[11px] text-[var(--sa-danger)]">Upload failed: {uploadError}</p>}
    </div>
  );
}

function formatDate(d: string | null) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function AutoTagsSection({ product, onSaved }: { product: Product; onSaved: (p: Partial<Product>) => void }) {
  const initial = {
    auto_type: product.auto_type ?? "",
    auto_category: product.auto_category ?? "",
    auto_color: product.auto_color ?? "",
    auto_fabric: product.auto_fabric ?? "",
  };
  const hasImages = ((product.images ?? []) as string[]).length > 0;
  const hasTags = !!(product.auto_type || product.auto_category || product.auto_color || product.auto_fabric);
  const [running, setRunning] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState(initial);

  async function handleTag() {
    setRunning(true);
    setError(null);
    const res = await autoTagProduct(product.id);
    setRunning(false);
    if (!res.success) { setError(res.error); return; }
    onSaved({ ...res.tags, auto_tagged_at: new Date().toISOString() });
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    const res = await updateAutoTags(product.id, draft);
    setSaving(false);
    if (!res.success) { setError(res.error ?? "Save failed"); return; }
    onSaved(draft);
    setEditing(false);
  }

  function startEdit() {
    setDraft({
      auto_type: product.auto_type ?? "",
      auto_category: product.auto_category ?? "",
      auto_color: product.auto_color ?? "",
      auto_fabric: product.auto_fabric ?? "",
    });
    setEditing(true);
  }

  const fields: Array<{ key: keyof typeof draft; label: string }> = [
    { key: "auto_type",     label: "Product type" },
    { key: "auto_category", label: "Category" },
    { key: "auto_color",    label: "Colour" },
    { key: "auto_fabric",   label: "Fabric" },
  ];

  const inputCls = "w-full rounded-lg border border-[var(--sa-border)] bg-[var(--sa-window)] px-2.5 py-1.5 text-[12px] text-[var(--sa-text-primary)] outline-none focus:border-[var(--sa-accent)] transition-colors";

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <p className="text-[11px] text-[var(--sa-text-tertiary)]">
          {hasTags
            ? <>Tagged {product.auto_tagged_at ? new Date(product.auto_tagged_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : ""} · feeds analytics & future pricing suggestions</>
            : "Tag this product to feed the pricing dataset."}
        </p>
        <div className="flex items-center gap-2">
          {!editing && (
            <button
              onClick={startEdit}
              className="rounded-md border border-[var(--sa-border)] px-2.5 py-1 text-[11px] text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)] transition-colors"
              title="Fill in tags yourself — no AI tokens used"
            >
              {hasTags ? "Edit" : "Tag manually"}
            </button>
          )}
          <button
            onClick={handleTag}
            disabled={running}
            title={hasImages ? "Tag using images + name + notes + tech packs" : "Tag from the product name + notes (images and tech packs make it more accurate)"}
            className="flex items-center gap-1.5 rounded-lg bg-[var(--sa-accent)] px-3 py-1 text-[11px] font-medium text-white hover:opacity-90 disabled:opacity-50 transition-opacity"
          >
            <Sparkles size={11} /> {running ? "Tagging…" : hasTags ? "Re-tag" : "Auto-tag"}
          </button>
        </div>
      </div>

      {error && <p className="text-[11px] text-[var(--sa-warning)]">{error}</p>}

      {editing ? (
        <div className="grid grid-cols-2 gap-2.5">
          {fields.map(({ key, label }) => (
            <div key={key}>
              <p className="text-[10px] uppercase tracking-wide text-[var(--sa-text-tertiary)] mb-1">{label}</p>
              <input
                className={inputCls}
                value={draft[key]}
                onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.value }))}
              />
            </div>
          ))}
          <div className="col-span-2 flex justify-end gap-2 mt-1">
            <button onClick={() => setEditing(false)} className="rounded-lg border border-[var(--sa-border)] px-3 py-1 text-[11px] text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)] transition-colors">Cancel</button>
            <button onClick={handleSave} disabled={saving} className="rounded-lg bg-[var(--sa-accent)] px-3 py-1 text-[11px] font-medium text-white hover:opacity-90 disabled:opacity-50 transition-opacity">
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
      ) : hasTags ? (
        <div className="grid grid-cols-2 gap-2">
          {fields.map(({ key, label }) => {
            const value = product[key as keyof Product] as string | null | undefined;
            return (
              <div key={key} className="rounded-lg border border-[var(--sa-border)] bg-[var(--sa-bg)] p-2.5">
                <p className="text-[10px] uppercase tracking-wide text-[var(--sa-text-tertiary)]">{label}</p>
                <p className="mt-0.5 text-[13px] font-medium text-[var(--sa-text-primary)] capitalize">{value || "—"}</p>
              </div>
            );
          })}
        </div>
      ) : (
        !hasImages && (
          <p className="text-[12px] text-[var(--sa-text-tertiary)] italic">No image yet — tagging will rely on the name + notes only. Add an image to improve accuracy.</p>
        )
      )}
    </div>
  );
}

function ProductionBreakdownSection({ product, onSaved }: { product: Product; onSaved: (p: Partial<Product>) => void }) {
  const initial = (product.production_breakdown ?? []) as ProductionVariant[];
  const [variants, setVariants] = useState<ProductionVariant[]>(initial);
  const [statusNote, setStatusNote] = useState(product.production_status_note ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  function mark() { setDirty(true); }

  function addVariant() {
    mark();
    const presetColors = (product.colorways ?? []).filter((c) => !variants.some((v) => v.color === c));
    setVariants((prev) => [...prev, { color: presetColors[0] ?? "", sizes: [{ size: "", qty: 0 }] }]);
  }
  function updateVariant(i: number, patch: Partial<ProductionVariant>) { mark(); setVariants((prev) => prev.map((v, idx) => idx === i ? { ...v, ...patch } : v)); }
  function removeVariant(i: number) { mark(); setVariants((prev) => prev.filter((_, idx) => idx !== i)); }

  function addSize(vi: number) {
    mark();
    setVariants((prev) => prev.map((v, idx) => idx === vi ? { ...v, sizes: [...v.sizes, { size: "", qty: 0 }] } : v));
  }
  function updateSize(vi: number, si: number, patch: Partial<ProductionSize>) {
    mark();
    setVariants((prev) => prev.map((v, idx) => idx === vi ? { ...v, sizes: v.sizes.map((s, sIdx) => sIdx === si ? { ...s, ...patch } : s) } : v));
  }
  function removeSize(vi: number, si: number) {
    mark();
    setVariants((prev) => prev.map((v, idx) => idx === vi ? { ...v, sizes: v.sizes.filter((_, sIdx) => sIdx !== si) } : v));
  }

  async function handleSave() {
    setSaving(true); setError(null);
    const cleaned = variants
      .map((v) => ({
        color: v.color.trim(),
        sizes: v.sizes
          .map((s) => ({ size: s.size.trim(), qty: Number.isFinite(s.qty) ? s.qty : 0 }))
          .filter((s) => s.size && s.qty > 0),
      }))
      .filter((v) => v.color && v.sizes.length > 0);
    const note = statusNote.trim() || null;
    const res = await updateProductFields(product.id, { production_breakdown: cleaned, production_status_note: note });
    setSaving(false);
    if (!res.success) { setError(res.error); return; }
    onSaved({ production_breakdown: cleaned, production_status_note: note });
    setDirty(false);
  }

  const inputCls = "w-full rounded-lg border border-[var(--sa-border)] bg-[var(--sa-window)] px-2.5 py-1.5 text-[12px] text-[var(--sa-text-primary)] outline-none focus:border-[var(--sa-accent)] transition-colors";
  const totals = variants.reduce((sum, v) => sum + v.sizes.reduce((s, sz) => s + (sz.qty || 0), 0), 0);

  return (
    <div className="flex flex-col gap-3">
      <p className="text-[11px] text-[var(--sa-text-tertiary)]">
        Size / colour breakdown used on the Production Invoice spreadsheet sent to the factory.
      </p>

      {variants.length === 0 && (
        <p className="text-[12px] text-[var(--sa-text-tertiary)] italic">No breakdown yet. Add a colour variant to begin.</p>
      )}

      <div className="flex flex-col gap-3">
        {variants.map((v, vi) => {
          const variantTotal = v.sizes.reduce((s, sz) => s + (sz.qty || 0), 0);
          return (
            <div key={vi} className="rounded-xl border border-[var(--sa-border)] overflow-hidden">
              <div className="flex items-center gap-2 px-3 py-2 bg-[var(--sa-bg)] border-b border-[var(--sa-border)]">
                <input
                  className={inputCls + " flex-1"}
                  placeholder="Colour (e.g. BLACK, BROWN / CREAM)"
                  value={v.color}
                  onChange={(e) => updateVariant(vi, { color: e.target.value })}
                />
                <span className="text-[11px] font-mono text-[var(--sa-text-secondary)] shrink-0">Total: {variantTotal.toLocaleString()}</span>
                <button onClick={() => removeVariant(vi)} className="rounded p-1 text-[var(--sa-text-tertiary)] hover:text-[var(--sa-warning)]" title="Remove colour variant">
                  <Trash2 size={12} />
                </button>
              </div>
              <div className="p-2 flex flex-col gap-1.5">
                {v.sizes.map((s, si) => (
                  <div key={si} className="flex items-center gap-2">
                    <input
                      className={inputCls}
                      style={{ width: "9rem" }}
                      placeholder="Size (e.g. XS/S, M, XL)"
                      value={s.size}
                      onChange={(e) => updateSize(vi, si, { size: e.target.value })}
                    />
                    <input
                      type="number"
                      min="0"
                      className={inputCls + " font-mono"}
                      style={{ width: "8rem" }}
                      placeholder="Qty"
                      value={s.qty || ""}
                      onChange={(e) => updateSize(vi, si, { qty: parseInt(e.target.value) || 0 })}
                    />
                    <button onClick={() => removeSize(vi, si)} className="rounded p-1 text-[var(--sa-text-tertiary)] hover:text-[var(--sa-warning)]" title="Remove size">
                      <Trash2 size={11} />
                    </button>
                  </div>
                ))}
                <button onClick={() => addSize(vi)} className="self-start flex items-center gap-1 rounded-md border border-dashed border-[var(--sa-border)] px-2 py-1 text-[11px] text-[var(--sa-text-secondary)] hover:border-[var(--sa-accent)] hover:text-[var(--sa-accent)] transition-colors">
                  <Plus size={10} /> Add size
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <button onClick={addVariant} className="flex items-center justify-center gap-1 rounded-lg border border-dashed border-[var(--sa-border)] py-1.5 text-[11px] font-medium text-[var(--sa-text-secondary)] hover:border-[var(--sa-accent)] hover:text-[var(--sa-accent)] transition-colors">
        <Plus size={11} /> Add colour variant
      </button>

      <div className="border-t border-[var(--sa-border)] pt-3">
        <p className="text-[11px] uppercase tracking-wide text-[var(--sa-text-tertiary)] mb-1.5">Production status note <span className="lowercase text-[10px] text-[var(--sa-text-tertiary)]">(shown on the Production Invoice)</span></p>
        <input
          className={inputCls}
          placeholder='e.g. "5/29 PP sample confirmation" or "车缝口袋中"'
          value={statusNote}
          onChange={(e) => { mark(); setStatusNote(e.target.value); }}
        />
      </div>

      {error && <p className="text-[11px] text-[var(--sa-warning)]">{error}</p>}

      <div className="flex items-center justify-between pt-1">
        <span className="text-[11px] text-[var(--sa-text-tertiary)]">{variants.length} variant{variants.length !== 1 ? "s" : ""} · {totals.toLocaleString()} units total</span>
        <button
          onClick={handleSave}
          disabled={!dirty || saving}
          className="rounded-lg bg-[var(--sa-accent)] px-3 py-1 text-[11px] font-medium text-white hover:opacity-90 disabled:opacity-40 transition-opacity"
        >
          {saving ? "Saving…" : "Save breakdown"}
        </button>
      </div>
    </div>
  );
}

function CollapsibleSection({
  title,
  defaultOpen = true,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="rounded-xl border border-[var(--sa-border)] overflow-hidden bg-[var(--sa-window)]">
      <button
        className="flex w-full items-center justify-between px-4 py-3 hover:bg-[var(--sa-hover)] transition-colors"
        onClick={() => setOpen((o) => !o)}
      >
        <span className="text-[12px] font-semibold uppercase tracking-wider text-[var(--sa-text-secondary)]">
          {title}
        </span>
        <motion.div animate={{ rotate: open ? 0 : -90 }} transition={{ duration: 0.2 }}>
          <ChevronDown size={13} className="text-[var(--sa-text-tertiary)]" />
        </motion.div>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeInOut" }}
            className="overflow-hidden"
          >
            <div className="border-t border-[var(--sa-border)] px-4 py-4">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

/**
 * A heading in the sidebar that folds a run of cards away.
 *
 * The right-hand column had grown to eleven stacked panels, four of them
 * tier editors that are empty on most styles. Rather than a card inside a
 * card — which reads as a mistake — this is a plain row of text with a
 * chevron, so what it hides keeps its own shape when opened.
 */
function SidebarGroup({
  title, summary, defaultOpen = false, children,
}: {
  title: string;
  summary: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div>
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1.5 text-left transition-colors hover:bg-[var(--sa-hover)]"
      >
        <motion.div animate={{ rotate: open ? 0 : -90 }} transition={{ duration: 0.18 }} className="shrink-0">
          <ChevronDown size={12} className="text-[var(--sa-text-tertiary)]" />
        </motion.div>
        <span className="text-[12px] font-semibold uppercase tracking-wider text-[var(--sa-text-secondary)]">
          {title}
        </span>
        {!open && (
          <span className="ml-auto truncate text-[10.5px] text-[var(--sa-text-tertiary)]">{summary}</span>
        )}
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18, ease: "easeInOut" }}
            className="overflow-hidden"
          >
            <div className="mt-2 space-y-3">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

interface TierRow { moq: string; unit_price_usd: string }

const MARGIN_PRESETS: ReadonlyArray<{ label: string; value: number }> = [
  { label: "Low",  value: 0.30 },
  { label: "Med",  value: 0.50 },
  { label: "High", value: 0.65 },
];

// Looks up the supplier (internal) cost relevant to a given client MOQ.
// Picks the largest internal tier whose moq <= the row moq, or the smallest tier if below all,
// otherwise falls back to the flat quoted_cost_usd. Returns null if no reference is available.
function supplierCostForMoq(product: Product, moq: number): number | null {
  const internal = product.internal_price_tiers ?? [];
  if (internal.length > 0) {
    const sorted = [...internal].sort((a, b) => a.moq - b.moq);
    let best: PriceTier | null = null;
    for (const t of sorted) {
      if (t.moq <= moq) best = t;
      else break;
    }
    return (best ?? sorted[0]).unit_price_usd;
  }
  return product.quoted_cost_usd ?? null;
}

/**
 * Pricing by cloth rather than quantity.
 *
 * A cashmere scarf has a price for 100% cashmere, another for 70/30 with
 * wool, another for a 50/50 — and the brand picks the blend before the
 * quantity. Volume tiers cannot say that, because what varies is the
 * material.
 *
 * Kept separate from the volume card rather than folded into it: the client
 * list and the supplier list are different numbers, and a blend is a choice
 * while a quantity is a consequence.
 */
function CompositionPricingCard({
  product, onSaved, kind, onClientPriceChanged,
}: {
  product: Product;
  onSaved: (p: Partial<Product>) => void;
  kind: "client" | "internal";
  onClientPriceChanged: (fields: string[]) => void;
}) {
  const field = kind === "client" ? "composition_tiers" : "internal_composition_tiers";
  const title = kind === "client" ? "Composition pricing (client)" : "Composition pricing (internal)";
  const subtitle = kind === "client" ? "Shown in their portal when set" : "Supplier costs — internal only";
  const source = (kind === "client" ? product.composition_tiers : product.internal_composition_tiers) ?? [];

  type Row = { label: string; unit_price_usd: string; moq: string; note: string };
  const initial: Row[] = source.map((t) => ({
    label: t.label,
    unit_price_usd: String(t.unit_price_usd),
    moq: t.moq != null ? String(t.moq) : "",
    note: t.note ?? "",
  }));

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [rows, setRows] = useState<Row[]>(initial);
  const [saveError, setSaveError] = useState<string | null>(null);

  const BLANK: Row = { label: "", unit_price_usd: "", moq: "", note: "" };

  function startEdit() {
    setRows(initial.length > 0 ? initial : [{ ...BLANK }]);
    setSaveError(null);
    setEditing(true);
  }

  async function handleSave() {
    setSaving(true);
    setSaveError(null);
    const parsed: CompositionTier[] = rows
      .map((r) => ({
        label: r.label.trim(),
        unit_price_usd: parseFloat(r.unit_price_usd),
        moq: r.moq.trim() ? parseInt(r.moq) : null,
        note: r.note.trim() || null,
      }))
      .filter((r) => r.label && Number.isFinite(r.unit_price_usd) && r.unit_price_usd > 0)
      // Cheapest first, which is the order a brand reads them in.
      .sort((a, b) => a.unit_price_usd - b.unit_price_usd);

    const updates: Partial<Product> = { [field]: parsed };
    const res = await updateProductFields(product.id, updates as Record<string, unknown>);
    setSaving(false);
    if (!res.success) {
      // The columns arrive with migration 042.
      setSaveError(
        /composition_tiers/.test(res.error)
          ? "Composition pricing needs a one-time database step — run migrations/042_composition_pricing.sql."
          : res.error,
      );
      return;
    }
    const movedForClient = kind === "client" && source.length > 0 && pricesDiffer(source, parsed);
    onSaved(updates);
    setEditing(false);
    if (movedForClient) onClientPriceChanged(["composition_tiers"]);
  }

  const inputCls =
    "w-full rounded-lg border border-[var(--sa-border)] bg-[var(--sa-window)] px-2.5 py-1.5 text-[12px] text-[var(--sa-text-primary)] outline-none focus:border-[var(--sa-accent)] transition-colors";
  const miniLabel = "mb-0.5 block text-[9.5px] font-semibold uppercase tracking-wide text-[var(--sa-text-tertiary)]";

  return (
    <section className="overflow-hidden rounded-xl border border-[var(--sa-border)] bg-[var(--sa-bg)]">
      <div className="flex items-center justify-between gap-2 px-4 py-3 panel-border-b">
        <div className="min-w-0">
          <span className="text-[12px] font-semibold uppercase tracking-wider text-[var(--sa-text-secondary)]">{title}</span>
          <span className="ml-2 text-[10px] text-[var(--sa-text-tertiary)]">{subtitle}</span>
        </div>
        {!editing && (
          <button onClick={startEdit}
            className="shrink-0 rounded-md border border-[var(--sa-border)] px-2.5 py-1 text-[11px] text-[var(--sa-text-secondary)] transition-colors hover:bg-[var(--sa-hover)]">
            {source.length > 0 ? "Edit" : "Add blends"}
          </button>
        )}
      </div>

      <div className="px-4 py-3">
        {kind === "client" && (
          <p className="mb-2.5 text-[11px] leading-snug text-[var(--sa-text-tertiary)]">
            Listed in the portal on its own, separately from volume pricing. Each price here is the
            price — nothing is added to it or worked out from it.
          </p>
        )}
        {!editing ? (
          source.length === 0 ? (
            <p className="text-[12px] text-[var(--sa-text-tertiary)]">
              {kind === "client"
                ? "No blends set. Add them for anything quoted by composition — wool, cashmere, blends."
                : "No supplier blends set yet."}
            </p>
          ) : (
            <div className="flex flex-col gap-1.5">
              {source.map((t, i) => (
                <div key={i} className="flex items-start gap-2">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12.5px] leading-snug text-[var(--sa-text-primary)]">{t.label}</span>
                    {(t.note || t.moq != null) && (
                      <span className="block text-[11px] text-[var(--sa-text-tertiary)]">
                        {[t.note, t.moq != null ? `min ${t.moq.toLocaleString()}` : null].filter(Boolean).join(" · ")}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 font-mono text-[12.5px] font-semibold text-[var(--sa-text-primary)]">
                    ${t.unit_price_usd.toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          )
        ) : (
          <div className="flex flex-col gap-2">
            {rows.map((r, i) => (
              <div key={i} className="rounded-lg border border-[var(--sa-border)] p-2">
                {/* This card lives in a 256-320px column, so roughly 230px of
                    usable width. Four fields across a row cannot fit, and a
                    w-full input used directly as a flex child will not shrink
                    to try — which is how the first version burst its card. */}
                <div className="flex items-start gap-1.5">
                  <div className="min-w-0 flex-1">
                    <label className={miniLabel}>Blend</label>
                    <input
                      className={inputCls}
                      placeholder="100% cashmere"
                      value={r.label}
                      onChange={(e) => setRows((p) => p.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                    />
                  </div>
                  <button
                    onClick={() => setRows((p) => p.filter((_, j) => j !== i))}
                    aria-label="Remove this blend"
                    className="mt-[18px] shrink-0 rounded-md p-1 text-[var(--sa-text-tertiary)] transition-colors hover:text-[var(--sa-warning)]"
                  >
                    <X size={12} />
                  </button>
                </div>

                <div className="mt-1.5 flex gap-1.5">
                  <div className="min-w-0 flex-1">
                    <label className={miniLabel}>Price / unit</label>
                    <div className="relative">
                      <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[12px] text-[var(--sa-text-tertiary)]">
                        $
                      </span>
                      <input
                        className={inputCls + " pl-5 font-mono"}
                        inputMode="decimal"
                        placeholder="0.00"
                        value={r.unit_price_usd}
                        onChange={(e) => setRows((p) => p.map((x, j) => (j === i ? { ...x, unit_price_usd: e.target.value } : x)))}
                      />
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <label className={miniLabel}>MOQ</label>
                    <input
                      className={inputCls + " font-mono"}
                      inputMode="numeric"
                      placeholder="optional"
                      value={r.moq}
                      onChange={(e) => setRows((p) => p.map((x, j) => (j === i ? { ...x, moq: e.target.value } : x)))}
                    />
                  </div>
                </div>

                <div className="mt-1.5">
                  <label className={miniLabel}>Note</label>
                  <input
                    className={inputCls}
                    placeholder="handfeel, weight — optional"
                    value={r.note}
                    onChange={(e) => setRows((p) => p.map((x, j) => (j === i ? { ...x, note: e.target.value } : x)))}
                  />
                </div>
              </div>
            ))}
            <button onClick={() => setRows((p) => [...p, { ...BLANK }])}
              className="w-full rounded-md border border-dashed border-[var(--sa-border)] py-1.5 text-[11px] text-[var(--sa-text-secondary)] transition-colors hover:bg-[var(--sa-hover)]">
              + Add a blend
            </button>
            <div className="flex flex-wrap items-center justify-end gap-1.5">
              <button onClick={() => { setRows(initial); setSaveError(null); setEditing(false); }}
                className="rounded-md px-2.5 py-1 text-[11px] text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)]">
                Cancel
              </button>
              <button onClick={handleSave} disabled={saving}
                className="rounded-md bg-[var(--sa-accent)] px-3 py-1 text-[11px] font-medium text-white disabled:opacity-50">
                {saving ? "Saving…" : "Save"}
              </button>
            </div>
            {saveError && <p className="text-[11.5px] text-[var(--sa-warning)]">{saveError}</p>}
          </div>
        )}
      </div>
    </section>
  );
}

function VolumePricingCard({ product, onSaved, kind, onClientPriceChanged }: {
  product: Product;
  onSaved: (p: Partial<Product>) => void;
  kind: "client" | "internal";
  onClientPriceChanged: (fields: string[]) => void;
}) {
  const field = kind === "client" ? "price_tiers" : "internal_price_tiers";
  const title = kind === "client" ? "Volume pricing (client)" : "Volume pricing (internal)";
  const subtitle = kind === "client" ? "Shown to client when set" : "Supplier costs — internal only";
  const source = (kind === "client" ? product.price_tiers : product.internal_price_tiers) ?? [];

  const initial: TierRow[] = source.map((t) => ({
    moq: String(t.moq),
    unit_price_usd: String(t.unit_price_usd),
  }));
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [rows, setRows] = useState<TierRow[]>(initial);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [suggestRow, setSuggestRow] = useState<number | null>(null);

  function startEdit() {
    setRows(initial.length > 0 ? initial : [{ moq: "", unit_price_usd: "" }]);
    setSaveError(null);
    setEditing(true);
  }

  function cancel() {
    setRows(initial);
    setSaveError(null);
    setEditing(false);
  }

  function addRow() { setRows((prev) => [...prev, { moq: "", unit_price_usd: "" }]); }
  function updateRow(i: number, patch: Partial<TierRow>) { setRows((prev) => prev.map((r, idx) => idx === i ? { ...r, ...patch } : r)); }
  function removeRow(i: number) { setRows((prev) => prev.filter((_, idx) => idx !== i)); }

  async function handleSave() {
    setSaving(true);
    setSaveError(null);
    const parsed: PriceTier[] = rows
      .map((r) => ({ moq: parseInt(r.moq), unit_price_usd: parseFloat(r.unit_price_usd) }))
      .filter((r) => Number.isFinite(r.moq) && r.moq > 0 && Number.isFinite(r.unit_price_usd) && r.unit_price_usd > 0)
      .sort((a, b) => a.moq - b.moq);
    const updates: Partial<Product> = { [field]: parsed };
    const res = await updateProductFields(product.id, updates as Record<string, unknown>);
    setSaving(false);
    if (!res.success) {
      setSaveError(res.error);
      return;
    }
    // Tiers appearing for the first time are new information, not a
    // change to something they were already quoted.
    const movedForClient = kind === "client" && source.length > 0 && pricesDiffer(source, parsed);
    onSaved(updates);
    setEditing(false);
    if (movedForClient) onClientPriceChanged(["price_tiers"]);
  }

  const inputCls = "w-full rounded-lg border border-[var(--sa-border)] bg-[var(--sa-window)] px-2.5 py-1.5 text-[12px] text-[var(--sa-text-primary)] outline-none focus:border-[var(--sa-accent)] transition-colors font-mono";
  const tiers = source;

  return (
    <section className="rounded-xl border border-[var(--sa-border)] overflow-hidden bg-[var(--sa-bg)]">
      <div className="flex items-center justify-between px-4 py-3 panel-border-b">
        <div>
          <span className="text-[12px] font-semibold uppercase tracking-wider text-[var(--sa-text-secondary)]">{title}</span>
          <span className="ml-2 text-[10px] text-[var(--sa-text-tertiary)]">{subtitle}</span>
        </div>
        {!editing ? (
          <button onClick={startEdit} className="text-[11px] text-[var(--sa-accent)] hover:opacity-70 transition-opacity">
            {tiers.length > 0 ? "Edit" : "Add tiers"}
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button onClick={cancel} className="text-[11px] text-[var(--sa-text-tertiary)] hover:opacity-70">Cancel</button>
            <button onClick={handleSave} disabled={saving} className="text-[11px] font-medium text-[var(--sa-accent)] hover:opacity-70 disabled:opacity-50 transition-opacity">
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        )}
      </div>
      <div className="px-4 py-3">
        {!editing ? (
          tiers.length === 0 ? (
            <p className="text-[12px] text-[var(--sa-text-tertiary)] italic">
              {kind === "client"
                ? "No volume tiers set. The single Quoted price will be shown to the client."
                : "No supplier tiers set yet."}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-[12px]">
                <thead>
                  <tr className="text-left">
                    <th className="pb-1.5 text-[10px] uppercase tracking-wide text-[var(--sa-text-tertiary)] font-semibold">Units</th>
                    <th className="pb-1.5 text-[10px] uppercase tracking-wide text-[var(--sa-text-tertiary)] font-semibold text-right">Unit price</th>
                    <th className="pb-1.5 text-[10px] uppercase tracking-wide text-[var(--sa-text-tertiary)] font-semibold text-right">Line total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--sa-border)]">
                  {tiers.map((t, i) => (
                    <tr key={i}>
                      <td className="py-1.5 font-mono text-[var(--sa-text-secondary)]">{t.moq.toLocaleString()}</td>
                      <td className="py-1.5 font-mono font-semibold text-[var(--sa-text-primary)] text-right">${t.unit_price_usd.toFixed(2)}</td>
                      <td className="py-1.5 font-mono text-[var(--sa-text-tertiary)] text-right">${(t.moq * t.unit_price_usd).toLocaleString("en-US", { maximumFractionDigits: 0 })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : (
          <div className="flex flex-col gap-2">
            {rows.map((r, i) => {
              const moqNum = parseInt(r.moq);
              const cost = kind === "client" && Number.isFinite(moqNum) && moqNum > 0
                ? supplierCostForMoq(product, moqNum)
                : null;
              const showSuggest = kind === "client" && suggestRow === i && cost != null && cost > 0;
              return (
                <div key={i} className="flex flex-col gap-1.5">
                  <div className="flex items-center gap-2">
                    <div className="flex-1">
                      <input
                        className={inputCls}
                        type="number"
                        min="1"
                        placeholder="Units (e.g. 100)"
                        value={r.moq}
                        onChange={(e) => updateRow(i, { moq: e.target.value })}
                      />
                    </div>
                    <div className="flex-1">
                      <input
                        className={inputCls}
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="Unit price USD"
                        value={r.unit_price_usd}
                        onFocus={() => kind === "client" && setSuggestRow(i)}
                        onBlur={() => setTimeout(() => setSuggestRow((cur) => cur === i ? null : cur), 150)}
                        onChange={(e) => updateRow(i, { unit_price_usd: e.target.value })}
                      />
                    </div>
                    <button
                      onClick={() => removeRow(i)}
                      className="rounded-md p-1.5 text-[var(--sa-text-tertiary)] hover:text-[var(--sa-warning)] transition-colors"
                      title="Remove tier"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                  {showSuggest && (
                    <div className="flex items-center flex-wrap gap-1.5 pl-1">
                      <span className="flex items-center gap-1 text-[10px] text-[var(--sa-text-tertiary)]">
                        <Sparkles size={10} className="text-[var(--sa-accent)]" /> Suggested
                      </span>
                      {MARGIN_PRESETS.map((m) => {
                        const price = cost! / (1 - m.value);
                        return (
                          <button
                            key={m.label}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              updateRow(i, { unit_price_usd: price.toFixed(2) });
                              setSuggestRow(null);
                            }}
                            className="rounded-md border border-[var(--sa-border)] bg-[var(--sa-window)] px-2 py-0.5 text-[10px] text-[var(--sa-text-primary)] hover:border-[var(--sa-accent)] hover:text-[var(--sa-accent)] transition-colors"
                          >
                            {m.label} · ${price.toFixed(2)}
                            <span className="ml-1 text-[9px] text-[var(--sa-text-tertiary)]">{Math.round(m.value * 100)}% margin</span>
                          </button>
                        );
                      })}
                      <span className="text-[10px] text-[var(--sa-text-tertiary)] italic">based on ${cost!.toFixed(2)} cost</span>
                    </div>
                  )}
                </div>
              );
            })}
            <button
              onClick={addRow}
              className="flex items-center justify-center gap-1 rounded-lg border border-dashed border-[var(--sa-border)] py-1.5 text-[11px] font-medium text-[var(--sa-text-secondary)] hover:border-[var(--sa-accent)] hover:text-[var(--sa-accent)] transition-colors"
            >
              <Plus size={11} /> Add tier
            </button>
            {saveError && (
              <p className="text-[11px] text-[var(--sa-warning)] mt-1">
                Couldn't save: {saveError}
                {/column.*does not exist/i.test(saveError) && (
                  <span className="block text-[10px] text-[var(--sa-text-tertiary)] mt-0.5">
                    Run the ALTER TABLE migration in Supabase to add the price_tiers / internal_price_tiers columns.
                  </span>
                )}
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

const PRICE_FIELD_LABELS: Record<string, string> = {
  target_cost_usd: "Target cost",
  quoted_cost_usd: "Supplier quoted cost",
  client_unit_price_usd: "Client unit price",
  price_tiers: "Client volume tiers",
  internal_price_tiers: "Supplier volume tiers",
};

function fmtPriceValue(v: unknown): string {
  if (v == null) return "—";
  if (typeof v === "number") return `$${v.toFixed(2)}`;
  if (Array.isArray(v)) {
    const tiers = v as Array<{ moq?: number; unit_price_usd?: number }>;
    if (tiers.length === 0) return "no tiers";
    return tiers
      .slice()
      .sort((a, b) => (a.moq ?? 0) - (b.moq ?? 0))
      .map((t) => `${t.moq ?? "?"}@$${(t.unit_price_usd ?? 0).toFixed(2)}`)
      .join(", ");
  }
  return String(v);
}

function priceDelta(field: string, oldV: unknown, newV: unknown): { text: string; positive: boolean | null } | null {
  if (typeof oldV !== "number" || typeof newV !== "number") return null;
  const diff = newV - oldV;
  if (oldV === 0) return { text: `${diff >= 0 ? "+" : ""}$${diff.toFixed(2)}`, positive: null };
  const pct = (diff / Math.abs(oldV)) * 100;
  // Cost fields: increase = bad (red). Revenue field: increase = good (green).
  const isCost = field === "target_cost_usd" || field === "quoted_cost_usd";
  const positive = isCost ? diff < 0 : diff > 0;
  const sign = diff >= 0 ? "+" : "";
  return { text: `${sign}$${diff.toFixed(2)} (${sign}${pct.toFixed(1)}%)`, positive };
}

function PriceHistoryCard({ history }: { history: ProductPriceHistoryEntry[] }) {
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? history : history.slice(0, 8);

  return (
    <section className="rounded-xl border border-[var(--sa-border)] overflow-hidden bg-[var(--sa-bg)]">
      <div className="flex items-center justify-between px-4 py-3 panel-border-b">
        <div>
          <span className="text-[12px] font-semibold uppercase tracking-wider text-[var(--sa-text-secondary)]">Price history</span>
          <span className="ml-2 text-[10px] text-[var(--sa-text-tertiary)]">{history.length} change{history.length !== 1 ? "s" : ""} logged</span>
        </div>
        {history.length > 8 && (
          <button
            onClick={() => setShowAll((v) => !v)}
            className="text-[11px] text-[var(--sa-accent)] hover:underline"
          >
            {showAll ? "Show less" : `Show all (${history.length})`}
          </button>
        )}
      </div>
      <div className="p-4">
        {history.length === 0 ? (
          <p className="text-[12px] text-[var(--sa-text-tertiary)] italic">
            No price changes yet. Every time you save a new target cost, supplier quote, client price, or volume tier, it'll be logged here automatically.
          </p>
        ) : (
          <ol className="flex flex-col gap-2.5">
            {visible.map((entry) => {
              const label = PRICE_FIELD_LABELS[entry.field_name] ?? entry.field_name;
              const oldStr = fmtPriceValue(entry.old_value);
              const newStr = fmtPriceValue(entry.new_value);
              const delta = priceDelta(entry.field_name, entry.old_value, entry.new_value);
              const when = new Date(entry.changed_at).toLocaleString("en-GB", {
                day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
              });
              return (
                <li key={entry.id} className="rounded-lg border border-[var(--sa-border)] bg-[var(--sa-window)] px-3 py-2.5">
                  <div className="flex items-baseline justify-between gap-2 flex-wrap">
                    <p className="text-[12px] font-medium text-[var(--sa-text-primary)]">{label}</p>
                    <p className="text-[10px] text-[var(--sa-text-tertiary)] whitespace-nowrap">{when}</p>
                  </div>
                  <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                    <span className="font-mono text-[12px] text-[var(--sa-text-tertiary)] line-through">{oldStr}</span>
                    <ChevronRight size={11} className="text-[var(--sa-text-tertiary)] shrink-0" />
                    <span className="font-mono text-[12px] font-semibold text-[var(--sa-text-primary)]">{newStr}</span>
                    {delta && (
                      <span className={cn(
                        "ml-1 font-mono text-[10px] font-semibold",
                        delta.positive === true ? "text-[var(--sa-success)]" : delta.positive === false ? "text-[var(--sa-warning)]" : "text-[var(--sa-text-tertiary)]",
                      )}>
                        {delta.text}
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </section>
  );
}

function PricingCard({ product, onSaved, onClientPriceChanged }: {
  product: Product;
  onSaved: (p: Partial<Product>) => void;
  /** Fired when a figure the client can see has actually moved. */
  onClientPriceChanged: (fields: string[]) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  // IMPORTANT: do not use String(value) directly — when value is null it produces
  // the literal string "null" which contaminates the input. Render empty instead.
  const [target, setTarget] = useState(product.target_cost_usd != null ? String(product.target_cost_usd) : "");
  const [quoted, setQuoted] = useState(product.quoted_cost_usd != null ? String(product.quoted_cost_usd) : "");
  const [currency, setCurrency] = useState<"USD" | "GBP" | "EUR" | "CNY">((product.quoted_cost_currency as any) ?? "USD");
  const [orderQty, setOrderQty] = useState(product.order_qty != null ? String(product.order_qty) : "");
  const [sampleFee, setSampleFee] = useState(product.sample_fee_usd != null ? String(product.sample_fee_usd) : "");
  const [sampleCost, setSampleCost] = useState(product.sample_cost_usd != null ? String(product.sample_cost_usd) : "");
  const [sampleDate, setSampleDate] = useState(product.expected_sample_date ?? "");

  // Parse a user-entered numeric string. Returns null for empty/invalid input
  // so we don't silently write 0 over a real price.
  const parseNum = (raw: string): number | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  };

  async function handleSave() {
    setSaving(true);
    setSaveError(null);
    const updates: Partial<Product> = {
      target_cost_usd: parseNum(target),
      quoted_cost_usd: parseNum(quoted),
      quoted_cost_currency: currency,
      order_qty: parseNum(orderQty),
      sample_fee_usd: parseNum(sampleFee),
      sample_cost_usd: parseNum(sampleCost),
      expected_sample_date: sampleDate || null,
    };
    const res = await updateProductFields(product.id, updates as Record<string, unknown>);
    setSaving(false);
    if (!res.success) { setSaveError(res.error); return; }
    // Of everything on this card, only the quoted price reaches the
    // client. Target cost, sample cost and order quantity are ours.
    //
    // Setting a price for the first time is not a price change — there is
    // nothing the client could already have been told — so the prompt
    // only appears when there was a figure there before.
    const movedForClient =
      product.quoted_cost_usd != null &&
      pricesDiffer(product.quoted_cost_usd, updates.quoted_cost_usd);
    onSaved(updates);
    setEditing(false);
    if (movedForClient) onClientPriceChanged(["quoted_cost_usd"]);
  }

  const inputCls = "w-full rounded-lg border border-[var(--sa-border)] bg-[var(--sa-window)] px-2.5 py-1.5 text-[12px] text-[var(--sa-text-primary)] outline-none focus:border-[var(--sa-accent)] transition-colors font-mono";
  const labelCls = "text-[10px] uppercase tracking-wide text-[var(--sa-text-tertiary)] mb-1";

  return (
    <section className="rounded-xl border border-[var(--sa-border)] overflow-hidden bg-[var(--sa-bg)]">
      <div className="flex items-center justify-between px-4 py-3 panel-border-b">
        <span className="text-[12px] font-semibold uppercase tracking-wider text-[var(--sa-text-secondary)]">Pricing</span>
        {!editing ? (
          <button onClick={() => setEditing(true)} className="text-[11px] text-[var(--sa-accent)] hover:opacity-70 transition-opacity">Edit</button>
        ) : (
          <div className="flex items-center gap-2">
            <button onClick={() => setEditing(false)} className="text-[11px] text-[var(--sa-text-tertiary)] hover:opacity-70">Cancel</button>
            <button onClick={handleSave} disabled={saving} className="text-[11px] font-medium text-[var(--sa-accent)] hover:opacity-70 disabled:opacity-50 transition-opacity">
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        )}
      </div>
      <div className="px-4 py-3 space-y-3">
        {editing ? (
          <>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <p className={labelCls}>Target cost (USD)</p>
                <p className="text-[10px] text-[var(--sa-text-tertiary)] -mt-0.5 mb-1">Our internal target — cost side of P&L</p>
                <input className={inputCls} type="number" step="0.01" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="e.g. 17" />
              </div>
              <div>
                <p className={labelCls}>Price to client</p>
                <p className="text-[10px] text-[var(--sa-text-tertiary)] -mt-0.5 mb-1">Final unit price you quote the client — revenue side</p>
                <input className={inputCls} type="number" step="0.01" value={quoted} onChange={(e) => setQuoted(e.target.value)} placeholder="e.g. 24" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div><p className={labelCls}>Currency</p>
                <select className={inputCls} value={currency} onChange={(e) => setCurrency(e.target.value as any)}>
                  {["USD", "GBP", "EUR", "CNY"].map((c) => <option key={c} value={c}>{c}</option>)}
                </select></div>
              <div><p className={labelCls}>Order qty</p>
                <input className={inputCls} type="number" value={orderQty} onChange={(e) => setOrderQty(e.target.value)} placeholder="TBD" /></div>
            </div>
            <div className="border-t border-[var(--sa-border)] pt-3">
              <p className="text-[10px] uppercase tracking-wide font-semibold text-[var(--sa-text-tertiary)] mb-2">Sampling</p>
              <div className="grid grid-cols-2 gap-2 mb-2">
                <div><p className={labelCls}>Sample fee (client)</p>
                  <input className={inputCls} type="number" step="0.01" value={sampleFee} onChange={(e) => setSampleFee(e.target.value)} placeholder="0.00" /></div>
                <div><p className={labelCls}>Sample cost (internal)</p>
                  <input className={inputCls} type="number" step="0.01" value={sampleCost} onChange={(e) => setSampleCost(e.target.value)} placeholder="0.00" /></div>
              </div>
              <div><p className={labelCls}>Expected sample date</p>
                <input className={inputCls} type="date" value={sampleDate} onChange={(e) => setSampleDate(e.target.value)} /></div>
            </div>
            {saveError && (
              <p className="text-[11px] text-[var(--sa-warning)] mt-1">Couldn't save: {saveError}</p>
            )}
          </>
        ) : (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: "Target", value: product.target_cost_usd != null ? `$${product.target_cost_usd.toFixed(2)}` : "—" },
                { label: "Price to client", value: product.quoted_cost_usd != null ? `${product.quoted_cost_currency} ${product.quoted_cost_usd.toFixed(2)}` : "—" },
                { label: "Order qty", value: product.order_qty?.toLocaleString() ?? "—" },
                { label: "Sample fee", value: product.sample_fee_usd != null ? `$${product.sample_fee_usd.toFixed(2)}` : "—" },
              ].map(({ label, value }) => (
                <div key={label} className="rounded-lg bg-[var(--sa-window)] border border-[var(--sa-border)] p-2.5">
                  <p className="text-[10px] uppercase tracking-wide text-[var(--sa-text-tertiary)]">{label}</p>
                  <p className="mt-0.5 font-mono text-[13px] font-semibold text-[var(--sa-text-primary)]">{value}</p>
                </div>
              ))}
            </div>
            {(product.sample_cost_usd != null || product.expected_sample_date) && (
              <div className="rounded-lg bg-[var(--sa-hover)] border border-[var(--sa-border)] px-3 py-2 space-y-1">
                {product.sample_cost_usd != null && (
                  <div className="flex justify-between text-[11px]">
                    <span className="text-[var(--sa-text-tertiary)]">Sample cost (internal)</span>
                    <span className="font-mono text-[var(--sa-text-secondary)]">${product.sample_cost_usd.toFixed(2)}</span>
                  </div>
                )}
                {product.expected_sample_date && (
                  <div className="flex justify-between text-[11px]">
                    <span className="text-[var(--sa-text-tertiary)]">Expected sample</span>
                    <span className="text-[var(--sa-text-secondary)]">{formatDate(product.expected_sample_date)}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function SampleCard({ sample }: { sample: Sample }) {
  const trafficStatus =
    sample.status === "approved"
      ? "green"
      : sample.status === "received"
      ? "amber"
      : sample.status === "rejected"
      ? "red"
      : "grey";

  return (
    <div className="rounded-xl border border-[var(--sa-border)] p-4 space-y-3 bg-[var(--sa-bg)]">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <TrafficDot status={trafficStatus} />
          <span className="text-[13px] font-semibold text-[var(--sa-text-primary)]">
            Round {sample.round}
          </span>
        </div>
        <SampleStatusBadge status={sample.status} />
      </div>

      {/* Timeline */}
      <div className="flex items-center gap-2 text-[12px] text-[var(--sa-text-secondary)]">
        <span>Sent {formatDate(sample.sent_date)}</span>
        {sample.received_date && (
          <>
            <span className="text-[var(--sa-text-tertiary)]">→</span>
            <span>Received {formatDate(sample.received_date)}</span>
          </>
        )}
      </div>

      {/* Courier */}
      <div className="flex items-center gap-2 text-[12px] text-[var(--sa-text-tertiary)]">
        <span>{sample.courier}</span>
        {sample.tracking_number && (
          <>
            <span>·</span>
            <span className="font-mono">{sample.tracking_number}</span>
          </>
        )}
      </div>

      {/* Feedback */}
      {sample.feedback && (
        <div className="rounded-lg bg-[var(--sa-hover)] p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--sa-text-tertiary)] mb-1">Feedback</p>
          <p className="text-[12px] text-[var(--sa-text-secondary)] leading-relaxed">{sample.feedback}</p>
        </div>
      )}

      {/* Approve button */}
      {sample.status === "received" && !sample.approved_at && (
        <button className="flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--sa-gold)] py-2 text-[13px] font-semibold text-white hover:opacity-90 transition-opacity">
          <CheckCircle size={13} strokeWidth={2.5} />
          Mark as Approved
        </button>
      )}
    </div>
  );
}

function AddMaterialModal({
  productId, existingBom, onClose, onSaved,
}: {
  productId: string;
  existingBom: BomItem[];
  onClose: () => void;
  onSaved: (bom: BomItem[]) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ material: "", supplier: "", unit_cost_usd: "", notes: "" });
  const inputCls = "w-full rounded-lg border border-[var(--sa-border)] bg-[var(--sa-bg)] px-3 py-2 text-[13px] text-[var(--sa-text-primary)] outline-none focus:border-[var(--sa-accent)] transition-colors";

  async function handleSave() {
    if (!form.material.trim()) { setError("Material name is required"); return; }
    setSaving(true);
    const newItem: BomItem = {
      id: "bom-" + Date.now(),
      material: form.material.trim(),
      supplier: form.supplier.trim(),
      unit_cost_usd: parseFloat(form.unit_cost_usd) || 0,
      notes: form.notes.trim(),
    };
    const updated = [...existingBom, newItem];
    const res = await updateProductFields(productId, { bom_data: updated });
    setSaving(false);
    if (!res.success) { setError(res.error); return; }
    onSaved(updated);
    onClose();
  }

  return (
    <>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onClose} className="fixed inset-0 z-40 bg-black/30" />
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }}
        className="fixed inset-0 z-50 flex items-center justify-center p-4"
      >
        <div className="relative z-10 w-full max-w-md rounded-2xl bg-[var(--sa-window)] border border-[var(--sa-border)] shadow-2xl">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--sa-border)]">
            <h2 className="text-[14px] font-semibold text-[var(--sa-text-primary)]">Add Material</h2>
            <button onClick={onClose} className="rounded-lg p-1 hover:bg-[var(--sa-hover)]"><X size={15} className="text-[var(--sa-text-tertiary)]" /></button>
          </div>
          <div className="px-5 py-4 space-y-3">
            <div><label className="block text-[10px] uppercase tracking-wide font-semibold text-[var(--sa-text-tertiary)] mb-1">Material *</label>
              <input className={inputCls} value={form.material} onChange={(e) => setForm((f) => ({ ...f, material: e.target.value }))} autoFocus /></div>
            <div><label className="block text-[10px] uppercase tracking-wide font-semibold text-[var(--sa-text-tertiary)] mb-1">Supplier</label>
              <input className={inputCls} value={form.supplier} onChange={(e) => setForm((f) => ({ ...f, supplier: e.target.value }))} /></div>
            <div><label className="block text-[10px] uppercase tracking-wide font-semibold text-[var(--sa-text-tertiary)] mb-1">Unit cost (USD)</label>
              <input className={inputCls} type="number" step="0.01" value={form.unit_cost_usd} onChange={(e) => setForm((f) => ({ ...f, unit_cost_usd: e.target.value }))} placeholder="0.00" /></div>
            <div><label className="block text-[10px] uppercase tracking-wide font-semibold text-[var(--sa-text-tertiary)] mb-1">Notes</label>
              <input className={inputCls} value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} /></div>
            {error && <p className="text-[12px] text-[var(--sa-warning)]">{error}</p>}
          </div>
          <div className="flex gap-2 px-5 py-4 border-t border-[var(--sa-border)]">
            <button onClick={onClose} className="flex-1 rounded-lg border border-[var(--sa-border)] py-2 text-[13px] text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)]">Cancel</button>
            <button onClick={handleSave} disabled={saving} className="flex-1 rounded-lg bg-[var(--sa-accent)] py-2 text-[13px] font-medium text-white hover:opacity-90 disabled:opacity-60">
              {saving ? "Saving…" : "Add Material"}
            </button>
          </div>
        </div>
      </motion.div>
    </>
  );
}

function AddSampleModal({
  productId, nextRound, onClose, onSaved,
}: {
  productId: string;
  nextRound: number;
  onClose: () => void;
  onSaved: (sample: Sample) => void;
}) {
  const [viewing, setViewing] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [images, setImages] = useState<string[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({
    courier: "",
    tracking_number: "",
    sent_date: new Date().toISOString().slice(0, 10),
    feedback: "",
  });
  const inputCls = "w-full rounded-lg border border-[var(--sa-border)] bg-[var(--sa-bg)] px-3 py-2 text-[13px] text-[var(--sa-text-primary)] outline-none focus:border-[var(--sa-accent)] transition-colors";

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    setUploading(true);
    const newUrls: string[] = [];
    for (const file of files) {
      const path = `${productId}/samples/${Date.now()}-${file.name}`;
      const { url, error: uploadErr } = await uploadFile("product-media", path, file);
      if (uploadErr) { setError(uploadErr); }
      else if (url) { newUrls.push(url); }
    }
    setImages((prev) => [...prev, ...newUrls]);
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
  }

  async function handleSave() {
    setSaving(true);
    const newSample: any = {
      id: "sample-" + Date.now(),
      product_id: productId,
      round: nextRound,
      status: "sent",
      courier: form.courier.trim(),
      tracking_number: form.tracking_number.trim(),
      sent_date: form.sent_date,
      received_date: null,
      feedback: form.feedback.trim(),
      approved_at: null,
      images,
    };
    const res = await createSampleForProduct({
      id: newSample.id,
      product_id: productId,
      round: nextRound,
      courier: newSample.courier,
      tracking_number: newSample.tracking_number,
      sent_date: newSample.sent_date,
      received_date: null,
      feedback: newSample.feedback,
      approved_at: null,
      images,
    });
    setSaving(false);
    if (!res.success) { setError(res.error); return; }
    onSaved(newSample as Sample);
    onClose();
  }

  return (
    <>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onClose} className="fixed inset-0 z-40 bg-black/30" />
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }}
        className="fixed inset-0 z-50 flex items-center justify-center p-4"
      >
        <div className="relative z-10 w-full max-w-md rounded-2xl bg-[var(--sa-window)] border border-[var(--sa-border)] shadow-2xl max-h-[90vh] overflow-y-auto">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--sa-border)]">
            <h2 className="text-[14px] font-semibold text-[var(--sa-text-primary)]">Add Sample — Round {nextRound}</h2>
            <button onClick={onClose} className="rounded-lg p-1 hover:bg-[var(--sa-hover)]"><X size={15} className="text-[var(--sa-text-tertiary)]" /></button>
          </div>
          <div className="px-5 py-4 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div><label className="block text-[10px] uppercase tracking-wide font-semibold text-[var(--sa-text-tertiary)] mb-1">Courier</label>
                <input className={inputCls} value={form.courier} onChange={(e) => setForm((f) => ({ ...f, courier: e.target.value }))} placeholder="e.g. DHL Express" /></div>
              <div><label className="block text-[10px] uppercase tracking-wide font-semibold text-[var(--sa-text-tertiary)] mb-1">Tracking #</label>
                <input className={inputCls} value={form.tracking_number} onChange={(e) => setForm((f) => ({ ...f, tracking_number: e.target.value }))} /></div>
            </div>
            <div><label className="block text-[10px] uppercase tracking-wide font-semibold text-[var(--sa-text-tertiary)] mb-1">Sent date</label>
              <input className={inputCls} type="date" value={form.sent_date} onChange={(e) => setForm((f) => ({ ...f, sent_date: e.target.value }))} /></div>
            <div><label className="block text-[10px] uppercase tracking-wide font-semibold text-[var(--sa-text-tertiary)] mb-1">Notes / feedback</label>
              <textarea className={inputCls + " resize-none"} rows={3} value={form.feedback} onChange={(e) => setForm((f) => ({ ...f, feedback: e.target.value }))} /></div>
            <div>
              <label className="block text-[10px] uppercase tracking-wide font-semibold text-[var(--sa-text-tertiary)] mb-2">Photos / Video</label>
              {images.length > 0 && (
                <div className="grid grid-cols-3 gap-2 mb-2">
                  {images.map((url, i) => (
                    <div key={i} className="group relative aspect-square rounded-lg overflow-hidden border border-[var(--sa-border)]">
                      <button
                        type="button"
                        onClick={() => setViewing(i)}
                        aria-label="View the full image"
                        className="block h-full w-full cursor-zoom-in"
                      >
                        <img loading="lazy" decoding="async" src={sizedImage(url, 300)} alt="" className="h-full w-full object-cover" />
                      </button>
                      <button onClick={() => setImages((prev) => prev.filter((_, j) => j !== i))}
                        className="absolute top-1 right-1 hidden group-hover:flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white">
                        <X size={10} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {viewing !== null && (
                <Lightbox
                  items={images.map((u) => ({ url: u }))}
                  startIndex={viewing}
                  onClose={() => setViewing(null)}
                />
              )}
              <input ref={fileRef} type="file" accept="image/*,video/*" multiple className="hidden" onChange={handleUpload} />
              <button onClick={() => fileRef.current?.click()} disabled={uploading}
                className="flex items-center gap-1.5 rounded-lg border border-[var(--sa-border)] px-3 py-1.5 text-[12px] text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)] disabled:opacity-60">
                <Upload size={12} /> {uploading ? "Uploading…" : "Upload photos/video"}
              </button>
            </div>
            {error && <p className="text-[12px] text-[var(--sa-warning)]">{error}</p>}
          </div>
          <div className="flex gap-2 px-5 py-4 border-t border-[var(--sa-border)]">
            <button onClick={onClose} className="flex-1 rounded-lg border border-[var(--sa-border)] py-2 text-[13px] text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)]">Cancel</button>
            <button onClick={handleSave} disabled={saving} className="flex-1 rounded-lg bg-[var(--sa-accent)] py-2 text-[13px] font-medium text-white hover:opacity-90 disabled:opacity-60">
              {saving ? "Saving…" : "Add Sample"}
            </button>
          </div>
        </div>
      </motion.div>
    </>
  );
}

function DocumentsSection({ productId, initialDocs }: { productId: string; initialDocs: DocumentItem[] }) {
  const [docs, setDocs] = useState<DocumentItem[]>(initialDocs ?? []);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    setUploading(true);
    setUploadError(null);
    const newDocs: DocumentItem[] = [];
    for (const file of files) {
      const path = `${productId}/documents/${Date.now()}-${file.name}`;
      const { url, error } = await uploadFile("product-media", path, file);
      if (error) { setUploadError(error); }
      else if (url) {
        newDocs.push({
          id: "doc-" + Date.now(),
          filename: file.name,
          url,
          size_kb: Math.round(file.size / 1024),
          uploaded_at: new Date().toISOString(),
          visible_to_client: true,
        });
      }
    }
    if (newDocs.length) {
      const updated = [...docs, ...newDocs];
      await updateProductDocuments(productId, updated);
      setDocs(updated);
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
  }

  async function removeDoc(id: string) {
    const updated = docs.filter((d) => d.id !== id);
    await updateProductDocuments(productId, updated);
    setDocs(updated);
  }

  function formatSize(kb: number) {
    return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
  }

  return (
    <div className="space-y-2">
      {docs.length > 0 && (
        <div className="space-y-1">
          {docs.map((doc) => (
            <div key={doc.id} className="flex items-center gap-3 rounded-lg border border-[var(--sa-border)] px-3 py-2 hover:bg-[var(--sa-hover)] group transition-colors">
              <FileText size={14} className="shrink-0 text-[var(--sa-text-tertiary)]" />
              <div className="flex-1 min-w-0">
                <a href={doc.url} target="_blank" rel="noreferrer" className="text-[13px] text-[var(--sa-text-primary)] truncate block hover:text-[var(--sa-accent)] transition-colors">
                  {doc.filename}
                </a>
                <p className="text-[11px] text-[var(--sa-text-tertiary)]">{formatSize(doc.size_kb)} · {new Date(doc.uploaded_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</p>
              </div>
              <span className="text-[10px] text-[var(--sa-text-tertiary)] shrink-0">{doc.visible_to_client ? "Client visible" : "Internal"}</span>
              <button onClick={() => removeDoc(doc.id)}
                className="hidden group-hover:flex h-6 w-6 items-center justify-center rounded-md hover:bg-[var(--sa-warning-bg)] hover:text-[var(--sa-danger)] transition-colors text-[var(--sa-text-tertiary)]">
                <X size={12} />
              </button>
            </div>
          ))}
        </div>
      )}
      {docs.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-[var(--sa-border)] py-6">
          <FileText size={20} className="text-[var(--sa-text-tertiary)]" strokeWidth={1.5} />
          <p className="text-[12px] text-[var(--sa-text-tertiary)]">No documents yet</p>
        </div>
      )}
      <input ref={fileRef} type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,image/*" multiple className="hidden" onChange={handleUpload} />
      <button onClick={() => fileRef.current?.click()} disabled={uploading}
        className="flex items-center gap-1.5 rounded-lg border border-[var(--sa-border)] px-3 py-1.5 text-[12px] text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)] transition-colors disabled:opacity-60">
        <Upload size={12} /> {uploading ? "Uploading…" : "Upload document"}
      </button>
      {uploadError && <p className="mt-2 text-[11px] text-[var(--sa-danger)]">Upload failed: {uploadError}</p>}
    </div>
  );
}

export function ProductDetailClient({
  product: initialProduct,
  factory: initialFactory,
  factories,
  milestones,
  updates,
  samples,
  costs,
  project,
  client,
  priceHistory,
  tasks,
  techpackJob,
  productionLog,
  stageSelector,
}: Props) {
  const router = useRouter();
  const [product, setProduct] = useState(initialProduct);
  const [factory, setFactory] = useState(initialFactory);
  const [showEdit, setShowEdit] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showExcludeModal, setShowExcludeModal] = useState(false);
  const [excludeSaving, setExcludeSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  // Which client-facing price fields were just saved, if any. Set by the
  // pricing cards and cleared when the prompt is answered or dismissed.
  const [priceNotice, setPriceNotice] = useState<string[] | null>(null);

  async function setProductionExclusion(reason: string | null) {
    setExcludeSaving(true);
    const updates = reason
      ? { production_excluded_at: new Date().toISOString(), production_excluded_reason: reason }
      : { production_excluded_at: null, production_excluded_reason: null };
    const res = await updateProductFields(product.id, updates as Record<string, unknown>);
    setExcludeSaving(false);
    if (!res.success) {
      alert("Could not update exclusion: " + res.error);
      return;
    }
    setProduct((p) => ({ ...p, ...updates }));
    setShowExcludeModal(false);
  }
  const [localUpdates, setLocalUpdates] = useState(updates);
  const [newUpdate, setNewUpdate] = useState("");
  const [postingUpdate, setPostingUpdate] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [productImages, setProductImages] = useState<string[]>(
    () => ((initialProduct as unknown as { images?: string[] }).images ?? []),
  );

  /**
   * Saves the description, and says something useful when the column is
   * not there yet rather than passing on Postgres's own wording.
   */
  async function saveDescription(text: string): Promise<string | null> {
    const res = await updateProductFields(product.id, { description: text });
    if (res.success) {
      setProduct((prev) => ({ ...prev, description: text } as typeof prev));
      return null;
    }
    const missing = /description/i.test(res.error) && /column|schema cache/i.test(res.error);
    return missing
      ? "Descriptions need a one-time database step — run migrations/054_product_description.sql in Supabase."
      : res.error;
  }
  const [localSamples, setLocalSamples] = useState(samples);
  const [showAddSample, setShowAddSample] = useState(false);
  const [localBom, setLocalBom] = useState<BomItem[]>(() => (product as any).bom_data ?? product.bom ?? []);
  const [showAddMaterial, setShowAddMaterial] = useState(false);
  const [localDocs, setLocalDocs] = useState<DocumentItem[]>(() => (product as any).documents ?? []);

  async function handleDelete() {
    setDeleting(true);
    await deleteProductRow(product.id);
    setDeleting(false);
    router.back();
  }

  const variancePct =
    product.quoted_cost_usd != null && product.target_cost_usd != null && product.target_cost_usd !== 0
      ? ((product.quoted_cost_usd - product.target_cost_usd) / product.target_cost_usd) * 100
      : null;

  function handleSaved(updates: Partial<Product>) {
    setProduct((p) => ({ ...p, ...updates }));
    const newFactory = updates.factory_id
      ? factories.find((f) => f.id === updates.factory_id) ?? null
      : updates.factory_id === null ? null : factory;
    setFactory(newFactory ?? null);
  }

  /**
   * Waits for the write before showing the update.
   *
   * Showing it first and saving after is the nicer animation, and it is
   * exactly what made the old bug invisible: the update appeared whether
   * or not anything had been written. A post is one short sentence, so
   * the wait costs nothing and what is on screen is what is in the
   * database.
   */
  async function addUpdate() {
    const text = newUpdate.trim();
    if (!text || postingUpdate) return;
    setPostingUpdate(true);
    setUpdateError(null);
    const res = await addProductUpdate({ product_id: product.id, text });
    setPostingUpdate(false);
    if (!res.success) { setUpdateError(res.error); return; }
    setLocalUpdates((prev) => [res.update, ...prev]);
    setNewUpdate("");
  }

  /** The eye beside an update. Also never saved before this. */
  async function toggleUpdateVisibility(id: string, visible: boolean) {
    setUpdateError(null);
    const before = localUpdates;
    setLocalUpdates((prev) => prev.map((u) => (u.id === id ? { ...u, visible_to_client: visible } : u)));
    const res = await setUpdateVisibility({ id, product_id: product.id, visible });
    if (!res.success) {
      // Put it back, or the icon claims something that did not happen.
      setLocalUpdates(before);
      setUpdateError(res.error);
    }
  }

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--sa-bg)]">
      {/* Top bar */}
      <div className="flex items-center gap-3 px-5 py-3 panel-border-b bg-[var(--sa-window)]">
        <button
          onClick={() => router.back()}
          className="flex items-center gap-1.5 text-[12px] text-[var(--sa-text-secondary)] hover:text-[var(--sa-text-primary)] transition-colors"
        >
          <ArrowLeft size={13} strokeWidth={2} />
          Back
        </button>
        <span className="text-[var(--sa-border-strong)]">/</span>
        {client && (
          <button
            onClick={() => router.push(`/clients/${client.id}`)}
            className="text-[12px] text-[var(--sa-text-secondary)] hover:text-[var(--sa-accent)] transition-colors"
          >
            {client.name}
          </button>
        )}
        {project && (
          <>
            <ChevronRight size={11} className="text-[var(--sa-text-tertiary)]" />
            <button
              onClick={() => router.push(`/projects/${project.id}`)}
              className="text-[12px] text-[var(--sa-text-secondary)] hover:text-[var(--sa-accent)] transition-colors"
            >
              {project.name}
            </button>
          </>
        )}
        <ChevronRight size={11} className="text-[var(--sa-text-tertiary)]" />
        <span className="text-[12px] font-medium text-[var(--sa-text-primary)] truncate">{product.name}</span>
        <div className="ml-auto flex items-center gap-2 shrink-0">
          {product.production_excluded_at ? (
            <button
              onClick={() => setProductionExclusion(null)}
              disabled={excludeSaving}
              className="flex items-center gap-1.5 rounded-lg border border-[var(--sa-warning)]/40 px-3 py-1.5 text-[12px] text-[var(--sa-warning)] hover:bg-[var(--sa-warning-bg)] transition-colors disabled:opacity-50"
              title="Restore — include in P&L again"
            >
              <CheckCircle size={11} /> Restore
            </button>
          ) : (
            <button
              onClick={() => setShowExcludeModal(true)}
              className="flex items-center gap-1.5 rounded-lg border border-[var(--sa-border)] px-3 py-1.5 text-[12px] text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)] transition-colors"
              title="Exclude from production P&L"
            >
              <X size={11} /> Exclude
            </button>
          )}
          <button
            onClick={() => setShowEdit(true)}
            className="flex items-center gap-1.5 rounded-lg border border-[var(--sa-border)] px-3 py-1.5 text-[12px] text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)] transition-colors"
          >
            <Edit2 size={11} /> Edit
          </button>
          <button
            onClick={() => setShowDeleteConfirm(true)}
            className="flex items-center justify-center rounded-lg border border-[var(--sa-border)] p-1.5 text-[var(--sa-text-tertiary)] hover:border-[var(--sa-danger)] hover:text-[var(--sa-danger)] transition-colors"
            title="Delete product"
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      {/* Exclusion banner */}
      {product.production_excluded_at && (
        <div className="px-6 py-2.5 bg-[var(--sa-warning-bg)] border-b border-[var(--sa-warning)]/40 flex items-center gap-2.5 text-[12px]">
          <X size={13} className="text-[var(--sa-warning)] shrink-0" />
          <div className="flex-1 min-w-0">
            <span className="font-semibold text-[var(--sa-warning)]">Excluded from production</span>
            {product.production_excluded_reason && (
              <span className="text-[var(--sa-warning)]"> · {product.production_excluded_reason}</span>
            )}
            <span className="text-[var(--sa-warning)] ml-2 text-[11px]">
              Hidden from all P&L totals, financial estimates, and the client portal.
            </span>
          </div>
          <button
            onClick={() => setProductionExclusion(null)}
            disabled={excludeSaving}
            className="text-[11px] font-medium text-[var(--sa-warning)] hover:text-[var(--sa-warning)] hover:underline disabled:opacity-50 shrink-0"
          >
            Restore
          </button>
        </div>
      )}

      {/* Product header */}
      <motion.div
        initial={{ opacity: 0, y: -6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="px-6 pt-5 pb-4 bg-[var(--sa-window)] panel-border-b"
      >
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-[22px] font-semibold text-[var(--sa-text-primary)] leading-tight">
              {product.name}
            </h1>
            <div className="flex items-center gap-2 flex-wrap">
              <StatusBadge stage={product.stage} />
              <span className="rounded-full bg-[var(--sa-hover)] px-2 py-0.5 text-[11px] text-[var(--sa-text-secondary)] border border-[var(--sa-border)]">
                {product.category}
              </span>
              {factory && (
                <span className="rounded-full bg-[var(--sa-hover)] px-2 py-0.5 text-[11px] text-[var(--sa-text-secondary)] border border-[var(--sa-border)]">
                  {factory.name}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Stage track — animated, with labels */}
        <StageTrack currentStage={product.stage} animated showLabels size="md" />
      </motion.div>

      {/* Body — the hero across the top, then two columns under it.
          One scroll for the whole page: the columns used to scroll
          separately, which cannot work with something full width above
          them, and a page read like a shop scrolls as one thing. */}
      <div className="flex-1 overflow-y-auto">
        <div className="px-4 pt-5 md:px-6">
          <ProductHero
            product={product}
            images={productImages}
            description={(product as unknown as { description?: string | null }).description ?? null}
            onSaveDescription={saveDescription}
          />
        </div>

        <div className="md:flex">
        {/* Left column */}
        <div className="px-4 md:px-6 py-5 space-y-4 md:flex-[7] md:min-w-0">

          {/* Details */}
          <CollapsibleSection title="Details">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              {[
                { label: "Factory", value: factory?.name ?? "Not assigned" },
                { label: "City / Country", value: factory ? `${factory.city}, ${factory.country}` : "—" },
                { label: "MOQ", value: product.moq != null ? product.moq.toLocaleString() : "—" },
                { label: "Order qty", value: product.order_qty ? product.order_qty.toLocaleString() : "—" },
                { label: "Lead time", value: product.lead_time_days != null ? `${product.lead_time_days} days` : "—" },
                { label: "Quote currency", value: product.quoted_cost_currency },
              ].map(({ label, value }) => (
                <div key={label} className="flex flex-col gap-0.5">
                  <span className="text-[10px] uppercase tracking-wide text-[var(--sa-text-tertiary)]">{label}</span>
                  <span className="text-[13px] text-[var(--sa-text-primary)]">{value}</span>
                </div>
              ))}
            </div>

            {/* Cost comparison */}
            <div className="mt-4 flex items-center gap-4 rounded-xl bg-[var(--sa-bg)] p-3">
              <div className="flex flex-col gap-0.5">
                <span className="text-[10px] uppercase tracking-wide text-[var(--sa-text-tertiary)]">Target</span>
                <span className="font-mono text-[15px] font-semibold text-[var(--sa-text-primary)]">
                  ${product.target_cost_usd}
                </span>
              </div>
              <ChevronRight size={14} className="text-[var(--sa-text-tertiary)]" />
              <div className="flex flex-col gap-0.5">
                <span className="text-[10px] uppercase tracking-wide text-[var(--sa-text-tertiary)]">Quoted</span>
                <span
                  className={cn(
                    "font-mono text-[15px] font-semibold",
                    product.quoted_cost_usd == null
                      ? "text-[var(--sa-text-tertiary)]"
                      : variancePct != null && Math.abs(variancePct) > 5
                      ? variancePct > 0
                        ? "text-[var(--sa-success)]"
                        : "text-[var(--sa-danger)]"
                      : "text-[var(--sa-text-primary)]"
                  )}
                >
                  {product.quoted_cost_usd != null ? `$${product.quoted_cost_usd}` : "—"}
                </span>
              </div>
              {variancePct != null && (
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[11px] font-medium",
                    variancePct > 5
                      ? "bg-[var(--sa-success-bg)] text-[var(--sa-success)]"
                      : variancePct < -5
                      ? "bg-[var(--sa-warning-bg)] text-[var(--sa-danger)]"
                      : "bg-[var(--sa-hover)] text-[var(--sa-text-secondary)]"
                  )}
                >
                  {variancePct > 0 ? "+" : ""}{variancePct.toFixed(1)}%
                </span>
              )}
            </div>
          </CollapsibleSection>

          {/* Media */}
          <CollapsibleSection title="Images & Video">
            <MediaSection productId={product.id} images={productImages} onChange={setProductImages} />
          </CollapsibleSection>

          {/* Auto tags */}
          <CollapsibleSection title="Auto tags">
            <AutoTagsSection product={product} onSaved={(updates) => setProduct((p) => ({ ...p, ...updates }))} />
          </CollapsibleSection>

          {/* Production breakdown */}
          <CollapsibleSection title="Production Breakdown (Sizes × Colours)">
            <ProductionBreakdownSection product={product} onSaved={(updates) => setProduct((p) => ({ ...p, ...updates }))} />
          </CollapsibleSection>

          {/* BOM */}
          <CollapsibleSection title="Bill of Materials">
            {localBom.length === 0 ? (
              <p className="text-[13px] text-[var(--sa-text-tertiary)]">No materials added yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-[12px]">
                  <thead>
                    <tr className="border-b border-[var(--sa-border)]">
                      {["Material", "Supplier", "Unit cost", "Notes"].map((h) => (
                        <th key={h} className="pb-2 text-left font-semibold text-[10px] uppercase tracking-wide text-[var(--sa-text-tertiary)]">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {localBom.map((item) => (
                      <tr key={item.id} className="border-b border-[var(--sa-border)] last:border-0">
                        <td className="py-2 pr-4 font-medium text-[var(--sa-text-primary)]">{item.material}</td>
                        <td className="py-2 pr-4 text-[var(--sa-text-secondary)]">{item.supplier}</td>
                        <td className="py-2 pr-4 font-mono text-[var(--sa-text-primary)]">${item.unit_cost_usd}</td>
                        <td className="py-2 text-[var(--sa-text-tertiary)] italic">{item.notes || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <button onClick={() => setShowAddMaterial(true)} className="mt-3 flex items-center gap-1.5 text-[12px] text-[var(--sa-accent)] hover:opacity-80 transition-opacity">
              <Plus size={12} strokeWidth={2.5} /> Add material
            </button>
          </CollapsibleSection>

          {/* Colorways */}
          {product.colorways.length > 0 && (
            <CollapsibleSection title="Colorways & Variants">
              <div className="flex flex-wrap gap-2">
                {product.colorways.map((c) => (
                  <span
                    key={c}
                    className="rounded-full border border-[var(--sa-border-strong)] px-3 py-1 text-[12px] font-medium text-[var(--sa-text-secondary)] hover:border-[var(--sa-accent)] hover:text-[var(--sa-accent)] transition-colors cursor-default"
                  >
                    {c}
                  </span>
                ))}
              </div>
            </CollapsibleSection>
          )}

          {/* Samples */}
          <CollapsibleSection title={`Samples (${localSamples.length})`}>
            {localSamples.length === 0 ? (
              <p className="text-[13px] text-[var(--sa-text-tertiary)]">No samples yet.</p>
            ) : (
              <div className="space-y-3">
                {localSamples.map((s) => <SampleCard key={s.id} sample={s} />)}
              </div>
            )}
            <button onClick={() => setShowAddSample(true)} className="mt-3 flex items-center gap-1.5 text-[12px] text-[var(--sa-accent)] hover:opacity-80 transition-opacity">
              <Plus size={12} strokeWidth={2.5} /> Add sample
            </button>
          </CollapsibleSection>

          {/* Costs */}
          {costs.length > 0 && (
            <CollapsibleSection title="Production Costs">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-[12px]">
                  <thead>
                    <tr className="border-b border-[var(--sa-border)]">
                      {["Date", "Category", "Description", "Amount", "Billable"].map((h) => (
                        <th key={h} className="pb-2 text-left font-semibold text-[10px] uppercase tracking-wide text-[var(--sa-text-tertiary)]">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {costs.map((c) => (
                      <tr key={c.id} className="border-b border-[var(--sa-border)] last:border-0">
                        <td className="py-2 pr-4 text-[var(--sa-text-tertiary)]">{formatDate(c.date_paid)}</td>
                        <td className="py-2 pr-4">
                          <span className="rounded-full bg-[var(--sa-hover)] px-2 py-0.5 text-[10px] capitalize text-[var(--sa-text-secondary)]">
                            {c.category}
                          </span>
                        </td>
                        <td className="py-2 pr-4 text-[var(--sa-text-primary)]">{c.description}</td>
                        <td className="py-2 pr-4 font-mono text-[var(--sa-text-primary)]">
                          ${c.amount_gbp.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                        </td>
                        <td className="py-2">
                          {c.billable_to_client ? (
                            <span className="text-[10px] text-[var(--sa-success)]">Yes</span>
                          ) : (
                            <span className="text-[10px] text-[var(--sa-text-tertiary)]">No</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CollapsibleSection>
          )}

          {/* Documents */}
          <CollapsibleSection title="Documents (Tech packs, Specs)">
            <DocumentsSection productId={product.id} initialDocs={localDocs} />
          </CollapsibleSection>

          {/* Profit & Sampling P&L */}
          {(product.quoted_cost_usd != null || product.sample_fee_usd != null || product.sample_cost_usd != null) && (
            <CollapsibleSection title="Profit & Sampling P&L">
              {(() => {
                const hasProd = product.quoted_cost_usd != null;
                const hasSampling = product.sample_fee_usd != null || product.sample_cost_usd != null;
                const unitMargin = hasProd && product.target_cost_usd != null ? product.quoted_cost_usd! - product.target_cost_usd : null;
                const marginPct = unitMargin != null && product.target_cost_usd != null && product.target_cost_usd > 0 ? (unitMargin / product.target_cost_usd) * 100 : null;
                const qty = product.order_qty ?? product.moq ?? 0;
                const totalMargin = unitMargin != null ? unitMargin * qty : null;
                const isProfit = unitMargin != null ? unitMargin >= 0 : null;
                const sampleFee = product.sample_fee_usd ?? 0;
                const sampleCost = product.sample_cost_usd ?? 0;
                const sampleMargin = sampleFee - sampleCost;
                const sampleMarginPct = sampleFee > 0 ? (sampleMargin / sampleFee) * 100 : null;

                return (
                  <div className="space-y-4">
                    {hasProd && (
                      <div className="space-y-3">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--sa-text-tertiary)]">Production Margin</p>
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                          {[
                            { label: "Target cost", value: product.target_cost_usd != null ? `$${product.target_cost_usd.toFixed(2)}` : "—", neutral: true },
                            { label: "Quoted / sell", value: `$${product.quoted_cost_usd!.toFixed(2)}`, neutral: true },
                            { label: "Unit margin", value: unitMargin != null ? `${unitMargin >= 0 ? "+" : ""}$${unitMargin.toFixed(2)}` : "—", neutral: unitMargin == null, positive: isProfit ?? false },
                            { label: `Total (×${qty.toLocaleString()})`, value: totalMargin != null ? `${totalMargin >= 0 ? "+" : ""}$${totalMargin.toLocaleString("en-US", { maximumFractionDigits: 0 })}` : "—", neutral: totalMargin == null, positive: isProfit ?? false },
                          ].map(({ label, value, neutral, positive }) => (
                            <div key={label} className="rounded-xl border border-[var(--sa-border)] bg-[var(--sa-bg)] p-3">
                              <p className="text-[10px] uppercase tracking-wide text-[var(--sa-text-tertiary)]">{label}</p>
                              <p className={cn("mt-0.5 font-mono text-[15px] font-semibold", neutral ? "text-[var(--sa-text-primary)]" : positive ? "text-[var(--sa-success)]" : "text-[var(--sa-danger)]")}>{value}</p>
                            </div>
                          ))}
                        </div>
                        <div className="flex items-center gap-2 rounded-lg bg-[var(--sa-hover)] px-3 py-2">
                          {isProfit ? <TrendingUp size={13} className="text-[var(--sa-success)] shrink-0" /> : <TrendingDown size={13} className="text-[var(--sa-danger)] shrink-0" />}
                          <span className={cn("text-[13px] font-semibold", isProfit ? "text-[var(--sa-success)]" : "text-[var(--sa-danger)]")}>
                            {isProfit ? "In profit" : "Below target"} · {marginPct != null ? `${Math.abs(marginPct).toFixed(1)}% margin` : "—"}
                          </span>
                        </div>
                      </div>
                    )}

                    {hasSampling && (
                      <div className="space-y-3">
                        {hasProd && <div className="border-t border-[var(--sa-border)]" />}
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--sa-text-tertiary)]">Sampling P&L</p>
                        <div className="grid grid-cols-3 gap-3">
                          {[
                            { label: "Fee charged", value: sampleFee > 0 ? `$${sampleFee.toFixed(2)}` : "—", neutral: true },
                            { label: "Internal cost", value: sampleCost > 0 ? `$${sampleCost.toFixed(2)}` : "—", neutral: true },
                            { label: "Sample margin", value: `${sampleMargin >= 0 ? "+" : ""}$${sampleMargin.toFixed(2)}`, positive: sampleMargin >= 0 },
                          ].map(({ label, value, neutral, positive }) => (
                            <div key={label} className="rounded-xl border border-[var(--sa-border)] bg-[var(--sa-bg)] p-3">
                              <p className="text-[10px] uppercase tracking-wide text-[var(--sa-text-tertiary)]">{label}</p>
                              <p className={cn("mt-0.5 font-mono text-[15px] font-semibold", neutral ? "text-[var(--sa-text-primary)]" : positive ? "text-[var(--sa-success)]" : "text-[var(--sa-danger)]")}>{value}</p>
                            </div>
                          ))}
                        </div>
                        <div className="flex items-center gap-2 rounded-lg bg-[var(--sa-hover)] px-3 py-2">
                          {sampleMargin >= 0 ? <TrendingUp size={13} className="text-[var(--sa-success)] shrink-0" /> : <TrendingDown size={13} className="text-[var(--sa-danger)] shrink-0" />}
                          <span className={cn("text-[13px] font-semibold", sampleMargin >= 0 ? "text-[var(--sa-success)]" : "text-[var(--sa-danger)]")}>
                            {sampleMargin >= 0 ? "Sampling profitable" : "Sampling at a loss"}
                            {sampleMarginPct != null ? ` · ${Math.abs(sampleMarginPct).toFixed(1)}% margin` : ""}
                          </span>
                          {(sampleFee === 0 && sampleCost > 0) && (
                            <span className="ml-auto text-[11px] text-[var(--sa-text-tertiary)]">No fee set — unrecovered cost</span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </CollapsibleSection>
          )}

          {productionLog}
        </div>

        {/* Right column — below on mobile, sidebar on desktop */}
        <div className="px-4 py-5 space-y-4 bg-[var(--sa-window)] border-t md:border-t-0 md:border-l border-[var(--sa-border)] md:flex-[3] md:min-w-64 md:max-w-80">

          {stageSelector}

          {/* Dates — what the Milestones list became. The old one read a
              table nothing could write to, so it said "No milestones" on
              every product in the system. This one gathers the dates the
              product really has and lets you add your own. */}
          <ProductDates
            productId={product.id}
            projectId={project?.id ?? null}
            expectedSampleDate={product.expected_sample_date ?? null}
            samples={localSamples}
            milestones={milestones}
            tasks={tasks}
            job={techpackJob}
            canEdit={Boolean(project)}
          />

          {/* Pricing */}
          <PricingCard product={product} onSaved={(updates) => setProduct((p) => ({ ...p, ...updates }))} onClientPriceChanged={setPriceNotice} />

          <TechPackPanel
            productId={product.id}
            needsDesign={Boolean(product.needs_design)}
            needsTechpack={Boolean(product.needs_techpack)}
          />
          {/* The four tier editors, folded away. They're empty on most
              styles, and four empty panels in a 320px column is why this
              sidebar had stopped being readable. */}
          <SidebarGroup
            title="Price tiers"
            summary={(() => {
              const parts: string[] = [];
              const cv = product.price_tiers?.length ?? 0;
              const cc = product.composition_tiers?.length ?? 0;
              const iv = product.internal_price_tiers?.length ?? 0;
              const ic = product.internal_composition_tiers?.length ?? 0;
              if (cv + cc > 0) parts.push(`${cv + cc} for the client`);
              if (iv + ic > 0) parts.push(`${iv + ic} of ours`);
              return parts.length > 0 ? parts.join(" · ") : "none set";
            })()}
            defaultOpen={
              (product.price_tiers?.length ?? 0) > 0 ||
              (product.composition_tiers?.length ?? 0) > 0
            }
          >
            <VolumePricingCard kind="client" product={product} onSaved={(updates) => setProduct((p) => ({ ...p, ...updates }))} onClientPriceChanged={setPriceNotice} />
            <CompositionPricingCard kind="client" product={product} onSaved={(updates) => setProduct((p) => ({ ...p, ...updates }))} onClientPriceChanged={setPriceNotice} />
            <VolumePricingCard kind="internal" product={product} onSaved={(updates) => setProduct((p) => ({ ...p, ...updates }))} onClientPriceChanged={setPriceNotice} />
            <CompositionPricingCard kind="internal" product={product} onSaved={(updates) => setProduct((p) => ({ ...p, ...updates }))} onClientPriceChanged={setPriceNotice} />
          </SidebarGroup>

          {/* Price history */}
          <PriceHistoryCard history={priceHistory} />

          {/* Updates */}
          <section className="rounded-xl border border-[var(--sa-border)] overflow-hidden bg-[var(--sa-bg)]">
            <div className="flex items-center justify-between px-4 py-3 panel-border-b">
              <span className="text-[12px] font-semibold uppercase tracking-wider text-[var(--sa-text-secondary)]">
                Updates
              </span>
            </div>

            {/* Add update */}
            <div className="px-4 pt-3 pb-2 panel-border-b border-b border-[var(--sa-border)]">
              <div className="flex gap-2">
                <input
                  value={newUpdate}
                  onChange={(e) => setNewUpdate(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") addUpdate(); }}
                  disabled={postingUpdate}
                  placeholder="Add an update…"
                  className="flex-1 rounded-lg border border-[var(--sa-border)] bg-[var(--sa-window)] px-3 py-1.5 text-[12px] text-[var(--sa-text-primary)] placeholder:text-[var(--sa-text-tertiary)] outline-none focus:border-[var(--sa-accent)] transition-colors disabled:opacity-60"
                />
                <button
                  onClick={addUpdate}
                  disabled={!newUpdate.trim() || postingUpdate}
                  title="Post this update"
                  className="rounded-lg bg-[var(--sa-accent)] px-2.5 py-1.5 text-white hover:opacity-90 disabled:opacity-40 transition-opacity"
                >
                  <Plus size={12} strokeWidth={2.5} />
                </button>
              </div>
              {updateError && (
                <p className="pt-1.5 text-[11.5px] text-[var(--sa-warning)]">{updateError}</p>
              )}
            </div>

            <div className="px-4 py-1 max-h-96 overflow-y-auto">
              {localUpdates.length === 0 ? (
                <p className="py-4 text-[12px] text-center text-[var(--sa-text-tertiary)]">No updates yet</p>
              ) : (
                localUpdates.map((u) => (
                  <UpdateItem key={u.id} update={u} onToggleVisibility={toggleUpdateVisibility} />
                ))
              )}
            </div>
          </section>


          {/* Notes */}
          {product.notes && (
            <div className="rounded-xl border border-[var(--sa-border)] p-4 bg-[var(--sa-bg)]">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sa-text-tertiary)] mb-2">Notes</p>
              <p className="text-[13px] text-[var(--sa-text-secondary)] leading-relaxed">{product.notes}</p>
            </div>
          )}
        </div>
        </div>
      </div>

      <AnimatePresence>
        {priceNotice && (
          <PriceChangeNotice
            productId={product.id}
            fields={priceNotice}
            onClose={() => setPriceNotice(null)}
          />
        )}
        {showAddMaterial && (
          <AddMaterialModal
            productId={product.id}
            existingBom={localBom}
            onClose={() => setShowAddMaterial(false)}
            onSaved={(bom) => setLocalBom(bom)}
          />
        )}
        {showAddSample && (
          <AddSampleModal
            productId={product.id}
            nextRound={localSamples.length + 1}
            onClose={() => setShowAddSample(false)}
            onSaved={(s) => setLocalSamples((prev) => [...prev, s])}
          />
        )}
        {showEdit && (
          <EditProductDrawer
            product={product}
            factories={factories}
            onClose={() => setShowEdit(false)}
            onSaved={handleSaved}
          />
        )}
        {showExcludeModal && (
          <ExcludeProductModal
            productName={product.name}
            saving={excludeSaving}
            onCancel={() => setShowExcludeModal(false)}
            onConfirm={(reason) => setProductionExclusion(reason)}
          />
        )}
        {showDeleteConfirm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setShowDeleteConfirm(false)} className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="relative z-10 w-full max-w-sm rounded-2xl bg-[var(--sa-window)] border border-[var(--sa-border)] shadow-2xl p-6"
            >
              <h2 className="text-[15px] font-semibold text-[var(--sa-text-primary)] mb-2">Delete product?</h2>
              <p className="text-[13px] text-[var(--sa-text-secondary)] mb-2">
                <span className="font-semibold text-[var(--sa-text-primary)]">{product.name}</span> will be permanently deleted.
              </p>
              <p className="text-[12px] text-[var(--sa-danger)] mb-5">This cannot be undone.</p>
              <div className="flex gap-2">
                <button onClick={() => setShowDeleteConfirm(false)} className="flex-1 rounded-lg border border-[var(--sa-border)] py-2 text-[13px] text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)] transition-colors">Cancel</button>
                <button onClick={handleDelete} disabled={deleting} className="flex-1 rounded-lg bg-[var(--sa-danger)] py-2 text-[13px] font-medium text-white hover:opacity-90 disabled:opacity-60 transition-opacity">
                  {deleting ? "Deleting…" : "Delete"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
