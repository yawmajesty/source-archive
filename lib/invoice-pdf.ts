// Shared invoice HTML builder + PDF download helper used by both the
// client portal and the backend quote builder.

import type { Client, SavedInvoice, AgencySettings } from "./data";
import {
  convertedSum, exportMoney, formatAmount, isConverted, rateNote, shareOf,
  BASE_CURRENCY, type ExportCurrency,
} from "./invoice-currency";
import { isTechpackInvoice, TECHPACK_INVOICE_TITLE } from "./techpack-pricing";
import { parseBilling, billingLines } from "./client-billing";
import { imageUrl as sizedImage } from "./image-url";
import {
  bankAccountHasDetail,
  bankAccountHeading,
  bankAccountRows,
  type BankAccount,
} from "./bank-accounts";

// Every figure on an invoice goes through one formatter. `exp` is the
// currency the export is being made in — leave it out and nothing changes:
// dollars, at par, exactly as the invoice is stored. The conversion is a
// property of the export, never of the invoice. See lib/invoice-currency.ts.

/**
 * The document a client receives, as HTML.
 *
 * It has a twin in buildInvoicePDF below, and the two must agree. One
 * layout, described twice because one is laid out by a browser and the
 * other by jsPDF, so anything that changes here changes there:
 *
 *   type in small caps, the number large, the collection under it
 *   what is due now, right-aligned, big
 *   a From / Bill to / Date band between two hairlines
 *   the lines, with a photo where there is one, no stripes
 *   a totals block in the right-hand third
 *   the bank accounts, then the terms
 *
 * Always white with dark text, in both app themes: this leaves the
 * building and gets printed.
 */
