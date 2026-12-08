"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Panel, PanelHeader } from "@/components/surface";

// ─────────────────────────────────────────────────────────────
// The money side's shared parts.
//
// Five screens deal with money and each had grown its own card, its
// own word for cash arriving, and its own idea of what a figure that
// is not set should look like. The reskin's first rule is one card
// everywhere; these are it, plus the three things that only appear on
// money screens — the Expected against Actual block, the one bar that
// carries invoiced and arrived on a single track, and the verdict.
//
// The vocabulary is settled here too, in the only place that can
// enforce it: RECEIVED and SPENT. Not "paid", not "cash so far", not
// "money in". The profit and loss table keeps Revenue and Cost of
// sales because those are the names of P&L lines, not of cash.
// ─────────────────────────────────────────────────────────────

/**
 * A figure, written the one way.
 *
 * Whole dollars by default because these screens are read as columns
 * and cents are noise at that size; `cents` for a per-unit price,
 * where two decimal places are the point.
 */
export function usd(value: number | null | undefined, opts: { cents?: boolean } = {}): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const digits = opts.cents ? 2 : 0;
  const sign = value < 0 ? "-" : "";
  return `${sign}$${Math.abs(value).toLocaleString("en-GB", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`;
}

/**
 * A figure that is not set, as an em dash.
 *
 * Zero and nothing are different claims, and on a page about money
 * the difference is most of the information: "$0 received" says a
 * client paid nothing, "—" says nobody has billed them yet.
 */
export function Dash() {
  return <span className="text-[var(--sa-text-tertiary)]">—</span>;
}

/** usd(), or a dash when there is genuinely nothing there. */
export function money(value: number | null | undefined, opts: { cents?: boolean; zeroIsDash?: boolean } = {}) {
  if (value == null || !Number.isFinite(value)) return <Dash />;
  if (opts.zeroIsDash && value === 0) return <Dash />;
  return <>{usd(value, opts)}</>;
}

export function pct(value: number | null | undefined): string | null {
  if (value == null || !Number.isFinite(value)) return null;
  return `${Math.round(value)}%`;
}

// ── The card ─────────────────────────────────────────────────

/**
 * One card, used on every money screen.
 *
 * Title bar with a 12px uppercase heading and a hairline under it, an
 * optional action on the right, 16px of padding in the body. Built on
 * the app's Panel rather than beside it, so the glass, the radius and
 * the shadow stay one definition.
 */
export function MoneyCard({
  title,
  note,
  action,
  children,
  className,
  bodyClassName,
}: {
  title: string;
  /** A line in the title bar — the ageing caveat, a count. */
  note?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <Panel className={className}>
      <PanelHeader
        title={title}
        right={
          action ??
          (note ? (
            // Hidden on a phone rather than squeezed: a long caveat
            // beside the title leaves the title with no room at all,
            // so the narrow screen gets it as its own line below.
            <span className="hidden shrink text-right text-[12px] leading-snug text-[var(--sa-text-tertiary)] sm:block">
              {note}
            </span>
          ) : undefined)
        }
      />
      {note && !action ? (
        <p className="px-4 pb-2.5 text-[12px] leading-snug text-[var(--sa-text-tertiary)] sm:hidden">
          {note}
        </p>
      ) : null}
      <div className={cn("p-4", bodyClassName)}>{children}</div>
    </Panel>
  );
}

/** A panel inside a card: 14px radius, page background, hairline. */
export function Inner({
  caption,
  children,
  className,
}: {
  caption?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "min-w-0 rounded-[var(--sa-r-panel)] border border-[var(--sa-border)] bg-[var(--sa-bg)] px-3.5 py-3",
        className,
      )}
    >
      {caption && (
        <p className="mb-1.5 text-[10.5px] font-semibold tracking-[0.07em] text-[var(--sa-text-tertiary)] uppercase">
          {caption}
        </p>
      )}
      {children}
    </div>
  );
}

/** The glass stat tile the money screens use above a card's body. */
export function Tile({
  label,
  value,
  note,
  tone,
}: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  tone?: "good" | "bad";
}) {
  return (
    <div className="sa-glass min-w-0 flex-1 basis-[150px] rounded-[var(--sa-r-card)] px-3.5 py-3">
      <p className="text-[11px] font-semibold tracking-[0.07em] text-[var(--sa-text-tertiary)] uppercase">
        {label}
      </p>
      <p
        className={cn(
          "sa-nums mt-1 text-[20px] leading-tight font-semibold tracking-[-0.01em] whitespace-nowrap",
          tone === "good"
            ? "text-[var(--sa-success)]"
            : tone === "bad"
              ? "text-[var(--sa-danger)]"
              : "text-[var(--sa-text-primary)]",
        )}
      >
        {value}
      </p>
      {note ? <p className="mt-0.5 text-[12px] text-[var(--sa-text-tertiary)]">{note}</p> : null}
    </div>
  );
}

