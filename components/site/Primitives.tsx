import Link from "next/link";
import { cn } from "@/lib/utils";
import { imageUrl as sizedImage } from "@/lib/image-url";
import { hasImage, type SiteImage } from "@/lib/site-content";

/**
 * The small shared pieces of the landing page.
 *
 * All server components — none of them need to be interactive, and
 * keeping them off the client bundle is most of why the page stays
 * light despite how much is on it.
 */

/* ── the ruled section header ──────────────────────────── */

/**
 * LABEL ———— [Source Archive] ———— 0N
 *
 * Used seven times down the page. The centre label is the first thing
 * dropped on a phone, where the row has no space for three columns.
 */
export function SectionStrip({
  label,
  number,
  tone = "dark",
}: {
  label: string;
  number: string;
  /** "dark" is ink on off-white; "light" is off-white on a dark panel. */
  tone?: "dark" | "light" | "periwinkle";
}) {
  const border =
    tone === "dark"
      ? "border-[var(--st-ink)]"
      : tone === "light"
        ? "border-[var(--st-bg)]"
        : "border-[var(--st-peri)]";
  const text = tone === "periwinkle" ? "text-[var(--st-peri)]" : undefined;

  return (
    <div
      className={cn(
        "st-strip flex flex-wrap justify-between gap-x-6 gap-y-2 border-t border-b py-3.5",
        "font-[family-name:var(--st-mono)] text-[13px] tracking-[0.04em] uppercase",
        border,
        text,
      )}
    >
      <span>{label}</span>
      <span>[Source Archive]</span>
      <span>{number}</span>
    </div>
  );
}

/* ── pictures that are not there yet ───────────────────── */

/**
 * The caption for an empty frame, in brackets, exactly once.
 *
 * Some labels are written with their own brackets and some without,
 * because they are typed by whoever is filling the editor in. Stripping
 * first and adding them back is what stops [[PROJECT IMAGE]].
 */
export function frameLabel(label: string): string {
  return `[${String(label ?? "").trim().replace(/^\[+|\]+$/g, "")}]`;
}

/**
 * A photograph, or a labelled frame saying which photograph belongs here.
 *
 * Every image on this page is outstanding at the time of building, and
 * a marketing page half-built is one that gets abandoned. So the frame
 * is a first-class state rather than a broken `<img>`: it holds the
 * exact space the real picture will take and says what it is waiting
 * for, which doubles as the shot list.
 */
export function Frame({
  image,
  className,
  labelClassName,
  priority = false,
  width,
}: {
  image: SiteImage;
  className?: string;
  labelClassName?: string;
  /** The hero loads immediately; everything else waits until it is near. */
  priority?: boolean;
  /** CSS width this is drawn at. Fetches a right-sized copy instead of
      the original — a photo straight off a camera is megabytes, and on
      a marketing page that is the whole first impression. */
  width?: number;
}) {
  if (hasImage(image)) {
    return (
      <img
        src={width ? sizedImage(image.src, width) : image.src}
        alt={image.label}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        fetchPriority={priority ? "high" : undefined}
        className={cn("block h-full w-full object-cover", className)}
      />
    );
  }

  return (
    <div
      className={cn(
        "flex h-full w-full items-center justify-center p-6 text-center",
        "font-[family-name:var(--st-mono)] text-[12px] tracking-[0.04em] uppercase",
        className,
      )}
    >
      <span className={labelClassName}>{frameLabel(image.label)}</span>
    </div>
  );
}

/* ── buttons ───────────────────────────────────────────── */

export function PillLink({
  href,
  children,
  variant = "solid",
  className,
}: {
  href: string;
  children: React.ReactNode;
  variant?: "solid" | "outline" | "blue" | "light";
  className?: string;
}) {
  const styles = {
    solid: "bg-[var(--st-bg)] text-[var(--st-ink)] px-6 py-4",
    light: "bg-[var(--st-bg)] text-[var(--st-ink)] px-6 py-4",
    blue: "bg-[var(--st-blue)] text-[var(--st-bg)] px-6 py-4",
    outline: "border border-[var(--st-bg)] px-6 py-[15px]",
  }[variant];

  return (
    <Link
      href={href}
      className={cn("rounded-full text-[15px] font-bold no-underline", styles, className)}
    >
      {children}
    </Link>
  );
}

/** The circular ← / → pair above a carousel. */
export function ArrowButton({
  direction,
  label,
  onClick,
  filled = false,
}: {
  direction: "prev" | "next";
  label: string;
  onClick: () => void;
  filled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={cn(
        "flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--st-ink)] p-0",
        filled
          ? "bg-[var(--st-ink)] text-[var(--st-bg)]"
          : "bg-transparent text-[var(--st-ink)]",
      )}
    >
      <Arrow direction={direction} />
    </button>
  );
}

export function Arrow({ direction, size = 18 }: { direction: "prev" | "next"; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 18 18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={direction === "next" ? "M3 9h12M10 4l5 5-5 5" : "M15 9H3M8 4L3 9l5 5"} />
    </svg>
  );
}

/* ── the floating pill labels ──────────────────────────── */

export function StickerPill({
  children,
  bg,
  fg,
  className,
}: {
  children: React.ReactNode;
  bg: string;
  fg: string;
  className?: string;
}) {
  return (
    <span className={cn("st-stk", className)} style={{ background: bg, color: fg }}>
      {children}
    </span>
  );
}

/* ── headings ──────────────────────────────────────────── */

/** The big tight-tracked sans heading used by most sections. */
export function SectionHeading({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <h2
      className={cn(
        "text-[clamp(34px,4.6vw,60px)] leading-none font-bold tracking-[-0.035em]",
        className,
      )}
    >
      {children}
    </h2>
  );
}

/** Mono, uppercase, wide — the label voice used throughout. */
export function MonoLabel({
  children,
  className,
  as: Tag = "p",
}: {
  children: React.ReactNode;
  className?: string;
  as?: "p" | "span" | "div";
}) {
  return (
    <Tag
      className={cn(
        "font-[family-name:var(--st-mono)] text-[13px] tracking-[0.04em] uppercase",
        className,
      )}
    >
      {children}
    </Tag>
  );
}
