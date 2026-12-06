"use client";

import Link from "next/link";
import { ArrowDown, ArrowUp, ImageIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { imageUrl as sizedImage } from "@/lib/image-url";
import { money, percentChange, type MoneyTile } from "@/lib/dashboard-money";

/**
 * The shared furniture of both dashboards.
 *
 * Specified once here so the agency and brand screens cannot drift
 * apart: a stat tile, a stage bar, a product card, an action row and a
 * panel. Everything is built from the app's --sa-* variables rather
 * than fixed colours, which is what makes day and night mode come for
 * free — the tokens already flip, and nothing here overrides them.
 */

/* ── panel ───────────────────────────────────────────────── */

export function Panel({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "overflow-hidden rounded-2xl border border-[var(--sa-border)] bg-[var(--sa-window)]",
        className,
      )}
    >
      {children}
    </section>
  );
}

export function PanelHeader({
  title,
  count,
  hint,
  right,
  onClick,
  open,
}: {
  title: string;
  count?: number | string | null;
  hint?: string | null;
  right?: React.ReactNode;
  onClick?: () => void;
  open?: boolean;
}) {
  // The title and its count are one unbreakable unit — the brief is
  // explicit that a heading must never wrap onto two lines, and a count
  // orphaned on its own line is the usual way that happens.
  const heading = (
    <span className="flex min-w-0 items-baseline gap-2">
      <span className="truncate text-[13px] font-semibold text-[var(--sa-text-primary)]">
        {title}
      </span>
      {count !== undefined && count !== null && (
        <span className="shrink-0 text-[12px] tabular-nums text-[var(--sa-text-tertiary)]">
          {count}
        </span>
      )}
    </span>
  );

  const body = (
    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
      {heading}
      {hint && <span className="truncate text-[11.5px] text-[var(--sa-text-tertiary)]">{hint}</span>}
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-[var(--sa-hover)]"
      >
        {body}
        {right}
      </button>
    );
  }

  return (
    <div className="flex items-center gap-3 px-4 py-3">
      {body}
      {right}
    </div>
  );
}

/* ── stat tile ───────────────────────────────────────────── */

export function StatTile({ tile }: { tile: MoneyTile }) {
  const change = percentChange(tile.value, tile.previous);
  // Up is not always good: spending more is not an improvement.
  const good = change === null ? null : change >= 0 === tile.upIsGood;
  const Arrow = change !== null && change < 0 ? ArrowDown : ArrowUp;

  return (
    <div className="flex min-w-0 flex-col gap-1.5 rounded-2xl border border-[var(--sa-border)] bg-[var(--sa-window)] px-4 py-3.5">
      <span className="truncate text-[10px] font-medium tracking-wide text-[var(--sa-text-tertiary)] uppercase">
        {tile.label}
      </span>

      <span className="flex items-baseline gap-2">
        <span className="truncate text-[22px] leading-none font-semibold tabular-nums text-[var(--sa-text-primary)]">
          {money(tile.value)}
        </span>
        {change !== null && (
          <span
            className={cn(
              "flex shrink-0 items-center gap-0.5 text-[11px] font-medium tabular-nums",
              good ? "text-[var(--sa-success)]" : "text-[var(--sa-danger)]",
            )}
          >
            <Arrow size={11} strokeWidth={2.5} />
            {Math.abs(change)}%
          </span>
        )}
      </span>

      <span className="truncate text-[11px] text-[var(--sa-text-tertiary)]">
        {tile.note ?? (tile.previous !== null ? `${money(tile.previous)} last month` : " ")}
      </span>
    </div>
  );
}

/* ── stage bar ───────────────────────────────────────────── */

/**
 * Nine stages as one bar.
 *
 * Replaces nine separate counts. The colour runs cool to warm along the
 * pipeline so position reads as progress without needing a legend, and
 * every segment is a link into that filtered list.
 *
 * A stage with no styles keeps a hairline of width so the pipeline
 * still reads as nine steps rather than silently losing one.
 */
const STAGE_TINTS = [
  "#8E8E93", "#5E8BD6", "#4A7FD4", "#5B6BC0",
  "#7B68C9", "#9B6BC9", "#C06BA8", "#D4803C", "#34A853",
];