// ── Expected against Actual ──────────────────────────────────

export interface SideFigures {
  caption: string;
  rows: Array<[string, ReactNode]>;
  total: { label: string; value: ReactNode; pct?: string | null };
  /** null when nothing has happened, so neither colour is honest. */
  good: boolean | null;
}

/**
 * The two panels, side by side, never merged into one row.
 *
 * Expected is what the styles say the work is worth. Actual is what
 * has cleared the bank. Halfway through a collection they are nowhere
 * near each other and both are true, so they are kept apart — adding,
 * averaging or interleaving them produces a number that means nothing.
 */
export function ExpectedActual({
  left,
  right,
  size = "sm",
}: {
  left: SideFigures;
  right: SideFigures;
  /** "lg" on the project tab and in the dialog, where there is room. */
  size?: "sm" | "lg";
}) {
  return (
    <div className="flex flex-wrap gap-2.5">
      <Side figures={left} size={size} />
      <Side figures={right} size={size} />
    </div>
  );
}

function Side({ figures, size }: { figures: SideFigures; size: "sm" | "lg" }) {
  const big = size === "lg";
  return (
    <Inner
      caption={figures.caption}
      className={cn("flex-1 basis-[220px]", big && "px-4 py-4")}
    >
      <dl className="flex flex-col">
        {figures.rows.map(([k, v]) => (
          <div key={k} className={cn("flex items-baseline justify-between gap-4 py-[3px]", big ? "text-[15px]" : "text-[13px]")}>
            <dt className="text-[var(--sa-text-secondary)]">{k}</dt>
            <dd className="sa-nums font-medium text-[var(--sa-text-primary)]">{v}</dd>
          </div>
        ))}
        <div
          className={cn(
            "mt-1 flex items-baseline justify-between gap-4 border-t border-[var(--sa-border-strong)] pt-2 font-semibold",
            big ? "text-[17px]" : "text-[15px]",
          )}
        >
          <dt className="text-[var(--sa-text-primary)]">{figures.total.label}</dt>
          <dd
            className={cn(
              "sa-nums",
              figures.good === null
                ? "text-[var(--sa-text-primary)]"
                : figures.good
                  ? "text-[var(--sa-success)]"
                  : "text-[var(--sa-danger)]",
            )}
          >
            {figures.total.value}
            {figures.total.pct && figures.good !== null && (
              <span className="ml-1.5 text-[12px] font-medium text-[var(--sa-text-tertiary)]">
                {figures.total.pct}
              </span>
            )}
          </dd>
        </div>
      </dl>
    </Inner>
  );
}

// ── The bar ──────────────────────────────────────────────────

/**
 * One track, two readings.
 *
 * The pale fill is how much of the expected revenue has been
 * invoiced; the solid fill over it is how much of that has actually
 * arrived; what is left is work nobody has billed. Two bars would
 * invite reading them as separate quantities, which they are not —
 * arrived is a subset of invoiced.
 */
export function MoneyBar({
  invoiced,
  arrived,
  label,
}: {
  /** 0 to 1. */
  invoiced: number;
  arrived: number;
  label?: string;
}) {
  const clamp = (n: number) => Math.max(0, Math.min(1, Number.isFinite(n) ? n : 0));
  return (
    <div
      role="img"
      aria-label={label ?? `${Math.round(clamp(invoiced) * 100)}% invoiced, ${Math.round(clamp(arrived) * 100)}% arrived`}
      className="relative h-2 overflow-hidden rounded-full bg-[var(--sa-chip)]"
    >
      <span
        className="absolute inset-y-0 left-0 rounded-full bg-[var(--sa-s4)]"
        style={{ width: `${clamp(invoiced) * 100}%` }}
      />
      <span
        className="absolute inset-y-0 left-0 rounded-full bg-[var(--sa-accent)]"
        style={{ width: `${clamp(arrived) * 100}%` }}
      />
    </div>
  );
}

/** What the three fills mean, because the colours alone do not say. */
export function BarLegend() {
  return (
    <div className="flex flex-wrap gap-x-3.5 gap-y-1 text-[12px] text-[var(--sa-text-tertiary)]">
      <Key colour="var(--sa-accent)">Arrived</Key>
      <Key colour="var(--sa-s4)">Invoiced, not arrived</Key>
      <Key colour="var(--sa-chip)" ring>Not billed yet</Key>
    </div>
  );
}

function Key({ colour, ring, children }: { colour: string; ring?: boolean; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        aria-hidden
        className="h-2.5 w-2.5 rounded-full"
        style={{ background: colour, boxShadow: ring ? "inset 0 0 0 1px var(--sa-border-strong)" : undefined }}
      />
      {children}
    </span>
  );
}

// ── Chips ────────────────────────────────────────────────────

