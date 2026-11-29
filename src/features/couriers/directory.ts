import "server-only";

import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type CourierCard = {
  id: string; fullName: string; municipalities: string[]; days: number[]; timeWindow: string | null;
  // Where she collects from sellers (20261129000200): she fits a seller with a point there.
  feeMxn: number; pickupMunicipalities: string[]; deliveries: number; rating: number | null;
};

// Approved couriers with where they collect and public stats. Cached per request: the
// catalog sidebar, the directory and the cart all read it.
export const getCourierDirectory = cache(async (): Promise<CourierCard[]> => {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const [{ data: couriers }, { data: stats }] = await Promise.all([
    supabase.from("couriers").select("id,full_name,municipalities,pickup_municipalities,days,time_window,fee_mxn").eq("status", "approved").order("full_name"),
    supabase.rpc("courier_stats"),
  ]);
  const statsById = new Map(((stats ?? []) as { courier_id: string; deliveries: number; rating: number | null }[]).map((row) => [row.courier_id, row]));
  return (couriers ?? []).map((courier) => {
    const stat = statsById.get(courier.id);
    return {
      id: courier.id, fullName: courier.full_name, municipalities: courier.municipalities ?? [], days: courier.days ?? [],
      timeWindow: courier.time_window, feeMxn: courier.fee_mxn,
      pickupMunicipalities: courier.pickup_municipalities ?? [],
      deliveries: stat?.deliveries ?? 0, rating: stat?.rating === null || stat?.rating === undefined ? null : Number(stat.rating),
    };
  });
});
