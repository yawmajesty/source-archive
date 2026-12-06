"use client";

import type { ReactNode } from "react";
import { imageUrl as sizedImage } from "@/lib/image-url";
import { stagesForProduct } from "@/lib/stages";
import type { PortalProduct } from "../page";

// ─────────────────────────────────────────────────────────────
// The portal's shared parts, as the handoff lists them: card,
// stat tile, product card, stage bar, list row, chip, button.
//
// They were drawn eleven times over inside PortalClient, each a
// little different, which is why the Files list, the Contracts
// list and the Approvals list looked like three applications. A
// screen should be able to say what it holds and nothing about
// how a panel is shaped.
// ─────────────────────────────────────────────────────────────

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

// ── Page header ──────────────────────────────────────────────

export function PageHead({
  title,
  badges,
  sub,
  actions,
}: {
  title: string;
  /** Chips that qualify the title — a season, a status. Inline with it. */
  badges?: ReactNode;
  sub?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-[24px] font-semibold tighter" style={{ color: "var(--label)" }}>
            {title}
          </h1>
          {badges}
        </div>
        {sub ? (
          <p className="mt-1 text-[13px]" style={{ color: "var(--label-2)" }}>
            {sub}
          </p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </header>
  );
}

// ── Card ─────────────────────────────────────────────────────

/**
 * A glass panel with a caps title bar and a hairline under it.
 *
 * `flush` is for a card whose body is a list of rows that draw
 * their own padding — the rows then reach the card's edges, which
 * is what makes a list read as a list rather than as a stack of
 * paragraphs.
 */
export function Card({
  title,
  action,
  children,
  flush,
  className,
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  flush?: boolean;
  className?: string;
}) {
  return (
    <section className={cx("mac-card overflow-hidden", className)}>
      {title ? (
        <div
          className="flex items-center justify-between gap-3 px-4 py-3"
          style={{ borderBottom: "1px solid var(--sep)" }}
        >
          <h2
            className="min-w-0 truncate text-[12px] font-semibold uppercase tracking-[.08em]"
            style={{ color: "var(--label-2)" }}
          >
            {title}
          </h2>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
      ) : null}
      <div className={flush ? "" : "p-4"}>{children}</div>
    </section>
  );
}

// ── Stat tile ────────────────────────────────────────────────

export function StatTile({
  label,
  value,
  note,
  tone,
}: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  tone?: "good" | "warn";
}) {
  const colour =
    tone === "good" ? "var(--green)" : tone === "warn" ? "var(--amber)" : "var(--label)";
  return (
    <div className="mac-card p-4">
      <p
        className="text-[11px] font-semibold uppercase tracking-[.08em]"
        style={{ color: "var(--label-3)" }}
      >
        {label}
      </p>
      <p className="tnum mt-1.5 text-[24px] leading-none font-semibold tighter" style={{ color: colour }}>
        {value}
      </p>
      {note ? (
        <p className="mt-1.5 text-[12px]" style={{ color: "var(--label-2)" }}>
          {note}
        </p>
      ) : null}
    </div>
  );
}

// ── Chip ─────────────────────────────────────────────────────

const CHIP_TONE = {
  neutral: { background: "var(--fill)", color: "var(--label-2)" },
  blue: { background: "var(--accent)", color: "#fff" },
  good: { background: "var(--green)", color: "#fff" },
  warn: { background: "var(--amber)", color: "#fff" },
} as const;

export function Chip({
  tone = "neutral",
  children,
}: {
  tone?: keyof typeof CHIP_TONE;
  children: ReactNode;
}) {
  return (
    <span
      className="inline-flex shrink-0 items-center rounded-full px-2 py-[3px] text-[11px] leading-none font-medium whitespace-nowrap"
      style={CHIP_TONE[tone]}
    >
      {children}
    </span>
  );
}

// ── Button ───────────────────────────────────────────────────

export function Button({
  kind = "glass",
  onClick,
  disabled,
  type = "button",
  children,
  className,
}: {
  kind?: "primary" | "glass" | "quiet";
  onClick?: () => void;
  disabled?: boolean;
  type?: "button" | "submit";
  children: ReactNode;
  className?: string;
}) {
  if (kind === "quiet") {
    return (
      <button
        type={type}
        onClick={onClick}
        disabled={disabled}
        className={cx(
          "text-[13px] font-medium transition-opacity hover:opacity-70 disabled:opacity-40",
          className,
        )}
        style={{ color: "var(--accent)" }}
      >
        {children}
      </button>
    );
  }
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={cx(
        "mac-button shrink-0 disabled:opacity-40",
        kind === "primary" && "mac-button-primary",
        className,
      )}
    >
      {children}
    </button>
  );
}

