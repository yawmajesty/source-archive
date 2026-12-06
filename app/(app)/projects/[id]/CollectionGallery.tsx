"use client";

import { useMemo, useState } from "react";
import { ImageIcon } from "lucide-react";
import { stagesForProduct } from "@/lib/stages";
import {
  EmptyState,
  Panel,
  PanelHeader,
  ProductCard,
  ProductPreview,
} from "@/components/surface";
import type { Product } from "@/lib/mock-data";

/**
 * A collection, as the styles in it.
 *
 * This is the handoff's gallery screen. It replaces a dashboard of
 * grouped counts sitting beside a 380px list and a preview pane: four
 * numbers that answer "how big is this and how far along", one stage
 * track, then the styles themselves as photographs.
 *
 * Clicking a card opens the preview over the page rather than
 * navigating, so somebody comparing six styles keeps their place in the
 * row. Previous and next move through the collection without closing.
 * On a phone there is no preview — a panel over a 390px screen is the
 * page with extra steps — so a card goes straight to the style.
 */

function money(n: number | null | undefined): string | null {
  if (n == null) return null;
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** The seven-step track, evenly spaced, with a count under each step. */
function ByStage({ products }: { products: Product[] }) {
  // The track always shows the seven core stages, whether or not any
  // style sits on one: a pipeline with a step missing stops being a
  // pipeline. Design and Tech pack are per-style and live on the card.
  const core = useMemo(
    () => stagesForProduct({ needs_design: false, needs_techpack: false }),
    [],
  );

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of products) m.set(p.stage, (m.get(p.stage) ?? 0) + 1);
    return m;
  }, [products]);

  // How far the collection has got: the furthest stage anybody is on.
  const reached = core.reduce(
    (acc, s, i) => ((counts.get(s.id) ?? 0) > 0 ? i : acc),
    -1,
  );

  return (
    <Panel>
      <PanelHeader title="By stage" />
      {/* Seven columns do not fit on a 390px screen without truncating
          every label to three letters, so on a phone the track scrolls
          sideways at a width where the words survive. */}
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pt-0 pb-4 sm:mx-0 sm:overflow-visible sm:px-4">
        {core.map((s, i) => (
          <div
            key={s.id}
            className="flex w-[104px] shrink-0 flex-col gap-1.5 sm:w-auto sm:min-w-0 sm:flex-1 sm:shrink"
          >
            <span
              className="h-1 rounded-full"
              style={{
                background: i <= reached ? "var(--sa-accent)" : "var(--sa-chip)",
              }}
            />
            <span className="truncate text-[11.5px] text-[var(--sa-text-secondary)]">
              {s.label}{" "}
              <span className="sa-nums font-semibold text-[var(--sa-text-primary)]">
                {counts.get(s.id) ?? 0}
              </span>
            </span>
          </div>
        ))}
      </div>
    </Panel>
  );
}

function Tile({
  label,
  value,
  note,
}: {
  label: string;
  value: string;
  note?: string | null;
}) {
  return (
    <div className="sa-glass flex min-w-0 flex-col gap-1.5 rounded-[var(--sa-r-card)] px-4 py-3.5">
      <span className="truncate text-[10px] font-semibold tracking-[0.08em] text-[var(--sa-text-tertiary)] uppercase">
        {label}
      </span>
      <span className="sa-nums truncate text-[22px] leading-none font-semibold text-[var(--sa-text-primary)]">
        {value}
      </span>
      {note && (
        <span className="truncate text-[11px] text-[var(--sa-text-tertiary)]">{note}</span>
      )}
    </div>
  );
}

