"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, ImageIcon, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { imageUrl as sizedImage } from "@/lib/image-url";
import { stagesForProduct } from "@/lib/stages";
import { Chip } from "./Controls";

/**
 * A style, as a photograph you can recognise.
 *
 * The one place glass reads strongest: the image fills the card and
 * the label floats on a frosted panel over it. Milky by day, smoky at
 * night. The gradient under the blur is what carries the contrast —
 * backdrop blur alone does not survive a bright photograph, and these
 * are phone pictures taken on a factory floor.
 */

export interface StageFlags {
  needs_design?: boolean | null;
  needs_techpack?: boolean | null;
}

/**
 * The stage track.
 *
 * Seven stages, or up to nine when Design and Tech pack are switched
 * on for that style. Which stages exist is per product, so this always
 * asks stagesForProduct rather than drawing the full list — a style
 * never shows a phase it was not signed up for.
 *
 * Done is solid blue, the current one is a blue outline. No amber.
 */
export function StageBar({
  stage,
  product,
  className,
}: {
  stage: string | null;
  product: StageFlags;
  className?: string;
}) {
  const stages = stagesForProduct(product);
  const current = stages.findIndex((s) => s.id === stage);

  return (
    <div className={cn("flex items-center gap-1", className)} aria-label="Stage">
      {stages.map((s, i) => {
        const done = current >= 0 && i < current;
        const now = i === current;
        return (
          <span
            key={s.id}
            title={s.label}
            className={cn(
              "h-1.5 flex-1 rounded-full",
              done && "bg-[var(--sa-accent)]",
              now && "bg-[var(--sa-accent)]/25 ring-1 ring-[var(--sa-accent)] ring-inset",
              !done && !now && "bg-[var(--sa-chip)]",
            )}
          />
        );
      })}
    </div>
  );
}

/** The stage as a word. Colour never carries the meaning on its own. */
export function StagePill({
  stage,
  product,
  className,
}: {
  stage: string | null;
  product: StageFlags;
  className?: string;
}) {
  const label = stagesForProduct(product).find((s) => s.id === stage)?.label ?? "Concept / design";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-medium text-[#1D1D1F] backdrop-blur-sm dark:bg-black/55 dark:text-white",
        className,
      )}
    >
      {label}
    </span>
  );
}

export interface CardNumber {
  label: string;
  value: string;
  tone?: "good" | "warn";
}

export function ProductCard({
  name,
  image,
  stage,
  product,
  category,
  numbers = [],
  missing = [],
  note,
  footnote,
  onClick,
  href,
  selected,
}: {
  name: string;
  image: string | null;
  stage: string | null;
  product: StageFlags;
  category?: string | null;
  /** Which numbers show is a prop — the portal shows price only. */
  numbers?: CardNumber[];
  /** "No quote", "No tech pack". Solid warn, never an outline. */
  missing?: string[];
  /** Replaces the numbers when there are none to show. */
  note?: string | null;
  /** A quiet line under the numbers — "300 units planned". */
  footnote?: string | null;
  onClick?: () => void;
  href?: string;
  selected?: boolean;
}) {
  const body = (
    <>
      {image ? (
        <img
          src={sizedImage(image, 360, { height: 480, resize: "cover" })}
          alt=""
          loading="lazy"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-[var(--sa-chip)]">
          <ImageIcon size={22} className="text-[var(--sa-text-tertiary)]" />
        </div>
      )}

      <StagePill stage={stage} product={product} className="absolute top-2 left-2 z-10" />

      {/* The frosted label. Milky by day, smoky at night. */}
      <div className="relative z-10 mt-auto bg-gradient-to-t from-white/92 via-white/70 to-transparent px-3 pt-8 pb-3 backdrop-blur-[6px] dark:from-black/85 dark:via-black/55 dark:to-transparent">
        <p className="truncate text-[12.5px] font-semibold text-[#1D1D1F] dark:text-white">{name}</p>
        {category && (
          <p className="truncate text-[11px] text-[#1D1D1F]/60 dark:text-white/60">{category}</p>
        )}

        <StageBar stage={stage} product={product} className="mt-2" />

        {numbers.length > 0 ? (
          <div className="mt-2 flex items-end justify-between gap-2">
            {numbers.map((n) => (
              <span key={n.label} className="flex min-w-0 flex-col">
                <span className="truncate text-[9.5px] text-[#1D1D1F]/55 dark:text-white/55">
                  {n.label}
                </span>
                <span
                  className={cn(
                    "sa-nums truncate text-[12px] font-semibold",
                    n.tone === "good"
                      ? "text-[var(--sa-success)]"
                      : n.tone === "warn"
                        ? "text-[var(--sa-warning)]"
                        : "text-[#1D1D1F] dark:text-white",
                  )}
                >
                  {n.value}
                </span>
              </span>
            ))}
          </div>
        ) : note ? (
          <p className="mt-2 text-[11px] leading-snug text-[#1D1D1F]/60 dark:text-white/60">{note}</p>
        ) : null}

        {footnote && (
          <p className="mt-1.5 text-[11px] text-[#1D1D1F]/55 dark:text-white/55">{footnote}</p>
        )}

        {missing.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {missing.map((m) => (
              <Chip key={m} tone="warn">
                {m}
              </Chip>
            ))}
          </div>
        )}
      </div>
    </>
  );

  const shell = cn(
    "group relative flex aspect-[3/4] flex-col overflow-hidden rounded-[var(--sa-r-card)] text-left",
    "border border-[var(--sa-border)] bg-[var(--sa-chip)]",
    "focus-visible:ring-2 focus-visible:ring-[var(--sa-accent)] focus-visible:outline-none",
    selected && "ring-2 ring-[var(--sa-accent)]",
  );

  if (href) {
    return (
      <Link href={href} className={shell}>
        {body}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className={cn(shell, "w-full")}>
      {body}
    </button>
  );
}

