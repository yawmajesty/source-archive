"use client";

import { useMemo } from "react";
import { imageUrl as sizedImage } from "@/lib/image-url";
import { stagesForProduct } from "@/lib/stages";
import { stageTint } from "@/lib/stage-tints";
import { Chip } from "@/components/surface";
import { ImageIcon } from "lucide-react";
import type { Product } from "@/lib/mock-data";

/**
 * The collection as a board, one column per stage.
 *
 * The handoff lists Kanban as a shared view but does not draw the
 * agency's copy, so this is built from the same parts as the gallery:
 * the stage ramp for the column heads, a photograph and a price on
 * each card.
 *
 * Columns are the seven core stages. A style sitting on one of the two
 * optional phases — Design or Tech pack — gets its own column only
 * when at least one style in the collection has that phase switched
 * on, so a board does not grow two permanently empty columns.
 *
 * Drag and drop is deliberately not here: the stage is set on the
 * style's own page, which is the one place that writes it, and a board
 * that silently disagrees with that page is worse than one you read.
 */
export function CollectionKanban({
  products,
  onOpenProduct,
}: {
  products: Product[];
  onOpenProduct: (id: string) => void;
}) {
  const columns = useMemo(() => {
    const anyDesign = products.some((p) => p.needs_design);
    const anyTechpack = products.some((p) => p.needs_techpack);
    const stages = stagesForProduct({
      needs_design: anyDesign,
      needs_techpack: anyTechpack,
    });
    return stages.map((s) => ({
      ...s,
      items: products.filter((p) => p.stage === s.id),
    }));
  }, [products]);

  return (
    <div className="-mx-4 overflow-x-auto px-4 sm:-mx-6 sm:px-6">
      <div className="flex gap-3 pb-2">
        {columns.map((col) => (
          <section
            key={col.id}
            className="sa-glass flex w-[230px] shrink-0 flex-col rounded-[var(--sa-r-card)]"
          >
            <header className="flex items-center gap-2 px-3 py-2.5">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ background: stageTint(col.id as never) }}
              />
              <span className="min-w-0 flex-1 truncate text-[11.5px] font-semibold tracking-[0.06em] text-[var(--sa-text-secondary)] uppercase">
                {col.label}
              </span>
              <span className="sa-nums shrink-0 text-[11.5px] text-[var(--sa-text-tertiary)]">
                {col.items.length}
              </span>
            </header>

            <div className="flex flex-col gap-2 px-2 pb-2">
              {col.items.length === 0 ? (
                <p className="px-1 pb-2 text-[11.5px] text-[var(--sa-text-tertiary)]">
                  Nothing here.
                </p>
              ) : (
                col.items.map((p) => {
                  const price = p.client_unit_price_usd ?? null;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onOpenProduct(p.id)}
                      className="flex gap-2.5 rounded-[var(--sa-r-panel)] border border-[var(--sa-border)] bg-[var(--sa-window)] p-2 text-left transition-colors hover:bg-[var(--sa-hover)] focus-visible:ring-2 focus-visible:ring-[var(--sa-accent)] focus-visible:outline-none"
                    >
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[8px] bg-[var(--sa-chip)]">
                        {p.images?.[0] ? (
                          <img
                            src={sizedImage(p.images[0], 88, { height: 88, resize: "cover" })}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <ImageIcon size={14} className="text-[var(--sa-text-tertiary)]" />
                        )}
                      </span>

                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="truncate text-[12.5px] font-medium text-[var(--sa-text-primary)]">
                          {p.name}
                        </span>
                        <span className="truncate text-[11px] text-[var(--sa-text-tertiary)]">
                          {p.category || "Uncategorised"}
                        </span>
                        {price == null ? (
                          <span className="mt-0.5">
                            <Chip tone="warn">No price</Chip>
                          </span>
                        ) : (
                          <span className="sa-nums text-[11.5px] font-semibold text-[var(--sa-text-primary)]">
                            ${price.toFixed(2)}
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
