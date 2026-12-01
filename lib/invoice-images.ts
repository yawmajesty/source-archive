// ─────────────────────────────────────────────────────────────
// The picture beside a line on an invoice.
//
// A line stores its own image_url when the quote is raised, which is
// right: the invoice is a record of what was sent. But a line can end
// up without one — the style had no photograph yet, it was added after
// the quote went out, or the quote was raised from a tab running older
// code — and an invoice with an empty frame beside every garment is the
// thing a client notices.
//
// So the exporters fill the gaps at render time from the style as it
// stands now. Only where the line has nothing; a stored image always
// wins, because that is the one that was actually sent.
//
// Pure. Used on the server by the export bundle and in the browser by
// the Quotes tab, which already has the styles in hand.
// ─────────────────────────────────────────────────────────────

import type { InvoiceLineItem } from "./data";

/** "Boxy Tee — Tech pack (Simple)" is still a line about the Boxy Tee. */
export function baseProductName(lineName: string | null | undefined): string {
  return String(lineName ?? "")
    .replace(/\s+—\s+Tech pack \([^)]*\)\s*$/, "")
    .trim()
    .toLowerCase();
}

/**
 * name → image, for one client's styles.
 *
 * Two styles with the same name and different photographs are left out
 * entirely: no picture is better than another garment's picture on an
 * invoice somebody is about to pay.
 */
export function imageLookup(
  products: Array<{ name: string | null; images?: unknown }>,
): Map<string, string> {
  const seen = new Map<string, Set<string>>();
  for (const p of products) {
    if (!p.name) continue;
    const images = Array.isArray(p.images) ? (p.images as unknown[]) : [];
    const first = images.find((u): u is string => typeof u === "string" && u.length > 0);
    if (!first) continue;
    const key = p.name.trim().toLowerCase();
    if (!seen.has(key)) seen.set(key, new Set());
    seen.get(key)!.add(first);
  }
  const out = new Map<string, string>();
  for (const [key, urls] of seen) {
    if (urls.size === 1) out.set(key, [...urls][0]);
  }
  return out;
}

/** Fills only the blanks. A stored image is never replaced. */
export function withLineImages(
  lineItems: InvoiceLineItem[],
  lookup: Map<string, string>,
): InvoiceLineItem[] {
  if (lookup.size === 0) return lineItems;
  let changed = false;
  const next = lineItems.map((li) => {
    if (li.image_url) return li;
    const found = lookup.get(baseProductName(li.name));
    if (!found) return li;
    changed = true;
    return { ...li, image_url: found };
  });
  return changed ? next : lineItems;
}