// ── List row ─────────────────────────────────────────────────

/**
 * Title, one grey line under it, and chips or actions on the
 * right. Rows wrap rather than scroll sideways: a client reading
 * this on a laptop should never have to drag a list horizontally
 * to find the button that approves their sample.
 */
export function ListRow({
  title,
  sub,
  right,
  leading,
  onClick,
}: {
  title: ReactNode;
  sub?: ReactNode;
  right?: ReactNode;
  leading?: ReactNode;
  onClick?: () => void;
}) {
  const inner = (
    <>
      {leading ? <div className="shrink-0">{leading}</div> : null}
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium tight" style={{ color: "var(--label)" }}>
          {title}
        </p>
        {sub ? (
          <p className="mt-0.5 text-[12px]" style={{ color: "var(--label-2)" }}>
            {sub}
          </p>
        ) : null}
      </div>
      {right ? <div className="flex shrink-0 items-center gap-2">{right}</div> : null}
    </>
  );

  const shared =
    "flex w-full flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 text-left [&+&]:border-t";

  if (onClick) {
    return (
      <button
        onClick={onClick}
        className={cx(shared, "transition-colors hover:bg-[var(--portal-hover)]")}
        style={{ borderColor: "var(--sep)" }}
      >
        {inner}
      </button>
    );
  }
  return (
    <div className={shared} style={{ borderColor: "var(--sep)" }}>
      {inner}
    </div>
  );
}

/** Wraps ListRows so each one after the first draws a divider. */
export function RowList({ children }: { children: ReactNode }) {
  return <div className="flex flex-col divide-y" style={{ borderColor: "var(--sep)" }}>{children}</div>;
}

export function EmptyLine({ children }: { children: ReactNode }) {
  return (
    <p className="px-4 py-5 text-center text-[12.5px]" style={{ color: "var(--label-3)" }}>
      {children}
    </p>
  );
}

// ── Stages, as the client sees them ──────────────────────────

/**
 * The seven steps the handoff draws, which are exactly
 * PRODUCT_STAGES with both optional phases off. Only the wording
 * is the portal's own: "Concept / design" and "Revision sample"
 * are how we talk internally, and they do not fit under a
 * segment of a seven-part bar.
 */
const CLIENT_STAGE_LABEL: Record<string, string> = {
  brief: "Concept",
  design: "Design",
  techpack: "Tech pack",
  pattern: "Pattern",
  sampling: "Sampling",
  review: "Review",
  revision: "Revision",
  production: "Production",
  shipped: "Complete",
};

/**
 * Older rows hold stages that were retired from PRODUCT_STAGES.
 * Without this they land at index -1 and draw an empty bar, so a
 * style in production reads as though nothing has happened.
 */
const LEGACY_STAGE: Record<string, string> = {
  sourcing: "pattern",
  approved: "review",
  qc: "production",
};

export function normaliseStage(stage: string): string {
  return LEGACY_STAGE[stage] ?? stage;
}

export function clientStageLabel(stage: string): string {
  return CLIENT_STAGE_LABEL[normaliseStage(stage)] ?? stage;
}

export interface StageStep {
  id: string;
  label: string;
  done: boolean;
  current: boolean;
}

export function stageSteps(product: {
  stage: string;
  needs_design?: boolean | null;
  needs_techpack?: boolean | null;
}): StageStep[] {
  const stages = stagesForProduct(product);
  const now = normaliseStage(product.stage);
  const at = stages.findIndex((s) => s.id === now);
  return stages.map((s, i) => ({
    id: s.id,
    label: CLIENT_STAGE_LABEL[s.id] ?? s.label,
    done: at >= 0 && i < at,
    current: i === at,
  }));
}

/**
 * Done is solid accent, the current step is an accent outline,
 * later steps are the neutral fill.
 *
 * The agency side tints a stage along a pale-to-deep ramp
 * (lib/stage-tints). That reads well on a dot beside a word, and
 * badly across seven touching segments, where neighbouring tints
 * differ by a few percent and the bar looks like one smear. Both
 * say the same thing — a stage is a position, never a status —
 * and neither spends red or green on an ordinary step.
 */
