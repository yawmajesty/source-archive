"use client";

import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/surface";
import { SampleStatusBadge } from "@/components/shared/StatusBadge";
import { imageUrl as sizedImage } from "@/lib/image-url";
import type { BomItem, Product, Sample } from "@/lib/mock-data";
import { updateProductFields } from "../actions";
import { Band, EditableValue, Section } from "./Primitives";

// ─────────────────────────────────────────────────────────────
// Materials and Samples — handoff sections 3 and 4.
//
// Both were tables. A bill of materials is a list of things you can
// see — a cloth, a zip, a snap — and reading it as four columns of
// grey text was the slowest way to answer "which zip did we pick".
// Samples are photographs with a verdict attached, and the verdict
// was the only part the old row showed.
// ─────────────────────────────────────────────────────────────

const money = (n: number | null | undefined) =>
  n == null ? "—" : `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function when(d: string | null | undefined): string {
  if (!d) return "";
  return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function MaterialsSection({
  bom,
  onAdd,
  onRemove,
  extra,
}: {
  bom: BomItem[];
  onAdd: () => void;
  onRemove?: (id: string) => void;
  /** The fabric library links, which are their own panel's business. */
  extra?: React.ReactNode;
}) {
  return (
    <Section
      id="materials"
      title="Materials"
      action={
        <Button kind="quiet" onClick={onAdd}>
          <Plus size={12} strokeWidth={2.5} /> Add from the library
        </Button>
      }
    >
      <div className="flex flex-col gap-3.5">
        {bom.length === 0 ? (
          <p className="text-[12.5px] text-[var(--sa-text-tertiary)]">
            Nothing listed yet. Every fabric, trim and label that goes into the garment belongs here —
            it is what the cost sheet prices.
          </p>
        ) : (
          // A grid, not wrapped flex items: the last card on a row of its
          // own used to stretch across the full width, so four materials
          // read as three materials and a banner.
          <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-2.5">
            {bom.map((item) => (
              <div
                key={item.id}
                className="group relative flex min-w-0 flex-col overflow-hidden rounded-[var(--sa-r-panel)] border border-[var(--sa-border)]"
              >
                {/* A flat swatch, not a photograph. The BOM carries no
                    image, and a grey placeholder box reads as a missing
                    picture; a colour field reads as the material. */}
                <div aria-hidden className="h-[72px]" style={{ background: swatch(item.material) }} />
                <div className="flex flex-col gap-0.5 px-3 pt-2.5 pb-3">
                  <p className="text-[11px] font-semibold tracking-[0.07em] text-[var(--sa-text-tertiary)] uppercase">
                    {item.supplier || "Supplier not set"}
                  </p>
                  <p className="text-[13px] font-semibold text-[var(--sa-text-primary)]">{item.material}</p>
                  {item.notes ? (
                    <p className="text-[12px] text-[var(--sa-text-tertiary)]">{item.notes}</p>
                  ) : null}
                  <p className="sa-nums text-[13px] font-semibold text-[var(--sa-text-primary)]">
                    {money(item.unit_cost_usd)} per garment
                  </p>
                </div>
                {onRemove ? (
                  <button
                    type="button"
                    aria-label={`Remove ${item.material}`}
                    onClick={() => onRemove(item.id)}
                    className="absolute top-2 right-2 rounded-full bg-black/50 p-1 text-white opacity-0 transition-opacity group-hover:opacity-100 hover:bg-[var(--sa-warning)]"
                  >
                    <Trash2 size={11} />
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        )}
        {extra}
      </div>
    </Section>
  );
}

/**
 * A stable colour for a material name.
 *
 * Deterministic rather than random, so the same cloth is the same
 * colour on every visit and on every style that uses it — the swatch
 * is only useful if it is the same swatch twice. Names that say a
 * colour get that colour instead of the hash.
 */
const NAMED: Array<[RegExp, string]> = [
  [/navy|indigo|denim/i, "#27304A"],
  [/black|charcoal/i, "#2A2A2C"],
  [/white|ecru|bone|cream|ivory/i, "#E3E3E8"],
  [/grey|gray|silver|steel/i, "#8E9096"],
  [/olive|khaki|army/i, "#4A4F35"],
  [/sand|stone|taupe|beige/i, "#B9AC97"],
  [/red|burgundy|wine/i, "#6B2630"],
  [/green|forest/i, "#2F4A38"],
  [/brown|tan|chocolate/i, "#5A4432"],
];

function swatch(name: string): string {
  for (const [re, colour] of NAMED) if (re.test(name)) return colour;
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return `hsl(${h} 12% 46%)`;
}

export function SamplesSection({
  samples,
  product,
  onAdd,
  onSaved,
}: {
  samples: Sample[];
  product: Product;
  onAdd: () => void;
  onSaved: (p: Partial<Product>) => void;
}) {
  return (
    <Section
      id="samples"
      title="Samples"
      action={
        <Button kind="quiet" onClick={onAdd}>
          <Plus size={12} strokeWidth={2.5} /> Add sample
        </Button>
      }
    >
      {samples.length === 0 ? (
        <p className="text-[12.5px] text-[var(--sa-text-tertiary)]">
          No samples yet. Each round here carries its photographs and what was said about it.
        </p>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-2.5">
          {samples.map((s) => {
            const photo = (s as unknown as { images?: string[] }).images?.[0] ?? null;
            return (
              <div
                key={s.id}
                className="flex min-w-0 flex-wrap overflow-hidden rounded-[var(--sa-r-panel)] border border-[var(--sa-border)]"
              >
                {photo ? (
                  <img
                    src={sizedImage(photo, 320)}
                    alt={`Round ${s.round}`}
                    loading="lazy"
                    className="min-h-[130px] max-w-[140px] flex-1 basis-[110px] object-cover"
                  />
                ) : (
                  <div className="flex min-h-[130px] max-w-[140px] flex-1 basis-[110px] items-center justify-center bg-[var(--sa-bg)] text-[11.5px] text-[var(--sa-text-tertiary)]">
                    No photo
                  </div>
                )}
                <div className="flex min-w-0 flex-[2] basis-[160px] flex-col gap-1.5 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[14px] font-semibold text-[var(--sa-text-primary)]">Round {s.round}</h3>
                    <SampleStatusBadge status={s.status} />
                  </div>
                  <p className="text-[12px] text-[var(--sa-text-tertiary)]">
                    {[
                      s.received_date ? `Received ${when(s.received_date)}` : s.sent_date ? `Sent ${when(s.sent_date)}` : null,
                      s.courier && s.tracking_number ? `${s.courier} ${s.tracking_number}` : s.courier || null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "No dates recorded"}
                  </p>
                  {s.feedback ? (
                    <p className="text-[13px] leading-snug text-[var(--sa-text-secondary)]">{s.feedback}</p>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <SamplingFees product={product} onSaved={onSaved} />
    </Section>
  );
}

/**
 * What a round costs us and what we charge for it.
 *
 * These three fields were on the old Pricing card in the rail, a long
 * way from the samples they describe, and nothing on the page ever put
 * the fee next to the cost — so a style where sampling quietly ran at
 * a loss looked exactly like one where it did not.
 */
function SamplingFees({
  product,
  onSaved,
}: {
  product: Product;
  onSaved: (p: Partial<Product>) => void;
}) {
  const fee = product.sample_fee_usd ?? 0;
  const cost = product.sample_cost_usd ?? 0;
  const margin = fee - cost;
  const pct = fee > 0 ? Math.round((margin / fee) * 100) : null;

  async function save(patch: Record<string, unknown>) {
    const res = await updateProductFields(product.id, patch);
    if (res.success) onSaved(patch as Partial<Product>);
  }

  return (
    <Band label="Sampling fees">
      <div className="flex flex-wrap gap-2.5">
        <EditableValue
          label="Fee charged to the client"
          value={product.sample_fee_usd != null ? `$${product.sample_fee_usd.toFixed(2)}` : ""}
          placeholder="Not set"
          onSave={(v) => save({ sample_fee_usd: toMoney(v) })}
        />
        <EditableValue
          label="What a round costs us"
          value={product.sample_cost_usd != null ? `$${product.sample_cost_usd.toFixed(2)}` : ""}
          placeholder="Not set"
          onSave={(v) => save({ sample_cost_usd: toMoney(v) })}
        />
        <EditableValue
          label="Next sample expected"
          value={product.expected_sample_date ?? ""}
          placeholder="yyyy-mm-dd"
          onSave={(v) => save({ expected_sample_date: v || null })}
        />
      </div>
      {fee > 0 || cost > 0 ? (
        <p
          className={
            margin < 0
              ? "text-[12.5px] font-medium text-[var(--sa-danger)]"
              : "text-[12.5px] font-medium text-[var(--sa-success)]"
          }
        >
          {margin < 0 ? "Sampling at a loss" : "Sampling pays for itself"} · {money(margin)} a round
          {pct != null ? ` · ${Math.abs(pct)}%` : ""}
          {fee === 0 && cost > 0 ? " · no fee set, so this is unrecovered" : ""}
        </p>
      ) : (
        <p className="text-[12.5px] text-[var(--sa-text-tertiary)]">
          Set both and this line says whether sampling is paying for itself.
        </p>
      )}
    </Band>
  );
}

/** Accepts "$180", "180.00" and "180". */
function toMoney(v: string): number | null {
  const t = v.replace(/[^0-9.-]/g, "");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
