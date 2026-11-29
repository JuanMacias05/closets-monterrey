import "server-only";

import { getCourierDirectory } from "@/features/couriers/directory";
import { formatPointLabel, type DeliveryPointDetails } from "@/features/delivery/delivery-point";
import { feesFromOrigin, type ZoneRateRow } from "@/features/delivery/zone-rates";
import type { SellerDeliveryOptions } from "@/features/shop/checkout-steps";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type SellerDeliverySettings = {
  id: string;
  home_delivery_enabled: boolean;
  home_delivery_origin: string | null;
  home_delivery_note: string | null;
};

// Each seller's delivery options for the checkout's delivery step: her own points (with
// municipality, days and hours), home delivery priced from her origin, and the couriers who
// collect in a municipality where she has a point. Shared by
// the cart (reserving) and /cuenta (choosing again after a courier says no), so both offer
// exactly what the reservation functions accept.
export async function getSellerDeliveryOptions(sellers: readonly SellerDeliverySettings[]): Promise<Map<string, SellerDeliveryOptions>> {
  const result = new Map<string, SellerDeliveryOptions>();
  const supabase = await createSupabaseServerClient();
  if (!supabase || sellers.length === 0) return result;

  const sellerIds = [...new Set(sellers.map((seller) => seller.id))];
  // Home delivery is priced from each seller's origin to the buyer's municipality; she picks the
  // municipality on screen, so every destination from those origins comes along.
  const origins = [...new Set(sellers.map((seller) => seller.home_delivery_origin).filter((origin): origin is string => origin !== null))];
  const [{ data: pointRows }, { data: rateRows }, couriers] = await Promise.all([
    supabase.from("seller_delivery_points").select("seller_id,point:delivery_points(id,name,municipality,days,starts_at,ends_at,active,created_at)").in("seller_id", sellerIds),
    origins.length
      ? supabase.from("delivery_zone_rates").select("origin_municipality,destination_municipality,fee_mxn").in("origin_municipality", origins)
      : Promise.resolve({ data: [] as ZoneRateRow[] }),
    getCourierDirectory(),
  ]);

  type Point = DeliveryPointDetails & { id: string; active: boolean; created_at: string };
  type PointRow = { seller_id: string; point: Point | null };
  const pointsBySeller = new Map<string, Point[]>();
  for (const row of (pointRows ?? []) as unknown as PointRow[]) {
    // A removed point is only unlinked and deactivated; the active check is belt and braces.
    if (!row.point?.active) continue;
    pointsBySeller.set(row.seller_id, [...(pointsBySeller.get(row.seller_id) ?? []), row.point]);
  }
  const rates = (rateRows ?? []) as ZoneRateRow[];

  for (const seller of sellers) {
    const points = (pointsBySeller.get(seller.id) ?? []).toSorted((a, b) => a.created_at.localeCompare(b.created_at));
    result.set(seller.id, {
      // The label carries municipality, days and hours: the buyer picks knowing when to go.
      points: points.map((point) => ({ id: point.id, name: formatPointLabel(point) })),
      // Without an origin there is nothing to price from, so it isn't offered (the reservation
      // functions refuse it too).
      homeDelivery: seller.home_delivery_enabled && seller.home_delivery_origin
        ? { origin: seller.home_delivery_origin, note: seller.home_delivery_note, feesByMunicipality: feesFromOrigin(rates, seller.home_delivery_origin) }
        : null,
      // A courier fits this seller only if she collects in a municipality where the seller has a
      // point (the same rule quote_delivery enforces).
      couriers: couriers
        .filter((courier) => points.some((point) => point.municipality && courier.pickupMunicipalities.includes(point.municipality)))
        .map((courier) => ({
          id: courier.id, fullName: courier.fullName, municipalities: courier.municipalities, feeMxn: courier.feeMxn,
          // Only the seller's points she reaches: that is where she would collect.
          pointNames: points.filter((point) => point.municipality && courier.pickupMunicipalities.includes(point.municipality)).map((point) => point.name),
          days: courier.days, timeWindow: courier.timeWindow, rating: courier.rating, deliveries: courier.deliveries,
        })),
    });
  }
  return result;
}