/**
 * Only one thing is red.
 *
 * A loss is wrong and earns the red. Everything that is merely
 * waiting — invoiced and unpaid, work not billed, nothing started —
 * is grey, because a project mid-flight is not a problem and painting
 * it as one teaches people to ignore the colour.
 */
export function Verdict({
  label,
  tone,
  title,
}: {
  label: string;
  tone: "good" | "bad" | "mute" | "warn";
  title?: string;
}) {
  return (
    <span
      title={title}
      className={cn(
        "inline-block shrink-0 rounded-full px-2.5 py-[3px] text-[12px] whitespace-nowrap",
        tone === "bad"
          ? "bg-[var(--sa-danger)] font-semibold text-white"
          : tone === "good"
            ? "bg-[var(--sa-success-bg)] font-medium text-[var(--sa-success)]"
            : "bg-[var(--sa-chip)] font-medium text-[var(--sa-text-primary)]",
      )}
    >
      {label}
    </span>
  );
}

/** Paid is the accent fill; everything unpaid is neutral. */
export function PaidChip({ paid }: { paid: boolean }) {
  return paid ? (
    <span className="inline-block shrink-0 rounded-full bg-[var(--sa-accent)] px-2.5 py-[3px] text-[12px] font-semibold whitespace-nowrap text-white">
      Paid
    </span>
  ) : (
    <span className="inline-block shrink-0 rounded-full bg-[var(--sa-chip)] px-2.5 py-[3px] text-[12px] font-medium whitespace-nowrap text-[var(--sa-text-primary)]">
      Unpaid
    </span>
  );
}

/** A neutral pill for a category, a season, a method. */
export function Tag({ children }: { children: ReactNode }) {
  return (
    <span className="inline-block shrink-0 rounded-full bg-[var(--sa-chip)] px-2.5 py-[3px] text-[12px] font-medium whitespace-nowrap text-[var(--sa-text-primary)]">
      {children}
    </span>
  );
}

// ── Empty ────────────────────────────────────────────────────

/**
 * Why a screen is empty, and the one or two things to do about it.
 *
 * Every money screen gets one. A new agency used to see a correct and
 * completely blank page, which reads as broken rather than as new.
 */
export function MoneyEmpty({
  title,
  line,
  actions,
}: {
  title: string;
  line: string;
  actions?: ReactNode;
}) {
  return (
    <Panel>
      <div className="flex flex-col items-center gap-2.5 px-6 py-10 text-center">
        <h2 className="text-[18px] font-semibold text-[var(--sa-text-primary)]">{title}</h2>
        <p className="max-w-[460px] text-[13px] text-[var(--sa-text-tertiary)]">{line}</p>
        {actions ? <div className="flex flex-wrap justify-center gap-2 pt-1.5">{actions}</div> : null}
      </div>
    </Panel>
  );
}

// ── Filters ──────────────────────────────────────────────────

/**
 * One of the filter pills: "Client: all".
 *
 * A real `<select>` sits invisibly on top rather than a menu built
 * out of divs, because the native one is already keyboard-operable,
 * already scrolls a hundred clients, and on a phone opens the picker
 * the rest of the system uses. The pill is only its face.
 */
export function FilterSelect<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
}) {
  const current = options.find((o) => o.value === value)?.label ?? "all";
  return (
    <span className="relative inline-flex h-[30px] max-w-[220px] shrink-0 items-center rounded-full bg-[var(--sa-chip)] pr-7 pl-3 text-[12.5px] font-medium text-[var(--sa-text-secondary)]">
      <span className="truncate">
        {label}: <span className="text-[var(--sa-text-primary)]">{current}</span>
      </span>
      <svg
        aria-hidden
        viewBox="0 0 10 14"
        className="pointer-events-none absolute right-2.5 h-3 w-2.5 text-[var(--sa-text-tertiary)]"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M2 5.5 5 2.5l3 3M2 8.5l3 3 3-3" />
      </svg>
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="absolute inset-0 h-full w-full cursor-pointer appearance-none border-0 bg-transparent p-0 opacity-0"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </span>
  );
}

/** The search box on a ledger: a capsule, the same height as the pills. */
export function FilterSearch({
  value,
  onChange,
  placeholder,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  className?: string;
}) {
  return (
    <span className={cn("relative inline-flex h-[30px] min-w-0 items-center", className)}>
      <svg
        aria-hidden
        viewBox="0 0 14 14"
        className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[var(--sa-text-tertiary)]"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
      >
        <circle cx="6" cy="6" r="4.2" />
        <path d="M9.2 9.2 12.5 12.5" strokeLinecap="round" />
      </svg>
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-full w-full rounded-full border border-[var(--sa-border)] bg-[var(--sa-window)] pr-3 pl-8 text-[12.5px] text-[var(--sa-text-primary)] placeholder:text-[var(--sa-text-tertiary)] focus-visible:border-[var(--sa-accent)] focus-visible:outline-none"
      />
    </span>
  );
}
