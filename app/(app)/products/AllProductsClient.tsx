"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Box, ChevronsUpDown, Images, Plus, Search, Upload, X,
} from "lucide-react";
import { Button, Chip, SegmentedControl, Toolbar } from "@/components/surface";
import { ProductCard, ProductPreview, StageBar } from "@/components/surface/Product";
import { BulkPhotoDialog } from "@/components/products/BulkPhotoDialog";
import { FILTER_STAGES, SHORT_STAGE_LABEL, normaliseStage } from "@/lib/stages";
import { imageUrl as sizedImage } from "@/lib/image-url";
import { cn } from "@/lib/utils";
import type { Client, Factory, Product, Project } from "@/lib/mock-data";

// ─────────────────────────────────────────────────────────────
// All Products.
//
// Every style the agency has ever made, across every client. It was a
// line sheet: one row each, a generic box icon where the garment
// should be, no stated order, and a single click that only selected —
// you had to double-click to open, which nothing else in the app does.
//
// Garments are recognised, not read. So: a grid of photographs,
// newest first, grouped by when they were added, with the list kept
// as a second view because comparing costs down a column is genuinely
// faster there.
//
// The uncomfortable part is that most of this catalogue has no
// photograph, which is why the banner counts them and the card itself
// is a drop target. The grid is only worth having if the pictures
// arrive, so the page says how far off that is rather than showing
// four hundred placeholders without comment.
// ─────────────────────────────────────────────────────────────

interface Props {
  products: Product[];
  factories: Factory[];
  clients: Client[];
  projects: Project[];
}

type View = "grid" | "list";
type SortKey = "newest" | "oldest" | "name" | "cost-high" | "cost-low";

const SORTS: Array<{ id: SortKey; label: string }> = [
  { id: "newest", label: "Newest first" },
  { id: "oldest", label: "Oldest first" },
  { id: "name", label: "Name" },
  { id: "cost-high", label: "Cost high to low" },
  { id: "cost-low", label: "Cost low to high" },
];

const VIEW_KEY = "all-products-view";
const BANNER_KEY = "all-products-photo-banner";

/** Grouping only makes sense when the order is chronological. */
const GROUPED: SortKey[] = ["newest", "oldest"];

const DAY = 86_400_000;