/**
 * The preview that opens over a collection.
 *
 * Clicking a card opens this rather than navigating, so somebody
 * comparing six styles keeps their place in the row. Previous and
 * next move through the siblings without closing; "Open full page"
 * goes to the style's own URL, which is the thing you can send to
 * somebody.
 *
 * On a phone there is no preview — a panel over a 390px screen is the
 * page with extra steps — so the caller links straight through.
 */
export function ProductPreview({
  name,
  image,
  stage,
  product,
  category,
  numbers = [],
  note,
  index,
  total,
  href,
  onPrev,
  onNext,
  onClose,
  actions,
}: {
  name: string;
  image: string | null;
  stage: string | null;
  product: StageFlags;
  category?: string | null;
  numbers?: CardNumber[];
  note?: string | null;
  index: number;
  total: number;
  href: string;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
  actions?: React.ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onClose();
      if (e.key === "ArrowLeft") return onPrev();
      if (e.key === "ArrowRight") return onNext();
      if (e.key !== "Tab") return;
      // Keep Tab inside: the collection behind is still focusable.
      const f = panel.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (!f || f.length === 0) return;
      const first = f[0];
      const last = f[f.length - 1];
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
  }, [onClose, onPrev, onNext]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[6px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={`${name} — preview`}
        tabIndex={-1}
        className="grid w-full max-w-[860px] overflow-hidden rounded-[var(--sa-r-dialog)] bg-[var(--sa-window)] outline-none sm:grid-cols-[minmax(0,1fr)_340px]"
      >
        <div className="relative hidden aspect-[4/5] bg-[var(--sa-chip)] sm:block">
          {image ? (
            <img
              src={sizedImage(image, 520, { height: 650, resize: "cover" })}
              alt={name}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full items-center justify-center">
              <ImageIcon size={28} className="text-[var(--sa-text-tertiary)]" />
            </div>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-4 p-5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous style"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--sa-border)] text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)]"
            >
              <ChevronLeft size={15} />
            </button>
            <button
              type="button"
              onClick={onNext}
              aria-label="Next style"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--sa-border)] text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)]"
            >
              <ChevronRight size={15} />
            </button>
            <span className="sa-nums text-[12px] text-[var(--sa-text-tertiary)]">
              {index + 1} of {total}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="ml-auto flex h-8 w-8 items-center justify-center rounded-full text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)]"
            >
              <X size={15} />
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <Chip tone="info">
              {stagesForProduct(product).find((s) => s.id === stage)?.label ?? "Concept / design"}
            </Chip>
            {category && <Chip>{category}</Chip>}
          </div>

          <h2 className="text-[19px] leading-tight font-semibold text-[var(--sa-text-primary)]">
            {name}
          </h2>

          <StageBar stage={stage} product={product} />

          {numbers.length > 0 && (
            <div className="grid grid-cols-2 gap-2">
              {numbers.map((n) => (
                <div
                  key={n.label}
                  className="rounded-[var(--sa-r-panel)] bg-[var(--sa-bg)] px-3 py-2.5"
                >
                  <p className="text-[10px] font-semibold tracking-[0.08em] text-[var(--sa-text-tertiary)] uppercase">
                    {n.label}
                  </p>
                  <p
                    className={cn(
                      "sa-nums text-[17px] font-semibold",
                      n.tone === "good"
                        ? "text-[var(--sa-success)]"
                        : n.tone === "warn"
                          ? "text-[var(--sa-warning)]"
                          : "text-[var(--sa-text-primary)]",
                    )}
                  >
                    {n.value}
                  </p>
                </div>
              ))}
            </div>
          )}

          {note && (
            <p className="text-[12.5px] leading-relaxed text-[var(--sa-text-secondary)]">{note}</p>
          )}

          <div className="mt-auto flex flex-wrap gap-2 pt-2">
            <Link
              href={href}
              className="inline-flex h-[34px] items-center rounded-full bg-[var(--sa-accent)] px-4 text-[13px] font-medium text-white hover:opacity-90"
            >
              Open full page
            </Link>
            {actions}
          </div>
        </div>
      </div>
    </div>
  );
}