export function StageBar({
  segments,
  total,
  movedThisWeek,
  notMovedIn,
}: {
  segments: Array<{ id: string; label: string; count: number; share: number; href: string }>;
  total: number;
  movedThisWeek: number;
  notMovedIn: number;
}) {
  return (
    <div className="flex flex-col gap-3 px-4 pt-1 pb-4">
      <div className="flex h-9 w-full gap-[2px] overflow-hidden rounded-lg">
        {segments.map((s, i) => (
          <Link
            key={s.id}
            href={s.href}
            title={`${s.label}: ${s.count}`}
            className="group relative flex min-w-[3px] items-center justify-center transition-opacity hover:opacity-80"
            style={{
              flexGrow: Math.max(s.count, 0.08),
              flexBasis: 0,
              background: STAGE_TINTS[i % STAGE_TINTS.length],
            }}
          >
            {s.share > 0.07 && (
              <span className="text-[11px] font-semibold tabular-nums text-white/95">{s.count}</span>
            )}
          </Link>
        ))}
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {segments.map((s, i) => (
          <Link
            key={s.id}
            href={s.href}
            className="flex items-center gap-1.5 text-[11px] text-[var(--sa-text-secondary)] hover:text-[var(--sa-text-primary)]"
          >
            <span
              aria-hidden="true"
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ background: STAGE_TINTS[i % STAGE_TINTS.length] }}
            />
            <span className="whitespace-nowrap">
              {s.label} <span className="tabular-nums text-[var(--sa-text-tertiary)]">{s.count}</span>
            </span>
          </Link>
        ))}
      </div>

      <div className="flex flex-wrap gap-x-5 gap-y-1 border-t border-[var(--sa-border)] pt-3 text-[12px]">
        <span className="text-[var(--sa-text-secondary)]">
          <strong className="font-semibold tabular-nums text-[var(--sa-text-primary)]">{total}</strong> styles
        </span>
        <span className="text-[var(--sa-text-secondary)]">
          <strong className="font-semibold tabular-nums text-[var(--sa-text-primary)]">{movedThisWeek}</strong> moved this week
        </span>
        <span className={cn(notMovedIn > 0 ? "text-[var(--sa-warning)]" : "text-[var(--sa-text-secondary)]")}>
          <strong className="font-semibold tabular-nums">{notMovedIn}</strong> not moved in 14 days
        </span>
      </div>
    </div>
  );
}

/* ── product card ────────────────────────────────────────── */

/**
 * A product, as a photograph you can recognise.
 *
 * The image fills the card and the text sits on frosted glass over the
 * lower part of it, so the garment stays visible behind its own label.
 * The gradient underneath the blur is what keeps the text readable over
 * a bright or busy photograph — backdrop blur alone does not, and these
 * are phone pictures taken on a factory floor.
 */
export function ProductCard({
  name,
  image,
  stageLabel,
  waited,
  href,
}: {
  name: string;
  image: string | null;
  stageLabel: string;
  waited: string | null;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="group relative flex aspect-[3/4] shrink-0 flex-col justify-end overflow-hidden rounded-xl border border-[var(--sa-border)] bg-[var(--sa-hover)]"
    >
      {image ? (
        <img
          src={sizedImage(image, 320, { height: 427, resize: "cover" })}
          alt=""
          loading="lazy"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
        />
      ) : (
        // Most styles have no photograph at first. A deliberate mark
        // reads better than a broken frame.
        <div className="absolute inset-0 flex items-center justify-center bg-[var(--sa-hover)]">
          <ImageIcon size={22} className="text-[var(--sa-text-tertiary)]" />
        </div>
      )}

      {/* Milky in day, smoky at night — the brief's two tints. The
          gradient under the blur is what carries the contrast: backdrop
          blur alone does not survive a bright or busy photograph, and
          these are phone pictures taken on a factory floor. */}
      <span className="absolute top-2 left-2 z-10 rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-medium text-[#1D1D1F] backdrop-blur-sm dark:bg-black/55 dark:text-white">
        {stageLabel}
      </span>

      <div className="relative z-10 bg-gradient-to-t from-white/90 via-white/65 to-transparent px-2.5 pt-6 pb-2.5 backdrop-blur-[3px] dark:from-black/80 dark:via-black/50 dark:to-transparent">
        <p className="truncate text-[12.5px] font-semibold text-[#1D1D1F] dark:text-white">{name}</p>
        {waited && (
          <p className="truncate text-[11px] text-[#1D1D1F]/70 dark:text-white/75">{waited}</p>
        )}
      </div>
    </Link>
  );
}

/* ── action row ──────────────────────────────────────────── */

export function ActionRow({
  title,
  subtitle,
  age,
  urgency,
  href,
  action = "Open",
}: {
  title: string;
  subtitle?: string | null;
  age?: string | null;
  urgency?: "overdue" | "today" | "soon" | "waiting";
  href: string;
  action?: string;
}) {
  const dot =
    urgency === "overdue"
      ? "var(--sa-danger)"
      : urgency === "today"
        ? "var(--sa-warning)"
        : urgency === "soon"
          ? "var(--sa-accent)"
          : "var(--sa-text-tertiary)";

  return (
    <div className="flex items-center gap-3 border-t border-[var(--sa-border)] px-4 py-2.5 first:border-t-0 hover:bg-[var(--sa-hover)]">
      <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: dot }} />

      <div className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 items-baseline gap-2">
          <span className="truncate text-[12.5px] text-[var(--sa-text-primary)]">{title}</span>
          {age && <span className="shrink-0 text-[11px] text-[var(--sa-text-tertiary)]">{age}</span>}
        </span>
        {subtitle && (
          <span className="truncate text-[11.5px] text-[var(--sa-text-tertiary)]">{subtitle}</span>
        )}
      </div>

      <Link
        href={href}
        className="shrink-0 rounded-lg border border-[var(--sa-border)] px-2.5 py-1 text-[11.5px] text-[var(--sa-text-secondary)] hover:bg-[var(--sa-window)] hover:text-[var(--sa-text-primary)]"
      >
        {action}
      </Link>
    </div>
  );
}

/* ── empty and loading ───────────────────────────────────── */

export function EmptyLine({ children }: { children: React.ReactNode }) {
  return (
    <p className="px-4 py-6 text-center text-[12.5px] text-[var(--sa-text-tertiary)]">{children}</p>
  );
}
