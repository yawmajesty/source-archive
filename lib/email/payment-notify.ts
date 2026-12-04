// ─────────────────────────────────────────────────────────────
// Telling the team an invoice has been paid.
//
// Called from both places money can arrive — the Stripe webhook and the
// hand-marked status change in the Invoices page — so the two can never
// drift into saying different things, or into one of them saying nothing.
//
// Swallows its own failures, like the other notifiers here. A payment
// that has genuinely landed must not be rolled back because Resend had a
// bad minute; the receipt is a courtesy on top of the real work, and the
// log line is there for when one goes missing.
// ─────────────────────────────────────────────────────────────

import { sendAll } from "./send";
import { paymentReceived } from "./templates";
import { getAgencyServiceSupabase } from "@/lib/supabase-agency";
import { buildPublicUrl } from "@/lib/url";
import {
  formatPaidAt,
  formatUsd,
  invoiceDescription,
  paymentMethodLine,
  paymentReceiptRecipients,
  paymentSubject,
  type PaymentFacts,
} from "@/lib/payment-receipt";

export async function notifyPaymentReceived(
  agencyId: string,
  facts: PaymentFacts,
): Promise<void> {
  try {
    // The nominated address is only the fallback for other agencies —
    // Source Archive's own list is named in lib/payment-receipt.ts.
    const supabase = getAgencyServiceSupabase();
    const { data } = await supabase
      .from("agency_settings")
      .select("notification_email")
      .eq("agency_id", agencyId)
      .maybeSingle();
    const nominated =
      (data as { notification_email: string | null } | null)?.notification_email ?? null;

    const to = paymentReceiptRecipients(agencyId, nominated);
    if (to.length === 0) {
      console.warn("[payment] nobody to send the receipt to for agency", agencyId);
      return;
    }

    const built = paymentReceived({
      subject: paymentSubject(facts),
      clientName: facts.clientName,
      description: invoiceDescription(facts),
      amount: formatUsd(facts.amountUsd),
      methodLine: paymentMethodLine(facts),
      paidAt: formatPaidAt(facts.paidAt),
      url: buildPublicUrl("/invoices"),
    });

    await sendAll(
      to.map((address) => ({
        agencyId,
        to: address,
        subject: built.subject,
        html: built.html,
        text: built.text,
        template: "payment_received" as const,
        relatedType: "client" as const,
        relatedId: facts.invoiceId,
      })),
    );
  } catch (err) {
    console.error("[payment] receipt failed to send:", err);
  }
}
