"use client";

import { cn } from "@/lib/utils";

/**
 * Capsule controls.
 *
 * Everything here is a full capsule (999px) and built from the --sa-*
 * tokens, so day and night are the same component. Nothing hard-codes
 * a colour: that is what lets the whole app change look from one place.
 *
 * Heights follow the handoff — 34px on a desktop, 44px where a thumb
 * has to find it. `touch` is the opt-in rather than a media query,
 * because the same control appears at both sizes on the same page.
 */

type ButtonKind = "primary" | "glass" | "quiet";

export function Button({
  kind = "glass",
  touch = false,
  className,
  type = "button",
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  kind?: ButtonKind;
  touch?: boolean;
}) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-medium",
        "transition-colors focus-visible:ring-2 focus-visible:ring-[var(--sa-accent)] focus-visible:ring-offset-1 focus-visible:outline-none",
        "disabled:pointer-events-none disabled:opacity-40",
        touch ? "h-11" : "h-[34px]",
        kind === "primary" &&
          "bg-[var(--sa-accent)] text-white hover:opacity-90",
        kind === "glass" &&
          "sa-glass-btn text-[var(--sa-text-primary)] hover:bg-[var(--sa-hover)]",
        kind === "quiet" &&
          "text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)] hover:text-[var(--sa-text-primary)]",
        className,
      )}
      {...rest}
    />
  );
}

/**
 * A chip.
 *
 * `warn` is a solid fill with white text, never an outline — the
 * handoff is explicit that a warning should not be mistakable for a
 * neutral tag at a glance. Every chip carries its own text, so colour
 * is never the only thing saying what it means.
 */
export function Chip({
  tone = "neutral",
  children,
  className,
}: {
  tone?: "neutral" | "good" | "warn" | "info";
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
        tone === "neutral" && "bg-[var(--sa-chip)] text-[var(--sa-text-secondary)]",
        tone === "good" && "bg-[var(--sa-success-bg)] text-[var(--sa-success)]",
        tone === "warn" && "bg-[var(--sa-warning)] text-white dark:text-[#1C1C1E]",
        tone === "info" && "bg-[var(--sa-selected)] text-[var(--sa-selected-text)]",
        className,
      )}
    >
      {children}
    </span>
  );
}

export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  touch = false,
  className,
}: {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
  touch?: boolean;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={cn(
        "inline-flex items-center gap-0.5 rounded-full bg-[var(--sa-chip)] p-0.5",
        className,
      )}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(o.value)}
            className={cn(
              "rounded-full px-3 text-[12.5px] font-medium transition-colors",
              "focus-visible:ring-2 focus-visible:ring-[var(--sa-accent)] focus-visible:outline-none",
              touch ? "h-10" : "h-[30px]",
              on
                ? "bg-[var(--sa-window)] text-[var(--sa-text-primary)] shadow-sm"
                : "text-[var(--sa-text-secondary)] hover:text-[var(--sa-text-primary)]",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * A switch, for on or off.
 *
 * Checkboxes stay for picking rows in a list; a setting that takes
 * effect immediately gets this instead. It is a real checkbox input
 * underneath so it is reachable by keyboard and announced correctly.
 */
export function Switch({
  checked,
  onChange,
  label,
  hint,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
  hint?: string;
  disabled?: boolean;
}) {
  return (
    <label className={cn("flex items-start gap-2.5", disabled && "opacity-50")}>
      <span className="relative mt-0.5 inline-flex shrink-0">
        <input
          type="checkbox"
          role="switch"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
          className="peer sr-only"
        />
        <span
          aria-hidden="true"
          className={cn(
            "block h-[22px] w-[38px] rounded-full transition-colors",
            "peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--sa-accent)] peer-focus-visible:ring-offset-1",
            checked ? "bg-[var(--sa-accent)]" : "bg-[var(--sa-chip)]",
          )}
        />
        <span
          aria-hidden="true"
          className={cn(
            "absolute top-[3px] left-[3px] h-4 w-4 rounded-full bg-white shadow transition-transform",
            checked && "translate-x-4",
          )}
        />
      </span>

      {(label || hint) && (
        <span className="flex min-w-0 flex-col gap-0.5">
          {label && <span className="text-[12.5px] text-[var(--sa-text-primary)]">{label}</span>}
          {hint && <span className="text-[11px] text-[var(--sa-text-tertiary)]">{hint}</span>}
        </span>
      )}
    </label>
  );
}

/** A value shown as a capsule until you press it. */
export function FieldShell({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex h-[30px] items-center rounded-[var(--sa-r-field)] border border-[var(--sa-border)] bg-[var(--sa-window)] px-2",
        "focus-within:border-[var(--sa-accent)]",
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * Nothing here yet.
 *
 * One line and one action, never a paragraph: an empty state is read
 * in passing by somebody deciding whether to bother.
 */
export function EmptyState({
  icon,
  line,
  action,
  className,
}: {
  icon?: React.ReactNode;
  line: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center gap-3 px-4 py-10 text-center", className)}>
      {icon && <span className="text-[var(--sa-text-tertiary)]">{icon}</span>}
      <p className="max-w-[320px] text-[12.5px] text-[var(--sa-text-tertiary)]">{line}</p>
      {action}
    </div>
  );
}