export function buildSavedInvoiceHTML(invoice: SavedInvoice, client: Client, agencySettings: AgencySettings, exp?: ExportCurrency): string {
  const d = invoiceDocument(invoice, client, agencySettings, exp);
  const esc = (s: string) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const escAttr = (s: string) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

  const row = (li: (typeof d.items)[number]) => {
    const photo = li.image_url
      ? `<img src="${escAttr(li.image_url)}" crossorigin="anonymous" alt="" style="width:40px;height:40px;object-fit:cover;border-radius:4px;display:block" />`
      : d.hasPhotos
        ? `<div style="width:40px;height:40px;border-radius:4px;border:1px solid #ececec"></div>`
        : "";
    const meta = [li.category, li.project_name].filter(Boolean).join(" · ");
    return `
    <tr>
      ${d.hasPhotos ? `<td style="padding:10px 12px 10px 0;width:52px;vertical-align:middle">${photo}</td>` : ""}
      <td style="padding:10px 12px 10px 0;vertical-align:middle">
        <div style="font-size:12.5px;color:#1d1d1f">${esc(li.name)}</div>
        ${meta ? `<div style="font-size:10.5px;color:#999;margin-top:1px">${esc(meta)}</div>` : ""}
      </td>
      ${d.showUnits ? `<td style="padding:10px 12px;font-size:12.5px;text-align:right;white-space:nowrap;vertical-align:middle;color:#1d1d1f">${li.qtyStr}</td>` : ""}
      ${d.showUnits ? `<td style="padding:10px 12px;font-size:12.5px;text-align:right;white-space:nowrap;vertical-align:middle;color:#1d1d1f">${li.unitStr}</td>` : ""}
      ${d.showDate ? `<td style="padding:10px 12px;font-size:12px;color:#666;white-space:nowrap;vertical-align:middle">${esc(li.dateStr)}</td>` : ""}
      <td style="padding:10px 0 10px 12px;font-size:12.5px;font-weight:600;white-space:nowrap;text-align:right;vertical-align:middle;color:#1d1d1f">${li.amountStr}</td>
    </tr>`;
  };

  const totalsRow = (label: string, value: string, strong = false) => `
  <div style="display:flex;justify-content:space-between;gap:16px;padding:5px 0">
    <span style="font-size:12.5px;color:${strong ? "#1d1d1f" : "#555"};font-weight:${strong ? "700" : "400"}">${esc(label)}</span>
    <span style="font-size:${strong ? "14px" : "12.5px"};font-weight:${strong ? "700" : "500"};color:#1d1d1f;white-space:nowrap">${value}</span>
  </div>`;

  const bankBox = (a: BankAccount, i: number) => `<div style="border:1px solid #ececec;border-radius:8px;padding:12px 14px;flex:1;min-width:0">
  <div style="font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#1d1d1f;margin-bottom:8px">${esc(bankAccountHeading(a, i, d.accounts.length))}</div>
  <table style="border-collapse:collapse;width:100%">
    ${bankAccountRows(a).map(([label, val]) => val
      ? `<tr><td style="padding:3px 0;font-size:11px;color:#777;white-space:nowrap">${esc(label)}</td><td style="padding:3px 0 3px 12px;font-size:11px;color:#1d1d1f;text-align:right">${esc(val)}</td></tr>`
      : "").join("")}
  </table>
  ${a.note.trim() ? `<p style="font-size:10.5px;color:#888;margin:8px 0 0">${esc(a.note.trim())}</p>` : ""}
</div>`;

  const scopedStyles = `
    .sa-invoice, .sa-invoice *{box-sizing:border-box;margin:0;padding:0}
    .sa-invoice{font-family:-apple-system,BlinkMacSystemFont,'Helvetica Neue',Helvetica,Arial,sans-serif;background:#fff;color:#1d1d1f;padding:44px 48px;width:100%}
    .sa-invoice table{width:100%;border-collapse:collapse}
    .sa-invoice th{font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#999;padding:0 12px 8px 0;text-align:left;border-bottom:1px solid #ececec}
    .sa-invoice tbody tr{border-bottom:1px solid #f2f2f2}
    .sa-invoice tbody tr:last-child{border-bottom:0}
    @media print{.sa-invoice{padding:0}@page{size:A4;margin:16mm}}
  `;

  const bodyContent = `<div class="sa-invoice">
<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:24px">
  <div style="min-width:0">
    ${d.showKindLabel ? `<div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.1em;color:#999">${esc(d.kindLabel)}</div>` : ""}
    <div style="font-size:22px;font-weight:700;letter-spacing:-.4px;margin-top:${d.showKindLabel ? "3px" : "0"}">${esc(d.reference)}</div>
    ${d.collection ? `<div style="font-size:12.5px;color:#777;margin-top:3px">${esc(d.collection)}</div>` : ""}
  </div>
  <div style="text-align:right;white-space:nowrap">
    <div style="font-size:10px;color:#999">${esc(d.dueLabel)}</div>
    <div style="font-size:28px;font-weight:700;letter-spacing:-.5px;margin-top:2px">${d.dueStr}</div>
    ${d.depositNote ? `<div style="font-size:11px;color:#888;margin-top:2px">${esc(d.depositNote)}</div>` : ""}
  </div>
</div>

<div style="display:flex;gap:24px;margin-top:22px;padding:14px 0;border-top:1px solid #ececec;border-bottom:1px solid #ececec">
  <div style="flex:1;min-width:0">
    <div style="font-size:10px;color:#999">From</div>
    ${d.from.map((l, i) => `<div style="font-size:12px;color:${i === 0 ? "#1d1d1f" : "#777"};font-weight:${i === 0 ? "700" : "400"};margin-top:${i === 0 ? "3px" : "1px"}">${esc(l)}</div>`).join("")}
  </div>
  <div style="flex:1;min-width:0">
    <div style="font-size:10px;color:#999">Bill to</div>
    ${d.billTo.map((l, i) => `<div style="font-size:12px;color:${i === 0 ? "#1d1d1f" : "#777"};font-weight:${i === 0 ? "700" : "400"};margin-top:${i === 0 ? "3px" : "1px"}">${esc(l)}</div>`).join("")}
  </div>
  <div style="text-align:right;white-space:nowrap">
    <div style="font-size:10px;color:#999">Date</div>
    <div style="font-size:12px;color:#1d1d1f;margin-top:3px">${esc(d.date)}</div>
  </div>
</div>

${invoice.notes ? `<p style="font-size:12px;color:#555;margin-top:18px;line-height:1.6">${esc(invoice.notes)}</p>` : ""}

<table style="margin-top:22px">
  <thead>
    <tr>
      ${d.hasPhotos ? `<th style="width:52px"></th>` : ""}
      <th>${esc(d.itemHeading)}</th>
      ${d.showUnits ? `<th style="text-align:right;padding-right:12px">${esc(d.countHeading)}</th>` : ""}
      ${d.showUnits ? `<th style="text-align:right;padding-right:12px">${esc(d.eachHeading)}</th>` : ""}
      ${d.showDate ? `<th>Expected</th>` : ""}
      <th style="text-align:right;padding-right:0">Total</th>
    </tr>
  </thead>
  <tbody>${d.items.map(row).join("")}</tbody>
</table>

<div style="display:flex;justify-content:flex-end;margin-top:18px">
  <div style="width:320px;max-width:100%;border-top:1px solid #1d1d1f;padding-top:10px">
    ${d.totals.map((t) => totalsRow(t.label, t.value, t.strong)).join("")}
  </div>
</div>

${d.accounts.length > 0 ? `
<div style="margin-top:28px">
  <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.1em;color:#999;margin-bottom:10px">${d.accounts.length > 1 ? "Pay into whichever suits you" : "Bank details"}</div>
  <div style="display:flex;gap:14px;align-items:flex-start">${d.accounts.map(bankBox).join("")}</div>
</div>` : ""}

${agencySettings.invoice_terms ? `
<div style="margin-top:24px;padding-top:16px;border-top:1px solid #ececec">
  <div style="font-size:11.5px;font-weight:700;color:#1d1d1f;margin-bottom:4px">Terms</div>
  <p style="font-size:11.5px;color:#666;line-height:1.6">${esc(agencySettings.invoice_terms)}</p>
</div>` : ""}

${d.rateNote ? `<p style="margin-top:16px;font-size:10.5px;color:#888">${esc(d.rateNote)}</p>` : ""}
</div>`;

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escAttr(d.reference)} — ${escAttr(client.name)}</title>
<style>body{margin:0;background:#fff}${scopedStyles}</style></head><body>
${bodyContent}
</body></html>`;
}

