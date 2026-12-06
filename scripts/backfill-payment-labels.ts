// ─────────────────────────────────────────────────────────────
// Relabel the Stripe payments already in the books, and attach the
// invoice each one paid.
//
// Every payment the webhook recorded before it learned how to name
// things reads "Stripe payment · invoice <uuid>". This gives each one
// the name a person would use and files a copy of the invoice with it,
// so the back catalogue reads the same as everything recorded from now
// on.
//
//   node <bundle>              dry run — prints what it would change
//   node <bundle> --apply      writes
//
// Dry run by default because these are financial records. --apply
// writes the originals to scripts/.backfill-payment-labels.json first,
// so every description can be put back exactly as it was.
//
// Safe to re-run: a payment that already reads properly is skipped, and
// a cost that already has an invoice attached is not given a second one.
// ─────────────────────────────────────────────────────────────

import { createClient } from "@supabase/supabase-js";
import { writeFileSync } from "fs";
import { paymentDescription, isUnlabelledPayment } from "../lib/payment-label";
import { attachInvoiceToCost } from "../lib/invoice-attach";

const APPLY = process.argv.includes("--apply");
const BACKUP = "scripts/.backfill-payment-labels.json";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false } },
);

interface CostRow {
  id: string;
  agency_id: string;
  client_id: string | null;
  description: string | null;
  amount: number;
  date_paid: string | null;
  source_ref: string | null;
}

/** The webhook wrote the invoice id into the description. That is the only place it is. */
function invoiceIdFrom(description: string | null): string | null {
  const m = /invoice ([0-9a-f-]{36})/i.exec(String(description ?? ""));
  return m ? m[1] : null;
}

async function main() {
  console.log(APPLY ? "APPLYING changes\n" : "DRY RUN — nothing will be written\n");

  const { data: costRows, error } = await supabase
    .from("costs")
    .select("id, agency_id, client_id, description, amount, date_paid, source_ref")
    .like("source_ref", "stripe_session:%")
    .order("date_paid", { ascending: false });

  if (error) throw new Error(error.message);
  const costs = (costRows ?? []) as CostRow[];

  const todo = costs.filter((c) => isUnlabelledPayment(c.description));
  console.log(`${costs.length} Stripe payments, ${todo.length} unlabelled\n`);
  if (todo.length === 0) return;

  const backup: Array<{ id: string; description: string | null }> = [];
  let relabelled = 0;
  let attachedCount = 0;
  const problems: string[] = [];

  for (const cost of todo) {
    const invoiceId = invoiceIdFrom(cost.description);
    if (!invoiceId) {
      problems.push(`${cost.id}: no invoice id in the description`);
      continue;
    }

    const { data: invRow } = await supabase
      .from("sampling_invoices")
      .select("id, title, round, invoice_kind, client_id")
      .eq("id", invoiceId)
      .maybeSingle();

    if (!invRow) {
      problems.push(`${cost.id}: invoice ${invoiceId.slice(0, 8)} no longer exists`);
      continue;
    }
    const inv = invRow as { id: string; title: string | null; round: number | null; invoice_kind: string | null; client_id: string };

    const { data: clientRow } = await supabase
      .from("clients")
      .select("name")
      .eq("id", cost.client_id ?? inv.client_id)
      .maybeSingle();

    const description = paymentDescription({
      clientName: (clientRow as { name: string } | null)?.name,
      invoiceId: inv.id,
      title: inv.title,
      round: inv.round,
      kind: inv.invoice_kind,
    });

    // Does it already have something attached? Do not pile up copies.
    const { data: existing } = await supabase.storage
      .from("cost-receipts")
      .list(`${cost.agency_id}/${cost.id}`, { limit: 10 });
    const already = (existing ?? []).length > 0;

    console.log(`  ${cost.date_paid}  $${Number(cost.amount).toFixed(2)}`);
    console.log(`    was: ${cost.description}`);
    console.log(`    now: ${description}`);
    console.log(`    invoice: ${already ? "already has an attachment, skipping" : APPLY ? "attaching…" : "would attach"}`);

    if (!APPLY) {
      console.log("");
      continue;
    }

    backup.push({ id: cost.id, description: cost.description });

    const { error: upErr } = await supabase
      .from("costs")
      .update({ description })
      .eq("id", cost.id);

    if (upErr) {
      problems.push(`${cost.id}: ${upErr.message}`);
      console.log(`    FAILED: ${upErr.message}\n`);
      continue;
    }
    relabelled++;

    if (!already) {
      const res = await attachInvoiceToCost(supabase, {
        agencyId: cost.agency_id,
        costId: cost.id,
        invoiceId: inv.id,
      });
      if (res.ok) {
        attachedCount++;
        console.log(`    attached: ${res.path?.split("/").pop()}`);
      } else {
        problems.push(`${cost.id}: attachment failed — ${res.error}`);
        console.log(`    attachment FAILED: ${res.error}`);
      }
    }
    console.log("");
  }

  if (APPLY) {
    writeFileSync(BACKUP, JSON.stringify(backup, null, 2));
    console.log(`Relabelled ${relabelled}, attached ${attachedCount}.`);
    console.log(`Original descriptions saved to ${BACKUP}`);
  }

  if (problems.length > 0) {
    console.log(`\n${problems.length} problem(s):`);
    for (const p of problems) console.log(`  - ${p}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
