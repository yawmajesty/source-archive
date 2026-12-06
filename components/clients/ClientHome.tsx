"use client";

import { useState } from "react";
import { FileText, ExternalLink, Download } from "lucide-react";
import { cn } from "@/lib/utils";
import { imageUrl as sizedImage } from "@/lib/image-url";
import { Lightbox } from "@/components/shared/Lightbox";
import { Button, Panel, PanelHeader } from "@/components/surface";
import { techpackState, type ClientTechpack } from "@/lib/client-overview";
import type { ClientOrigin } from "@/app/(app)/clients/[id]/origin-actions";

// ─────────────────────────────────────────────────────────────
// The read-only record of a client, in three placeable sections.
//
// This used to be one component that stacked everything — the figures,
// the billing details, the files, the tech packs, the enquiry and the
// photographs — down a single column, because the page around it was a
// 360px list and a detail pane with nowhere else to put them.
//
// The page is one surface now and lays these out in two columns, so
// each section is exported on its own. What they show has not changed:
// the enquiry and the photographs stay read-only on purpose. This is
// the record of what was asked for, which is the thing you check a
// sample against.
// ─────────────────────────────────────────────────────────────

const IMAGE_EXT = /\.(jpe?g|png|gif|webp|avif|heic|bmp|tiff?)(\?|$)/i;

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function fileName(url: string): string {
  try {
    const last = decodeURIComponent(new URL(url).pathname.split("/").pop() ?? "");
    return last.replace(/^\d{10,}-/, "") || "Attachment";
  } catch {
    return "Attachment";
  }
}

