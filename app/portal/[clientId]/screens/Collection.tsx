"use client";

import { useMemo } from "react";
import type { PortalFile } from "@/lib/data";
import type { PortalProject, PortalProduct } from "../page";
import {
  Chip,
  EmptyLine,
  PageHead,
  ProductCard,
  cx,
} from "../shell/Primitives";
import {
  KanbanView,
  TableView,
  TimelineView,
  type CollectionView,
} from "../shell/CollectionViews";

// ─────────────────────────────────────────────────────────────
// Collection — handoff screen 03.
//
// The view switcher moved out of the top bar and into the page.
// It belongs to the collection, not to the application: it made
// no sense beside the client's name, and it sat there on the
// overview and the invoices screen where there was nothing for
// it to switch.
// ─────────────────────────────────────────────────────────────

export type CollectionTab = CollectionView | "files";

const TABS: { id: CollectionTab; label: string }[] = [
  { id: "gallery", label: "Gallery" },
  { id: "table", label: "Table" },
  { id: "kanban", label: "Kanban" },
  { id: "timeline", label: "Timeline" },
  { id: "files", label: "Files" },
];

function Tabs({
  value,
  onChange,
}: {
  value: CollectionTab;
  onChange: (t: CollectionTab) => void;
}) {
  return (
    <div
      role="tablist"
      className="-mx-1 flex gap-1 overflow-x-auto"
      style={{ borderBottom: "1px solid var(--sep)" }}
    >
      {TABS.map((t) => {
        const on = t.id === value;
        return (
          <button
            key={t.id}
            role="tab"
            aria-selected={on}
            onClick={() => onChange(t.id)}
            className={cx(
              "shrink-0 px-3 pb-2.5 text-[13.5px] whitespace-nowrap transition-colors",
              on ? "font-semibold" : "font-medium hover:opacity-80",
            )}
            style={{
              color: on ? "var(--label)" : "var(--label-2)",
              boxShadow: on ? "inset 0 -2px 0 var(--accent)" : undefined,
            }}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

function dateRange(project: PortalProject, products: PortalProduct[]): string | null {
  const dates = products
    .map((p) => p.expected_sample_date)
    .concat(project.target_completion)
    .filter((d): d is string => Boolean(d))
    .map((d) => new Date(d).getTime())
    .filter((t) => !Number.isNaN(t))
    .sort((a, b) => a - b);
  if (dates.length === 0) return null;
  const fmt = (t: number) =>
    new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  if (dates.length === 1 || dates[0] === dates[dates.length - 1]) return fmt(dates[0]);
  return `${new Date(dates[0]).toLocaleDateString("en-GB", { day: "numeric", month: "short" })} to ${fmt(dates[dates.length - 1])}`;
}

export function Collection({
  project,
  tab,
  onTab,
  onSelect,
  files,
  filesPane,
}: {
  project: PortalProject;
  tab: CollectionTab;
  onTab: (t: CollectionTab) => void;
  onSelect: (p: PortalProduct) => void;
  files: PortalFile[];
  /** Rendered for the Files tab, so this screen stays about styles. */
  filesPane: (files: PortalFile[]) => React.ReactNode;
}) {
  const products = project.products;
  const projects = useMemo(() => [project], [project]);

  // A collection's files are the ones filed against it, plus anything
  // filed against one of its styles. A client who tags a photo onto a
  // product expects to find it in that product's collection.
  const ownFiles = useMemo(() => {
    const ids = new Set(products.map((p) => p.id));
    return files.filter(
      (f) => f.project_id === project.id || (f.product_id ? ids.has(f.product_id) : false),
    );
  }, [files, products, project.id]);

  const range = dateRange(project, products);
  const live = products.some((p) => p.stage !== "shipped");

  return (
    <div className="flex flex-col gap-4">
      <PageHead
        title={project.name}
        sub={[`${products.length} ${products.length === 1 ? "style" : "styles"}`, range]
          .filter(Boolean)
          .join(" · ")}
        badges={
          <>
            {project.season ? <Chip>{project.season}</Chip> : null}
            <Chip tone={live ? "good" : "neutral"}>{live ? "Active" : "Complete"}</Chip>
          </>
        }
      />

      <Tabs value={tab} onChange={onTab} />

      {tab === "gallery" && (
        <>
          <p
            className="text-[11px] font-semibold uppercase tracking-[.08em]"
            style={{ color: "var(--label-3)" }}
          >
            Styles · {products.length} · click a card to preview
          </p>
          {products.length === 0 ? (
            <EmptyLine>No styles in this collection yet.</EmptyLine>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {products.map((p) => (
                <ProductCard key={p.id} product={p} onClick={() => onSelect(p)} />
              ))}
            </div>
          )}
        </>
      )}

      {tab === "table" && (
        <TableView projects={projects} onSelect={onSelect} exportName={project.name} />
      )}
      {tab === "kanban" && <KanbanView projects={projects} onSelect={onSelect} />}
      {tab === "timeline" && <TimelineView projects={projects} onSelect={onSelect} />}
      {tab === "files" && filesPane(ownFiles)}
    </div>
  );
}
