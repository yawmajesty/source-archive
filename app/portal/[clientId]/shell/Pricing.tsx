"use client";

import type { CompositionTier, PriceTier } from "@/lib/mock-data";
import { Card } from "./Primitives";

// ─────────────────────────────────────────────────────────────
// What the client pays.
//
// Every figure here is the client's own: their unit price, their
// order total, their sample fees, their quantity breaks. None of
// it is derived from what we pay the factory, and the payload
// this reads does not carry that number at all.
//
// Two independent ways of pricing sit side by side and are not
// combined. An earlier version let a chosen blend shift the
// quantity ladder, which was clever and wrong: it assumed the
// volume discount was the same whatever the cloth, and quietly
// invented numbers nobody had quoted.
// ─────────────────────────────────────────────────────────────

/**
 * What the unit price covers.
 *
 * The handoff prints this under the price, and it is the answer
 * to the question every quote produces. It is the same sentence
 * for every client, so it lives here rather than in a column
 * nobody would fill in; move it to agency settings on the day
 * two agencies need two versions of it.
 */
const INCLUDED =
  "Included: fabric and trims, cut, make and trim, garment wash, packing, " +
  "quality control and production management. Shipping is quoted separately.";

function money(n: number): string {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });
}

function whole(n: number): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: 0 });
}

function wholeMoney(n: number): string {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

function Figure({
  label,
  value,
  note,
  highlight,
}: {
  label: string;
  value: string;
  note?: string;
  highlight?: boolean;
}) {
  return (
    <div
      className="min-w-0 rounded-[12px] px-3.5 py-3"
      style={{
        background: "var(--fill)",
        boxShadow: highlight ? "inset 0 0 0 1.5px var(--accent)" : undefined,
      }}
    >
      <p
        className="truncate text-[10.5px] font-semibold uppercase tracking-[.08em]"
        style={{ color: "var(--label-3)" }}
      >
        {label}
      </p>
      <p className="tnum mt-1 text-[19px] font-semibold tighter" style={{ color: "var(--label)" }}>
        {value}
      </p>
      {note ? (
        <p className="mt-0.5 truncate text-[11.5px]" style={{ color: "var(--label-2)" }}>
          {note}
        </p>
      ) : null}
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p
      className="mt-4 mb-2 text-[10.5px] font-semibold uppercase tracking-[.08em]"
      style={{ color: "var(--label-3)" }}
    >
      {children}
    </p>
  );
}

export function YourPrice({
  unitPrice,
  orderQty,
  moq,
  sampleFee,
  sampleRounds,
  volumeTiers,
  compositionTiers,
}: {
  unitPrice: number | null;
  orderQty: number | null;
  moq: number | null;
  sampleFee: number | null;
  sampleRounds: number;
  volumeTiers: PriceTier[];
  compositionTiers: CompositionTier[];
}) {
  const qty = orderQty ?? moq ?? null;
  const orderTotal = unitPrice != null && qty != null ? unitPrice * qty : null;

  if (
    unitPrice == null &&
    sampleFee == null &&
    volumeTiers.length === 0 &&
    compositionTiers.length === 0
  ) {
    return (
      <Card title="Your price">
        <p className="text-[13px]" style={{ color: "var(--label-2)" }}>
          We haven&apos;t quoted this style yet. The price appears here as soon as we have it.
        </p>
      </Card>
    );
  }

  return (
    <Card title="Your price">
      <div className="grid gap-2.5 sm:grid-cols-3">
        <Figure
          label="Price per unit"
          value={unitPrice != null ? money(unitPrice) : "To come"}
          note={qty != null ? `at ${whole(qty)} units` : undefined}
        />
        <Figure
          label="Order total"
          value={orderTotal != null ? wholeMoney(orderTotal) : "—"}
          note={qty != null ? `${whole(qty)} units` : undefined}
        />
        <Figure
          label="Sample fees"
          value={sampleFee != null ? money(sampleFee) : "—"}
          note={`${sampleRounds} ${sampleRounds === 1 ? "round" : "rounds"}`}
        />
      </div>

      {volumeTiers.length > 0 && (
        <>
          <SectionLabel>Price by quantity</SectionLabel>
          <div className="grid gap-2.5 sm:grid-cols-3">
            {volumeTiers.map((tier, i) => (
              <Figure
                key={`${tier.moq}-${i}`}
                label={
                  qty != null && tier.moq === qty
                    ? `${whole(tier.moq)} units · planned`
                    : `${whole(tier.moq)} units`
                }
                value={money(tier.unit_price_usd)}
                highlight={qty != null && tier.moq === qty}
              />
            ))}
          </div>
        </>
      )}

      {compositionTiers.length > 0 && (
        <>
          <SectionLabel>Price by fabric</SectionLabel>
          <div className="overflow-hidden rounded-[12px]" style={{ background: "var(--fill)" }}>
            {compositionTiers.map((tier, i) => (
              <div
                key={`${tier.label}-${i}`}
                className="flex items-center gap-3 px-3.5 py-3"
                style={{ borderTop: i === 0 ? undefined : "1px solid var(--sep)" }}
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-medium" style={{ color: "var(--label)" }}>
                    {tier.label}
                  </span>
                  {(tier.note || tier.moq != null) && (
                    <span className="block text-[11.5px] leading-snug" style={{ color: "var(--label-3)" }}>
                      {[tier.note, tier.moq != null ? `minimum ${whole(tier.moq)} units` : null]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  )}
                </span>
                <span className="tnum shrink-0 text-[14px] font-semibold" style={{ color: "var(--label)" }}>
                  {money(tier.unit_price_usd)}
                </span>
              </div>
            ))}
          </div>
        </>
      )}

      <p className="mt-3 text-[12px] leading-relaxed" style={{ color: "var(--label-3)" }}>
        {INCLUDED}
      </p>
    </Card>
  );
}
