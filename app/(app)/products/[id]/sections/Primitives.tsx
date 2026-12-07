"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";

// ─────────────────────────────────────────────────────────────
// The product page's own parts, as the handoff draws them.
//
// The page was a stack of eleven collapsible panels and a rail of
// nine more, each one drawing its own header, its own field chrome
// and its own idea of how to edit a value — some in place, some
// behind an Edit button, most only in a drawer that covered the
// thing you were looking at. The handoff asks for six sections you
// can jump between and a page where pressing a value changes it.
// ─────────────────────────────────────────────────────────────

/** A titled slab in the main column. The id is its anchor target. */
export function Section({
  id,
  title,
  action,
  children,
  className,
}: {
  id?: string;
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      className={cn("sa-glass scroll-mt-24 overflow-hidden rounded-[var(--sa-r-card)]", className)}
    >
      <div className="flex min-h-[32px] flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-b border-[var(--sa-border)] px-4 py-2.5">
        <h2 className="text-[12px] font-semibold tracking-[0.08em] text-[var(--sa-text-secondary)] uppercase">
          {title}
        </h2>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

/** One row of a section's body, with its own caps label and a rule above. */
export function Band({
  label,
  action,
  children,
  first,
}: {
  label: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  first?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-2",
        first ? "pb-3" : "border-t border-[var(--sa-border)] py-3",
      )}
    >
      <div className="flex min-h-[20px] items-center justify-between gap-3">
        <p className="text-[11px] font-semibold tracking-[0.07em] text-[var(--sa-text-tertiary)] uppercase">
          {label}
        </p>
        {action}
      </div>
      {children}
    </div>
  );
}

/**
 * One of the big figures: target cost, factory cost, client price,
 * margin. `onChange` makes it an input rather than a readout — the
 * difference between a number you can set and one that is worked out
 * for you, which on this page is the whole distinction between what
 * you decide and what follows from it.
 */
export function Figure({
  label,
  value,
  note,
  noteTone,
  valueTone,
  onChange,
  prefix = "$",
}: {
  label: string;
  value: string;
  note?: string | null;
  noteTone?: "good" | "warn";
  valueTone?: "good" | "bad";
  onChange?: (v: string) => void;
  prefix?: string | null;
}) {
  return (
    <div className="flex min-w-0 flex-1 basis-[150px] flex-col gap-1.5 rounded-[var(--sa-r-panel)] border border-[var(--sa-border)] bg-[var(--sa-bg)] px-3.5 py-3">
      <p className="text-[11px] font-semibold tracking-[0.07em] text-[var(--sa-text-tertiary)] uppercase">
        {label}
      </p>
      {onChange ? (
        <div className="flex items-center gap-1">
          {prefix ? (
            <span aria-hidden className="text-[20px] font-semibold text-[var(--sa-text-tertiary)]">
              {prefix}
            </span>
          ) : null}
          <input
            type="text"
            inputMode="decimal"
            aria-label={label}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="sa-nums min-h-[36px] w-full min-w-0 rounded-[var(--sa-r-field)] border border-[var(--sa-border)] bg-[var(--sa-window)] px-2.5 text-[20px] font-semibold tracking-[-0.01em] text-[var(--sa-text-primary)] outline-none transition-colors focus:border-[var(--sa-accent)]"
          />
        </div>
      ) : (
        <p
          className={cn(
            "sa-nums flex min-h-[36px] items-center text-[20px] font-semibold tracking-[-0.01em]",
            valueTone === "good"
              ? "text-[var(--sa-success)]"
              : valueTone === "bad"
                ? "text-[var(--sa-danger)]"
                : "text-[var(--sa-text-primary)]",
          )}
        >
          {value}
        </p>
      )}
      {note ? (
        <p
          className={cn(
            "text-[12px]",
            noteTone === "good"
              ? "text-[var(--sa-success)]"
              : noteTone === "warn"
                ? "text-[var(--sa-warning)]"
                : "text-[var(--sa-text-tertiary)]",
          )}
        >
          {note}
        </p>
      ) : null}
    </div>
  );
}

/**
 * A value you change by pressing it.
 *
 * Closed, it is a capsule showing what the value is. Pressed, it
 * becomes a field or a short menu in the same spot. The page used to
 * put all of this behind one Edit drawer that covered the product
 * while you edited it, so changing the order quantity meant losing
 * sight of the price you were changing it against.
 *
 * It saves on Done or on blur, never on every keystroke: these write
 * to the database, and a server round trip per character is how you
 * get a field that fights you.
 */
