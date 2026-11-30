"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { saveCourierRoute } from "@/app/recolectora/actions";
import { MUNICIPALITIES, WEEKDAYS_SHORT } from "@/features/couriers/constants";
import { composeTimeWindow, parseTimeWindow } from "@/features/couriers/time-window";

type Props = {
  municipalities: string[]; days: number[]; timeWindow: string; pickupMunicipalities: string[];
};

function toggle<T>(list: T[], value: T, on: boolean) {
  return on ? [...list, value] : list.filter((item) => item !== value);
}

// Where she collects, where she delivers and when. Her fee lives in "Mi perfil".
export function CourierRouteForm(props: Props) {
  const router = useRouter();
  const [municipalities, setMunicipalities] = useState(props.municipalities);
  const [days, setDays] = useState(props.days);
  // Two time fields instead of free text; an old free-typed window stays until she picks hours.
  const parsedWindow = parseTimeWindow(props.timeWindow);
  const [startsAt, setStartsAt] = useState(parsedWindow?.startsAt ?? "");
  const [endsAt, setEndsAt] = useState(parsedWindow?.endsAt ?? "");
  const [pickupMunicipalities, setPickupMunicipalities] = useState(props.pickupMunicipalities);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    if ((startsAt || endsAt) && !(startsAt && endsAt && startsAt < endsAt)) {
      setMessage({ ok: false, text: "Pon tu horario completo: la hora de inicio debe ser antes que la de fin." });
      return;
    }
    const timeWindow = startsAt && endsAt ? composeTimeWindow(startsAt, endsAt) : parsedWindow ? "" : props.timeWindow;
    setBusy(true);
    const result = await saveCourierRoute({ municipalities, days, timeWindow, pickupMunicipalities });
    setMessage(result.ok ? { ok: true, text: "Ruta guardada." } : { ok: false, text: result.error });
    if (result.ok) router.refresh();
    setBusy(false);
  }

  const check = "flex min-h-11 items-center gap-3 text-sm text-stone-800";
  return (
    <form onSubmit={submit} className="space-y-6">
      <fieldset>
        <legend className="text-xs uppercase tracking-[0.14em] text-stone-600">Municipios donde recoges</legend>
        <p className="mt-1 text-xs text-stone-600">Recoges en los puntos que cada tienda tiene en estos municipios.</p>
        <div className="mt-2 grid gap-1 sm:grid-cols-2">
          {MUNICIPALITIES.map((name) => (
            <label key={name} className={check}>
              <input type="checkbox" aria-label={`Recojo en ${name}`} checked={pickupMunicipalities.includes(name)} onChange={(event) => setPickupMunicipalities(toggle(pickupMunicipalities, name, event.target.checked))} className="size-4 accent-pine" />
              {name}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="text-xs uppercase tracking-[0.14em] text-stone-600">Municipios donde entregas</legend>
        <div className="mt-2 grid gap-1 sm:grid-cols-2">
          {MUNICIPALITIES.map((name) => (
            <label key={name} className={check}>
              <input type="checkbox" checked={municipalities.includes(name)} onChange={(event) => setMunicipalities(toggle(municipalities, name, event.target.checked))} className="size-4 accent-pine" />
              {name}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="text-xs uppercase tracking-[0.14em] text-stone-600">Días de entrega</legend>
        <div className="mt-2 flex flex-wrap gap-x-5">
          {/* Monday first and short, like the sellers' points; values stay 0 = domingo. */}
          {[1, 2, 3, 4, 5, 6, 0].map((day) => (
            <label key={day} className={check}>
              <input type="checkbox" checked={days.includes(day)} onChange={(event) => setDays(toggle(days, day, event.target.checked))} className="size-4 accent-pine" />
              {WEEKDAYS_SHORT[day]}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="sm:max-w-sm">
        <legend className="text-xs uppercase tracking-[0.14em] text-stone-600">Horario</legend>
        {!parsedWindow && props.timeWindow && <p className="mt-1 text-xs text-stone-600">Tu horario actual: {props.timeWindow}. Elige las horas para cambiarlo.</p>}
        <div className="mt-2 grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="courier-starts" className="block text-xs text-stone-600">Desde</label>
            <input id="courier-starts" type="time" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} className="mt-1 min-h-11 w-full border border-stone-300 bg-white px-2 text-sm" />
          </div>
          <div>
            <label htmlFor="courier-ends" className="block text-xs text-stone-600">Hasta</label>
            <input id="courier-ends" type="time" value={endsAt} onChange={(event) => setEndsAt(event.target.value)} className="mt-1 min-h-11 w-full border border-stone-300 bg-white px-2 text-sm" />
          </div>
        </div>
      </fieldset>
      <button type="submit" disabled={busy} className="min-h-12 bg-pine px-6 font-condensed text-base font-bold uppercase text-white disabled:opacity-60">{busy ? "Guardando…" : "Guardar mi ruta"}</button>
      {message && <p role={message.ok ? "status" : "alert"} className={`text-sm ${message.ok ? "text-pine" : "text-red-700"}`}>{message.text}</p>}
    </form>
  );
}
