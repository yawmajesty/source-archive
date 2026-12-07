"use server";

import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { getAgencySupabase } from "@/lib/supabase-agency";
import { getAgencyContext } from "@/lib/agency-data";
import {
  bankAccountHasDetail,
  legacyFieldsFor,
  type BankAccount,
} from "@/lib/bank-accounts";

// Legacy agency-role gate — kept as a helper so both saveAgencySettings
// and saveBrandSettings share it. Only agency `admin` members can edit
// their agency's settings.
async function requireAgencyAdmin() {
  const ctx = await getAgencyContext();
  if (!ctx) throw new Error("Not a member of any agency");
  if (ctx.role !== "admin") throw new Error("Only admins can update settings");
  return ctx;
}

export async function updateUserRole(userId: string, role: "admin" | "team" | "maker" | "client") {
  // "client" is a legacy Clerk publicMetadata role from before agency
  // membership existed; there's no equivalent in the multi-tenant model.
  // Refuse it explicitly so callers get a clear error instead of a
  // CHECK-constraint violation from Postgres.
  if (role === "client") {
    throw new Error("The 'client' role is no longer supported for agency members");
  }
  const ctx = await requireAgencyAdmin();
  const supabase = await getAgencySupabase();
  const { error } = await supabase
    .from("agency_members")
    .update({ role })
    .eq("agency_id", ctx.agency.id)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
  revalidatePath("/settings");
}

export async function saveAgencySettings(settings: {
  bank_accounts: BankAccount[];
  invoice_terms: string;
}) {
  const ctx = await requireAgencyAdmin();
  const supabase = await getAgencySupabase();

  // An account with nothing on it would print as an empty box on every
  // invoice, so a half-filled row that was never finished is dropped
  // here rather than being made the client's problem.
  const accounts = settings.bank_accounts.filter(bankAccountHasDetail);

  const { error } = await supabase
    .from("agency_settings")
    .upsert({
      agency_id: ctx.agency.id,
      bank_accounts: accounts,
      // The first account also goes into the flat columns it used to
      // live in. Four readers still use those, and a rolled-back
      // deploy must not find an invoice with no bank details on it.
      ...legacyFieldsFor(accounts),
      invoice_terms: settings.invoice_terms,
      updated_at: new Date().toISOString(),
    }, { onConflict: "agency_id" });

  if (error) {
    // 42703 is "column does not exist": migration 059 has not been run.
    // Without this the owner gets the raw Postgres string and no idea
    // that the fix is one paste in the SQL editor.
    if (error.code === "42703" || /bank_accounts/.test(error.message)) {
      throw new Error(
        "The second account can't be saved yet — the database is still on the one-account layout. " +
        "Run migrations/059_bank_accounts.sql in Supabase, then save again.",
      );
    }
    throw new Error(error.message);
  }
  revalidatePath("/settings");
}

export async function saveBrandSettings(brand: {
  site_title: string;
  site_tagline: string;
  site_description: string;
  icon_url: string;
  wordmark_url: string;
  favicon_url: string;
  og_image_url: string;
  google_verification: string;
}) {
  const ctx = await requireAgencyAdmin();
  const supabase = await getAgencySupabase();
  const { error } = await supabase
    .from("agency_settings")
    .upsert({
      agency_id: ctx.agency.id,
      ...brand,
      updated_at: new Date().toISOString(),
    }, { onConflict: "agency_id" });
  if (error) throw new Error(error.message);
  // Revalidate the whole site so metadata / favicon changes propagate.
  revalidatePath("/", "layout");
}
