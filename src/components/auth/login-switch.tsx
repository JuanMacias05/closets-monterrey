"use client";

import { useState } from "react";
import { EmailLoginForm } from "@/components/auth/email-login-form";
import { PhoneLoginForm } from "@/components/auth/phone-login-form";
import { PHONE_LOGIN_ENABLED } from "@/features/auth/login-methods";

const switchButton = "mt-5 min-h-11 w-full text-xs uppercase tracking-[0.14em] text-stone-600 underline underline-offset-4";

// The login page's form: email always; the SMS form only behind NEXT_PUBLIC_PHONE_LOGIN_ENABLED
// (login-methods.ts), as a second option for accounts that were made with a phone.
export function LoginSwitch({ nextPath }: { nextPath?: string }) {
  const [method, setMethod] = useState<"email" | "phone">("email");

  if (!PHONE_LOGIN_ENABLED || method === "email") {
    return (
      <>
        <p className="mt-3 text-sm leading-6 text-stone-600">Escribe tu correo y te mandamos un código para entrar.</p>
        <EmailLoginForm nextPath={nextPath} />
        {PHONE_LOGIN_ENABLED && <button type="button" onClick={() => setMethod("phone")} className={switchButton}>Entrar con mi celular (SMS)</button>}
      </>
    );
  }

  return (
    <>
      <p className="mt-3 text-sm leading-6 text-stone-600">Escribe tu celular y te mandamos un código por SMS.</p>
      <PhoneLoginForm nextPath={nextPath} />
      <button type="button" onClick={() => setMethod("email")} className={switchButton}>Entrar con mi correo</button>
    </>
  );
}
