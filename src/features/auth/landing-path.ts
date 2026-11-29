import type { SupabaseClient } from "@supabase/supabase-js";

// Where a login lands when no ?next= was given: sellers and admins on the panel (which also
// explains a pending or suspended store), couriers on their deliveries, everyone else on her
// account. Filtered by the account's own id: a seller can also read the buyer rows of people
// who reserved from her.
export async function landingPathFor(supabase: SupabaseClient, userId: string | undefined) {
  if (!userId) return "/cuenta";
  const [{ data: store }, { data: admin }, { data: courier }] = await Promise.all([
    supabase.from("profiles").select("id").eq("id", userId).maybeSingle(),
    supabase.from("admins").select("user_id").eq("user_id", userId).maybeSingle(),
    supabase.from("couriers").select("id").eq("id", userId).maybeSingle(),
  ]);
  return store || admin ? "/panel" : courier ? "/recolectora" : "/cuenta";
}