/** One line of the document, already formatted. */
interface DocLine {
  name: string;
  category: string | null;
  project_name: string | null;
  image_url: string | null;
  qtyStr: string;
  unitStr: string;
  dateStr: string;
  amountStr: string;
}

/**
 * Everything both renderers need, worked out once.
 *
 * The HTML and the PDF used to each decide for themselves what the
 * title was, which columns there were and how the deposit split read.
 * They drifted, and the client got a PDF that did not match the page
 * they had been shown. Now there is one answer and two ways of
 * drawing it.
 *
 * Strings here are safe for jsPDF's built-in Helvetica, which is
 * WinAnsi: no macrons, no curly quotes, nothing outside that set. The
 * HTML could carry more; it does not, so the two agree.
 */
function invoiceDocument(
  invoice: SavedInvoice,
  client: Client,
  agencySettings: AgencySettings,
  exp?: ExportCurrency,
  /** The PDF asks for its own money formatting, which falls back to the code. */
  forPdf = false,
) {
  const m = (usd: number) => exportMoney(usd, exp, forPdf ? { pdf: true } : undefined);
  const code = exp?.currency ?? BASE_CURRENCY;
  const t = (amount: number) => formatAmount(amount, code, forPdf ? { pdf: true } : undefined);

  const isProduction = invoice.invoice_kind === "production";
  const isTechpack = isTechpackInvoice(invoice.invoice_kind);
  const deposit = invoice.deposit_percent ?? 100;
  const projectTotal = convertedSum(invoice.line_items.map((li) => li.amount_usd), exp);
  const dueNow = shareOf(projectTotal, deposit);
  const balanceLater = Math.round((projectTotal - dueNow) * 100) / 100;
  const grandTotal = isProduction ? dueNow : projectTotal;

  const date = new Date(invoice.created_at).toLocaleDateString("en-GB", {
    day: "numeric", month: "short", year: "numeric",
  });

  const kindLabel = isProduction
    ? "Production invoice"
    : isTechpack
      ? TECHPACK_INVOICE_TITLE
      : `Sampling invoice, round ${invoice.round ?? 1}`;

  // The reference a client quotes back at you. The title when there is
  // one, because that is what the quote builder wrote on it; otherwise
  // the type itself, and then the small line above it is dropped rather
  // than printing the same words twice.
  const reference = invoice.title ?? kindLabel;
  const showKindLabel = Boolean(invoice.title);

  // Every collection on the invoice, named once. Usually exactly one.
  const collection = [...new Set(invoice.line_items.map((li) => li.project_name).filter(Boolean))]
    .join(", ");

  const from = [
    agencySettings.account_name?.trim() || agencySettings.site_title || "",
    agencySettings.account_location?.trim() || "",
  ].filter(Boolean);

  const billTo = billingLines(
    parseBilling((client as unknown as { billing_details?: unknown }).billing_details),
    client.name,
  );

  // A count column only when the lines carry one — a column of dashes
  // down a services invoice reads as something gone wrong.
  const showUnits = invoice.line_items.some((li) => li.qty != null && li.unit_price_usd != null);

  // What that column is actually counting, which is not "units" unless
  // garments are being made. A tech pack is a deliverable: two of them
  // is two documents, not two of anything worn. Heading a tech pack
  // quote "UNITS / UNIT" says the client is being charged per garment,
  // which is not what this agency charges and not what the quote
  // builder calculated.
  const countHeading = isProduction ? "Units" : isTechpack ? "Packs" : "Samples";
  const eachHeading = isProduction ? "Unit" : "Each";
  const showDate = !isProduction && !isTechpack && invoice.line_items.some((li) => !!li.expected_date);
  const hasPhotos = invoice.line_items.some((li) => !!li.image_url);

  // The collection is already in the header. Repeating it under every
  // line is noise on an invoice that only covers one of them.
  const oneCollection = new Set(invoice.line_items.map((li) => li.project_name).filter(Boolean)).size <= 1;

  const items: DocLine[] = invoice.line_items.map((li) => ({
    name: li.name,
    category: li.category ?? null,
    project_name: oneCollection ? null : (li.project_name ?? null),
    image_url: li.image_url ?? null,
    // The quote builder leaves the count off a single sample or pack on
    // purpose, so one reads as a fee rather than as "1 x $220". But once
    // another line on the same invoice has brought the column into
    // existence, a dash in it reads as a figure nobody set. One pack is
    // one pack, charged once.
    qtyStr: li.qty != null
      ? li.qty.toLocaleString("en-US")
      : !isProduction && showUnits
        ? "1"
        : "-",
    unitStr: li.unit_price_usd != null
      ? m(li.unit_price_usd)
      : !isProduction && showUnits
        ? m(li.amount_usd)
        : "-",
    dateStr: li.expected_date
      ? new Date(li.expected_date).toLocaleDateString("en-GB", { day: "numeric", month: "short" })
      : "-",
    amountStr: m(li.amount_usd),
  }));

  const totals: Array<{ label: string; value: string; strong?: boolean }> =
    isProduction && deposit < 100
      ? [
          { label: `Total, ${code}`, value: t(projectTotal) },
          { label: `Deposit due now, ${deposit}%`, value: t(dueNow), strong: true },
          { label: `Balance before shipping, ${100 - deposit}%`, value: t(balanceLater) },
        ]
      : [{ label: `Total due, ${code}`, value: t(grandTotal), strong: true }];

  return {
    isProduction,
    isTechpack,
    kindLabel,
    showKindLabel,
    reference,
    collection,
    from,
    billTo,
    date,
    dueLabel: isProduction && deposit < 100 ? "Due now" : "Total due",
    dueStr: t(grandTotal),
    depositNote: isProduction && deposit < 100 ? `${deposit}% deposit of ${t(projectTotal)}` : "",
    itemHeading: isProduction ? "Style" : "Item",
    countHeading,
    eachHeading,
    showUnits,
    showDate,
    hasPhotos,
    items,
    totals,
    accounts: agencySettings.bank_accounts.filter(bankAccountHasDetail),
    rateNote: isConverted(exp) ? (rateNote(exp) ?? "") : "",
    deposit,
    projectTotal,
    dueNow,
    balanceLater,
    grandTotal,
    round: invoice.round,
  };
}

