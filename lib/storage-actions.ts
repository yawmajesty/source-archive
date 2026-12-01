"use server";

import { auth } from "@clerk/nextjs/server";
import { getAgencyServiceSupabase, getAgencySupabase } from "./supabase-agency";
import { getAgencyContext } from "./agency-data";

// ─────────────────────────────────────────────────────────────
// Upload authorization.
//
// Uploads used to run straight from the browser with the client in
// lib/supabase.ts. That client is cookie-aware (createBrowserClient), so any
// browser still holding a pre-Clerk Supabase auth cookie sent that expired
// session JWT instead of the anon key, and storage rejected the write.
//
// Now the browser asks the server for a one-time signed upload token and PUTs
// the file straight to Supabase with it. No session, no cookie. The file never
// passes through this server, so the 1MB Server Action body limit doesn't
// apply and large photos still work.
//
// Server Functions are reachable by direct POST, not just through our UI, so
// this validates the bucket, the path, and (for staff-only buckets) the caller.
// ─────────────────────────────────────────────────────────────

// Buckets written by unauthenticated public surfaces: the client portal, the
// public brief form, and the token-gated factory RFQ portal.
const PUBLIC_BUCKETS = new Set(["product-media", "brief-attachments", "rfq-assets", "rfq-media", "moodboard-media", "brief-media", "portal-files", "techpack-feedback"]);

// Buckets only signed-in agency staff may write to.
const AUTHED_BUCKETS = new Set([
  "brand-assets",
  "brand-receipts",
  "shoot-media",
  "cost-receipts",
  // Pictures on the public landing page. Publicly readable, because the
  // whole point is that visitors see them, but only staff may put them
  // there — it is the one bucket whose contents are the shop window.
  "site-media",
]);

// Storage object keys reject characters that browsers and S3-style backends
// disagree about. The common real-world offender is macOS screenshots, which
// put U+202F (narrow no-break space) before AM/PM — Supabase rejects those
// keys outright with "Invalid key". NFKD folds U+202F and friends down to
// plain ASCII, then anything still outside the safe set becomes a hyphen.
//
// The caller's raw path is never trusted as the final key: the sanitized key
// is what gets signed and what the client is told to upload to, so the two
// can never disagree.
function sanitizeKey(path: string): string {
  return path
    .split("/")
    .map((segment) =>
      segment
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^A-Za-z0-9._-]+/g, "-")
        .replace(/-{2,}/g, "-")
        .replace(/^[-.]+/, "")
        .replace(/-+$/, "")
    )
    .filter(Boolean)
    .join("/");
}

export interface UploadTicket {
  bucket: string | null;
  path: string | null;
  token: string | null;
  error: string | null;
}

function reject(error: string): UploadTicket {
  return { bucket: null, path: null, token: null, error };
}

export async function createUploadTicket(bucket: string, path: string): Promise<UploadTicket> {
  const known = PUBLIC_BUCKETS.has(bucket) || AUTHED_BUCKETS.has(bucket);
  if (!known) return reject(`Uploads are not allowed to "${bucket}".`);

  // Keep the caller inside the bucket: no absolute paths, no traversal.
  if (!path || path.startsWith("/") || path.includes("..")) {
    return reject("Invalid upload path.");
  }

  // portal-files is written from two places that both key by client — the
  // client's own Files tab and the agency sharing a file back — and every
  // key is "<client id>/<name>". Holding writers to that shape keeps a
  // public, login-free bucket from becoming a file drop at any path
  // somebody invents, without costing a database call.
  //
  // Deliberately not a UUID test: client ids here are "client-<timestamp>",
  // all 27 of them, so a UUID rule would reject every real upload.
  if (bucket === "portal-files" && !/^[A-Za-z0-9_-]{3,64}\/.+/.test(path)) {
    return reject("Invalid upload path.");
  }

  if (AUTHED_BUCKETS.has(bucket)) {
    const { userId } = await auth();
    if (!userId) return reject("You must be signed in to upload this file.");
  }

  // cost-receipts holds pictures of money leaving the business, so it is the
  // one private bucket uploaded to from the browser. Two things are decided
  // here rather than taken on trust:
  //
  //   · The agency folder. The caller names "<cost id>/<file>" and the
  //     agency prefix is prepended from the session, so a member of one
  //     agency cannot write into another's folder by naming it.
  //   · That the expense exists and is theirs. The read goes through the
  //     RLS-bound client, so a member without `cost.view` sees no row and
  //     gets no token — the same answer the costs page gives them.
  let want = path;
  if (bucket === "cost-receipts") {
    const shape = /^([A-Za-z0-9_-]{3,64})\/(.+)$/.exec(path);
    if (!shape) return reject("Invalid upload path.");

    const ctx = await getAgencyContext();
    if (!ctx) return reject("You must be signed in to upload this file.");

    const db = await getAgencySupabase();
    const { data: cost } = await db
      .from("costs")
      .select("id")
      .eq("id", shape[1])
      .maybeSingle();
    if (!cost) return reject("That entry no longer exists.");

    want = `${ctx.agency.id}/${path}`;
  }

  const key = sanitizeKey(want);
  if (!key) return reject("Invalid upload path.");

  const supabase = getAgencyServiceSupabase();
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUploadUrl(key, { upsert: true });

  if (error || !data) return reject(error?.message ?? "Could not authorize the upload.");
  return { bucket, path: data.path, token: data.token, error: null };
}