export function StageBar({
  product,
  labelled,
  dates,
}: {
  product: Parameters<typeof stageSteps>[0];
  labelled?: boolean;
  dates?: Record<string, string | undefined>;
}) {
  const steps = stageSteps(product);
  const at = steps.findIndex((s) => s.current);
  return (
    <>
      <div
        className="grid gap-1.5"
        style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}
      >
        {steps.map((s) => (
          <div key={s.id} className="min-w-0">
            <span
              aria-hidden="true"
              className="block h-[3px] w-full rounded-full"
              style={{
                background: s.done || s.current ? "var(--accent)" : "var(--fill)",
                opacity: s.current ? 0.45 : 1,
                boxShadow: s.current ? "0 0 0 1px var(--accent)" : undefined,
              }}
            />
            {/* Seven words do not fit across a phone. They truncate to
                "Revi…" twice over, which is worse than no label at all,
                so below sm the bar carries the line underneath instead. */}
            {labelled ? (
              <div className="hidden sm:block">
                <p
                  className="mt-2 truncate text-center text-[11.5px] font-medium"
                  style={{ color: s.current ? "var(--accent)" : "var(--label-2)" }}
                >
                  {s.label}
                </p>
                <p
                  className="mt-0.5 truncate text-center text-[11px]"
                  style={{ color: "var(--label-3)" }}
                >
                  {dates?.[s.id] ?? (s.done ? "Done" : "")}
                </p>
              </div>
            ) : null}
          </div>
        ))}
      </div>
      {labelled && at >= 0 ? (
        <p className="mt-2 text-[12px] sm:hidden" style={{ color: "var(--label-2)" }}>
          <span style={{ color: "var(--accent)" }}>{steps[at].label}</span>
          <span style={{ color: "var(--label-3)" }}>
            {" "}· step {at + 1} of {steps.length}
            {dates?.[steps[at].id] ? ` · ${dates[steps[at].id]}` : ""}
          </span>
        </p>
      ) : null}
    </>
  );
}

/** The one-line version: a word and where it sits. */
export function StageLine({ product }: { product: Parameters<typeof stageSteps>[0] }) {
  const steps = stageSteps(product);
  const at = steps.findIndex((s) => s.current);
  return (
    <p className="text-[11.5px]" style={{ color: "var(--label-2)" }}>
      {clientStageLabel(product.stage)}
      {at >= 0 ? (
        <span style={{ color: "var(--label-3)" }}> · step {at + 1} of {steps.length}</span>
      ) : null}
    </p>
  );
}

// ── Product card ─────────────────────────────────────────────

export function money(n: number): string {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });
}

/**
 * A style as a poster: 3:4, the stage top left, and a frosted
 * panel across the bottom carrying the name, the bar and the
 * price.
 *
 * The drawing is contained rather than cropped. The handoff has
 * the photo fill the card, and for the shot of a finished
 * garment that is right — but most styles here are technical
 * flats, which are wide and mostly white, and a 3:4 crop of one
 * shows a sleeve. Being unable to see the whole garment is the
 * complaint this card exists to answer, so it wins over the
 * fuller bleed.
 */
export function ProductCard({
  product,
  onClick,
}: {
  product: PortalProduct;
  onClick: () => void;
}) {
  const price = product.client_unit_price_usd;
  return (
    <button
      onClick={onClick}
      className="mac-card mac-card-hover group relative block aspect-[3/4] w-full min-w-0 overflow-hidden text-left"
    >
      {/* The drawing stops above the label panel rather than running
          under it. Contained art and a panel laid over it fought each
          other: the panel covered the hem of every garment. */}
      <span
        className="absolute inset-0 flex items-center justify-center pb-[104px]"
        style={{ background: "var(--fill)" }}
      >
        {product.images?.[0] ? (
          <img
            src={sizedImage(product.images[0], 560)}
            alt=""
            loading="lazy"
            decoding="async"
            className="max-h-full max-w-full object-contain transition-transform duration-500 group-hover:scale-[1.02]"
          />
        ) : (
          <span className="text-[11.5px]" style={{ color: "var(--label-3)" }}>
            No photo yet
          </span>
        )}
      </span>

      <span className="absolute top-2.5 left-2.5">
        <span
          className="inline-flex items-center rounded-full px-2 py-[3px] text-[11px] leading-none font-medium"
          style={{
            background: "var(--sa-glass)",
            color: "var(--label)",
            backdropFilter: "blur(18px) saturate(1.6)",
            WebkitBackdropFilter: "blur(18px) saturate(1.6)",
            boxShadow: "var(--card-shadow)",
          }}
        >
          {clientStageLabel(product.stage)}
        </span>
      </span>

      <span
        className="absolute inset-x-2 bottom-2 block rounded-[14px] px-3 py-2.5"
        style={{
          background: "var(--sa-glass)",
          backdropFilter: "blur(18px) saturate(1.6)",
          WebkitBackdropFilter: "blur(18px) saturate(1.6)",
          boxShadow: "var(--card-shadow)",
        }}
      >
        <span
          className="block truncate text-[13px] font-medium tight"
          style={{ color: "var(--label)" }}
        >
          {product.name}
        </span>
        <span className="mt-2 block">
          <StageBar product={product} />
        </span>
        <span className="tnum mt-2 block text-[12.5px]" style={{ color: "var(--label-2)" }}>
          {price != null ? `${money(price)} per unit` : "Price to come"}
        </span>
      </span>
    </button>
  );
}

