import { CourierRouteForm } from "@/app/recolectora/courier-route-form";
import { requireCourier } from "@/features/couriers/require-courier";

export const metadata = { title: "Mi ruta | BZRS" };

export default async function CourierRoutePage() {
  const { viewer, supabase } = await requireCourier("/recolectora/ruta");
  const { data: courier } = await supabase.from("couriers").select("municipalities,pickup_municipalities,days,time_window").eq("id", viewer.userId).single();

  return (
    <section>
      <h1 className="font-serif text-3xl tracking-tight text-stone-900">Mi ruta</h1>
      <p className="mt-2 mb-6 max-w-2xl text-sm text-stone-600">La clientela te puede pedir si entregas en su municipio y la tienda tiene un punto en un municipio donde recoges.</p>
      <CourierRouteForm
        municipalities={courier?.municipalities ?? []}
        days={courier?.days ?? []}
        timeWindow={courier?.time_window ?? ""}
        pickupMunicipalities={courier?.pickup_municipalities ?? []}
      />
    </section>
  );
}