export function CollectionGallery({
  products,
  withTechpack,
  hasFabricLibrary = false,
  onAddStyle,
}: {
  products: Product[];
  /** Ids of styles that already have a tech pack — see techpack-coverage.ts. */
  withTechpack: string[];
  /** Drives the "No fabric" chip, which only means something once a style can have one. */
  hasFabricLibrary?: boolean;
  onAddStyle?: () => void;
}) {
  const hasPack = useMemo(() => new Set(withTechpack), [withTechpack]);
  const [previewAt, setPreviewAt] = useState<number | null>(null);

  const inSampling = products.filter((p) => p.stage === "sampling").length;
  const inProduction = products.filter((p) => p.stage === "production").length;
  const priced = products.filter((p) => p.client_unit_price_usd != null);
  const unitsPlanned = products.reduce((n, p) => n + (p.order_qty ?? 0), 0);

  /** The numbers and the warnings one card carries. */
  function cardFor(p: Product) {
    const cost = p.quoted_cost_usd ?? null;
    const price = p.client_unit_price_usd ?? null;
    const margin =
      cost != null && price != null && price > 0
        ? Math.round(((price - cost) / price) * 100)
        : null;

    const numbers =
      cost != null || price != null
        ? [
            { label: "Cost", value: money(cost) ?? "—" },
            { label: "Client price", value: money(price) ?? "—" },
            {
              label: "Margin",
              value: margin == null ? "—" : `${margin}%`,
              tone: "good" as const,
            },
          ]
        : [];

    const missing: string[] = [];
    if (cost == null) missing.push("No quote");
    if (!hasPack.has(p.id)) missing.push("No tech pack");
    if (hasFabricLibrary && !p.fabric) missing.push("No fabric");

    return {
      numbers,
      missing,
      note:
        numbers.length === 0
          ? "No prices yet. Add a factory quote to see cost and margin."
          : null,
      footnote: p.order_qty ? `${p.order_qty.toLocaleString()} units planned` : null,
    };
  }

  const open = previewAt != null ? (products[previewAt] ?? null) : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Styles" value={String(products.length)} />
        <Tile label="In sampling" value={String(inSampling)} />
        <Tile label="In production" value={String(inProduction)} />
        <Tile
          label="Units planned"
          value={unitsPlanned.toLocaleString()}
          note={
            priced.length > 0
              ? `across ${priced.length} priced ${priced.length === 1 ? "style" : "styles"}`
              : null
          }
        />
      </div>

      <ByStage products={products} />

      {products.length === 0 ? (
        <Panel>
          <EmptyState
            icon={<ImageIcon size={22} />}
            line="No styles in this collection yet."
            action={
              onAddStyle ? (
                <button
                  type="button"
                  onClick={onAddStyle}
                  className="inline-flex h-[34px] items-center rounded-full bg-[var(--sa-accent)] px-4 text-[13px] font-medium text-white hover:opacity-90"
                >
                  Add a style
                </button>
              ) : undefined
            }
          />
        </Panel>
      ) : (
        <>
          <p className="text-[10px] font-semibold tracking-[0.08em] text-[var(--sa-text-tertiary)] uppercase">
            Styles · {products.length} · click a card to preview
          </p>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {products.map((p, i) => {
              const c = cardFor(p);
              const shared = {
                name: p.name,
                image: p.images?.[0] ?? null,
                stage: p.stage,
                product: p,
                category: p.category,
                numbers: c.numbers,
                missing: c.missing,
                note: c.note,
                footnote: c.footnote,
              };
              return (
                <div key={p.id}>
                  {/* A phone goes straight to the page; the preview is a
                      desktop affordance for comparing siblings. */}
                  <div className="hidden sm:block">
                    <ProductCard {...shared} onClick={() => setPreviewAt(i)} />
                  </div>
                  <div className="sm:hidden">
                    <ProductCard {...shared} href={`/products/${p.id}`} />
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {open && previewAt != null && (
        <ProductPreview
          name={open.name}
          image={open.images?.[0] ?? null}
          stage={open.stage}
          product={open}
          category={open.category}
          numbers={[
            ...cardFor(open).numbers,
            {
              label: "Units planned",
              value: open.order_qty ? open.order_qty.toLocaleString() : "—",
            },
          ]}
          note={cardFor(open).note}
          index={previewAt}
          total={products.length}
          href={`/products/${open.id}`}
          onPrev={() => setPreviewAt((previewAt - 1 + products.length) % products.length)}
          onNext={() => setPreviewAt((previewAt + 1) % products.length)}
          onClose={() => setPreviewAt(null)}
        />
      )}
    </div>
  );
}
