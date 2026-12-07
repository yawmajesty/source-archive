"use client";

import { useRef, useState } from "react";
import { Image as ImageIcon, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/surface";
import { Lightbox } from "@/components/shared/Lightbox";
import { imageUrl as sizedImage } from "@/lib/image-url";
import { mediaKindFor } from "@/lib/product-media";
import { uploadFile } from "@/lib/storage";
import { cn } from "@/lib/utils";
import type { Factory, Product } from "@/lib/mock-data";
import { recordAgencyProductMedia, updateProductFields, updateProductImages } from "../actions";
import { Band, EditableValue, Section } from "./Primitives";

// ─────────────────────────────────────────────────────────────
// Overview — handoff section 1.
//
// What the style is, in one panel: the photographs, the sentence
// describing it, the cloth and the colours, who is making it and how
// many, and how long each part takes.
//
// All of it editable where it sits. The old page showed these as
// read-only text and put every change behind an Edit drawer that
// slid over the product — so correcting an order quantity meant
// losing sight of the price you were correcting it against, and the
// drawer's twelve fields made a one-word fix look like a form.
// ─────────────────────────────────────────────────────────────

const SIZES = ["XS", "S", "M", "L", "XL", "XXL"];

export function Overview({
  product,
  factory,
  factories,
  images,
  onImages,
  onSaved,
}: {
  product: Product;
  factory: Factory | null;
  factories: Factory[];
  images: string[];
  onImages: (next: string[]) => void;
  onSaved: (p: Partial<Product>) => void;
}) {
  const [hero, setHero] = useState(0);
  const [viewing, setViewing] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [editingDesc, setEditingDesc] = useState(false);
  const [desc, setDesc] = useState((product as { description?: string | null }).description ?? "");
  const [descError, setDescError] = useState<string | null>(null);

  const [newColour, setNewColour] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function save(patch: Record<string, unknown>) {
    setError(null);
    const res = await updateProductFields(product.id, patch);
    if (!res.success) {
      setError(res.error);
      return false;
    }
    onSaved(patch as Partial<Product>);
    return true;
  }

  async function saveDescription() {
    setDescError(null);
    const res = await updateProductFields(product.id, { description: desc });
    if (!res.success) {
      // The column arrived in a migration; say which one rather than
      // handing on Postgres's own wording.
      const missing = /description/i.test(res.error) && /column|schema cache/i.test(res.error);
      setDescError(
        missing
          ? "Descriptions need a one-time database step — run migrations/054_product_description.sql in Supabase."
          : res.error,
      );
      return;
    }
    onSaved({ description: desc } as Partial<Product>);
    setEditingDesc(false);
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    setUploading(true);
    setUploadError(null);
    const fresh: string[] = [];
    for (const file of files) {
      const path = `${product.id}/${Date.now()}-${file.name}`;
      const { url, error: upErr } = await uploadFile("product-media", path, file);
      if (upErr) setUploadError(upErr);
      else if (url) fresh.push(url);
    }
    if (fresh.length) {
      // Attribution first: recordAgencyProductMedia re-derives
      // products.images from product_media, so it keeps both in step.
      const media = await recordAgencyProductMedia(
        product.id,
        fresh.map((u) => ({ url: u, kind: mediaKindFor(u) })),
      );
      if (!media.success) {
        const updated = [...images, ...fresh];
        const res = await updateProductImages(product.id, updated);
        if (!res.success) setUploadError(`Saved to storage but the database write failed: ${res.error}`);
        else onImages(updated);
      } else {
        onImages([...images, ...fresh]);
      }
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
  }

  async function removeImage(url: string) {
    const updated = images.filter((u) => u !== url);
    await updateProductImages(product.id, updated);
    onImages(updated);
    setHero(0);
  }

  const sizes = parseSizes(product.size_range);
  const colourways = product.colorways ?? [];

  return (
    <Section id="overview" title="Overview">
      <div className="flex flex-wrap gap-5">
        {/* Photographs */}
        <div className="flex min-w-0 flex-1 basis-[300px] flex-col gap-2">
          {images.length > 0 ? (
            <button
              type="button"
              onClick={() => setViewing(hero)}
              aria-label="View the full image"
              className="block aspect-[4/3] w-full cursor-zoom-in overflow-hidden rounded-[var(--sa-r-panel)] bg-[var(--sa-bg)]"
            >
              <img
                src={sizedImage(images[hero] ?? images[0], 900)}
                alt={product.name}
                className="h-full w-full object-cover"
              />
            </button>
          ) : (
            <div className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-[var(--sa-r-panel)] border border-dashed border-[var(--sa-border)]">
              <ImageIcon size={24} className="text-[var(--sa-text-tertiary)]" />
              <p className="text-[12px] text-[var(--sa-text-tertiary)]">No images yet</p>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {images.map((url, i) => (
              <div key={url} className="group relative">
                <button
                  type="button"
                  onClick={() => setHero(i)}
                  aria-label="Show image"
                  aria-pressed={i === hero}
                  className={cn(
                    "h-14 w-14 overflow-hidden rounded-[var(--sa-r-panel)] border-2 bg-[var(--sa-bg)]",
                    i === hero ? "border-[var(--sa-accent)]" : "border-[var(--sa-border)]",
                  )}
                >
                  <img src={sizedImage(url, 160)} alt="" loading="lazy" className="h-full w-full object-cover" />
                </button>
                <button
                  type="button"
                  onClick={() => removeImage(url)}
                  aria-label="Remove this image"
                  className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white opacity-0 transition-opacity group-hover:opacity-100 hover:bg-[var(--sa-warning)]"
                >
                  <Trash2 size={10} />
                </button>
              </div>
            ))}
            <input
              ref={fileRef}
              type="file"
              accept="image/*,video/*"
              multiple
              className="hidden"
              onChange={handleUpload}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="flex h-14 w-14 flex-col items-center justify-center gap-0.5 rounded-[var(--sa-r-panel)] border-[1.5px] border-dashed border-[var(--sa-border-strong)] text-[12px] font-medium text-[var(--sa-text-secondary)] disabled:opacity-60"
            >
              <Upload size={13} />
              {uploading ? "…" : "Add"}
            </button>
          </div>
          {uploadError ? (
            <p className="text-[11.5px] text-[var(--sa-danger)]">Upload failed: {uploadError}</p>
          ) : null}
          {viewing !== null ? (
            <Lightbox items={images.map((u) => ({ url: u }))} startIndex={viewing} onClose={() => setViewing(null)} />
          ) : null}
        </div>

        {/* Everything written down */}
        <div className="flex min-w-0 flex-1 basis-[300px] flex-col">
          <Band
            first
            label="Description"
            action={
              editingDesc ? (
                <div className="flex items-center gap-1.5">
                  <Button kind="quiet" onClick={() => { setEditingDesc(false); setDesc((product as any).description ?? ""); }}>
                    Cancel
                  </Button>
                  <Button kind="primary" onClick={saveDescription}>Save</Button>
                </div>
              ) : (
                <Button kind="quiet" onClick={() => setEditingDesc(true)}>Edit</Button>
              )
            }
          >
            {editingDesc ? (
              <textarea
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                rows={4}
                autoFocus
                placeholder="What is it, in a sentence or two?"
                className="w-full resize-y rounded-[var(--sa-r-panel)] border border-[var(--sa-accent)] bg-[var(--sa-window)] px-3 py-2 text-[14px] leading-relaxed text-[var(--sa-text-primary)] outline-none"
              />
            ) : (
              <p className="text-[14px] leading-relaxed text-[var(--sa-text-secondary)]">
                {(product as any).description || (
                  <span className="text-[var(--sa-text-tertiary)]">Nothing written yet.</span>
                )}
              </p>
            )}
            {descError ? <p className="text-[11.5px] text-[var(--sa-warning)]">{descError}</p> : null}
          </Band>

          <Band label="Fabric and colour">
            <div className="flex flex-wrap gap-2.5">
              <EditableValue
                label="Fabric"
                value={product.fabric ?? ""}
                placeholder="12oz cotton twill, garment washed"
                onSave={(v) => save({ fabric: v || null })}
              />

              <div className="flex min-w-0 flex-1 basis-[240px] flex-col gap-1.5">
                <p className="text-[12px] text-[var(--sa-text-tertiary)]">Colourways</p>
                <div className="flex flex-wrap gap-1.5">
                  {colourways.map((c) => (
                    <span
                      key={c}
                      className="sa-glass-btn group inline-flex min-h-[32px] items-center gap-1.5 rounded-full pr-2 pl-3 text-[13px] font-medium text-[var(--sa-text-primary)]"
                    >
                      {c}
                      <button
                        type="button"
                        aria-label={`Remove ${c}`}
                        onClick={() => save({ colorways: colourways.filter((x) => x !== c) })}
                        className="rounded-full p-0.5 text-[var(--sa-text-tertiary)] hover:text-[var(--sa-warning)]"
                      >
                        <Trash2 size={11} />
                      </button>
                    </span>
                  ))}
                  <input
                    value={newColour}
                    onChange={(e) => setNewColour(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter") return;
                      const v = newColour.trim();
                      if (!v || colourways.includes(v)) return;
                      save({ colorways: [...colourways, v] });
                      setNewColour("");
                    }}
                    placeholder="Add…"
                    aria-label="Add a colourway"
                    className="min-h-[32px] w-[96px] rounded-full border-[1.5px] border-dashed border-[var(--sa-border-strong)] bg-transparent px-3 text-[13px] text-[var(--sa-text-primary)] outline-none focus:border-[var(--sa-accent)] focus:border-solid"
                  />
                </div>
              </div>

              <div className="flex min-w-0 flex-1 basis-[240px] flex-col gap-1.5">
                <p className="text-[12px] text-[var(--sa-text-tertiary)]">Sizes</p>
                <div role="group" aria-label="Sizes" className="flex flex-wrap gap-1.5">
                  {SIZES.map((z) => {
                    const on = sizes.includes(z);
                    return (
                      <button
                        key={z}
                        type="button"
                        aria-pressed={on}
                        onClick={() =>
                          save({
                            size_range: SIZES.filter((s) => (s === z ? !on : sizes.includes(s))).join(", ") || null,
                          })
                        }
                        className={cn(
                          "min-h-[32px] min-w-[44px] rounded-full border px-2.5 text-[13px] font-semibold",
                          on
                            ? "border-[var(--sa-accent)] bg-[var(--sa-accent)] text-white"
                            : "border-[var(--sa-border-strong)] text-[var(--sa-text-tertiary)]",
                        )}
                      >
                        {z}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </Band>

          <Band label="Factory and order">
            <div className="flex flex-wrap gap-2.5">
              <EditableValue
                label="Factory"
                value={factory?.name ?? ""}
                placeholder="Not assigned"
                options={factories.map((f) => ({
                  id: f.id,
                  label: [f.name, f.city].filter(Boolean).join(", "),
                }))}
                onSave={(id) => save({ factory_id: id })}
              />
              <EditableValue
                label="Order units"
                value={product.order_qty != null ? String(product.order_qty) : ""}
                placeholder="Not set"
                onSave={(v) => save({ order_qty: toInt(v) })}
              />
              <EditableValue
                label="MOQ"
                value={product.moq != null ? String(product.moq) : ""}
                placeholder="Not set"
                onSave={(v) => save({ moq: toInt(v) })}
              />
            </div>
          </Band>

          <Band label="Lead times">
            <div className="flex flex-wrap gap-2.5">
              <EditableValue
                label="Sample lead time"
                value={product.sample_lead_time_days != null ? `${product.sample_lead_time_days} days` : ""}
                placeholder="Not set"
                onSave={(v) => save({ sample_lead_time_days: toInt(v) })}
              />
              <EditableValue
                label="Bulk lead time"
                value={product.lead_time_days != null ? `${product.lead_time_days} days` : ""}
                placeholder="Not set"
                onSave={(v) => save({ lead_time_days: toInt(v) })}
              />
            </div>
          </Band>

          {error ? (
            <p className="border-t border-[var(--sa-border)] pt-3 text-[12px] text-[var(--sa-warning)]">
              Couldn&apos;t save: {error}
            </p>
          ) : (
            <p className="border-t border-[var(--sa-border)] pt-3 text-[12px] text-[var(--sa-text-tertiary)]">
              Press any value to change it.
            </p>
          )}
        </div>
      </div>
    </Section>
  );
}

/** "S, M, L" or "S-XL" — both have been typed into this column. */
function parseSizes(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(/[,/]/)
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
}

/** Digits only, so "300 units" and "45 days" both give a number. */
function toInt(v: string): number | null {
  const digits = v.replace(/[^\d.-]/g, "");
  if (!digits) return null;
  const n = Math.round(Number(digits));
  return Number.isFinite(n) ? n : null;
}
