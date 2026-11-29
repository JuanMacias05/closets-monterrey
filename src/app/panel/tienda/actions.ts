"use server";

import { revalidatePath } from "next/cache";
import { normalizePhoneE164 } from "@/features/auth/phone-number";
import { isKnownMunicipality } from "@/features/delivery/zone-rates";
import { cleanCardNumber, isValidCardNumber } from "@/features/store/card-number";
import { isValidClabe } from "@/features/store/clabe";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type StoreSettingsInput = {
  storeName: string;
  avatarPath: string | null;
  whatsapp: string;
  clabe: string;
  // 10 or 20; optional so older callers keep the current value.
  depositPercent?: number;
  // Card for cash deposits at OXXO; "" removes it, undefined keeps the current value.
  oxxoCard?: string;
};

export async function saveStoreSettings(input: StoreSettingsInput) {
  if (
    !input ||
    typeof input.storeName !== "string" ||
    (input.avatarPath !== null && typeof input.avatarPath !== "string") ||
    typeof input.whatsapp !== "string" ||
    typeof input.clabe !== "string" ||
    (input.depositPercent !== undefined && ![10, 20].includes(input.depositPercent)) ||
    (input.oxxoCard !== undefined && typeof input.oxxoCard !== "string")
  ) {
    return { ok: false as const, error: "Los datos de la tienda no son válidos." };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false as const, error: "No está configurada la conexión con Supabase." };

  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) return { ok: false as const, error: "Inicia sesión para guardar tu tienda." };

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role,status,avatar_path")
    .eq("id", authData.user.id)
    .maybeSingle();
  if (profileError || !profile || profile.status !== "approved" || !["seller", "admin"].includes(profile.role)) {
    return { ok: false as const, error: "Tu cuenta no tiene permiso para editar esta tienda." };
  }

  const storeName = input.storeName.trim();
  if (!storeName || storeName.length > 80) {
    return { ok: false as const, error: "El nombre debe tener entre 1 y 80 caracteres." };
  }

  const whatsapp = input.whatsapp.trim() ? normalizePhoneE164(input.whatsapp) : null;
  if (input.whatsapp.trim() && !whatsapp) {
    return { ok: false as const, error: "Escribe un WhatsApp válido con código de país o con 10 dígitos de México." };
  }

  const clabeInput = input.clabe.trim();
  const clabe = clabeInput || null;
  if (clabe && !isValidClabe(clabe)) {
    return { ok: false as const, error: "La CLABE debe tener 18 dígitos y un dígito verificador válido." };
  }

  const oxxoCard = input.oxxoCard === undefined ? undefined : cleanCardNumber(input.oxxoCard) || null;
  if (oxxoCard && !isValidCardNumber(oxxoCard)) {
    return { ok: false as const, error: "La tarjeta para OXXO debe tener 16 dígitos; revisa que esté bien escrita." };
  }

  const avatarPath = input.avatarPath?.trim() || null;
  const avatarPrefix = `sellers/${authData.user.id}/avatar/`;
  if (avatarPath && avatarPath !== profile.avatar_path && (!avatarPath.startsWith(avatarPrefix) || !/^sellers\/[0-9a-f-]+\/avatar\/[0-9a-f-]+\.jpg$/i.test(avatarPath))) {
    return { ok: false as const, error: "La ruta de la foto de tienda no es válida." };
  }

  const { error: updateProfileError } = await supabase
    .from("profiles")
    .update({ store_name: storeName, avatar_path: avatarPath, ...(input.depositPercent !== undefined ? { deposit_percent: input.depositPercent } : {}) })
    .eq("id", authData.user.id);
  if (updateProfileError) return { ok: false as const, error: "No pudimos guardar el nombre y la foto de tu tienda." };

  const { error: updateSettingsError } = await supabase
    .from("seller_private_settings")
    .update({ whatsapp_e164: whatsapp, clabe, ...(oxxoCard !== undefined ? { oxxo_card: oxxoCard } : {}) })
    .eq("seller_id", authData.user.id);
  if (updateSettingsError) return { ok: false as const, error: "No pudimos guardar el WhatsApp y tus datos de pago." };


  if (profile.avatar_path && profile.avatar_path !== avatarPath && profile.avatar_path.startsWith(avatarPrefix)) {
    const paths = [profile.avatar_path];
    const { data, error: removeError } = await supabase.storage.from("product-images").remove(paths);
    if (removeError || (data?.length ?? 0) !== paths.length) {
      console.error("No se pudo borrar la foto anterior de la tienda.", removeError ?? { requested: paths.length, removed: data?.length ?? 0 });
    }
  }

  revalidatePath("/");
  revalidatePath("/panel/tienda");
  return { ok: true as const };
}

