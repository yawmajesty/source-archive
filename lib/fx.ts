// ─────────────────────────────────────────────────────────────
// Money in another currency.
//
// The base currency is USD. Everything in the ledger is stored twice:
// `amount` in the currency it was actually paid in, and `amount_gbp`
// — a column name left over from when the books were in sterling —
// holding the same money in USD. `fx_rate` is what bridges them:
//
//     amount_gbp = amount × fx_rate
//
// So fx_rate is "what one unit of this currency is worth in USD".
// 1 GBP ≈ 1.28 USD. 1 CNY ≈ 0.149 USD.
//
// The ECB publishes the other way round — how much of a currency one
// unit of the base buys — so every rate that comes in gets inverted,
// here, once.
//
// THE RULE THAT MATTERS: a rate is fixed at the moment the money
// moved and never recalculated. A factory invoice paid in March was
// worth what it was worth in March. Re-converting the ledger at
// today's rate would make last year's profit change every morning,
// which is not a feature. Live rates are for filling in the box when
// a NEW entry is filed; the number then lives on the row.
//
// Pure data and pure helpers. No "use server": a const exported from
// one of those is dropped from the client bundle and arrives as
// undefined (see lib/stages.ts).
// ─────────────────────────────────────────────────────────────

export const BASE_CURRENCY = "USD";

export interface Currency {
  code: string;
  label: string;
  /** Where it turns up, for the hint under the picker. */
  hint: string;
}

/**
 * The currencies this agency actually pays in.
 *
 * Deliberately short. A picker of a hundred codes is slower to use
 * than a picker of eight, and anything missing can be added in a line.
 */
export const CURRENCIES: Currency[] = [
  { code: "USD", label: "US dollar", hint: "The books are kept in dollars" },
  { code: "CNY", label: "Chinese yuan", hint: "Most factory and trim invoices" },
  { code: "GBP", label: "Pound sterling", hint: "UK suppliers, studio costs" },
  { code: "EUR", label: "Euro", hint: "European mills and agents" },
  { code: "HKD", label: "Hong Kong dollar", hint: "Trading companies, sourcing offices" },
  { code: "JPY", label: "Japanese yen", hint: "Japanese fabric and hardware" },
  { code: "INR", label: "Indian rupee", hint: "Indian mills and embroidery" },
  { code: "TRY", label: "Turkish lira", hint: "Turkish knitwear and denim" },
];

export const CURRENCY_CODES = CURRENCIES.map((c) => c.code);

export function currencyMeta(code: string | null | undefined): Currency | null {
  const key = String(code ?? "").toUpperCase();
  return CURRENCIES.find((c) => c.code === key) ?? null;
}

/** "¥12,400" — the amount as it was actually paid, in its own money. */
export function formatCurrency(amount: number, code: string | null | undefined): string {
  const key = String(code ?? BASE_CURRENCY).toUpperCase();
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: key,
      // Yen has no minor unit; everything else gets cents.
      maximumFractionDigits: key === "JPY" ? 0 : 2,
    }).format(amount);
  } catch {
    // An unknown code should still render the money, not throw.
    return `${amount.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${key}`;
  }
}

/**
 * Whether this entry was paid in something other than the books' currency.
 *
 * A blank or unknown code means dollars — older rows predate the currency
 * column and nothing should start claiming they were foreign.
 */
export function isForeign(code: string | null | undefined): boolean {
  const key = String(code ?? "").toUpperCase();
  return key !== "" && key !== BASE_CURRENCY;
}

/** What a published table of "1 base buys X" says one unit of X is worth. */
export function invertRate(perBase: number): number {
  if (!Number.isFinite(perBase) || perBase <= 0) return 0;
  return 1 / perBase;
}

export interface FxQuote {
  /** What one unit of `currency` is worth in USD. */
  rate: number;
  currency: string;
  /** The date the rate was published for, which may precede the date asked. */
  asOf: string;
  /** Where it came from, for the line under the box. */
  source: "ecb" | "cache" | "fallback";
  /**
   * True when no live or cached rate could be found and the figure is
   * a last-resort constant. The form says so rather than presenting a
   * guess as a quotation.
   */
  stale?: boolean;
}

/**
 * A last resort, and labelled as one.
 *
 * Only reached when the rate service and the cache have both failed.
 * Roughly December 2026, so it is wrong the moment it is used — which
 * is why anything relying on it is marked stale on screen.
 */
export const FALLBACK_RATES: Record<string, number> = {
  USD: 1,
  CNY: 0.1493,
  GBP: 1.2825,
  EUR: 1.0733,
  HKD: 0.1277,
  JPY: 0.00617,
  INR: 0.0112,
  TRY: 0.0206,
};

/**
 * Convert, and round the way money is rounded.
 *
 * Two decimal places, because a ledger carrying fractions of a cent
 * will not reconcile against a bank statement that does not.
 */
export function toBase(amount: number, rate: number): number {
  if (!Number.isFinite(amount) || !Number.isFinite(rate)) return 0;
  return Math.round(amount * rate * 100) / 100;
}

/**
 * How a rate should read to a person.
 *
 * "1 CNY = $0.1493" rather than a bare number, because a bare number
 * gives no clue which way round it goes — and getting it the wrong way
 * round is a factor-of-fifty error, not a rounding one.
 */
export function describeRate(currency: string, rate: number): string {
  if (!Number.isFinite(rate) || rate <= 0) return "—";
  // Small rates need more places or they round to nothing: yen at two
  // decimals is $0.01, which is out by nearly forty per cent.
  const places = rate < 0.01 ? 6 : 4;
  return `1 ${currency} = $${Number(rate.toFixed(places))}`;
}

/** The rates the Cost Tracker used to hardcode, so bad rows can be spotted. */
export const LEGACY_HARDCODED_RATES: Record<string, number> = {
  GBP: 1.27,
  CNY: 0.14,
  EUR: 1.09,
};

/**
 * Whether a stored rate looks like the old code filled it in rather
 * than a person typing it.
 *
 * Two tells. One: it matches a hardcoded default exactly. Two: it is
 * 1 on a currency that is not the base, which the old edit form did
 * whenever the rate box was left empty — turning ¥10,000 into
 * $10,000.
 *
 * Anything else is left alone. A rate somebody typed off a bank
 * statement beats a reference rate, and overwriting it would be
 * replacing what happened with what roughly happened.
 */
export function looksAutoFilled(currency: string, rate: number | null | undefined): boolean {
  const code = String(currency ?? "").toUpperCase();
  if (!code || code === BASE_CURRENCY) return false;
  const r = Number(rate);
  if (!Number.isFinite(r) || r <= 0) return true;
  if (Math.abs(r - 1) < 1e-9) return true;
  const legacy = LEGACY_HARDCODED_RATES[code];
  return legacy != null && Math.abs(r - legacy) < 1e-9;
}
