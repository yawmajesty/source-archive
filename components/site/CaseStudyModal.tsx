"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { hasImage, type WorkProject } from "@/lib/site-content";
import { imageUrl as sizedImage } from "@/lib/image-url";
import { Arrow, frameLabel } from "./Primitives";

/**
 * A case study, opened over the landing page.
 *
 * Deliberately a dialog rather than its own page: the visitor is mid
 * scroll through the work, and closing this puts them back exactly
 * where they were rather than making them find their place again.
 *
 * The things a dialog has to get right, and does here:
 *   · Escape closes it, and so does a click on the backdrop.
 *   · Focus moves into it on open and back to the tile on close.
 *   · Tab is trapped inside while it is open.
 *   · The page behind does not scroll under it.
 *
 * Nothing about it is in the URL, which is the trade-off that comes
 * with a pop-up: a case study cannot be linked to or found in search.
 */
export function CaseStudyModal({
  project,
  index,
  total,
  briefUrl,
  onClose,
}: {
  project: WorkProject;
  index: number;
  total: number;
  briefUrl: string;
  onClose: () => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [shot, setShot] = useState(0);

  const gallery = (project.gallery ?? []).filter(hasImage);
  const images = hasImage(project.cover) ? [project.cover, ...gallery] : gallery;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key !== "Tab") return;

      // Keep Tab inside the dialog. Without this you tab straight out
      // into the page behind, which is still there and still focusable.
      const focusables = panel.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (!focusables || focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, [onClose]);

  const paragraphs = String(project.summary ?? "")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto overscroll-contain bg-[rgb(20_20_20/0.72)] p-3 backdrop-blur-[6px] sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={`${project.client} — case study`}
        tabIndex={-1}
        className="relative my-auto w-full max-w-[980px] rounded-[22px] bg-[var(--st-bg)] text-[var(--st-ink)] outline-none"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close case study"
          className="absolute top-4 right-4 z-10 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border-0 bg-[var(--st-ink)] p-0 text-[var(--st-bg)]"
        >
          <span className="st-plus rotate-45" aria-hidden="true" />
        </button>

        {images.length > 0 ? (
          <div className="relative aspect-[16/10] overflow-hidden rounded-t-[22px] bg-[var(--st-sand-3)]">
            <img
              src={sizedImage(images[Math.min(shot, images.length - 1)].src as string, 980)}
              alt={images[Math.min(shot, images.length - 1)].label}
              className="h-full w-full object-cover"
            />

            {images.length > 1 && (
              <>
                <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-3 bg-gradient-to-t from-[rgb(20_20_20/0.6)] to-transparent p-4">
                  <span className="font-[family-name:var(--st-mono)] text-[12px] tracking-[0.04em] text-[var(--st-bg)] uppercase">
                    {String(shot + 1).padStart(2, "0")} / {String(images.length).padStart(2, "0")}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      aria-label="Previous image"
                      onClick={() => setShot((s) => (s - 1 + images.length) % images.length)}
                      className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[var(--st-bg)] bg-transparent p-0 text-[var(--st-bg)]"
                    >
                      <Arrow direction="prev" />
                    </button>
                    <button
                      type="button"
                      aria-label="Next image"
                      onClick={() => setShot((s) => (s + 1) % images.length)}
                      className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[var(--st-bg)] bg-[var(--st-bg)] p-0 text-[var(--st-ink)]"
                    >
                      <Arrow direction="next" />
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="flex aspect-[16/10] items-center justify-center rounded-t-[22px] bg-[var(--st-sand-3)] p-6 text-center font-[family-name:var(--st-mono)] text-[12px] tracking-[0.04em] text-[var(--st-muted-2)] uppercase">
            {frameLabel(project.cover?.label ?? "Project image")}
          </div>
        )}

        <div className="flex flex-col gap-6 p-6 sm:p-10">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
            <h2 className="text-[clamp(28px,4vw,46px)] leading-none font-bold tracking-[-0.03em]">
              {project.client}
            </h2>
            <span className="font-[family-name:var(--st-mono)] text-[12px] tracking-[0.04em] text-[var(--st-muted)] uppercase">
              {String(index + 1).padStart(2, "0")} of {String(total).padStart(2, "0")}
            </span>
          </div>

          <p className="font-[family-name:var(--st-mono)] text-[13px] tracking-[0.04em] text-[var(--st-blue)] uppercase">
            {project.meta}
          </p>

          {paragraphs.length > 0 && (
            <div className="flex max-w-[680px] flex-col gap-4">
              {paragraphs.map((p, i) => (
                <p key={i} className="text-[17px] leading-[1.6] text-[var(--st-muted)]">
                  {p}
                </p>
              ))}
            </div>
          )}

          <Link
            href={briefUrl}
            className="self-start rounded-full bg-[var(--st-blue)] px-6 py-4 text-[15px] font-bold text-[var(--st-bg)] no-underline"
          >
            Brief a project
          </Link>
        </div>
      </div>
    </div>
  );
}
