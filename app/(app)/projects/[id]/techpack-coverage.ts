import { getAgencyContext } from "@/lib/agency-data";
import { getAgencySupabase } from "@/lib/supabase-agency";

/**
 * Which styles in a collection already have a tech pack.
 *
 * The gallery's "No tech pack" chip needs this, and a product row does
 * not carry it: packs live in product_techpacks, one row per version.
 * One query for the whole collection rather than one per card.
 *
 * A superseded pack still counts as having one — the style is not
 * missing a pack, it has a newer one somewhere. The place to chase a
 * stale version is the style's own page, not a warning chip on a
 * gallery card.
 */
export async function techpackCoverage(productIds: string[]): Promise<Set<string>> {
  if (productIds.length === 0) return new Set();

  const ctx = await getAgencyContext();
  if (!ctx) return new Set();

  const supabase = await getAgencySupabase();
  const { data, error } = await supabase
    .from("product_techpacks")
    .select("product_id")
    .in("product_id", productIds);

  if (error || !data) return new Set();
  return new Set((data as Array<{ product_id: string }>).map((r) => r.product_id));
}
