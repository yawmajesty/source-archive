"use client";

import Link from "next/link";
import { ArrowDown, ArrowUp } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Panels, tiles and rows — the furniture every screen sits on.
 *
 * Moved here from components/dashboard so the workspace, the agency
 * app and the portal draw from one place rather than three. Restyled
 * to the redesign tokens: glass surfaces, capsule controls, an 18px
 * card radius and a caps title bar.
 *
 * Shared parts, not shared screens. What each one is handed differs
 * per product; the shape does not.
 */

export function Panel({
  children,
  className,
  glass = true,
}: {
  children: React.ReactNode;
  className?: string;
  /** Solid instead, for a panel sitting on top of another surface. */
  glass?: boolean;
}) {
  return (
    <section
      className={cn(
        "overflow-hidden rounded-[var(--sa-r-card)]",
        glass
          ? "sa-glass"
          : "border border-[var(--sa-border)] bg-[var(--sa-window)]",
        className,
      )}
    >
      {children}
    </section>
  );
}

/**
 * A panel's title bar.
 *
 * The title and its count are one unbreakable unit — the handoff is
 * explicit that neither wraps to a second line, and a count orphaned
 * below its title is the usual way that happens.
 */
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
  const body = (
    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className="flex min-w-0 items-baseline gap-2 whitespace-nowrap">
        <span className="truncate text-[12px] font-semibold tracking-[0.08em] text-[var(--sa-text-secondary)] uppercase">
          {title}
        </span>
        {count !== undefined && count !== null && (
          <span className="sa-nums shrink-0 text-[12px] text-[var(--sa-text-tertiary)]">
            {count}
          </span>
        )}
      </span>
      {hint && <span className="truncate text-[11.5px] text-[var(--sa-text-tertiary)]">{hint}</span>}
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-[var(--sa-hover)] focus-visible:ring-2 focus-visible:ring-[var(--sa-accent)] focus-visible:outline-none"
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

/**
 * One number, with where it is going.
 *
 * Up is not always good — spending more is not an improvement — so
 * `upIsGood` drives the colour while the arrow follows the direction.
 */
export function StatTile({
  label,
  value,
  note,
  change,
  upIsGood = true,
  href,
  tone,
}: {
  label: string;
  value: string;
  note?: string | null;
  /** Percentage against the previous period. Null hides the arrow. */
  change?: number | null;
  upIsGood?: boolean;
  href?: string;
  /** Paints the number itself, for a figure that is good or bad on its own. */
  tone?: "good" | "warn";
}) {
  const good = change == null ? null : change >= 0 === upIsGood;
  const Arrow = change != null && change < 0 ? ArrowDown : ArrowUp;

  const inner = (
    <>
      <span className="truncate text-[10px] font-semibold tracking-[0.08em] text-[var(--sa-text-tertiary)] uppercase">
        {label}
      </span>
      <span className="flex items-baseline gap-2">
        <span
          className={cn(
            "sa-nums truncate text-[22px] leading-none font-semibold",
            tone === "good"
              ? "text-[var(--sa-success)]"
              : tone === "warn"
                ? "text-[var(--sa-warning)]"
                : "text-[var(--sa-text-primary)]",
          )}
        >
          {value}
        </span>
        {change != null && (
          <span
            className={cn(
              "sa-nums flex shrink-0 items-center gap-0.5 text-[11px] font-medium",
              good ? "text-[var(--sa-success)]" : "text-[var(--sa-warning)]",
            )}
          >
            <Arrow size={11} strokeWidth={2.5} />
            {Math.abs(change)}%
          </span>
        )}
      </span>
      {note && <span className="truncate text-[11px] text-[var(--sa-text-tertiary)]">{note}</span>}
    </>
  );

  const shell = cn(
    "flex min-w-0 flex-col gap-1.5 rounded-[var(--sa-r-card)] px-4 py-3.5 sa-glass",
    href && "transition-colors hover:bg-[var(--sa-hover)]",
  );

  return href ? (
    <Link href={href} className={shell}>
      {inner}
    </Link>
  ) : (
    <div className={shell}>{inner}</div>
  );
}

/** One line, one action. Never two actions, never a row you cannot act on. */
export function ActionRow({
  title,
  subtitle,
  age,
  urgency,
  action,
}: {
  title: string;
  subtitle?: string | null;
  age?: string | null;
  urgency?: "overdue" | "today" | "soon" | "waiting";
  action: React.ReactNode;
}) {
  const dot =
    urgency === "overdue"
      ? "var(--sa-warning)"
      : urgency === "today"
        ? "var(--sa-accent)"
        : urgency === "soon"
          ? "var(--sa-text-secondary)"
          : "var(--sa-text-tertiary)";

  return (
    <div className="flex items-center gap-3 border-t border-[var(--sa-border)] px-4 py-2.5 first:border-t-0 hover:bg-[var(--sa-hover)]">
      {urgency && (
        <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: dot }} />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 items-baseline gap-2">
          <span className="truncate text-[12.5px] text-[var(--sa-text-primary)]">{title}</span>
          {age && <span className="shrink-0 text-[11px] text-[var(--sa-text-tertiary)]">{age}</span>}
        </span>
        {subtitle && (
          <span className="truncate text-[11.5px] text-[var(--sa-text-tertiary)]">{subtitle}</span>
        )}
      </div>
      <div className="shrink-0">{action}</div>
    </div>
  );
}

/**
 * The floating glass bar at the top of every screen.
 *
 * 10px off the edges and fully rounded, so the page scrolls under it
 * rather than beside it.
 */
export function Toolbar({
  back,
  crumbs,
  count,
  actions,
}: {
  back?: string;
  crumbs: Array<{ label: string; href?: string }>;
  /** Sits with the last crumb and never wraps away from it. */
  count?: number | string | null;
  actions?: React.ReactNode;
}) {
  return (
    <div className="sticky top-2.5 z-20 mx-2.5">
      <div className="sa-glass flex items-center gap-3 rounded-full px-3 py-2">
        {back && (
          <Link
            href={back}
            aria-label="Back"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)]"
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M10 3 5 8l5 5" />
            </svg>
          </Link>
        )}

        <nav className="flex min-w-0 flex-1 items-center gap-1.5 text-[12.5px]">
          {crumbs.map((c, i) => (
            <span
              key={i}
              // On a phone the whole trail does not fit, and squeezing it
              // leaves a row of arrows with nothing between them. Only the
              // page you are on survives; the back arrow covers going up.
              className={cn(
                "min-w-0 items-center gap-1.5",
                i === crumbs.length - 1 ? "flex" : "hidden sm:flex",
              )}
            >
              {i > 0 && <span className="hidden text-[var(--sa-text-tertiary)] sm:inline">›</span>}
              {c.href ? (
                <Link href={c.href} className="truncate text-[var(--sa-text-secondary)] hover:text-[var(--sa-text-primary)]">
                  {c.label}
                </Link>
              ) : (
                <span className="truncate font-semibold text-[var(--sa-text-primary)]">{c.label}</span>
              )}
              {i === crumbs.length - 1 && count !== undefined && count !== null && (
                <span className="sa-nums shrink-0 text-[12px] text-[var(--sa-text-tertiary)]">
                  {count}
                </span>
              )}
            </span>
          ))}
        </nav>

        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}
