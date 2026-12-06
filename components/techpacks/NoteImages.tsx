"use client";

import { useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { uploadFile } from "@/lib/storage";
import { imageUrl as sizedImage } from "@/lib/image-url";
import { Lightbox } from "@/components/shared/Lightbox";
import {
  MAX_NOTE_IMAGES, TECHPACK_FEEDBACK_BUCKET, FEEDBACK_IMAGE_ACCEPT, feedbackImageKey,
} from "@/lib/techpack-notes";

// ─────────────────────────────────────────────────────────────
// Screenshots on a tech pack note.
//
// One component for both ends of the thread — ours and the studio's —
// because the conversation is symmetric: they send a photo of the sample
// as sewn, we send a screenshot of the drawing with a circle on it.
// ─────────────────────────────────────────────────────────────

/** The pictures already on a note. */
export function NoteImageStrip({ images }: { images: string[] }) {
  const [viewing, setViewing] = useState<number | null>(null);
  if (images.length === 0) return null;
  return (
    <>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {images.map((url, i) => (
          <button
            key={url}
            type="button"
            onClick={() => setViewing(i)}
            title="View full size"
            className="h-16 w-16 overflow-hidden rounded-md border border-[var(--sa-border)] bg-[var(--sa-bg)] hover:opacity-90"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img loading="lazy" decoding="async" src={sizedImage(url, 128)} alt="" className="h-full w-full object-cover" />
          </button>
        ))}
      </div>
      {viewing !== null && (
        <Lightbox items={images.map((u) => ({ url: u }))} startIndex={viewing} onClose={() => setViewing(null)} />
      )}
    </>
  );
}

/**
 * Attaching pictures to a note that has not been sent yet.
 *
 * Uploaded as they are chosen rather than on send, so the send is one
 * quick call and a slow upload cannot look like a slow message.
 */
export function NoteImagePicker({
  jobId,
  images,
  onChange,
  disabled,
}: {
  jobId: string;
  images: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const full = images.length >= MAX_NOTE_IMAGES;

  async function handle(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []).slice(0, MAX_NOTE_IMAGES - images.length);
    if (files.length === 0) return;
    setUploading(true);
    setError(null);
    const added: string[] = [];
    for (const file of files) {
      const { url, error: err } = await uploadFile(
        TECHPACK_FEEDBACK_BUCKET,
        feedbackImageKey(jobId, file.name),
        file,
      );
      if (err) setError(err);
      else if (url) added.push(url);
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
    if (added.length) onChange([...images, ...added]);
  }

  return (
    <div className="flex flex-col gap-1.5">
      {images.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {images.map((url) => (
            <div key={url} className="group relative h-14 w-14 overflow-hidden rounded-md border border-[var(--sa-border)] bg-[var(--sa-bg)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={sizedImage(url, 112)} alt="" className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => onChange(images.filter((u) => u !== url))}
                title="Remove"
                className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/55 text-white opacity-0 transition-opacity hover:bg-[var(--sa-warning)] group-hover:opacity-100"
              >
                <X size={10} />
              </button>
            </div>
          ))}
        </div>
      )}

      <input
        ref={fileRef}
        type="file"
        accept={FEEDBACK_IMAGE_ACCEPT}
        multiple
        className="hidden"
        onChange={handle}
      />
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        disabled={disabled || uploading || full}
        title={full ? `Up to ${MAX_NOTE_IMAGES} per message` : "Attach a screenshot"}
        className="flex w-fit items-center gap-1 rounded-md border border-dashed border-[var(--sa-border)] px-2 py-1 text-[11px] font-medium text-[var(--sa-text-tertiary)] transition-colors hover:border-[var(--sa-accent)] hover:text-[var(--sa-accent)] disabled:opacity-50"
      >
        <ImagePlus size={11} />
        {uploading ? "Uploading…" : full ? `${MAX_NOTE_IMAGES} is the limit` : "Attach a screenshot"}
      </button>
      {error && <p className="text-[11px] text-[var(--sa-warning)]">{error}</p>}
    </div>
  );
}