export function EditableValue({
  label,
  value,
  placeholder,
  options,
  onSave,
  footer,
}: {
  label: string;
  value: string;
  placeholder?: string;
  /** Present: a menu instead of a text field. */
  options?: Array<{ id: string; label: string }>;
  onSave: (next: string) => unknown;
  /** An extra row under the menu — "Add a factory…". */
  footer?: { label: string; onClick: () => void };
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // A value changed somewhere else on the page — the cost sheet writing
  // back an order quantity, say — must not be overwritten by a stale draft.
  useEffect(() => {
    if (!open) setDraft(value);
  }, [value, open]);

  useEffect(() => {
    if (open && !options) inputRef.current?.focus();
  }, [open, options]);

  async function commit(next: string) {
    setOpen(false);
    if (next === value) return;
    setSaving(true);
    await onSave(next);
    setSaving(false);
  }

  return (
    <div className="flex min-w-0 flex-1 basis-[170px] flex-col gap-1.5">
      <p className="text-[12px] text-[var(--sa-text-tertiary)]">{label}</p>

      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="sa-glass-btn flex min-h-[34px] w-full items-center justify-between gap-2 rounded-full px-3.5 text-left text-[13px] font-semibold text-[var(--sa-text-primary)]"
        >
          <span className="min-w-0 truncate">
            {saving ? "Saving…" : value || <span className="font-normal text-[var(--sa-text-tertiary)]">{placeholder ?? "Not set"}</span>}
          </span>
          <ChevronsUpDown size={12} strokeWidth={1.6} className="shrink-0 text-[var(--sa-text-tertiary)]" />
        </button>
      ) : options ? (
        <div
          role="group"
          aria-label={label}
          className="flex flex-col rounded-[var(--sa-r-panel)] border border-[var(--sa-border-strong)] bg-[var(--sa-window)] p-1 shadow-lg"
        >
          {options.map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => commit(o.id)}
              className="min-h-[30px] rounded-[var(--sa-r-field)] px-2 text-left text-[13px] text-[var(--sa-text-primary)] hover:bg-[var(--sa-hover)]"
            >
              {o.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => (footer ? (setOpen(false), footer.onClick()) : setOpen(false))}
            className="mt-1 min-h-[30px] border-t border-[var(--sa-border)] px-2 pt-1 text-left text-[13px] font-semibold text-[var(--sa-accent)]"
          >
            {footer?.label ?? "Cancel"}
          </button>
        </div>
      ) : (
        <div className="flex gap-1.5">
          <input
            ref={inputRef}
            type="text"
            aria-label={label}
            value={draft}
            placeholder={placeholder}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => commit(draft.trim())}
            onKeyDown={(e) => {
              if (e.key === "Enter") commit(draft.trim());
              if (e.key === "Escape") {
                setDraft(value);
                setOpen(false);
              }
            }}
            className="sa-nums min-h-[32px] min-w-0 flex-1 rounded-full border border-[var(--sa-accent)] bg-[var(--sa-window)] px-3 text-[13px] text-[var(--sa-text-primary)] outline-none"
          />
          {/* onMouseDown, not onClick: the input's blur fires first and
              would close the row before a click ever lands. */}
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              commit(draft.trim());
            }}
            className="min-h-[32px] shrink-0 rounded-full border border-[var(--sa-accent)] bg-[var(--sa-accent)] px-3.5 text-[13px] font-semibold text-white"
          >
            Done
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * The jump list under the stage bar.
 *
 * The sections are long — the price build alone runs past a screen —
 * and the old page answered "where is the cost sheet" with a scroll
 * through eleven collapsed headers.
 */
export function SectionNav({ items }: { items: Array<{ id: string; label: string }> }) {
  const [active, setActive] = useState(items[0]?.id ?? "");

  // Highlights whichever section the reader is actually in. rootMargin
  // pins the trigger line near the top of the viewport, so a section
  // counts as current once its heading reaches the nav rather than when
  // its last pixel scrolls in.
  useEffect(() => {
    const seen = new Map<string, boolean>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) seen.set(e.target.id, e.isIntersecting);
        const first = items.find((i) => seen.get(i.id));
        if (first) setActive(first.id);
      },
      { rootMargin: "-80px 0px -70% 0px", threshold: 0 },
    );
    for (const i of items) {
      const el = document.getElementById(i.id);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, [items]);

  return (
    <nav
      aria-label="On this page"
      className="flex flex-wrap gap-x-5 border-b border-[var(--sa-border)]"
    >
      {items.map((i) => (
        <a
          key={i.id}
          href={`#${i.id}`}
          aria-current={active === i.id ? "true" : undefined}
          className={cn(
            "-mb-px inline-flex min-h-[36px] items-center border-b-2 text-[13px] font-medium whitespace-nowrap transition-colors",
            active === i.id
              ? "border-[var(--sa-accent)] text-[var(--sa-accent)]"
              : "border-transparent text-[var(--sa-text-secondary)] hover:text-[var(--sa-text-primary)]",
          )}
        >
          {i.label}
        </a>
      ))}
    </nav>
  );
}