/** Every tech pack this client has, across all their collections. */
export function ClientTechPacks({ techpacks }: { techpacks: ClientTechpack[] }) {
  return (
    <Panel>
      <PanelHeader
        title="Tech packs"
        count={techpacks.length > 0 ? techpacks.length : null}
        hint={techpacks.length === 0 ? "Uploaded on a style's own page" : null}
      />

      {techpacks.length === 0 ? (
        <p className="px-4 pb-4 text-[12.5px] leading-relaxed text-[var(--sa-text-tertiary)]">
          No tech packs for this client yet. They are uploaded on a style&apos;s own page, under Extra phases.
        </p>
      ) : (
        <div className="divide-y divide-[var(--sa-border)] border-t border-[var(--sa-border)]">
          {techpacks.map((tp) => {
            const state = techpackState(tp);
            const signed = state === "Signed by both";
            return (
              <div key={tp.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
                <div className="min-w-0 flex-1">
                  <a
                    href={`/products/${tp.productId}`}
                    className="block truncate text-[12.5px] font-medium text-[var(--sa-text-primary)] hover:text-[var(--sa-accent)]"
                  >
                    {tp.productName ?? "A style"}
                  </a>
                  <p className="truncate text-[11px] text-[var(--sa-text-tertiary)]">
                    v{tp.version}
                    {tp.fileName ? ` · ${tp.fileName}` : tp.title ? ` · ${tp.title}` : ""}
                  </p>
                </div>
                <span className={cn(
                  "shrink-0 rounded-full px-2 py-0.5 text-[11px] leading-none font-medium whitespace-nowrap",
                  tp.supersededAt ? "bg-[var(--sa-chip)] text-[var(--sa-text-tertiary)]"
                    : signed ? "bg-[var(--sa-success-bg)] text-[var(--sa-success)]"
                    : "bg-[var(--sa-selected)] text-[var(--sa-selected-text)]",
                )}>
                  {state}
                </span>
                {tp.fileUrl && (
                  <a
                    href={tp.fileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex shrink-0 items-center gap-1 text-[11.5px] text-[var(--sa-accent)] hover:underline"
                  >
                    <Download size={11} /> Open
                  </a>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
}

/** What they first sent us — the brief, the references, the sentence. */
export function ClientEnquiry({ origin }: { origin: ClientOrigin | null }) {
  const briefImages = origin?.files.filter((f) => IMAGE_EXT.test(f)) ?? [];
  const briefDocs = origin?.files.filter((f) => !IMAGE_EXT.test(f)) ?? [];

  return (
    <Panel>
      <PanelHeader
        title="The original enquiry"
        hint={
          origin
            ? `${origin.source === "brief_form" ? "Full brief" : "Enquiry"} · submitted ${formatDate(origin.submittedAt)}${origin.revisionCount > 0 ? ` · updated ${formatDate(origin.revisedAt)}` : ""}`
            : "Nothing linked"
        }
        right={
          origin ? (
            <a
              href="/leads"
              className="flex shrink-0 items-center gap-1 text-[11.5px] text-[var(--sa-accent)] hover:underline"
            >
              Open in Leads <ExternalLink size={10} />
            </a>
          ) : undefined
        }
      />

      {!origin ? (
        <p className="px-4 pb-4 text-[12.5px] leading-relaxed text-[var(--sa-text-tertiary)]">
          No enquiry is linked to this client. Ones added by hand have none, and ones converted before
          the link existed are matched by email where that is unambiguous.
        </p>
      ) : (
        <div className="px-4 pt-1 pb-4">
          {origin.about.length > 0 && (
            <dl className="mb-3 grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2">
              {origin.about.map(([label, value]) => (
                <div key={label} className="flex min-w-0 gap-2">
                  <dt className="shrink-0 text-[11.5px] text-[var(--sa-text-tertiary)]">{label}</dt>
                  <dd className="min-w-0 flex-1 truncate text-[12.5px] text-[var(--sa-text-primary)]">{value}</dd>
                </div>
              ))}
            </dl>
          )}

          {origin.products.length > 0 && (
            <div className="mb-3 border-t border-[var(--sa-border)] pt-3">
              <p className="mb-2 text-[10px] font-semibold tracking-[0.08em] text-[var(--sa-text-tertiary)] uppercase">
                What they asked for ({origin.products.length})
              </p>
              <div className="flex flex-col gap-2">
                {origin.products.map((p, i) => (
                  <div key={i} className="rounded-[var(--sa-r-panel)] bg-[var(--sa-bg)] px-3 py-2">
                    <p className="text-[12.5px] font-medium text-[var(--sa-text-primary)]">
                      {p.name || "Unnamed"}
                      {p.category && <span className="font-normal text-[var(--sa-text-tertiary)]"> · {p.category}</span>}
                    </p>
                    {p.description && (
                      <p className="mt-0.5 text-[11.5px] leading-relaxed text-[var(--sa-text-secondary)]">{p.description}</p>
                    )}
                    <p className="sa-nums mt-1 flex flex-wrap gap-x-3 text-[11px] text-[var(--sa-text-tertiary)]">
                      {p.target_qty != null && <span>{p.target_qty.toLocaleString()} units</span>}
                      {p.colorways != null && <span>{p.colorways} colourways</span>}
                      {p.target_price_usd != null && <span>target ${p.target_price_usd}</span>}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(origin.message || origin.sustainability || origin.moodboardLinks) && (
            <div className="mb-3 border-t border-[var(--sa-border)] pt-3">
              <p className="mb-1.5 text-[10px] font-semibold tracking-[0.08em] text-[var(--sa-text-tertiary)] uppercase">
                In their words
              </p>
              {origin.message && (
                <p className="text-[12.5px] leading-relaxed whitespace-pre-line text-[var(--sa-text-primary)]">{origin.message}</p>
              )}
              {origin.sustainability && (
                <p className="mt-2 text-[12px] leading-relaxed text-[var(--sa-text-secondary)]">
                  <span className="font-medium text-[var(--sa-text-primary)]">Sustainability:</span> {origin.sustainability}
                </p>
              )}
              {origin.moodboardLinks && (
                <p className="mt-2 text-[12px] break-all text-[var(--sa-accent)]">{origin.moodboardLinks}</p>
              )}
            </div>
          )}

          {origin.files.length > 0 && (
            <div className="border-t border-[var(--sa-border)] pt-3">
              <p className="mb-2 text-[10px] font-semibold tracking-[0.08em] text-[var(--sa-text-tertiary)] uppercase">
                What they sent ({origin.files.length})
              </p>
              {briefImages.length > 0 && (
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {briefImages.map((url) => (
                    <a key={url} href={url} target="_blank" rel="noreferrer" className="block">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img loading="lazy" decoding="async" src={sizedImage(url, 64)} alt=""
                        className="h-16 w-16 rounded-[var(--sa-r-field)] border border-[var(--sa-border)] object-cover hover:opacity-90" />
                    </a>
                  ))}
                </div>
              )}
              {briefDocs.map((url) => (
                <a key={url} href={url} target="_blank" rel="noreferrer"
                  className="flex items-center gap-1.5 text-[12px] text-[var(--sa-accent)] hover:underline">
                  <FileText size={11} /> {fileName(url)}
                </a>
              ))}
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}

/** Every product photograph taken for this client since. */
export function ClientPhotos({
  photos,
}: {
  photos: Array<{ url: string; productName: string; productId: string }>;
}) {
  const [viewing, setViewing] = useState<number | null>(null);
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? photos : photos.slice(0, 12);

  return (
    <Panel>
      {viewing !== null && (
        <Lightbox
          items={shown.map((p) => ({ url: p.url, caption: p.productName }))}
          startIndex={viewing}
          onClose={() => setViewing(null)}
        />
      )}

      <PanelHeader
        title="Photos"
        count={photos.length > 0 ? photos.length : null}
        hint={photos.length === 0 ? "Across every collection" : null}
        right={
          photos.length > 12 ? (
            <Button kind="glass" onClick={() => setShowAll((v) => !v)} className="h-[28px] px-3 text-[12px]">
              {showAll ? "Show fewer" : "Show all"}
            </Button>
          ) : undefined
        }
      />

      {photos.length === 0 ? (
        <p className="px-4 pb-4 text-[12.5px] text-[var(--sa-text-tertiary)]">No product photos yet.</p>
      ) : (
        <div className="grid grid-cols-3 gap-1.5 px-4 pt-1 pb-4 sm:grid-cols-4 lg:grid-cols-6">
          {shown.map((photo, i) => (
            <button key={`${photo.productId}-${photo.url}`} type="button" onClick={() => setViewing(i)}
              title={photo.productName}
              className="group relative aspect-square cursor-zoom-in overflow-hidden rounded-[var(--sa-r-panel)] border border-[var(--sa-border)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img loading="lazy" decoding="async" src={sizedImage(photo.url, 160)} alt={photo.productName}
                className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </Panel>
  );
}