function money(v: number | null | undefined): string | null {
  if (v == null) return null;
  return `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** "Today", "Yesterday", "4 days ago", then "28 Nov". */
function addedLabel(iso: string | null | undefined, now: number): string {
  if (!iso) return "";
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  const days = Math.floor((now - t) / DAY);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  const d = new Date(t);
  const sameYear = d.getUTCFullYear() === new Date(now).getUTCFullYear();
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: sameYear ? undefined : "numeric",
  });
}

/** "This week", then one group per calendar month. */
function groupOf(iso: string | null | undefined, now: number): string {
  if (!iso) return "No date";
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "No date";
  if (now - t < 7 * DAY) return "This week";
  return new Date(t).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

export function AllProductsClient({ products, factories, clients, projects }: Props) {
  const router = useRouter();

  const [view, setView] = useState<View>("grid");
  const [sort, setSort] = useState<SortKey>("newest");
  const [search, setSearch] = useState("");
  const [stage, setStage] = useState<string>("all");
  const [clientId, setClientId] = useState<string>("all");
  const [factoryId, setFactoryId] = useState<string>("all");
  const [shownPerGroup, setShownPerGroup] = useState<Record<string, number>>({});
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [bannerOff, setBannerOff] = useState(false);
  const [showBulk, setShowBulk] = useState(false);
  const [localImages, setLocalImages] = useState<Record<string, string>>({});

  // Remembered per browser, not per session: the choice between a
  // grid and a list is about how somebody works, not about one visit.
  useEffect(() => {
    try {
      const v = localStorage.getItem(VIEW_KEY);
      if (v === "grid" || v === "list") setView(v);
      if (localStorage.getItem(BANNER_KEY) === "off") setBannerOff(true);
    } catch {
      // Private window, blocked storage. The defaults are fine.
    }
  }, []);

  function chooseView(v: View) {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {}
  }

  // Fixed at mount. Recomputing it per render makes "Today" flip to
  // "Yesterday" mid-session and regroups the page under the reader.
  const now = useMemo(() => Date.now(), []);

  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const clientById = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const factoryById = useMemo(() => new Map(factories.map((f) => [f.id, f])), [factories]);

  /** Everything the page needs about a style, worked out once. */
  const rows = useMemo(
    () =>
      products.map((p) => {
        const project = p.project_id ? projectById.get(p.project_id) : undefined;
        const client = project ? clientById.get(project.client_id) : undefined;
        const factory = p.factory_id ? factoryById.get(p.factory_id) : undefined;
        const image = localImages[p.id] ?? p.images?.[0] ?? null;
        return {
          product: p,
          image,
          clientId: client?.id ?? null,
          clientName: client?.name?.trim() ?? null,
          factoryId: factory?.id ?? null,
          factoryName: factory?.name?.trim() ?? null,
          projectName: project?.name ?? null,
          stage: normaliseStage(p.stage),
          cost: p.quoted_cost_usd ?? p.target_cost_usd ?? null,
          added: p.created_at ?? null,
        };
      }),
    [products, projectById, clientById, factoryById, localImages],
  );

  type Row = (typeof rows)[number];

  /**
   * Everything except the stage filter.
   *
   * The stage counts beside each capsule have to answer "how many of
   * what I am currently looking at", so they are counted from this —
   * narrowing by stage must not change the numbers on the other stage
   * buttons, or pressing one makes the rest read as zero.
   */
  const preStage = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (clientId !== "all" && r.clientId !== clientId) return false;
      if (factoryId !== "all" && r.factoryId !== factoryId) return false;
      if (!q) return true;
      return [r.product.name, r.product.category, r.clientName, r.factoryName, r.projectName]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [rows, search, clientId, factoryId]);

  const stageCounts = useMemo(() => {
    const out: Record<string, number> = {};
    for (const r of preStage) out[r.stage] = (out[r.stage] ?? 0) + 1;
    return out;
  }, [preStage]);

  const filtered = useMemo(
    () => (stage === "all" ? preStage : preStage.filter((r) => r.stage === stage)),
    [preStage, stage],
  );

  const sorted = useMemo(() => {
    const out = [...filtered];
    const t = (r: Row) => (r.added ? new Date(r.added).getTime() : 0);
    switch (sort) {
      case "newest": out.sort((a, b) => t(b) - t(a)); break;
      case "oldest": out.sort((a, b) => t(a) - t(b)); break;
      case "name": out.sort((a, b) => a.product.name.localeCompare(b.product.name)); break;
      // A style with no cost sorts last either way: it is not cheap,
      // it is unknown, and putting it at the top of "cost low to high"
      // would say the opposite.
      case "cost-high": out.sort((a, b) => (b.cost ?? -Infinity) - (a.cost ?? -Infinity)); break;
      case "cost-low": out.sort((a, b) => (a.cost ?? Infinity) - (b.cost ?? Infinity)); break;
    }
    return out;
  }, [filtered, sort]);

  /** One section per period, in the order they already sort in. */
  const groups = useMemo(() => {
    if (!GROUPED.includes(sort)) return [{ label: "", rows: sorted }];
    const out: Array<{ label: string; rows: Row[] }> = [];
    for (const r of sorted) {
      const label = groupOf(r.added, now);
      const last = out[out.length - 1];
      if (last && last.label === label) last.rows.push(r);
      else out.push({ label, rows: [r] });
    }
    return out;
  }, [sorted, sort, now]);

  const noPhoto = filtered.filter((r) => !r.image);
  const previewRows = sorted;
  const previewIndex = previewId ? previewRows.findIndex((r) => r.product.id === previewId) : -1;

  // On a phone a panel over the page is the product page with less
  // room, so the card goes straight there instead.
  const roomForPreview = useRoomForPreview();

  function open(r: Row) {
    if (roomForPreview) setPreviewId(r.product.id);
    else router.push(`/products/${r.product.id}`);
  }

  const activeFilters =
    search.trim() !== "" || stage !== "all" || clientId !== "all" || factoryId !== "all";

  function clearFilters() {
    setSearch("");
    setStage("all");
    setClientId("all");
    setFactoryId("all");
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="shrink-0">
        <Toolbar
          back="/dashboard"
          crumbs={[{ label: "All Products" }]}
          actions={
            <div className="flex shrink-0 items-center gap-2">
              <Button kind="glass" onClick={() => setShowBulk(true)}>
                <Images size={13} /> <span className="hidden sm:inline">Photos</span>
              </Button>
              <Link
                href="/projects"
                className="mac-button mac-button-primary inline-flex shrink-0 items-center gap-1.5"
              >
                <Plus size={13} strokeWidth={2.4} />
                <span className="hidden sm:inline">Add product</span>
              </Link>
            </div>
          }
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[1180px] px-4 pb-10 md:px-6">
          {/* Title row */}
          <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3 pt-4 pb-3">
            <div className="min-w-0">
              <h1 className="text-[24px] leading-tight font-semibold tracking-[-0.01em] text-[var(--sa-text-primary)]">
                All Products
              </h1>
              <p className="mt-0.5 text-[12.5px] text-[var(--sa-text-tertiary)]">
                {sorted.length.toLocaleString()} product{sorted.length === 1 ? "" : "s"}
                {" · "}
                {SORTS.find((s) => s.id === sort)!.label.toLowerCase()}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Popup
                label="Sort"
                value={SORTS.find((s) => s.id === sort)!.label.toLowerCase()}
                options={SORTS.map((s) => ({ id: s.id, label: s.label }))}
                onPick={(id) => setSort(id as SortKey)}
              />
              <Popup
                label="Client"
                value={clientId === "all" ? "all" : clientById.get(clientId)?.name ?? "all"}
                options={[
                  { id: "all", label: "All clients" },
                  ...clients.map((c) => ({ id: c.id, label: c.name })),
                ]}
                onPick={setClientId}
              />
              <Popup
                label="Factory"
                value={factoryId === "all" ? "all" : factoryById.get(factoryId)?.name ?? "all"}
                options={[
                  { id: "all", label: "All factories" },
                  ...factories.map((f) => ({ id: f.id, label: f.name })),
                ]}
                onPick={setFactoryId}
              />
              <SegmentedControl<View>
                value={view}
                onChange={chooseView}
                options={[
                  { value: "grid", label: "Grid" },
                  { value: "list", label: "List" },
                ]}
              />
            </div>
          </header>

          {/* Search and the stage filters, with their counts */}
          <div className="flex flex-wrap items-center gap-2 pb-3">
            <label className="flex h-9 w-full max-w-[320px] items-center gap-2 rounded-full border border-[var(--sa-border)] bg-[var(--sa-window)] px-3.5">
              <Search size={13} className="shrink-0 text-[var(--sa-text-tertiary)]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search products…"
                aria-label="Search products"
                className="min-w-0 flex-1 bg-transparent text-[13px] text-[var(--sa-text-primary)] outline-none placeholder:text-[var(--sa-text-tertiary)]"
              />
              {search && (
                <button onClick={() => setSearch("")} aria-label="Clear search">
                  <X size={13} className="text-[var(--sa-text-tertiary)]" />
                </button>
              )}
            </label>

            <div className="flex flex-wrap items-center gap-1">
              <StageChip
                label="All"
                count={preStage.length}
                active={stage === "all"}
                onClick={() => setStage("all")}
              />
              {FILTER_STAGES.map((s) => (
                <StageChip
                  key={s.id}
                  label={SHORT_STAGE_LABEL[s.id] ?? s.label}
                  count={stageCounts[s.id] ?? 0}
                  active={stage === s.id}
                  onClick={() => setStage(s.id)}
                />
              ))}
            </div>
          </div>

          {/* How far off the grid is from being worth having */}
          {!bannerOff && noPhoto.length > 0 && (
            <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[var(--sa-r-panel)] border border-[var(--sa-border)] bg-[var(--sa-selected)] px-3.5 py-2.5">
              <p className="min-w-0 flex-1 text-[12.5px] text-[var(--sa-selected-text)]">
                <strong className="font-semibold">
                  {noPhoto.length} product{noPhoto.length === 1 ? "" : "s"}{" "}
                  {noPhoto.length === 1 ? "has" : "have"} no photo.
                </strong>{" "}
                The grid works best with one. Drop an image on a card, or add them in bulk.
              </p>
              <Button kind="primary" onClick={() => setShowBulk(true)}>
                <Upload size={13} /> Add photos in bulk
              </Button>
              <button
                onClick={() => {
                  setBannerOff(true);
                  try {
                    localStorage.setItem(BANNER_KEY, "off");
                  } catch {}
                }}
                aria-label="Dismiss"
                className="shrink-0 text-[var(--sa-selected-text)] opacity-60 hover:opacity-100"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {/* The catalogue */}
          {products.length === 0 ? (
            <Empty
              title="No products yet"
              line="Every style you make lives here, across every client."
              action={<Link href="/projects" className="mac-button mac-button-primary">Add a product</Link>}
            />
          ) : sorted.length === 0 ? (
            <Empty
              title="Nothing matches"
              line="No style fits the search and filters you have on."
              action={<Button kind="glass" onClick={clearFilters}>Clear filters</Button>}
            />
          ) : view === "grid" ? (
            <div className="flex flex-col gap-6">
              {groups.map((g) => {
                const cap = shownPerGroup[g.label] ?? 15;
                const shown = g.rows.slice(0, cap);
                return (
                  <section key={g.label || "all"}>
                    {g.label && (
                      <div className="mb-2.5 flex flex-wrap items-baseline gap-2">
                        <h2 className="text-[13px] font-semibold text-[var(--sa-text-primary)]">
                          {g.label}
                        </h2>
                        <span className="text-[11.5px] text-[var(--sa-text-tertiary)]">
                          {g.rows.length} added
                          {shown.length < g.rows.length && ` · showing ${shown.length}`}
                        </span>
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                      {shown.map((r) => (
                        <Card key={r.product.id} row={r} now={now} onOpen={() => open(r)} onPhoto={setLocalImages} />
                      ))}
                    </div>
                    {shown.length < g.rows.length && (
                      <div className="mt-3.5 flex justify-center">
                        <Button
                          kind="glass"
                          onClick={() =>
                            setShownPerGroup((prev) => ({
                              ...prev,
                              [g.label]: (prev[g.label] ?? 15) + 20,
                            }))
                          }
                        >
                          Show more{g.label ? ` from ${g.label.replace(/ \d{4}$/, "")}` : ""}
                        </Button>
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          ) : (
            <ListView rows={sorted} now={now} onOpen={open} />
          )}

          <p className="pt-6 text-[11.5px] text-[var(--sa-text-tertiary)]">
            Cost is the factory&apos;s quote where there is one, otherwise the target. It is never
            the price a client pays.
          </p>
        </div>
      </div>

      {previewIndex >= 0 && (
        <ProductPreview
          name={previewRows[previewIndex].product.name}
          image={previewRows[previewIndex].image}
          stage={previewRows[previewIndex].product.stage}
          product={previewRows[previewIndex].product}
          category={previewRows[previewIndex].product.category}
          numbers={[
            {
              label: "Cost",
              value: money(previewRows[previewIndex].cost) ?? "Not quoted",
            },
            {
              label: "Units",
              value:
                previewRows[previewIndex].product.order_qty?.toLocaleString() ??
                previewRows[previewIndex].product.moq?.toLocaleString() ??
                "—",
            },
          ]}
          href={`/products/${previewRows[previewIndex].product.id}`}
          index={previewIndex}
          total={previewRows.length}
          onPrev={() =>
            setPreviewId(
              previewRows[(previewIndex - 1 + previewRows.length) % previewRows.length].product.id,
            )
          }
          onNext={() =>
            setPreviewId(previewRows[(previewIndex + 1) % previewRows.length].product.id)
          }
          onClose={() => setPreviewId(null)}
        />
      )}

      {showBulk && (
        <BulkPhotoDialog
          products={rows
            .filter((r) => !r.image)
            .map((r) => ({
              id: r.product.id,
              name: r.product.name,
              client: r.clientName,
              project: r.projectName,
            }))}
          onClose={() => setShowBulk(false)}
          onSaved={(next) => setLocalImages((prev) => ({ ...prev, ...next }))}
        />
      )}
    </div>
  );
}

/** Whether there is room to open a panel over the page. */
function useRoomForPreview(): boolean {
  const [ok, setOk] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const sync = () => setOk(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  return ok;
}

type CardRow = {
  product: Product;
  image: string | null;
  clientName: string | null;
  factoryName: string | null;
  cost: number | null;
  added: string | null;
};

function Card({
  row, now, onOpen, onPhoto,
}: {
  row: CardRow;
  now: number;
  onOpen: () => void;
  onPhoto: (next: (prev: Record<string, string>) => Record<string, string>) => void;
}) {
  const [busy, setBusy] = useState(false);

  // Who it is for, then who is making it. The page covers every
  // client, so the client is what you scan by; the factory is the
  // answer to the next question and fits on the same line.
  const under = [row.clientName, row.factoryName].filter(Boolean).join(" · ");

  async function upload(file: File) {
    if (busy) return;
    setBusy(true);
    const { uploadFile } = await import("@/lib/storage");
    const { recordAgencyProductMedia, updateProductImages } = await import("./[id]/actions");
    const path = `${row.product.id}/${Date.now()}-${file.name.replace(/[^\w.-]+/g, "_")}`;
    const up = await uploadFile("product-media", path, file);
    if (up.url) {
      const media = await recordAgencyProductMedia(row.product.id, [{ url: up.url, kind: "image" }]);
      if (!media.success) await updateProductImages(row.product.id, [up.url]);
      onPhoto((prev) => ({ ...prev, [row.product.id]: up.url! }));
    }
    setBusy(false);
  }

  return (
    <ProductCard
      name={row.product.name}
      image={row.image}
      stage={row.product.stage}
      product={row.product}
      category={under || null}
      badge={busy ? "Uploading…" : addedLabel(row.added, now)}
      priceLine={row.cost != null ? { value: money(row.cost)!, word: "cost" } : null}
      note={row.cost == null ? "No cost yet" : null}
      onClick={onOpen}
      onDropImage={upload}
    />
  );
}

function ListView({
  rows, now, onOpen,
}: {
  rows: Array<CardRow & { stage: string }>;
  now: number;
  onOpen: (r: any) => void;
}) {
  return (
    <div className="overflow-hidden rounded-[var(--sa-r-card)] border border-[var(--sa-border)] bg-[var(--sa-window)]">
      <div className="hidden items-center gap-3 border-b border-[var(--sa-border)] px-3 py-2 text-[10px] font-semibold tracking-wider text-[var(--sa-text-tertiary)] uppercase sm:flex">
        <span className="w-10 shrink-0" />
        <span className="flex-1">Product</span>
        <span className="w-28 shrink-0">Stage</span>
        <span className="hidden w-40 shrink-0 xl:block">Client · factory</span>
        <span className="w-20 shrink-0 text-right">Cost</span>
        <span className="w-20 shrink-0 text-right">Added</span>
      </div>
      {rows.map((r) => (
        <button
          key={r.product.id}
          onClick={() => onOpen(r)}
          className="flex w-full items-center gap-3 border-b border-[var(--sa-border)] px-3 py-2 text-left last:border-0 hover:bg-[var(--sa-hover)]"
        >
          {/* A thumbnail where the generic box icon used to be. The
              whole point of the rebuild is that a garment is
              recognised rather than read. */}
          <span className="h-10 w-10 shrink-0 overflow-hidden rounded-[8px] bg-[var(--sa-chip)]">
            {r.image ? (
              <img
                src={sizedImage(r.image, 80, { height: 80, resize: "cover" })}
                alt=""
                loading="lazy"
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="flex h-full items-center justify-center">
                <Box size={14} className="text-[var(--sa-text-tertiary)]" />
              </span>
            )}
          </span>

          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-medium text-[var(--sa-text-primary)]">
              {r.product.name}
            </span>
            <span className="block truncate text-[11.5px] text-[var(--sa-text-tertiary)] xl:hidden">
              {[r.clientName, r.factoryName].filter(Boolean).join(" · ") || "—"}
            </span>
          </span>

          <span className="hidden w-28 shrink-0 sm:block">
            <Chip>{SHORT_STAGE_LABEL[r.stage] ?? r.stage}</Chip>
          </span>
          <span className="hidden w-40 shrink-0 truncate text-[12px] text-[var(--sa-text-secondary)] xl:block">
            {[r.clientName, r.factoryName].filter(Boolean).join(" · ") || "—"}
          </span>
          <span className="sa-nums w-20 shrink-0 text-right text-[12.5px] text-[var(--sa-text-primary)]">
            {money(r.cost) ?? "—"}
          </span>
          <span className="hidden w-20 shrink-0 text-right text-[11.5px] text-[var(--sa-text-tertiary)] sm:block">
            {addedLabel(r.added, now)}
          </span>
        </button>
      ))}
    </div>
  );
}

/** One of the three pop-up filters in the title row. */
function Popup({
  label, value, options, onPick,
}: {
  label: string;
  value: string;
  options: Array<{ id: string; label: string }>;
  onPick: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function away(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function esc(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="sa-glass-btn flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] text-[var(--sa-text-primary)]"
      >
        <span className="text-[var(--sa-text-tertiary)]">{label}:</span>
        <span className="max-w-[140px] truncate font-medium">{value}</span>
        <ChevronsUpDown size={11} className="shrink-0 text-[var(--sa-text-tertiary)]" />
      </button>

      {open && (
        <div className="absolute right-0 z-30 mt-1 max-h-[280px] w-[220px] overflow-y-auto rounded-[var(--sa-r-panel)] border border-[var(--sa-border-strong)] bg-[var(--sa-window)] p-1 shadow-xl">
          {options.map((o) => (
            <button
              key={o.id}
              onClick={() => {
                onPick(o.id);
                setOpen(false);
              }}
              className="block w-full truncate rounded-[var(--sa-r-field)] px-2.5 py-1.5 text-left text-[12.5px] text-[var(--sa-text-primary)] hover:bg-[var(--sa-hover)]"
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function StageChip({
  label, count, active, onClick,
}: {
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "flex h-8 items-center gap-1.5 rounded-full px-3 text-[12.5px] transition-colors",
        active
          ? "bg-[var(--sa-selected)] font-medium text-[var(--sa-selected-text)]"
          : "text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)]",
      )}
    >
      {label}
      <span className={cn("sa-nums text-[11px]", active ? "opacity-80" : "text-[var(--sa-text-tertiary)]")}>
        {count}
      </span>
    </button>
  );
}

function Empty({
  title, line, action,
}: {
  title: string;
  line: string;
  action: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-[var(--sa-r-card)] border border-dashed border-[var(--sa-border-strong)] px-6 py-14 text-center">
      <Box size={22} className="text-[var(--sa-text-tertiary)]" />
      <p className="text-[13.5px] font-semibold text-[var(--sa-text-primary)]">{title}</p>
      <p className="max-w-sm text-[12.5px] text-[var(--sa-text-tertiary)]">{line}</p>
      <div className="mt-1.5">{action}</div>
    </div>
  );
}