// Fetch a remote image and convert to a data URL so it embeds in the PDF
// without depending on CORS / image-load timing.
export async function imageToDataUrl(url: string): Promise<string | null> {
  try {
    // fetch() defaults to Accept: */*, and Supabase's render endpoint
    // only negotiates WebP when asked. The same 300px thumbnail comes
    // back as 317KB of PNG or 5KB of WebP — sixty times the difference,
    // multiplied by every line on the invoice. jsPDF 4 embeds WebP and
    // detectImageFormat already recognises it.
    const res = await fetch(url, {
      mode: "cors",
      cache: "force-cache",
      headers: { Accept: "image/webp,image/avif,image/*,*/*;q=0.8" },
    });
    if (!res.ok) return null;
    const blob = await res.blob();

    // The server has no FileReader. It does the same job in two lines, and
    // the PDF builder now runs in both places — the Stripe webhook attaches
    // a copy of the invoice to the payment it records.
    if (typeof FileReader === "undefined") {
      const bytes = Buffer.from(await blob.arrayBuffer());
      const type = blob.type || "image/jpeg";
      return `data:${type};base64,${bytes.toString("base64")}`;
    }

    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve((reader.result as string) ?? null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

// Page constants (A4 portrait, mm)
export const PAGE_W = 210;
export const PAGE_H = 297;
export const MARGIN = 15;
export const CONTENT_W = PAGE_W - MARGIN * 2;

/**
 * An image's real pixel dimensions.
 *
 * Needed because jsPDF's addImage takes a width and a height and will
 * happily stretch a photograph to whatever is passed. Both PDF exports
 * were passing a square, so a tall garment shot came out squashed.
 *
 * Decoded through an Image element rather than by reading header bytes:
 * this only ever runs in a browser, and the browser already knows.
 */
export async function imageDimensions(
  dataUrl: string,
): Promise<{ width: number; height: number } | null> {
  // No Image on the server. Returning null is not a degradation here:
  // fitWithin falls back to the box, and every line-item image is already
  // fetched as a square 300x300 crop, so the box IS the right shape.
  if (typeof Image === "undefined") return null;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

/**
 * The largest centred rectangle of this image's shape that fits the box.
 *
 * Returns the box itself when the dimensions cannot be read — a square is
 * a guess, but a missing image is worse, and most uploads here are roughly
 * square anyway.
 */
export function fitWithin(
  box: { x: number; y: number; w: number; h: number },
  natural: { width: number; height: number } | null,
): { x: number; y: number; w: number; h: number } {
  if (!natural || natural.width <= 0 || natural.height <= 0) return box;
  const scale = Math.min(box.w / natural.width, box.h / natural.height);
  const w = natural.width * scale;
  const h = natural.height * scale;
  return {
    // Centred, so a column of mixed shapes still reads as a column.
    x: box.x + (box.w - w) / 2,
    y: box.y + (box.h - h) / 2,
    w,
    h,
  };
}

export function detectImageFormat(dataUrl: string): "JPEG" | "PNG" | "WEBP" {
  if (dataUrl.startsWith("data:image/png")) return "PNG";
  if (dataUrl.startsWith("data:image/webp")) return "WEBP";
  return "JPEG";
}

/**
 * The invoice as a jsPDF document, plus the filename it should carry.
 *
 * Split out from downloadInvoicePDF so the same document can be built on
 * the server: the Stripe webhook attaches a copy to the cost entry it
 * writes, which is what makes a payment in the cost tracker traceable to
 * the invoice it paid.
 */
/**
 * The same document, drawn by jsPDF.
 *
 * Twin of buildSavedInvoiceHTML above. Both read invoiceDocument, so
 * the wording, the columns and the deposit split cannot differ — only
 * the drawing does.
 *
 * Everything is set in jsPDF's built-in Helvetica, which is WinAnsi.
 * A character outside that set is not refused, it is drawn as
 * something else: a macron once put "KMru" on an invoice that went to
 * a client. invoiceDocument keeps its strings inside the set, and
 * anything typed by a user is scrubbed by winAnsi below.
 */
export async function buildInvoicePDF(invoice: SavedInvoice, client: Client, agencySettings: AgencySettings, exp?: ExportCurrency): Promise<{ doc: { output: (type: string) => unknown }; filename: string }> {
  const d = invoiceDocument(invoice, client, agencySettings, exp, true);

  // Pre-fetch every line-item image as a data URL so jsPDF can embed it
  // without any cross-origin or load-timing race.
  const photos = await Promise.all(
    d.items.map(async (li) => {
      if (!li.image_url) return null;
      // Resized before it is embedded. These are phone photographs of
      // around a megabyte each, and base64 adds a third again — a
      // three-line invoice came out at 10MB, which is not a thing
      // anybody can email. Cropped square by Supabase rather than
      // fitted here, because fitting a landscape photograph inside a
      // square box letterboxes it.
      const dataUrl = await imageToDataUrl(
        sizedImage(li.image_url, 150, { height: 150, resize: "cover" }),
      );
      if (!dataUrl) return null;
      return { dataUrl, natural: await imageDimensions(dataUrl) };
    }),
  );

  // Resolve jsPDF defensively — different jspdf releases (v2/v3/v4) ship it as a
  // named export, a default export, or wrapped under `.default`.
  const jspdfModule: any = await import("jspdf");
  const jsPDFCtor = jspdfModule.jsPDF ?? jspdfModule.default?.jsPDF ?? jspdfModule.default;
  if (typeof jsPDFCtor !== "function") {
    throw new Error("jsPDF could not be loaded. Re-run npm install and try again.");
  }
  const doc = new jsPDFCtor({ unit: "mm", format: "a4", orientation: "portrait" });

  const L = MARGIN;
  const R = MARGIN + CONTENT_W;
  const INK: [number, number, number] = [29, 29, 31];
  const MUTED: [number, number, number] = [119, 119, 119];
  const FAINT: [number, number, number] = [153, 153, 153];
  const RULE: [number, number, number] = [236, 236, 236];

  const ink = (c: [number, number, number]) => doc.setTextColor(c[0], c[1], c[2]);
  const rule = (yy: number, colour: [number, number, number] = RULE) => {
    doc.setDrawColor(colour[0], colour[1], colour[2]);
    doc.line(L, yy, R, yy);
  };
  const put = (
    text: string,
    x: number,
    yy: number,
    o: { size?: number; bold?: boolean; align?: "left" | "right"; colour?: [number, number, number] } = {},
  ) => {
    doc.setFont("helvetica", o.bold ? "bold" : "normal");
    doc.setFontSize(o.size ?? 9);
    ink(o.colour ?? INK);
    doc.text(winAnsi(text), x, yy, o.align === "right" ? { align: "right" } : undefined);
  };

  let y = MARGIN + 6;

  // ── Header: what kind, which one, and what is due
  if (d.showKindLabel) put(d.kindLabel.toUpperCase(), L, y, { size: 7.5, bold: true, colour: FAINT });
  put(d.reference, L, y + (d.showKindLabel ? 7 : 4), { size: 17, bold: true });
  if (d.collection) put(d.collection, L, y + (d.showKindLabel ? 12.5 : 9.5), { size: 9.5, colour: MUTED });

  put(d.dueLabel, R, y, { size: 7.5, align: "right", colour: FAINT });
  put(d.dueStr, R, y + 8.5, { size: 21, bold: true, align: "right" });
  if (d.depositNote) put(d.depositNote, R, y + 13.5, { size: 8, align: "right", colour: MUTED });

  y += d.collection || d.depositNote ? 20 : 15;

  // ── From / Bill to / Date, between two hairlines
  rule(y);
  const bandTop = y + 5;
  const colW = (CONTENT_W - 30) / 2;

  put("From", L, bandTop, { size: 7.5, colour: FAINT });
  put("Bill to", L + colW, bandTop, { size: 7.5, colour: FAINT });
  put("Date", R, bandTop, { size: 7.5, align: "right", colour: FAINT });
  put(d.date, R, bandTop + 4.5, { size: 9, align: "right" });

  const party = (lines: string[], x: number) => {
    let py = bandTop + 4.5;
    lines.forEach((line, i) => {
      put(line, x, py, { size: 9, bold: i === 0, colour: i === 0 ? INK : MUTED });
      py += 4;
    });
    return py;
  };
  const bandBottom = Math.max(party(d.from, L), party(d.billTo, L + colW), bandTop + 8.5) + 1.5;
  rule(bandBottom);
  y = bandBottom + 7;

  // ── Notes, when the invoice carries one
  if (invoice.notes) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    ink(MUTED);
    const noteLines = doc.splitTextToSize(winAnsi(invoice.notes), CONTENT_W);
    doc.text(noteLines, L, y);
    y += noteLines.length * 4 + 4;
  }

  // ── The lines
  const PHOTO = 14;
  const photoW = d.hasPhotos ? PHOTO + 5 : 0;
  const amountX = R;
  const unitX = d.showUnits ? R - 28 : R;
  const unitsX = d.showUnits ? unitX - 24 : R;
  const dateX = d.showDate ? R - 54 : R;
  const nameX = L + photoW;
  const nameW = (d.showUnits ? unitsX - 26 : d.showDate ? dateX - 6 : amountX - 28) - nameX;

  put(d.itemHeading.toUpperCase(), nameX, y, { size: 7.5, bold: true, colour: FAINT });
  if (d.showUnits) {
    put(d.countHeading.toUpperCase(), unitsX, y, { size: 7.5, bold: true, align: "right", colour: FAINT });
    put(d.eachHeading.toUpperCase(), unitX, y, { size: 7.5, bold: true, align: "right", colour: FAINT });
  }
  if (d.showDate) put("EXPECTED", dateX, y, { size: 7.5, bold: true, colour: FAINT });
  put("TOTAL", amountX, y, { size: 7.5, bold: true, align: "right", colour: FAINT });
  y += 2.5;
  rule(y);

  for (let i = 0; i < d.items.length; i++) {
    const li = d.items[i];
    const photo = photos[i];

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    const nameLines = doc.splitTextToSize(winAnsi(li.name), Math.max(20, nameW));
    const meta = [li.category, li.project_name].filter(Boolean).join(" · ");
    doc.setFontSize(7.5);
    const metaLines = meta ? doc.splitTextToSize(winAnsi(meta), Math.max(20, nameW)) : [];
    const textH = nameLines.length * 4.2 + metaLines.length * 3.2;
    const rowH = Math.max(d.hasPhotos ? PHOTO + 6 : 11, textH + 7);

    // A line is never split across the page break, and the totals
    // block needs room under the last one.
    if (y + rowH > PAGE_H - MARGIN - 20) {
      doc.addPage();
      y = MARGIN + 6;
    }

    const mid = y + rowH / 2;

    if (photo) {
      try {
        const fitted = fitWithin(
          { x: L, y: mid - PHOTO / 2, w: PHOTO, h: PHOTO },
          photo.natural ?? null,
        );
        doc.addImage(photo.dataUrl, detectImageFormat(photo.dataUrl), fitted.x, fitted.y, fitted.w, fitted.h);
      } catch {
        doc.setDrawColor(236, 236, 236);
        doc.rect(L, mid - PHOTO / 2, PHOTO, PHOTO);
      }
    } else if (d.hasPhotos) {
      doc.setDrawColor(236, 236, 236);
      doc.rect(L, mid - PHOTO / 2, PHOTO, PHOTO);
    }

    const textTop = mid - textH / 2 + 3;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    ink(INK);
    doc.text(nameLines, nameX, textTop);
    if (metaLines.length > 0) {
      doc.setFontSize(7.5);
      ink(FAINT);
      doc.text(metaLines, nameX, textTop + nameLines.length * 4.2);
    }

    if (d.showUnits) {
      put(li.qtyStr, unitsX, mid + 1, { size: 9.5, align: "right" });
      put(li.unitStr, unitX, mid + 1, { size: 9.5, align: "right" });
    }
    if (d.showDate) put(li.dateStr, dateX, mid + 1, { size: 8.5, colour: MUTED });
    put(li.amountStr, amountX, mid + 1, { size: 9.5, bold: true, align: "right" });

    y += rowH;
    doc.setDrawColor(242, 242, 242);
    if (i < d.items.length - 1) doc.line(L, y, R, y);
  }

  // ── Totals, in the right-hand third under a full-weight rule
  y += 6;
  const totalsW = 70;
  const totalsX = R - totalsW;
  doc.setDrawColor(INK[0], INK[1], INK[2]);
  doc.line(totalsX, y, R, y);
  y += 5;
  for (const t of d.totals) {
    put(t.label, totalsX, y, { size: t.strong ? 9.5 : 9, bold: t.strong, colour: t.strong ? INK : MUTED });
    put(t.value, R, y, { size: t.strong ? 11 : 9.5, bold: true, align: "right" });
    y += t.strong ? 6.5 : 5.5;
  }

  if (d.rateNote) {
    y += 2;
    put(d.rateNote, L, y, { size: 8, colour: MUTED });
    y += 5;
  }

  // ── Bank accounts, one box each
  y += 6;
  if (d.accounts.length > 0) {
    if (y > PAGE_H - MARGIN - 45) {
      doc.addPage();
      y = MARGIN + 6;
    }
    put(d.accounts.length > 1 ? "PAY INTO WHICHEVER SUITS YOU" : "BANK DETAILS", L, y, {
      size: 7.5, bold: true, colour: FAINT,
    });
    y += 5;

    const gap = 5;
    const boxW = (CONTENT_W - gap * (d.accounts.length - 1)) / d.accounts.length;
    let tallest = 0;
    d.accounts.forEach((acct, i) => {
      const x = L + i * (boxW + gap);
      let by = y + 6;
      put(winAnsi(bankAccountHeading(acct, i, d.accounts.length)).toUpperCase(), x + 4, by, {
        size: 7.5, bold: true,
      });
      by += 5;
      for (const [label, val] of bankAccountRows(acct)) {
        if (!val) continue;
        put(label, x + 4, by, { size: 7.5, colour: MUTED });
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7.5);
        ink(INK);
        const valLines = doc.splitTextToSize(winAnsi(val), boxW - 36);
        doc.text(valLines, x + boxW - 4, by, { align: "right" });
        by += Math.max(4, valLines.length * 3.4);
      }
      const note = acct.note.trim();
      if (note) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7);
        ink(MUTED);
        const noteLines = doc.splitTextToSize(winAnsi(note), boxW - 8);
        doc.text(noteLines, x + 4, by + 1);
        by += noteLines.length * 3.2 + 1;
      }
      const h = by - y + 2;
      tallest = Math.max(tallest, h);
      doc.setDrawColor(RULE[0], RULE[1], RULE[2]);
      doc.roundedRect(x, y, boxW, h, 1.5, 1.5);
    });
    y += tallest + 8;
  }

  // ── Terms
  if (agencySettings.invoice_terms) {
    if (y > PAGE_H - MARGIN - 25) {
      doc.addPage();
      y = MARGIN + 6;
    }
    rule(y);
    y += 5;
    put("Terms", L, y, { size: 9, bold: true });
    y += 4.5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    ink(MUTED);
    const termsLines = doc.splitTextToSize(winAnsi(agencySettings.invoice_terms), CONTENT_W);
    doc.text(termsLines, L, y);
  }

  const baseName = d.isProduction
    ? `Production-Invoice-Round-${d.round}`
    : d.isTechpack
      ? `Tech-Pack-Quote-Round-${d.round}`
      : `Sampling-Invoice-Round-${d.round}`;
  const safeClient = client.name.replace(/[^\w-]+/g, "_");
  const suffix = isConverted(exp) && exp ? `-${exp.currency}` : "";
  const filename = `${safeClient}-${baseName}${suffix}.pdf`;

  return { doc, filename };
}

