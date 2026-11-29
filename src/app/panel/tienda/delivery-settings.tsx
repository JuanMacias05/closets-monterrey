import { DeliverySettingsForm } from "@/app/panel/tienda/delivery-settings-form";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// Loads the seller's delivery options and renders the shared form. Server-side so each
// screen that shows it (store settings, new garment, edit garment) needs just one line.
export async function DeliverySettings({ sellerId, compact = false }: { sellerId: string; compact?: boolean }) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const [{ data: points }, { data: profile }] = await Promise.all([
    // Her own points (20261129000200); removed ones stay in the table, inactive.
    supabase.from("delivery_points").select("id,name,municipality,days,starts_at,ends_at")
      .eq("seller_id", sellerId).eq("active", true).order("created_at"),
    supabase.from("profiles").select("home_delivery_enabled,home_delivery_origin,home_delivery_note").eq("id", sellerId).maybeSingle(),
  ]);
  return (
    <DeliverySettingsForm
      compact={compact}
      points={points ?? []}
      homeDeliveryEnabled={profile?.home_delivery_enabled ?? false}
      homeDeliveryOrigin={profile?.home_delivery_origin ?? ""}
      homeDeliveryNote={profile?.home_delivery_note ?? ""}
    />
  );
}
