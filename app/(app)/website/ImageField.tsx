"use client";

import { useRef, useState } from "react";
import { ImagePlus, Trash2, Loader2 } from "lucide-react";
import { uploadFile, MAX_UPLOAD_BYTES, formatBytes } from "@/lib/storage";
import { imageUrl as sizedImage } from "@/lib/image-url";
import type { SiteImage } from "@/lib/site-content";

export const SITE_BUCKET = "site-media";

/**
 * One picture on the landing page.
 *
 * Two things are stored, and both matter. The file itself, and the
 * description — which is the caption shown in the empty frame before
 * a photograph exists, and the alt text read out by a screen reader
 * once one does. Making it one field that changes job is what stops
 * the alt text being forgotten.
 */
export function ImageField({
  value,
  label,
  hint,
  onChange,
}: {
  value: SiteImage | undefined;
  label: string;
  hint?: string;
  onChange: (next: SiteImage) => void;
}) {
  const image: SiteImage = value ?? { src: null, label: "" };
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pick(file: File | undefined) {
    if (!file) return;
    setError(null);

    if (file.size > MAX_UPLOAD_BYTES) {
      setError(`That file is ${formatBytes(file.size)}. The limit is ${formatBytes(MAX_UPLOAD_BYTES)}.`);
      return;
    }

    setBusy(true);
    // Date-stamped so re-uploading over the same slot never collides
    // with a cached copy of the old file.
    const safe = file.name.replace(/[^a-zA-Z0-9.-]/g, "-").toLowerCase();
    const path = `${Date.now()}-${safe}`;
    const res = await uploadFile(SITE_BUCKET, path, file);
    setBusy(false);

    if (res.error || !res.url) {
      setError(res.error ?? "Upload failed");
      return;
    }
    onChange({ src: res.url, label: image.label });
  }

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[10px] uppercase tracking-wide text-[var(--sa-text-tertiary)]">{label}</span>

      <div className="flex items-start gap-3">
        <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--sa-border)] bg-[var(--sa-bg)]">
          {image.src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={sizedImage(image.src, 160, { height: 160, resize: "cover" })}
              alt=""
              className="h-full w-full object-cover"
            />
          ) : (
            <ImagePlus size={16} className="text-[var(--sa-text-tertiary)]" />
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => input.current?.click()}
              disabled={busy}
              className="flex items-center gap-1.5 rounded-lg border border-[var(--sa-border)] bg-[var(--sa-bg)] px-3 py-1.5 text-[12px] text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)] disabled:opacity-50"
            >
              {busy ? <Loader2 size={12} className="animate-spin" /> : <ImagePlus size={12} />}
              {busy ? "Uploading…" : image.src ? "Replace" : "Upload"}
            </button>

            {image.src && (
              <button
                type="button"
                onClick={() => onChange({ src: null, label: image.label })}
                className="flex items-center gap-1.5 rounded-lg border border-[var(--sa-border)] px-3 py-1.5 text-[12px] text-[var(--sa-text-tertiary)] hover:bg-[var(--sa-hover)]"
              >
                <Trash2 size={12} /> Remove
              </button>
            )}
          </div>

          <input
            value={image.label}
            onChange={(e) => onChange({ src: image.src, label: e.target.value })}
            placeholder="Describe this image"
            className="w-full rounded border border-[var(--sa-border)] bg-[var(--sa-bg)] px-2 py-1.5 text-[12.5px] text-[var(--sa-text-primary)] outline-none focus:border-[var(--sa-accent)]"
          />
          <p className="text-[11px] leading-relaxed text-[var(--sa-text-tertiary)]">
            {image.src
              ? "Read out to anyone using a screen reader."
              : "Shown on the page in an empty frame until a picture is uploaded."}
          </p>
        </div>
      </div>

      {hint && <p className="text-[11px] text-[var(--sa-text-tertiary)]">{hint}</p>}
      {error && <p className="text-[11.5px] text-[var(--sa-warning)]">{error}</p>}

      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          void pick(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </div>
  );
}
