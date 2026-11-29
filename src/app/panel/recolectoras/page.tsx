import Link from "next/link";
import { redirect } from "next/navigation";
import { CourierCard } from "@/components/couriers/courier-card";
import { getCourierDirectory } from "@/features/couriers/directory";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata = { title: "Recolección | BZRS" };

// The verified couriers who collect at the seller's own fixed points: the ones her buyers can
// pick at checkout. Verifying couriers is the admin's page (/panel/admin/recolectoras).
export default async function SellerCouriersPage() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/login?reason=configuration");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: pointRows }, couriers] = await Promise.all([
    supabase.from("delivery_points").select("id,name,municipality").eq("seller_id", user.id).eq("active", true),
    getCourierDirectory(),
  ]);
  const myPoints = (pointRows ?? []) as { id: string; name: string; municipality: string | null }[];
  // Same rule as checkout (quote_delivery): she collects in a municipality where I have a point.
  const pointsFor = (pickup: string[]) => myPoints.filter((point) => point.municipality && pickup.includes(point.municipality));
  const atMyPoints = couriers.filter((courier) => pointsFor(courier.pickupMunicipalities).length > 0);

  return (
    <section>
      <div className="border-b border-stone-200 pb-5">
        <h1 className="font-serif text-3xl tracking-tight text-stone-900">Recolección</h1>
        <p className="mt-2 max-w-2xl text-sm text-stone-600">
          Recolección verificada que recoge en los municipios de tus puntos. Tu clientela puede pedirle que le lleve su pedido; quien recolecta acepta o rechaza, y lo ves en Apartados.
        </p>
      </div>
      {myPoints.length === 0 ? (
        <p className="py-6 text-sm text-stone-600">
          Todavía no tienes puntos de entrega. <Link href="/panel/tienda" className="text-pine underline underline-offset-4">Agrega tus puntos en Mi bazar</Link> para que la recolección pueda llevarse tus pedidos.
        </p>
      ) : atMyPoints.length === 0 ? (
        <p className="py-6 text-sm text-stone-600">Nadie con recolección verificada recoge todavía en los municipios de tus puntos ({[...new Set(myPoints.map((point) => point.municipality))].join(", ")}).</p>
      ) : (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2">
          {atMyPoints.map((courier) => (
            <li key={courier.id} className="space-y-1">
              <CourierCard courier={courier} />
              <p className="px-1 text-xs text-stone-600">
                Puede recoger en tus puntos: {pointsFor(courier.pickupMunicipalities).map((point) => point.name).join(", ")}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