/**
 * Text jsPDF's built-in Helvetica can actually draw.
 *
 * That font is WinAnsi. A character outside it is not refused, it is
 * drawn as a different one — a macron once put "KMru" on an invoice
 * that had already gone to a client. Agency terms, bank notes and
 * style names are typed by people, so they are scrubbed here rather
 * than hoped about: the common typographic characters are folded to
 * their plain equivalents and anything still outside the set is
 * dropped.
 */
function winAnsi(s: string): string {
  return String(s)
    .replace(/[‘’‚‹›]/g, "'")
    .replace(/[“”„]/g, '"')
    .replace(/[‐-―]/g, "-")
    .replace(/…/g, "...")
    .replace(/[   ]/g, " ")
    // Decompose, then drop the combining marks: "Kōru" becomes "Koru"
    // rather than losing the letter it was attached to.
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^ -~ -ÿ€•–—]/g, "");
}

/** The browser half: build it, then hand it to the user as a download. */
export async function downloadInvoicePDF(invoice: SavedInvoice, client: Client, agencySettings: AgencySettings, exp?: ExportCurrency): Promise<void> {
  const { doc, filename } = await buildInvoicePDF(invoice, client, agencySettings, exp);

  const blob = doc.output("blob") as Blob;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  // Give the browser a moment to register the download before we clean up.
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 1000);
}
