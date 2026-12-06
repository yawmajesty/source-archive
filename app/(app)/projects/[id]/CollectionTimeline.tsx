"use client";

import { useMemo } from "react";
import { imageUrl as sizedImage } from "@/lib/image-url";
import { stagesForProduct } from "@/lib/stages";
import { stageTint } from "@/lib/stage-tints";
import { Chip, EmptyState, Panel, PanelHeader } from "@/components/surface";
import { CalendarDays, ImageIcon } from "lucide-react";
import type { Product } from "@/lib/mock-data";

/**
 * The collection against the calendar.
 *
 * The handoff lists Timeline as a shared view and does not draw the
 * agency's copy, so this answers the one question the other four views
 * cannot: what is due, and in what order.
 *
 * A style's date is its expected sample date where it has one. Styles
 * with no date are not dropped — they are collected at the bottom
 * under "No date set", because an undated style is usually the one
 * that has been forgotten, and hiding it is how it stays forgotten.
 */

function startOfDay(iso: string): number {
  const d = new Date(iso);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function monthKey(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

function dayLabel(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

/** "in 6 days", "today", "11 days ago". */
function relative(iso: string): { text: string; overdue: boolean } {
  const today = startOfDay(new Date().toISOString());
  const then = startOfDay(iso);
  const days = Math.round((then - today) / 86_400_000);
  if (days === 0) return { text: "today", overdue: false };
  if (days > 0) return { text: `in ${days} day${days === 1 ? "" : "s"}`, overdue: false };
  const n = Math.abs(days);
  return { text: `${n} day${n === 1 ? "" : "s"} ago`, overdue: true };
}

export function CollectionTimeline({
  products,
  onOpenProduct,
}: {
  products: Product[];
  onOpenProduct: (id: string) => void;
}) {
  const { months, undated } = useMemo(() => {
    const dated = products
      .filter((p) => p.expected_sample_date)
      .sort(
        (a, b) =>
          startOfDay(a.expected_sample_date!) - startOfDay(b.expected_sample_date!),
      );

    const groups = new Map<string, Product[]>();
    for (const p of dated) {
      const k = monthKey(p.expected_sample_date!);
      const list = groups.get(k);
      if (list) list.push(p);
      else groups.set(k, [p]);
    }

    return {
      months: [...groups.entries()],
      undated: products.filter((p) => !p.expected_sample_date),
    };
  }, [products]);

  function stageLabel(p: Product): string {
    return stagesForProduct(p).find((s) => s.id === p.stage)?.label ?? p.stage;
  }

  function Row({ p, date }: { p: Product; date: string | null }) {
    const rel = date ? relative(date) : null;
    return (
      <button
        type="button"
        onClick={() => onOpenProduct(p.id)}
        className="flex w-full items-center gap-3 border-t border-[var(--sa-border)] px-4 py-2.5 text-left transition-colors first:border-t-0 hover:bg-[var(--sa-hover)] focus-visible:ring-2 focus-visible:ring-[var(--sa-accent)] focus-visible:outline-none focus-visible:ring-inset"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[8px] bg-[var(--sa-chip)]">
          {p.images?.[0] ? (
            <img
              src={sizedImage(p.images[0], 80, { height: 80, resize: "cover" })}
              alt=""
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover"
            />
          ) : (
            <ImageIcon size={13} className="text-[var(--sa-text-tertiary)]" />
          )}
        </span>

        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[12.5px] font-medium text-[var(--sa-text-primary)]">
            {p.name}
          </span>
          <span className="flex min-w-0 items-center gap-1.5 text-[11.5px] text-[var(--sa-text-tertiary)]">
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 shrink-0 rounded-full"
              style={{ background: stageTint(p.stage) }}
            />
            <span className="truncate">{stageLabel(p)}</span>
          </span>
        </span>

        {date && (
          <span className="flex shrink-0 flex-col items-end gap-0.5">
            <span className="sa-nums text-[12px] text-[var(--sa-text-secondary)]">
              {dayLabel(date)}
            </span>
            {rel &&
              (rel.overdue ? (
                <Chip tone="warn">{rel.text}</Chip>
              ) : (
                <span className="text-[11px] text-[var(--sa-text-tertiary)]">{rel.text}</span>
              ))}
          </span>
        )}
      </button>
    );
  }

  if (months.length === 0 && undated.length === 0) {
    return (
      <Panel>
        <EmptyState icon={<CalendarDays size={22} />} line="No styles in this collection yet." />
      </Panel>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {months.map(([month, items]) => (
        <Panel key={month}>
          <PanelHeader title={month} count={items.length} hint="Expected sample date" />
          <div>
            {items.map((p) => (
              <Row key={p.id} p={p} date={p.expected_sample_date ?? null} />
            ))}
          </div>
        </Panel>
      ))}

      {undated.length > 0 && (
        <Panel>
          <PanelHeader
            title="No date set"
            count={undated.length}
            hint="Add an expected sample date on the style's own page"
          />
          <div>
            {undated.map((p) => (
              <Row key={p.id} p={p} date={null} />
            ))}
          </div>
        </Panel>
      )}
    </div>
  );
}
