import "server-only";

// ─────────────────────────────────────────────────────────────
// Where the rates come from.
//
// The European Central Bank's daily reference rates, via Frankfurter
// — free, no key, and it serves history going back years, which is
// what matters: an entry dated in March has to convert at March's
// rate, not this morning's.
//
// Three places are tried in order, and whichever answers says so on
// screen so a figure is never passed off as more certain than it is:
//
//   1. The cache in fx_rates. Reproducible and instant.
//   2. The ECB. Cached on the way through.
//   3. A constant in lib/fx.ts, marked stale.
//
// The ECB publishes once a working day, around 16:00 CET, and not at
// all at weekends or on target holidays. So a Saturday resolves back
// to the Friday — the service does that itself and tells us which day
// it actually used, which is the date recorded against the entry.
//
// Nothing here writes to a cost row. Converting money is the caller's
// job; this only answers "what was a yuan worth on the 14th".
// ─────────────────────────────────────────────────────────────

import { getAgencyServiceSupabase } from "@/lib/supabase-agency";
import {
  BASE_CURRENCY,
  CURRENCY_CODES,
  FALLBACK_RATES,
  invertRate,
  type FxQuote,
} from "@/lib/fx";

const ENDPOINT = "https://api.frankfurter.dev/v1";

/** Rates per base, as published: 1 USD buys this much of each. */
type RateTable = Record<string, number>;

interface Published {
  asOf: string;
  rates: RateTable;
}

/** Today where the agency is, not in UTC. Dates here are calendar days. */
function todayISO(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function cleanDate(input: string | null | undefined): string {
  const raw = String(input ?? "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return todayISO();
  // The ECB has nothing to say about tomorrow. An entry dated ahead
  // converts at the latest published rate rather than failing.
  return raw > todayISO() ? todayISO() : raw;
}

// ── The cache ────────────────────────────────────────────────

async function readCache(requested: string): Promise<Published | null> {
  try {
    const db = getAgencyServiceSupabase();

    const { data: day } = await db
      .from("fx_rate_days")
      .select("as_of")
      .eq("requested", requested)
      .eq("base", BASE_CURRENCY)
      .maybeSingle();

    const asOf = (day as { as_of?: string } | null)?.as_of;
    if (!asOf) return null;

    const { data: row } = await db
      .from("fx_rates")
      .select("as_of, rates")
      .eq("as_of", asOf)
      .eq("base", BASE_CURRENCY)
      .maybeSingle();

    const r = row as { as_of: string; rates: RateTable } | null;
    if (!r?.rates) return null;
    return { asOf: r.as_of, rates: r.rates };
  } catch {
    // A missing table means migration 063 has not run. Fall through
    // to the live service rather than taking the page down.
    return null;
  }
}

async function writeCache(requested: string, published: Published): Promise<void> {
  try {
    const db = getAgencyServiceSupabase();
    await db.from("fx_rates").upsert(
      {
        as_of: published.asOf,
        base: BASE_CURRENCY,
        rates: published.rates,
        source: "ecb",
        fetched_at: new Date().toISOString(),
      },
      { onConflict: "as_of,base" },
    );
    await db.from("fx_rate_days").upsert(
      { requested, base: BASE_CURRENCY, as_of: published.asOf },
      { onConflict: "requested,base" },
    );
  } catch {
    // Caching is an optimisation. Failing to cache must never fail
    // the answer we already have.
  }
}

// ── The service ──────────────────────────────────────────────

async function fetchPublished(date: string): Promise<Published | null> {
  const today = todayISO();
  const path = date === today ? "latest" : date;
  const url = `${ENDPOINT}/${path}?base=${BASE_CURRENCY}&symbols=${CURRENCY_CODES.filter(
    (c) => c !== BASE_CURRENCY,
  ).join(",")}`;

  try {
    const res = await fetch(url, {
      // Rates for a past date never change, so they can be held for a
      // long time. Today's move once a day.
      next: { revalidate: date === today ? 3600 : 60 * 60 * 24 * 30 },
      signal: AbortSignal.timeout(6000),
      headers: { accept: "application/json" },
    });
    if (!res.ok) return null;

    const body = (await res.json()) as { date?: string; rates?: RateTable };
    if (!body?.rates || typeof body.rates !== "object") return null;

    const rates: RateTable = { [BASE_CURRENCY]: 1 };
    for (const [code, value] of Object.entries(body.rates)) {
      const n = Number(value);
      if (Number.isFinite(n) && n > 0) rates[code] = n;
    }
    return { asOf: String(body.date ?? date).slice(0, 10), rates };
  } catch {
    // Down, slow, or blocked. The caller falls back.
    return null;
  }
}

// ── What callers use ─────────────────────────────────────────

/**
 * Every rate for a given day, as "one unit of X is worth N dollars".
 *
 * Inverted here, once, so no caller has to remember which way the ECB
 * publishes — getting that backwards is a fifty-fold error on yuan,
 * not a rounding one.
 */
export async function getRatesOn(
  date?: string | null,
): Promise<{ rates: Record<string, number>; asOf: string; source: FxQuote["source"] }> {
  const requested = cleanDate(date);

  const cached = await readCache(requested);
  if (cached) {
    return { rates: invertAll(cached.rates), asOf: cached.asOf, source: "cache" };
  }

  const live = await fetchPublished(requested);
  if (live) {
    await writeCache(requested, live);
    return { rates: invertAll(live.rates), asOf: live.asOf, source: "ecb" };
  }

  return { rates: { ...FALLBACK_RATES }, asOf: requested, source: "fallback" };
}

function invertAll(perBase: RateTable): Record<string, number> {
  const out: Record<string, number> = { [BASE_CURRENCY]: 1 };
  for (const [code, value] of Object.entries(perBase)) {
    if (code === BASE_CURRENCY) continue;
    const r = invertRate(Number(value));
    if (r > 0) out[code] = r;
  }
  return out;
}

/** One currency on one day, with where the figure came from. */
export async function quoteOn(currency: string, date?: string | null): Promise<FxQuote> {
  const code = String(currency ?? "").toUpperCase() || BASE_CURRENCY;
  if (code === BASE_CURRENCY) {
    return { rate: 1, currency: code, asOf: cleanDate(date), source: "cache" };
  }

  const { rates, asOf, source } = await getRatesOn(date);
  const rate = rates[code];

  if (!Number.isFinite(rate) || rate <= 0) {
    const guess = FALLBACK_RATES[code];
    return {
      rate: guess ?? 0,
      currency: code,
      asOf,
      source: "fallback",
      stale: true,
    };
  }

  return { rate, currency: code, asOf, source, stale: source === "fallback" };
}