// origin: the municipality she ships from ("" = not chosen). There is no fee here any more:
// home delivery is priced from the zone rates admins manage (20261123000100). Her points are
// saved one by one (addDeliveryPoint / removeDeliveryPoint), not here.
type DeliverySettingsInput = { homeDelivery: boolean; origin: string; homeNote: string };

// Where a seller delivers. Store-wide, not per garment: it applies to every piece she lists.
// Editable from "Editar tienda" and from each garment's edit screen, where sellers look for it.
export async function saveDeliverySettings(input: DeliverySettingsInput) {
  if (!input || typeof input.homeDelivery !== "boolean" || typeof input.origin !== "string" || typeof input.homeNote !== "string"
    || (input.origin !== "" && !isKnownMunicipality(input.origin))) {
    return { ok: false as const, error: "Las opciones de entrega no son válidas." };
  }
  // Without an origin there is no rate to price the buyer's shipping from.
  if (input.homeDelivery && !input.origin) return { ok: false as const, error: "Elige desde qué municipio envías para ofrecer envío a domicilio." };

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false as const, error: "No está configurada la conexión con Supabase." };
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) return { ok: false as const, error: "Inicia sesión para guardar tus entregas." };
  const sellerId = authData.user.id;

  const { error: profileError } = await supabase.from("profiles").update({
    home_delivery_enabled: input.homeDelivery,
    home_delivery_origin: input.origin || null,
    home_delivery_note: input.homeNote.trim().slice(0, 200) || null,
  }).eq("id", sellerId);
  if (profileError) return { ok: false as const, error: "No pudimos guardar el envío a domicilio." };

  revalidateDelivery();
  return { ok: true as const };
}

function revalidateDelivery() {
  revalidatePath("/panel/tienda");
  revalidatePath("/carrito");
  revalidatePath("/");
}

const POINT_ERRORS: Record<string, string> = {
  invalid_place: "Escribe el lugar (2 a 80 caracteres), por ejemplo \"Galerías Monterrey, entrada Liverpool\".",
  invalid_municipality: "Elige el municipio del punto.",
  invalid_days: "Marca al menos un día.",
  invalid_hours: "La hora de inicio debe ser antes que la de fin.",
  too_many_points: "Puedes tener hasta 10 puntos. Quita uno para agregar otro.",
  not_a_seller: "Solo las tiendas pueden agregar puntos de entrega.",
};

export type DeliveryPointInput = { place: string; municipality: string; days: number[]; startsAt: string; endsAt: string };

// One of the seller's own points (20261129000200): where, municipality, days and hours. The
// database checks every field again (add_my_delivery_point); this gives the clear message first.
export async function addDeliveryPoint(input: DeliveryPointInput) {
  const time = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (!input || typeof input.place !== "string" || typeof input.municipality !== "string" || !Array.isArray(input.days)
    || typeof input.startsAt !== "string" || typeof input.endsAt !== "string") {
    return { ok: false as const, error: "Los datos del punto no son válidos." };
  }
  const place = input.place.trim();
  if (place.length < 2 || place.length > 80) return { ok: false as const, error: POINT_ERRORS.invalid_place! };
  if (!isKnownMunicipality(input.municipality)) return { ok: false as const, error: POINT_ERRORS.invalid_municipality! };
  const days = [...new Set(input.days)];
  if (days.length === 0 || days.some((day) => !Number.isInteger(day) || day < 0 || day > 6)) return { ok: false as const, error: POINT_ERRORS.invalid_days! };
  // "HH:MM" compares correctly as text.
  if (!time.test(input.startsAt) || !time.test(input.endsAt) || input.startsAt >= input.endsAt) return { ok: false as const, error: POINT_ERRORS.invalid_hours! };

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false as const, error: "No está configurada la conexión con Supabase." };
  const { error } = await supabase.rpc("add_my_delivery_point", {
    place, municipality: input.municipality, days, starts_at: input.startsAt, ends_at: input.endsAt,
  });
  if (error) {
    const code = Object.keys(POINT_ERRORS).find((key) => error.message.includes(key));
    return { ok: false as const, error: code ? POINT_ERRORS[code]! : "No pudimos guardar el punto. Inténtalo de nuevo." };
  }
  revalidateDelivery();
  return { ok: true as const };
}

// Removing deactivates it (remove_my_delivery_point): reservations already made there keep it.
export async function removeDeliveryPoint(pointId: string) {
  if (typeof pointId !== "string" || !/^[0-9a-f-]{36}$/i.test(pointId)) return { ok: false as const, error: "Punto no válido." };
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false as const, error: "No está configurada la conexión con Supabase." };
  const { error } = await supabase.rpc("remove_my_delivery_point", { point: pointId });
  if (error) return { ok: false as const, error: "No pudimos quitar el punto. Inténtalo de nuevo." };
  revalidateDelivery();
  return { ok: true as const };
}
