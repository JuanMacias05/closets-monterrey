"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { addDeliveryPoint, removeDeliveryPoint } from "@/app/panel/tienda/actions";
import { MunicipalitySelect } from "@/components/shop/municipality-select";
import { PRIMARY_BUTTON_CLASS } from "@/components/panel/panel-styles";
import { WEEKDAYS_SHORT } from "@/features/couriers/constants";
import { formatPointSchedule, type DeliveryPointDetails } from "@/features/delivery/delivery-point";

const label = "block text-xs uppercase tracking-[0.16em] text-stone-600";
// Monday first, as the week is read here; values are the database's 0 = domingo.
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

// The seller's own delivery points (20261129000200), replacing the admins' fixed list: each one
// says where, its municipality, the days and the hours. Buyers pick one of these when they
// reserve, and couriers who collect in that municipality are offered for it.
export function DeliveryPointsEditor({ points }: { points: (DeliveryPointDetails & { id: string })[] }) {
  const router = useRouter();
  const [adding, setAdding] = useState(points.length === 0);
  const [place, setPlace] = useState("");
  const [municipality, setMunicipality] = useState("");
  const [days, setDays] = useState<number[]>([]);
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    const result = await addDeliveryPoint({ place, municipality, days, startsAt, endsAt });
    if (result.ok) {
      setMessage({ ok: true, text: "Punto agregado." });
      setPlace(""); setMunicipality(""); setDays([]); setStartsAt(""); setEndsAt("");
      setAdding(false);
      router.refresh();
    } else {
      setMessage({ ok: false, text: result.error });
    }
    setBusy(false);
  }

  async function remove(pointId: string, name: string) {
    // Quick to undo by adding it again, but buyers stop seeing it at once: ask first.
    if (!window.confirm(`¿Quitar "${name}" de tus puntos de entrega?`)) return;
    setBusy(true);
    setMessage(null);
    const result = await removeDeliveryPoint(pointId);
    setMessage(result.ok ? { ok: true, text: "Punto quitado." } : { ok: false, text: result.error });
    if (result.ok) router.refresh();
    setBusy(false);
  }

  return (
    <div className="space-y-3">
      <p className={label}>Tus puntos de entrega</p>
      {points.length > 0 ? (
        <ul className="divide-y divide-stone-100 border border-stone-200">
          {points.map((point) => (
            <li key={point.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2">
              <div className="min-w-0 text-sm">
                <p className="font-medium text-stone-900">{point.name}</p>
                <p className="text-stone-600">{point.municipality} · {formatPointSchedule(point)}</p>
              </div>
              <button type="button" disabled={busy} onClick={() => remove(point.id, point.name)} aria-label={`Quitar ${point.name}`} className="min-h-11 text-xs uppercase tracking-[0.12em] text-stone-600 underline underline-offset-4 disabled:opacity-60">Quitar</button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-stone-600">Aún no tienes puntos. Agrega dónde y cuándo entregas, por ejemplo una plaza o una estación del metro.</p>
      )}

      {adding ? (
        <form onSubmit={add} aria-label="Agregar punto de entrega" className="space-y-4 border border-stone-200 p-4">
          <div>
            <label htmlFor="point-place" className={label}>Lugar</label>
            <input id="point-place" value={place} onChange={(event) => setPlace(event.target.value)} maxLength={80} required placeholder="Ej. Galerías Monterrey" className="mt-1 min-h-11 w-full border-b border-stone-400 bg-transparent px-1 text-base outline-none focus:border-stone-900" />
          </div>
          <MunicipalitySelect id="point-municipality" label="Municipio" value={municipality} onChange={setMunicipality} placeholder="Elige el municipio" required />
          <fieldset>
            <legend className={label}>Días</legend>
            <div className="mt-1 flex flex-wrap gap-x-4">
              {WEEK_ORDER.map((day) => (
                <label key={day} className="flex min-h-11 items-center gap-2 text-sm text-stone-800">
                  <input type="checkbox" checked={days.includes(day)} onChange={(event) => setDays((current) => event.target.checked ? [...current, day] : current.filter((value) => value !== day))} className="size-4 accent-pine" />
                  {WEEKDAYS_SHORT[day]}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid grid-cols-2 gap-4 sm:max-w-sm">
            <div>
              <label htmlFor="point-starts" className={label}>Desde</label>
              <input id="point-starts" type="time" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} required className="mt-1 min-h-11 w-full border border-stone-300 bg-white px-2 text-sm" />
            </div>
            <div>
              <label htmlFor="point-ends" className={label}>Hasta</label>
              <input id="point-ends" type="time" value={endsAt} onChange={(event) => setEndsAt(event.target.value)} required className="mt-1 min-h-11 w-full border border-stone-300 bg-white px-2 text-sm" />
            </div>
          </div>
          {/* Above the button, not below: on a phone the bottom of the form is under the fold. */}
          {message && !message.ok && <p role="alert" className="text-sm text-red-700">{message.text}</p>}
          <div className="flex flex-wrap items-center gap-4">
            <button type="submit" disabled={busy} className={PRIMARY_BUTTON_CLASS}>{busy ? "Guardando…" : "Agregar punto"}</button>
            {points.length > 0 && <button type="button" disabled={busy} onClick={() => { setAdding(false); setMessage(null); }} className="min-h-11 text-xs uppercase tracking-[0.12em] text-stone-600 underline underline-offset-4">Cancelar</button>}
          </div>
        </form>
      ) : (
        <button type="button" onClick={() => { setAdding(true); setMessage(null); }} className="min-h-11 text-sm font-medium text-pine underline underline-offset-4">+ Agregar punto</button>
      )}
      {message && (message.ok || !adding) && <p role={message.ok ? "status" : "alert"} className={`text-sm ${message.ok ? "text-pine" : "text-red-700"}`}>{message.text}</p>}
    </div>
  );
}
