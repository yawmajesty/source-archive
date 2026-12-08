"use client";

import { useMemo, useRef, useState } from "react";
import { Check, Images, Search, Upload, X } from "lucide-react";
import { Button } from "@/components/surface";
import { uploadFile } from "@/lib/storage";
import {
  recordAgencyProductMedia,
  updateProductImages,
} from "@/app/(app)/products/[id]/actions";
import { cn } from "@/lib/utils";

// ─────────────────────────────────────────────────────────────
// Putting photographs on a few hundred styles.
//
// The All Products grid is only worth having if the pictures are
// there, and most of this catalogue has none. Doing it a style at a
// time is four clicks each and nobody was ever going to.
//
// So: drop the whole folder. Every file is matched to a style by its
// name, which is how these folders are already organised — the
// factory sends "001 Single Side Tank.jpg" because that is what the
// style is called. What matches is proposed, never applied: the list
// is shown with its guesses and the person says go.
//
// A file that matches nothing is listed as unmatched rather than
// quietly dropped, and any style can be picked by hand from a menu.
// ─────────────────────────────────────────────────────────────

interface Candidate {
  id: string;
  name: string;
  client: string | null;
  project: string | null;
}

interface Pairing {
  file: File;
  /** The local preview, revoked when the dialog closes. */
  url: string;
  productId: string | null;
  /** How the match was found, so a guess can be told from a choice. */
  how: "exact" | "close" | "none" | "chosen";
  state: "ready" | "saving" | "done" | "failed";
  error?: string;
}

/**
 * Comparable form of a name.
 *
 * Filenames arrive as "001_Single-Side-Tank (1).JPG" and the style is
 * called "001 Single Side Tank". Strip the extension, the copy
 * suffix, the separators and the case, and the two are the same
 * string.
 */
