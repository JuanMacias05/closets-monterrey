"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatNationalMX, nationalDigitsMX } from "@/features/auth/phone-number";
import { saveBuyerProfile } from "@/features/shop/actions";

// `whatsappEditable`: false for an account that logs in by SMS, whose WhatsApp is its login
// phone (the database refuses the edit, 20261129000300); it is shown, not editable.
export function BuyerProfileForm({ fullName = "", facebookUrl = "", whatsappE164 = "", whatsappEditable = false, submitLabel = "Guardar" }: {
  fullName?: string; facebookUrl?: string; whatsappE164?: string; whatsappEditable?: boolean; submitLabel?: string;
}) {
  const router = useRouter();
  const [name, setName] = useState(fullName);
  const [facebook, setFacebook] = useState(facebookUrl);
  const [whatsapp, setWhatsapp] = useState(nationalDigitsMX(whatsappE164));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    const result = await saveBuyerProfile({ fullName: name, facebookUrl: facebook, ...(whatsappEditable ? { whatsapp } : {}) });
    setMessage(result.ok ? { ok: true, text: "Guardado." } : { ok: false, text: result.error });
    if (result.ok) router.refresh();
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label htmlFor="buyer-name" className="block text-xs uppercase tracking-[0.14em] text-stone-600">Tu nombre</label>
        <input id="buyer-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required autoComplete="name" className="mt-2 min-h-12 w-full border-b border-stone-400 bg-transparent px-1 text-base outline-none focus:border-stone-900" />
      </div>
      <div>
        <label htmlFor="buyer-facebook" className="block text-xs uppercase tracking-[0.14em] text-stone-600">Link de tu perfil de Facebook</label>
        <input id="buyer-facebook" type="text" inputMode="url" autoCapitalize="none" autoCorrect="off" value={facebook} onChange={(event) => setFacebook(event.target.value)} required placeholder="https://facebook.com/tu.nombre" className="mt-2 min-h-12 w-full border-b border-stone-400 bg-transparent px-1 text-base outline-none focus:border-stone-900" />
      </div>
      <div>
        <label htmlFor="buyer-whatsapp" className="block text-xs uppercase tracking-[0.14em] text-stone-600">Tu WhatsApp</label>
        <div className="mt-2 flex items-center border-b border-stone-400 focus-within:border-stone-900">
          <span aria-hidden="true" className="select-none pl-1 pr-2 text-base text-stone-500">+52</span>
          <input id="buyer-whatsapp" type="tel" inputMode="numeric" autoComplete="tel-national" value={formatNationalMX(whatsapp)} onChange={(event) => setWhatsapp(nationalDigitsMX(event.target.value))} readOnly={!whatsappEditable} required={whatsappEditable} placeholder="81 2345 6789" className="min-h-12 w-full min-w-0 bg-transparent px-1 text-base tracking-wide outline-none read-only:text-stone-500" />
        </div>
        {!whatsappEditable && <p className="mt-1 text-xs text-stone-500">Es el número con el que entras por SMS.</p>}
      </div>
      <button type="submit" disabled={busy} className="min-h-12 bg-pine px-6 font-condensed text-base font-bold uppercase text-white disabled:opacity-60">{busy ? "Guardando…" : submitLabel}</button>
      {message && <p role={message.ok ? "status" : "alert"} className={`text-sm ${message.ok ? "text-pine" : "text-red-700"}`}>{message.text}</p>}
    </form>
  );
}
