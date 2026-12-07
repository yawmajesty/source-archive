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

export function buildSavedInvoiceHTML(invoice: SavedInvoice, client: Client, agencySettings: AgencySettings, exp?: ExportCurrency): string {
  const m = (usd: number) => exportMoney(usd, exp);
  const date = new Date(invoice.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const isProduction = invoice.invoice_kind === "production";
  const isTechpack = isTechpackInvoice(invoice.invoice_kind);
  // Optional, and absent on most invoices. See lib/client-billing.ts.
  const billTo = billingLines(
    parseBilling((client as unknown as { billing_details?: unknown }).billing_details),
    client.name,
  );
  const deposit = invoice.deposit_percent ?? 100;
  // Worked out in the currency being shown, from the lines as they are
  // shown — see convertedSum. In dollars this is the same arithmetic as
  // before, because converting at par changes nothing.
  const code = exp?.currency ?? BASE_CURRENCY;
  const t = (amount: number) => formatAmount(amount, code);
  const projectTotal = convertedSum(invoice.line_items.map((li) => li.amount_usd), exp);
  const dueNow = shareOf(projectTotal, deposit);
  const balanceLater = Math.round((projectTotal - dueNow) * 100) / 100;
  const grandTotal = isProduction ? dueNow : projectTotal;
  const escAttr = (s: string) => s.replace(/"/g, "&quot;").replace(/&/g, "&amp;").replace(/</g, "&lt;");
  // A sampling or tech pack invoice gets a photo column too, but only
  // when there is something to put in it — an invoice of services with
  // an empty column down the side looks like a mistake.
  const hasPhotos = invoice.line_items.some((li) => !!li.image_url);

  const rows = invoice.line_items.map((li, i) => {
    if (isProduction) {
      const photoCell = li.image_url
        ? `<img src="${escAttr(li.image_url)}" crossorigin="anonymous" alt="" style="width:72px;height:72px;object-fit:cover;border-radius:6px;border:1px solid #eee;display:block" />`
        : `<div style="width:72px;height:72px;border-radius:6px;border:1px dashed #ddd;background:#fafaf7;display:flex;align-items:center;justify-content:center;color:#bbb;font-size:18px">·</div>`;
      const qty = li.qty != null ? li.qty.toLocaleString() : "—";
      const unit = li.unit_price_usd != null ? m(li.unit_price_usd) : "—";
      return `
    <tr style="background:${i % 2 === 0 ? "#fff" : "#f9f9f7"}">
      <td style="padding:10px 12px;font-size:11px;color:#888;text-align:right;vertical-align:middle">${i + 1}</td>
      <td style="padding:10px 12px;vertical-align:middle;width:84px">${photoCell}</td>
      <td style="padding:10px 12px;vertical-align:middle">
        <div style="font-size:12px;font-weight:600;color:#1d1d1f">${li.name}</div>
        <div style="font-size:10px;color:#888;margin-top:2px">${[li.category, li.project_name].filter(Boolean).join(" · ")}</div>
      </td>
      <td style="padding:10px 12px;font-size:12px;font-family:monospace;text-align:right;white-space:nowrap;vertical-align:middle;color:#1d1d1f">${qty}</td>
      <td style="padding:10px 12px;font-size:12px;font-family:monospace;text-align:right;white-space:nowrap;vertical-align:middle;color:#1d1d1f">${unit}</td>
      <td style="padding:10px 12px;font-size:13px;font-weight:700;font-family:monospace;white-space:nowrap;text-align:right;vertical-align:middle">${m(li.amount_usd)}</td>
    </tr>`;
    }
    const smallPhoto = li.image_url
      ? `<img src="${escAttr(li.image_url)}" crossorigin="anonymous" alt="" style="width:72px;height:72px;object-fit:cover;border-radius:6px;border:1px solid #eee;display:block" />`
      : `<div style="width:72px;height:72px;border-radius:6px;border:1px dashed #ddd;background:#fafaf7"></div>`;
    return `
    <tr style="background:${i % 2 === 0 ? "#fff" : "#f9f9f7"}">
      <td style="padding:10px 16px;font-size:11px;color:#888;text-align:right">${i + 1}</td>
      ${hasPhotos ? `<td style="padding:10px 0 10px 8px;width:84px;vertical-align:middle">${smallPhoto}</td>` : ""}
      <td style="padding:10px 16px">
        <div style="font-size:12px;font-weight:500;color:#1d1d1f">${li.name}</div>
        <div style="font-size:10px;color:#888;margin-top:2px">${[li.category, li.project_name].filter(Boolean).join(" · ")}</div>
        ${li.qty != null && li.unit_price_usd != null ? `<div style="font-size:10px;color:#888;margin-top:1px">${li.qty.toLocaleString()} × ${m(li.unit_price_usd)}</div>` : ""}
      </td>
      ${isTechpack ? "" : `<td style="padding:10px 16px;font-size:11px;color:#555;white-space:nowrap">${li.expected_date ? new Date(li.expected_date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—"}</td>`}
      <td style="padding:10px 16px;font-size:13px;font-weight:600;font-family:monospace;white-space:nowrap;text-align:right">${m(li.amount_usd)}</td>
    </tr>`;
  }).join("");

  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const bRow = (label: string, val: string) => val ? `<tr><td style="padding:4px 0;font-size:10px;color:#aaa;white-space:nowrap;width:140px">${label}</td><td style="padding:4px 0 4px 12px;font-size:11px;color:#333;font-weight:500">${esc(val)}</td></tr>` : "";
  // Every account the agency banks with, not just the first. A brand in
  // the US should not be wiring into a UK account because that is the
  // only one the invoice offered them.
  const accounts = agencySettings.bank_accounts.filter(bankAccountHasDetail);
  const accountBlock = (a: BankAccount, i: number) => `<div style="${i === 0 ? "" : "margin-top:14px;padding-top:14px;border-top:1px solid #f0f0f0"}">
  <div style="font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#aaa;margin-bottom:8px">${esc(bankAccountHeading(a, i, accounts.length))}</div>
  <table style="border-collapse:collapse;width:100%">
    ${bankAccountRows(a).map(([label, val]) => bRow(label, val)).join("")}
  </table>
  ${a.note.trim() ? `<p style="font-size:10px;color:#888;margin:8px 0 0">${esc(a.note.trim())}</p>` : ""}
</div>`;
  const bankBlock = accounts.length > 0 ? `<div style="border:1px solid #eee;border-radius:10px;padding:16px;flex:1">
  ${accounts.length > 1 ? `<div style="font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#aaa;margin-bottom:12px">Pay into whichever suits you</div>` : ""}
  ${accounts.map(accountBlock).join("")}
</div>` : "";
  const termsBlock = agencySettings.invoice_terms ? `<div style="border:1px solid #eee;border-radius:10px;padding:16px;flex:1">
  <div style="font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#aaa;margin-bottom:10px">Terms &amp; conditions</div>
  <p style="font-size:11px;color:#333;line-height:1.7">${esc(agencySettings.invoice_terms)}</p>
</div>` : "";

  const defaultTitle = isProduction
    ? `Production Invoice`
    : isTechpack ? TECHPACK_INVOICE_TITLE : `Sampling Invoice – Round ${invoice.round}`;
  const titleStr = invoice.title ?? defaultTitle;
  const dueLabel = isProduction && deposit < 100 ? `Due now (${deposit}% deposit)` : "Total due";
  const totalsBreakdown = isProduction ? `
<div style="display:flex;justify-content:space-between;align-items:center;padding:12px 16px;border-top:1px solid #eee;background:#fafaf7">
  <span style="font-size:12px;color:#555">Project total</span>
  <span style="font-size:14px;font-weight:700;font-family:monospace">${t(projectTotal)}</span>
</div>
${deposit < 100 ? `
<div style="display:flex;justify-content:space-between;align-items:center;padding:12px 16px;border-top:1px solid #eee;background:#fff8e6">
  <span style="font-size:12px;color:#3a2900;font-weight:600">Due now (${deposit}% deposit)</span>
  <span style="font-size:16px;font-weight:800;font-family:monospace;color:#3a2900">${t(dueNow)}</span>
</div>
<div style="display:flex;justify-content:space-between;align-items:center;padding:12px 16px;border-top:1px solid #eee">
  <span style="font-size:12px;color:#555">Balance (${100 - deposit}%) — invoiced later</span>
  <span style="font-size:14px;font-weight:600;font-family:monospace;color:#555">${t(balanceLater)}</span>
</div>
` : `
<div style="display:flex;justify-content:space-between;align-items:center;padding:14px 16px;border-top:2px solid #eee">
  <span style="font-size:13px;font-weight:600">Total due</span>
  <span style="font-size:16px;font-weight:800;font-family:monospace">${t(projectTotal)}</span>
</div>
`}` : `
<div style="display:flex;justify-content:space-between;align-items:center;padding:14px 16px;border-top:2px solid #eee">
  <span style="font-size:13px;font-weight:600">Total</span>
  <span style="font-size:16px;font-weight:800;font-family:monospace">${t(grandTotal)}</span>
</div>`;

  // All styles are scoped to .koru-invoice so they don't leak when this HTML is
  // injected into a host page (the off-screen container used by the PDF renderer).
  // For the standalone print-preview fallback the wrapper is still rendered inside
  // a normal <body>, so everything keeps working there too.
  const scopedStyles = `
    .koru-invoice, .koru-invoice *{box-sizing:border-box;margin:0;padding:0}
    .koru-invoice{font-family:-apple-system,BlinkMacSystemFont,'Helvetica Neue',sans-serif;background:#fff;color:#1d1d1f;padding:40px;width:100%}
    .koru-invoice table{width:100%;border-collapse:collapse}
    .koru-invoice th{font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#aaa;padding:8px 16px;text-align:left;border-bottom:1px solid #eee}
    .koru-invoice th:last-child{text-align:right}
    .koru-invoice tr{border-bottom:1px solid #eee}
    @media print{.koru-invoice{padding:20px}@page{margin:20mm}}
  `;

  const bodyContent = `<div class="koru-invoice">
<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:8px">
  <div>
    <div style="font-size:22px;font-weight:700;letter-spacing:-.5px">${titleStr}</div>
    <div style="font-size:13px;color:#888;margin-top:4px">${client.name} · ${date}</div>
    ${billTo.length > 0 ? `<div style="margin-top:12px">
      <div style="font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#aaa;margin-bottom:4px">Bill to</div>
      ${billTo.map((l) => `<div style="font-size:12px;color:#333;line-height:1.5">${esc(l)}</div>`).join("")}
    </div>` : ""}
  </div>
  <div style="text-align:right">
    <div style="font-size:9px;text-transform:uppercase;letter-spacing:.08em;color:#aaa">${dueLabel}</div>
    <div style="font-size:28px;font-weight:800;font-family:monospace;margin-top:2px">${t(grandTotal)}</div>
    ${isProduction && deposit < 100 ? `<div style="font-size:10px;color:#888;margin-top:2px">of ${t(projectTotal)} project total</div>` : ""}
  </div>
</div>
${invoice.notes ? `<p style="font-size:12px;color:#555;margin-bottom:20px;line-height:1.6">${esc(invoice.notes)}</p>` : `<div style="margin-bottom:20px"></div>`}
<div style="border:1px solid #eee;border-radius:10px;overflow:hidden">
<table>
  <thead>
    ${isProduction
      ? `<tr><th style="width:2rem">#</th><th style="width:84px">Photo</th><th>Item</th><th style="text-align:right">Qty</th><th style="text-align:right">Unit price</th><th style="text-align:right">Line total</th></tr>`
      : isTechpack
        ? `<tr><th style="width:2rem">#</th>${hasPhotos ? `<th style="width:84px"></th>` : ""}<th>Item</th><th style="text-align:right">Amount</th></tr>`
        : `<tr><th style="width:2rem">#</th>${hasPhotos ? `<th style="width:84px"></th>` : ""}<th>Item</th><th>Expected Date</th><th style="text-align:right">Amount</th></tr>`}
  </thead>
  <tbody>${rows}</tbody>
</table>
${totalsBreakdown}
</div>
${(bankBlock || termsBlock) ? `<div style="margin-top:24px;display:flex;gap:16px;align-items:flex-start">${bankBlock}${termsBlock}</div>` : ""}
${isConverted(exp) ? `<div style="margin-top:16px;padding:10px 14px;border:1px solid #eee;border-radius:8px;background:#fafaf7;font-size:10px;color:#555">${esc(rateNote(exp) ?? "")}</div>` : ""}
<div style="margin-top:16px;font-size:10px;color:#aaa;text-align:center">Generated by Kōru · ${date}</div>
</div>`;

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${titleStr} – ${client.name}</title>
<style>body{margin:0;background:#fff}${scopedStyles}</style></head><body>
${bodyContent}
</body></html>`;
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
export async function buildInvoicePDF(invoice: SavedInvoice, client: Client, agencySettings: AgencySettings, exp?: ExportCurrency): Promise<{ doc: { output: (type: string) => unknown }; filename: string }> {
  // pdf: true so a symbol the built-in font cannot draw falls back to the
  // currency code rather than printing a hollow box on an invoice.
  const m = (usd: number) => exportMoney(usd, exp, { pdf: true });
  // Pre-fetch every line-item image as a data URL so jsPDF can embed it without
  // any cross-origin / load-timing race.
  const inlinedItems = await Promise.all(
    invoice.line_items.map(async (li) => {
      if (!li.image_url) return li;
      // Resized before it is embedded. These are phone photographs of
      // around a megabyte each, and base64 adds a third again — a
      // three-line invoice came out at 10MB, which is not a thing
      // anybody can email. The cell is 16mm, so 300px is already more
      // than print needs.
      // Cropped square by Supabase rather than fitted here. Fitting a
      // landscape photograph inside a square box letterboxes it, which
      // on an invoice reads as a sliver of the garment. 150 doubles to
      // a 300x300 render, which is more than a 22mm cell needs.
      const dataUrl = await imageToDataUrl(
        sizedImage(li.image_url, 150, { height: 150, resize: "cover" }),
      );
      if (!dataUrl) return { ...li, image_url: null };
      // Measured so the photograph keeps its own shape in the cell. It was
      // being drawn into a square, which squashed anything not square.
      return { ...li, image_url: dataUrl, _natural: await imageDimensions(dataUrl) };
    })
  );

  // Resolve jsPDF defensively — different jspdf releases (v2/v3/v4) ship it as a
  // named export, a default export, or wrapped under `.default`.
  const jspdfModule: any = await import("jspdf");
  const jsPDFCtor = jspdfModule.jsPDF ?? jspdfModule.default?.jsPDF ?? jspdfModule.default;
  if (typeof jsPDFCtor !== "function") {
    throw new Error("jsPDF could not be loaded. Re-run npm install and try again.");
  }
  const doc = new jsPDFCtor({ unit: "mm", format: "a4", orientation: "portrait" });

  const isProduction = invoice.invoice_kind === "production";
  const isTechpack = isTechpackInvoice(invoice.invoice_kind);
  const billTo = billingLines(
    parseBilling((client as unknown as { billing_details?: unknown }).billing_details),
    client.name,
  );
  // Sampling and tech pack invoices get the photo column as well, but
  // only when a line actually has a picture.
  const hasPhotos = !isProduction && inlinedItems.some((li) => !!li.image_url);
  const deposit = invoice.deposit_percent ?? 100;
  const code = exp?.currency ?? BASE_CURRENCY;
  const t = (amount: number) => formatAmount(amount, code, { pdf: true });
  const projectTotal = convertedSum(inlinedItems.map((li) => li.amount_usd), exp);
  const dueNow = shareOf(projectTotal, deposit);
  const balanceLater = Math.round((projectTotal - dueNow) * 100) / 100;
  const grandTotal = isProduction ? dueNow : projectTotal;
  const date = new Date(invoice.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const titleStr = invoice.title ?? (isProduction
    ? `Production Invoice`
    : isTechpack ? TECHPACK_INVOICE_TITLE : `Sampling Invoice – Round ${invoice.round}`);
  const dueLabel = isProduction && deposit < 100 ? `DUE NOW (${deposit}% DEPOSIT)` : "TOTAL DUE";

  const rightEdge = MARGIN + CONTENT_W;
  let y = MARGIN + 5;

  // ── Title + meta (left)
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(29, 29, 31);
  doc.text(titleStr, MARGIN, y);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(136, 136, 136);
  doc.text(`${client.name} · ${date}`, MARGIN, y + 6);

  // ── Total due (right)
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.setTextColor(170, 170, 170);
  doc.text(dueLabel, rightEdge, y - 4, { align: "right" });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.setTextColor(29, 29, 31);
  doc.text(t(grandTotal), rightEdge, y + 3, { align: "right" });

  if (isProduction && deposit < 100) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(136, 136, 136);
    doc.text(`of ${t(projectTotal)} project total`, rightEdge, y + 8, { align: "right" });
  }

  y += 18;

  // ── Bill to (left, under the client line)
  // Drawn after the total on purpose: the total is positioned off the
  // title's own y, and letting this block move it would drop the biggest
  // figure on the invoice halfway down the page.
  if (billTo.length > 0) {
    let by = MARGIN + 5 + 13;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.setTextColor(170, 170, 170);
    doc.text("BILL TO", MARGIN, by);
    by += 4.5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(51, 51, 51);
    for (const line of billTo) {
      doc.text(line, MARGIN, by);
      by += 4;
    }
    // Only ever pushes down, never pulls the rest of the page up.
    y = Math.max(y, by + 4);
  }

  // ── Notes
  if (invoice.notes) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(85, 85, 85);
    const noteLines = doc.splitTextToSize(invoice.notes, CONTENT_W);
    doc.text(noteLines, MARGIN, y);
    y += noteLines.length * 4 + 4;
  }

  // ── Items table
  // Column layout
  const cols = isProduction
    ? [
        { label: "#",          x: MARGIN,           w: 8,   align: "left"  as const },
        { label: "PHOTO",      x: MARGIN + 8,       w: 26,  align: "left"  as const },
        { label: "ITEM",       x: MARGIN + 34,      w: 76,  align: "left"  as const },
        { label: "QTY",        x: MARGIN + 110,     w: 22,  align: "right" as const },
        { label: "UNIT PRICE", x: MARGIN + 132,     w: 22,  align: "right" as const },
        { label: "LINE TOTAL", x: MARGIN + 154,     w: 26,  align: "right" as const },
      ]
    : [
        { label: "#",      x: MARGIN,         w: 8,   align: "left"  as const },
        // The photo column only exists when there is a photo, and keeps
        // its slot at zero width when there is not, so everything below
        // can go on addressing these by position.
        { label: "",       x: MARGIN + 8,     w: hasPhotos ? 26 : 0, align: "left" as const },
        // A tech pack quote has no delivery dates on it, so the item
        // name gets the room the date column would have taken.
        { label: "ITEM",   x: MARGIN + 8 + (hasPhotos ? 26 : 0), w: (isTechpack ? 142 : 110) - (hasPhotos ? 26 : 0), align: "left" as const },
        { label: isTechpack ? "" : "DATE", x: MARGIN + (isTechpack ? 150 : 118), w: isTechpack ? 0 : 32, align: "left" as const },
        { label: "AMOUNT", x: MARGIN + 150,   w: 30,  align: "right" as const },
      ];

  // Header bar
  doc.setFillColor(245, 245, 247);
  doc.rect(MARGIN, y, CONTENT_W, 7, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.setTextColor(136, 136, 136);
  cols.forEach((c) => {
    const tx = c.align === "right" ? c.x + c.w - 2 : c.x + 2;
    doc.text(c.label, tx, y + 5, { align: c.align });
  });
  y += 7;

  // Rows
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setDrawColor(238, 238, 238);

  const ROW_PADDING = 3;
  for (let i = 0; i < inlinedItems.length; i++) {
    const li = inlinedItems[i];
    const photoSize = 22;
    const baseRowH = isProduction || hasPhotos ? photoSize + ROW_PADDING * 2 : 11;

    // Pre-measure the name + subtitle to allow taller rows when needed.
    const nameCol = isProduction ? cols[2] : cols[2];
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    const nameLines = doc.splitTextToSize(li.name, nameCol.w - 4);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    const subtitleText = [li.category, li.project_name].filter(Boolean).join(" · ");
    const subtitleLines = subtitleText ? doc.splitTextToSize(subtitleText, nameCol.w - 4) : [];
    const measuredTextH = nameLines.length * 4.5 + subtitleLines.length * 3.5 + 2;
    const rowH = Math.max(baseRowH, measuredTextH + ROW_PADDING * 2);

    // Page break check
    if (y + rowH > PAGE_H - MARGIN - 50) {
      doc.addPage();
      y = MARGIN + 5;
    }

    // Row background (alternating)
    if (i % 2 === 1) {
      doc.setFillColor(249, 249, 247);
      doc.rect(MARGIN, y, CONTENT_W, rowH, "F");
    }

    // Index
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(136, 136, 136);
    doc.text(String(i + 1), cols[0].x + cols[0].w - 2, y + rowH / 2 + 1, { align: "right" });

    // Photo — production always, the others when a line has one
    if (isProduction || hasPhotos) {
      const photoX = cols[1].x + 2;
      const photoY = y + (rowH - photoSize) / 2;
      if (li.image_url) {
        try {
          const fitted = fitWithin(
            { x: photoX, y: photoY, w: photoSize, h: photoSize },
            (li as { _natural?: { width: number; height: number } | null })._natural ?? null,
          );
          doc.addImage(li.image_url, detectImageFormat(li.image_url), fitted.x, fitted.y, fitted.w, fitted.h);
          doc.setDrawColor(229, 229, 229);
          doc.rect(photoX, photoY, photoSize, photoSize);
        } catch {
          // Image failed to decode — fall through to placeholder
          doc.setDrawColor(221, 221, 221);
          doc.setLineDashPattern([1, 1], 0);
          doc.rect(photoX, photoY, photoSize, photoSize);
          doc.setLineDashPattern([], 0);
        }
      } else {
        doc.setDrawColor(221, 221, 221);
        doc.setLineDashPattern([1, 1], 0);
        doc.rect(photoX, photoY, photoSize, photoSize);
        doc.setLineDashPattern([], 0);
      }
    }

    // Name + subtitle
    const textTop = y + ROW_PADDING + 4;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(29, 29, 31);
    doc.text(nameLines, nameCol.x + 2, textTop);

    if (subtitleLines.length > 0) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(136, 136, 136);
      doc.text(subtitleLines, nameCol.x + 2, textTop + nameLines.length * 4.5 + 0.5);
    }

    // Numeric columns
    if (isProduction) {
      const midY = y + rowH / 2 + 1;
      const qtyStr = li.qty != null ? li.qty.toLocaleString() : "—";
      const unitStr = li.unit_price_usd != null ? m(li.unit_price_usd) : "—";
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(29, 29, 31);
      doc.text(qtyStr, cols[3].x + cols[3].w - 2, midY, { align: "right" });
      doc.text(unitStr, cols[4].x + cols[4].w - 2, midY, { align: "right" });
      doc.setFont("helvetica", "bold");
      doc.text(m(li.amount_usd), cols[5].x + cols[5].w - 2, midY, { align: "right" });
    } else {
      const midY = y + rowH / 2 + 1;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(85, 85, 85);
      if (!isTechpack) {
        const dateStr = li.expected_date ? new Date(li.expected_date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—";
        doc.text(dateStr, cols[3].x + 2, midY);
      }
      doc.setFont("helvetica", "bold");
      doc.setTextColor(29, 29, 31);
      doc.text(m(li.amount_usd), cols[4].x + cols[4].w - 2, midY, { align: "right" });
    }

    // Row separator
    doc.setDrawColor(238, 238, 238);
    doc.line(MARGIN, y + rowH, MARGIN + CONTENT_W, y + rowH);
    y += rowH;
  }

  y += 3;

  // ── Totals breakdown
  function totalsLine(label: string, value: string, opts: { highlight?: boolean; bold?: boolean; small?: boolean } = {}) {
    const h = opts.small ? 8 : 9;
    if (opts.highlight) {
      doc.setFillColor(255, 248, 230);
      doc.rect(MARGIN, y, CONTENT_W, h, "F");
    }
    doc.setFont("helvetica", opts.bold ? "bold" : "normal");
    doc.setFontSize(opts.small ? 8 : 10);
    doc.setTextColor(opts.highlight ? 58 : (opts.bold ? 29 : 85), opts.highlight ? 41 : (opts.bold ? 29 : 85), opts.highlight ? 0 : (opts.bold ? 31 : 85));
    doc.text(label, MARGIN + 3, y + h - 2.5);
    doc.setFont("helvetica", "bold");
    doc.text(value, MARGIN + CONTENT_W - 3, y + h - 2.5, { align: "right" });
    doc.setDrawColor(238, 238, 238);
    doc.line(MARGIN, y + h, MARGIN + CONTENT_W, y + h);
    y += h;
  }

  if (isProduction) {
    totalsLine("Project total", t(projectTotal));
    if (deposit < 100) {
      totalsLine(`Due now (${deposit}% deposit)`, t(dueNow), { highlight: true, bold: true });
      totalsLine(`Balance (${100 - deposit}%) — invoiced later`, t(balanceLater), { small: true });
    } else {
      totalsLine("Total due", t(projectTotal), { bold: true });
    }
  } else {
    totalsLine("Total", t(grandTotal), { bold: true });
  }

  const note = rateNote(exp);
  if (note) {
    y += 4;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(85, 85, 85);
    const noteLines = doc.splitTextToSize(note, CONTENT_W);
    doc.text(noteLines, MARGIN, y);
    y += noteLines.length * 4;
  }

  y += 4;

  // ── Bank details + Terms (side by side)
  const payInto = agencySettings.bank_accounts.filter(bankAccountHasDetail);
  const hasBank = payInto.length > 0;
  const hasTerms = !!agencySettings.invoice_terms;

  if (hasBank || hasTerms) {
    const colCount = (hasBank ? 1 : 0) + (hasTerms ? 1 : 0);
    const colW = (CONTENT_W - (colCount - 1) * 4) / colCount;
    let colX = MARGIN;

    const drawBox = (title: string, contentFn: (boxY: number) => number, x: number) => {
      const boxYStart = y;
      const innerY = contentFn(boxYStart + 8);
      const boxH = innerY - boxYStart + 4;
      doc.setDrawColor(229, 229, 229);
      doc.rect(x, boxYStart, colW, boxH);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7);
      doc.setTextColor(170, 170, 170);
      doc.text(title.toUpperCase(), x + 4, boxYStart + 5);
      return boxH;
    };

    let bankH = 0, termsH = 0;
    if (hasBank) {
      // One sub-block per account, each under its own heading. The box
      // title changes when there is more than one, because "BANK
      // DETAILS" over two accounts reads as one account typed twice.
      bankH = drawBox(payInto.length > 1 ? "PAY INTO WHICHEVER SUITS YOU" : "BANK DETAILS", (boxY) => {
        let yy = boxY;
        payInto.forEach((acct, idx) => {
          if (idx > 0) {
            yy += 1.5;
            doc.setDrawColor(240, 240, 240);
            doc.line(colX + 4, yy, colX + colW - 4, yy);
            yy += 4.5;
          }
          if (payInto.length > 1) {
            doc.setFont("helvetica", "bold");
            doc.setFontSize(7.5);
            doc.setTextColor(120, 120, 120);
            doc.text(bankAccountHeading(acct, idx, payInto.length), colX + 4, yy);
            yy += 4.5;
          }
          for (const [label, val] of bankAccountRows(acct)) {
            doc.setFont("helvetica", "normal");
            doc.setFontSize(7);
            doc.setTextColor(170, 170, 170);
            doc.text(label, colX + 4, yy);
            doc.setFont("helvetica", "bold");
            doc.setFontSize(8);
            doc.setTextColor(51, 51, 51);
            const valLines = doc.splitTextToSize(val, colW - 30);
            doc.text(valLines, colX + 30, yy);
            yy += Math.max(4.5, valLines.length * 3.5 + 1);
          }
          const note = acct.note.trim();
          if (note) {
            doc.setFont("helvetica", "italic");
            doc.setFontSize(7);
            doc.setTextColor(140, 140, 140);
            const noteLines = doc.splitTextToSize(note, colW - 8);
            doc.text(noteLines, colX + 4, yy);
            yy += noteLines.length * 3.5 + 1;
          }
        });
        return yy;
      }, colX);
      colX += colW + 4;
    }
    if (hasTerms) {
      termsH = drawBox("TERMS & CONDITIONS", (boxY) => {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(51, 51, 51);
        const termsLines = doc.splitTextToSize(agencySettings.invoice_terms, colW - 8);
        doc.text(termsLines, colX + 4, boxY);
        return boxY + termsLines.length * 4 + 2;
      }, colX);
    }
    y += Math.max(bankH, termsH) + 6;
  }

  // ── Footer
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(170, 170, 170);
  // "Koru" without the macron, deliberately. jsPDF's built-in Helvetica
  // is WinAnsi, which has no U+014D, and it was drawing the name as
  // "KMru" on every invoice that went to a client. The HTML version
  // above keeps the macron, because a browser can render it.
  doc.text(`Generated by Koru · ${date}`, PAGE_W / 2, PAGE_H - 8, { align: "center" });

  // Build a real blob and trigger an anchor download — more reliable than
  // doc.save() across browsers and Safari in particular.
  const baseName = isProduction
    ? `Production-Invoice-Round-${invoice.round}`
    : isTechpack
      ? `Tech-Pack-Quote-Round-${invoice.round}`
      : `Sampling-Invoice-Round-${invoice.round}`;
  const safeClient = client.name.replace(/[^\w-]+/g, "_");
  const suffix = isConverted(exp) && exp ? `-${exp.currency}` : "";
  const filename = `${safeClient}-${baseName}${suffix}.pdf`;

  return { doc, filename };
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