function key(raw: string): string {
  return raw
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/\s*\(\d+\)\s*$/, "")
    .replace(/[_\-.]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function BulkPhotoDialog({
  products,
  onClose,
  onSaved,
}: {
  products: Candidate[];
  onClose: () => void;
  /** Reports what landed, so the grid updates without a reload. */
  onSaved: (images: Record<string, string>) => void;
}) {
  const [pairs, setPairs] = useState<Pairing[]>([]);
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const byKey = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of products) {
      const k = key(p.name);
      // First wins: two styles with the same name is a naming problem,
      // not something to resolve by guessing.
      if (k && !m.has(k)) m.set(k, p.id);
    }
    return m;
  }, [products]);

  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  function match(file: File): { productId: string | null; how: Pairing["how"] } {
    const k = key(file.name);
    const exact = byKey.get(k);
    if (exact) return { productId: exact, how: "exact" };

    // A filename that contains the style's name, or the other way
    // round — "001 single side tank front" against "001 single side
    // tank". Only when one candidate matches, because two is a guess.
    const hits: string[] = [];
    for (const [name, id] of byKey) {
      if (k.includes(name) || name.includes(k)) hits.push(id);
      if (hits.length > 1) break;
    }
    if (hits.length === 1) return { productId: hits[0], how: "close" };
    return { productId: null, how: "none" };
  }

  function take(files: File[]) {
    const images = files.filter((f) => f.type.startsWith("image/"));
    setPairs((prev) => [
      ...prev,
      ...images.map((file) => {
        const m = match(file);
        return {
          file,
          url: URL.createObjectURL(file),
          productId: m.productId,
          how: m.how,
          state: "ready" as const,
        };
      }),
    ]);
  }

  function close() {
    for (const p of pairs) URL.revokeObjectURL(p.url);
    onClose();
  }

  const ready = pairs.filter((p) => p.productId && p.state === "ready");

  async function apply() {
    if (busy || ready.length === 0) return;
    setBusy(true);
    const landed: Record<string, string> = {};

    // One at a time. A folder of forty phone photographs fired at
    // storage in parallel is how an upload queue starts timing out,
    // and this is a job somebody walks away from anyway.
    for (const pair of pairs) {
      if (!pair.productId || pair.state !== "ready") continue;
      setPairs((prev) =>
        prev.map((p) => (p.file === pair.file ? { ...p, state: "saving" } : p)),
      );

      const path = `${pair.productId}/${Date.now()}-${pair.file.name.replace(/[^\w.-]+/g, "_")}`;
      const up = await uploadFile("product-media", path, pair.file);

      if (!up.url) {
        setPairs((prev) =>
          prev.map((p) =>
            p.file === pair.file ? { ...p, state: "failed", error: up.error ?? "Upload failed" } : p,
          ),
        );
        continue;
      }

      // Attribution first: recordAgencyProductMedia re-derives
      // products.images from product_media, so it keeps both in step.
      const media = await recordAgencyProductMedia(pair.productId, [
        { url: up.url, kind: "image" },
      ]);
      if (!media.success) {
        const res = await updateProductImages(pair.productId, [up.url]);
        if (!res.success) {
          setPairs((prev) =>
            prev.map((p) =>
              p.file === pair.file ? { ...p, state: "failed", error: res.error } : p,
            ),
          );
          continue;
        }
      }

      landed[pair.productId] = up.url;
      setPairs((prev) => prev.map((p) => (p.file === pair.file ? { ...p, state: "done" } : p)));
    }

    setBusy(false);
    if (Object.keys(landed).length > 0) onSaved(landed);
  }

  const done = pairs.filter((p) => p.state === "done").length;
  const failed = pairs.filter((p) => p.state === "failed").length;
  const unmatched = pairs.filter((p) => !p.productId).length;

  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) =>
      [p.name, p.client, p.project].filter(Boolean).some((v) => String(v).toLowerCase().includes(q)),
    );
  }, [products, filter]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/45 p-4 pt-[64px] pb-10"
      onClick={close}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Add photos in bulk"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[720px] overflow-hidden rounded-[var(--sa-r-dialog)] border border-[var(--sa-border)] bg-[var(--sa-window)] shadow-2xl"
      >
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 border-b border-[var(--sa-border)] px-4 py-3.5">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold text-[var(--sa-text-primary)]">
              <Images size={15} /> Add photos in bulk
            </h2>
            <p className="mt-0.5 text-[12px] text-[var(--sa-text-tertiary)]">
              {products.length} style{products.length === 1 ? "" : "s"} have no photo. Drop a folder
              — files are matched to styles by name.
            </p>
          </div>
          <button
            onClick={close}
            aria-label="Close"
            className="rounded-full p-1.5 text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)]"
          >
            <X size={16} strokeWidth={1.8} />
          </button>
        </div>

        <div className="px-4 py-3.5">
          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              take(Array.from(e.dataTransfer.files ?? []));
            }}
            className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[var(--sa-r-panel)] border-[1.5px] border-dashed border-[var(--sa-border-strong)] bg-[var(--sa-bg)] px-4 py-7 text-center"
          >
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                take(Array.from(e.target.files ?? []));
                e.target.value = "";
              }}
            />
            <Upload size={18} className="text-[var(--sa-text-tertiary)]" />
            <span className="text-[12.5px] text-[var(--sa-text-secondary)]">
              Drop images here, or click to choose
            </span>
            <span className="text-[11px] text-[var(--sa-text-tertiary)]">
              A file called &ldquo;001 Single Side Tank.jpg&rdquo; finds the style of that name.
            </span>
          </label>
        </div>

        {pairs.length > 0 && (
          <>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[var(--sa-border)] px-4 py-2 text-[11.5px]">
              <span className="text-[var(--sa-text-secondary)]">
                {pairs.length} image{pairs.length === 1 ? "" : "s"} ·{" "}
                {pairs.length - unmatched} matched
              </span>
              {unmatched > 0 && (
                <span className="text-[var(--sa-warning)]">{unmatched} need a style</span>
              )}
              {done > 0 && <span className="text-[var(--sa-success)]">{done} saved</span>}
              {failed > 0 && <span className="text-[var(--sa-warning)]">{failed} failed</span>}
              {products.length > 12 && (
                <label className="ml-auto flex h-7 items-center gap-1.5 rounded-full border border-[var(--sa-border)] px-2.5">
                  <Search size={11} className="text-[var(--sa-text-tertiary)]" />
                  <input
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                    placeholder="Filter styles"
                    aria-label="Filter the style list"
                    className="w-28 bg-transparent text-[11.5px] outline-none"
                  />
                </label>
              )}
            </div>

            <div className="max-h-[42vh] overflow-y-auto">
              {pairs.map((pair, i) => {
                const picked = pair.productId ? productById.get(pair.productId) : null;
                return (
                  <div
                    key={`${pair.file.name}-${i}`}
                    className="flex items-center gap-3 border-t border-[var(--sa-border)] px-4 py-2"
                  >
                    <img
                      src={pair.url}
                      alt=""
                      className="h-11 w-11 shrink-0 rounded-[8px] object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12px] text-[var(--sa-text-tertiary)]">
                        {pair.file.name}
                      </p>
                      <select
                        value={pair.productId ?? ""}
                        disabled={pair.state === "saving" || pair.state === "done"}
                        onChange={(e) =>
                          setPairs((prev) =>
                            prev.map((p, n) =>
                              n === i
                                ? { ...p, productId: e.target.value || null, how: "chosen" }
                                : p,
                            ),
                          )
                        }
                        className={cn(
                          "mt-0.5 w-full max-w-[380px] rounded-full border bg-[var(--sa-window)] px-2.5 py-1 text-[12.5px] outline-none",
                          pair.productId
                            ? "border-[var(--sa-border)] text-[var(--sa-text-primary)]"
                            : "border-[var(--sa-warning)] text-[var(--sa-warning)]",
                        )}
                      >
                        <option value="">Pick a style…</option>
                        {shown.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                            {p.client ? ` — ${p.client}` : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                    <span className="w-[84px] shrink-0 text-right text-[11px]">
                      {pair.state === "done" ? (
                        <span className="inline-flex items-center gap-1 text-[var(--sa-success)]">
                          <Check size={11} /> Saved
                        </span>
                      ) : pair.state === "saving" ? (
                        <span className="text-[var(--sa-text-tertiary)]">Saving…</span>
                      ) : pair.state === "failed" ? (
                        <span className="text-[var(--sa-warning)]" title={pair.error}>
                          Failed
                        </span>
                      ) : pair.how === "exact" ? (
                        <span className="text-[var(--sa-text-tertiary)]">Name match</span>
                      ) : pair.how === "close" ? (
                        <span className="text-[var(--sa-text-tertiary)]">Close match</span>
                      ) : pair.how === "chosen" ? (
                        <span className="text-[var(--sa-text-tertiary)]">Chosen</span>
                      ) : (
                        <span className="text-[var(--sa-warning)]">No match</span>
                      )}
                    </span>
                    {pair.state === "ready" && (
                      <button
                        onClick={() => {
                          URL.revokeObjectURL(pair.url);
                          setPairs((prev) => prev.filter((_, n) => n !== i));
                        }}
                        aria-label={`Remove ${pair.file.name}`}
                        className="shrink-0 text-[var(--sa-text-tertiary)] hover:text-[var(--sa-warning)]"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}

        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-[var(--sa-border)] px-4 py-3">
          <span className="text-[11.5px] text-[var(--sa-text-tertiary)]">
            {pairs.length === 0
              ? "Nothing is saved until you press the button."
              : `Each image becomes the style's main photo.`}
          </span>
          <div className="flex gap-2">
            <Button kind="glass" onClick={close}>
              {done > 0 ? "Done" : "Cancel"}
            </Button>
            <Button kind="primary" onClick={apply} disabled={busy || ready.length === 0}>
              {busy ? "Saving…" : `Save ${ready.length} photo${ready.length === 1 ? "" : "s"}`}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