// ── Form fields ──────────────────────────────────────────────

/**
 * One labelled question, with its hint under the control.
 *
 * The portal's two forms — brief a product, add a reference —
 * were written months apart and shared nothing: one put labels
 * above in 11px grey, the other inside the border in 11.5px, and
 * both drew their own input chrome. They are the only places a
 * client types anything substantial, so they are the last place
 * that should look improvised.
 */
export function Field({
  label,
  hint,
  required,
  children,
  className,
}: {
  label: string;
  hint?: ReactNode;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cx("block min-w-0", className)}>
      <span className="mb-1.5 block text-[12.5px] font-medium" style={{ color: "var(--label)" }}>
        {label}
        {required ? <span style={{ color: "var(--accent)" }}> *</span> : null}
      </span>
      {children}
      {hint ? (
        <span className="mt-1.5 block text-[11.5px]" style={{ color: "var(--label-3)" }}>
          {hint}
        </span>
      ) : null}
    </label>
  );
}

/** The sunken well every control in a Field sits in. */
const WELL =
  "block w-full rounded-[12px] bg-transparent px-3 py-2.5 text-[13px] outline-none placeholder:opacity-60";
const wellStyle = {
  background: "var(--fill)",
  color: "var(--label)",
  boxShadow: "inset 0 0 0 1px var(--sep)",
} as const;

export function TextInput({
  value,
  onChange,
  placeholder,
  type = "text",
  autoFocus,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: "text" | "number" | "date" | "email";
  autoFocus?: boolean;
  className?: string;
}) {
  return (
    <input
      type={type}
      value={value}
      autoFocus={autoFocus}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={cx(WELL, type === "number" && "tnum", className)}
      style={wellStyle}
    />
  );
}

export function TextArea({
  value,
  onChange,
  placeholder,
  rows = 4,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  rows?: number;
}) {
  return (
    <textarea
      value={value}
      rows={rows}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={cx(WELL, "resize-y leading-relaxed")}
      style={wellStyle}
    />
  );
}

export function SelectInput({
  value,
  onChange,
  children,
}: {
  value: string;
  onChange: (v: string) => void;
  children: ReactNode;
}) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={WELL} style={wellStyle}>
      {children}
    </select>
  );
}

/**
 * A capsule that is either on or off. Used where the answer is a
 * short closed list — a category, what a reference is for — and a
 * dropdown would hide the options behind a click.
 */
export function ChipToggle({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className="rounded-full px-3 py-1.5 text-[12.5px] font-medium transition-colors"
      style={
        selected
          ? { background: "var(--accent)", color: "#fff" }
          : { background: "var(--fill)", color: "var(--label-2)" }
      }
    >
      {children}
    </button>
  );
}

/**
 * The drop zone both forms use. It is a button, not a div with a
 * drop handler bolted on: a client on a phone has nothing to drag,
 * and the dashed rectangle has to be tappable there too.
 */
export function DropZone({
  onFiles,
  busy,
  label,
  accept = "image/*",
  className,
}: {
  onFiles: (files: File[]) => void;
  busy?: boolean;
  label: string;
  accept?: string;
  className?: string;
}) {
  return (
    <label
      className={cx(
        "flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[12px] px-4 py-7 text-center transition-colors",
        busy && "pointer-events-none opacity-60",
        className,
      )}
      style={{ boxShadow: "inset 0 0 0 1px var(--sep)", background: "var(--fill)" }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const files = Array.from(e.dataTransfer.files ?? []);
        if (files.length) onFiles(files);
      }}
    >
      <input
        type="file"
        multiple
        accept={accept}
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          if (files.length) onFiles(files);
          e.target.value = "";
        }}
      />
      <span className="text-[12.5px]" style={{ color: "var(--label-2)" }}>
        {busy ? "Uploading…" : label}
      </span>
    </label>
  );
}
