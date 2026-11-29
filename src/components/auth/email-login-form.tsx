"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { normalizeEmail } from "@/features/auth/email-address";
import { landingPathFor } from "@/features/auth/landing-path";
import { formatNationalMX, nationalDigitsMX, normalizePhoneE164 } from "@/features/auth/phone-number";
import { isValidFacebookUrl, normalizeFacebookUrl } from "@/features/shop/facebook-url";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

// Login and sign-up by email code (20261129000100): Supabase emails a 6-digit code, she types
// it here. "login" refuses unknown emails so a typo doesn't silently create a second account.
// "buyer-signup" creates the account (every account can buy); selling and delivering are asked
// after the code (sign-up-flow.tsx).
//
// The phone is still asked at sign-up, but only as her WhatsApp: stores and couriers coordinate
// there. Nobody verifies it; it travels in the user metadata and the sign-up trigger copies it.
//
// Supabase caps how many emails a project sends per hour, so a code can't be re-sent until this
// has passed; it keeps an impatient double tap from spending the cap.
const RESEND_COOLDOWN_SECONDS = 60;

const label = "block text-xs uppercase tracking-[0.16em] text-stone-600";
const field = "min-h-12 w-full border-b border-stone-400 bg-transparent px-1 text-base outline-none focus:border-stone-900";
const primaryButton = "min-h-12 w-full bg-pine px-5 font-condensed text-base font-bold uppercase text-white transition-colors hover:bg-pine-light disabled:cursor-wait disabled:opacity-60";
const linkButton = "min-h-11 flex-1 text-xs uppercase tracking-[0.14em] text-stone-600 underline underline-offset-4";

// `onVerified`: sign-up asks one more question after the code (registro), so it takes over
// instead of redirecting.
export function EmailLoginForm({ mode = "login", nextPath, onVerified }: {
  mode?: "login" | "buyer-signup";
  nextPath?: string;
  onVerified?: () => void;
}) {
  const router = useRouter();
  const [emailInput, setEmailInput] = useState("");
  const [fullName, setFullName] = useState("");
  const [facebookUrl, setFacebookUrl] = useState("");
  const [phoneInput, setPhoneInput] = useState("");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState<"email" | "otp">("email");
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [lastSent, setLastSent] = useState<{ email: string; at: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!lastSent) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [lastSent]);

  function cooldownLeft(forEmail: string) {
    if (!lastSent || lastSent.email !== forEmail) return 0;
    return Math.max(0, RESEND_COOLDOWN_SECONDS - Math.floor((now - lastSent.at) / 1000));
  }

  async function requestCode(event?: React.FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    setError(null);
    const normalizedEmail = normalizeEmail(emailInput);
    if (!normalizedEmail) {
      setError("Escribe tu correo completo, por ejemplo ana@gmail.com.");
      return;
    }
    if (cooldownLeft(normalizedEmail) > 0) {
      setStep("otp");
      return;
    }

    let signUpData: Record<string, string> | undefined;
    if (mode === "buyer-signup") {
      const trimmedFullName = fullName.trim();
      const normalizedFacebook = normalizeFacebookUrl(facebookUrl);
      const phoneE164 = phoneInput.length === 10 ? normalizePhoneE164(phoneInput) : null;
      if (trimmedFullName.length < 2 || trimmedFullName.length > 80) {
        setError("Escribe tu nombre (2 a 80 caracteres).");
        return;
      }
      if (!normalizedFacebook || !isValidFacebookUrl(normalizedFacebook)) {
        setError("Pega el link de tu perfil de Facebook, por ejemplo https://facebook.com/tu.nombre");
        return;
      }
      if (!phoneE164) {
        setError("Escribe los 10 dígitos de tu WhatsApp, por ejemplo 81 2345 6789.");
        return;
      }
      signUpData = { account_type: "buyer", full_name: trimmedFullName, facebook_url: normalizedFacebook, phone_e164: phoneE164 };
    }

    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setError("No está configurada la conexión con Supabase.");
      return;
    }

    setIsBusy(true);
    try {
      const { error: authError } = await supabase.auth.signInWithOtp({
        email: normalizedEmail,
        options: signUpData ? { shouldCreateUser: true, data: signUpData } : { shouldCreateUser: false },
      });
      if (authError) {
        setError(mode === "login"
          ? "No pudimos enviar el código. Si aún no tienes cuenta, créala primero."
          : "No pudimos enviar el código. Revisa tu correo e inténtalo de nuevo en un momento.");
        return;
      }
      setEmail(normalizedEmail);
      setLastSent({ email: normalizedEmail, at: Date.now() });
      setNow(Date.now());
      setStep("otp");
    } catch {
      setError("No pudimos conectar con el servicio de autenticación. Inténtalo de nuevo.");
    } finally {
      setIsBusy(false);
    }
  }

  async function verifyCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!/^\d{6}$/.test(otp)) {
      setError("El código debe tener 6 dígitos.");
      return;
    }

    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setError("No está configurada la conexión con Supabase.");
      return;
    }

    setIsBusy(true);
    try {
      const { data: verified, error: authError } = await supabase.auth.verifyOtp({ email, token: otp, type: "email" });
      if (authError) {
        setError("El código no es válido o expiró. Revísalo e inténtalo de nuevo.");
        return;
      }
      if (onVerified) {
        onVerified();
        return;
      }
      const destination = nextPath ?? await landingPathFor(supabase, verified.user?.id);
      router.replace(destination);
      router.refresh();
    } catch {
      setError("No pudimos verificar el código. Inténtalo de nuevo.");
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div className="mt-8">
      {step === "email" ? (
        <form onSubmit={requestCode} className="space-y-5">
          {mode === "buyer-signup" && (
            <>
              <label htmlFor="full-name" className={label}>Tu nombre</label>
              <input id="full-name" type="text" autoComplete="name" placeholder="Ana López" value={fullName} onChange={(event) => setFullName(event.target.value)} maxLength={80} required className={field} />
              <label htmlFor="facebook-url" className={label}>Link de tu perfil de Facebook</label>
              <input id="facebook-url" type="text" inputMode="url" autoCapitalize="none" autoCorrect="off" placeholder="https://facebook.com/tu.nombre" value={facebookUrl} onChange={(event) => setFacebookUrl(event.target.value)} required className={field} />
              <label htmlFor="whatsapp" className={label}>Tu WhatsApp</label>
              <div className="flex items-center border-b border-stone-400 focus-within:border-stone-900">
                <span aria-hidden="true" className="select-none pl-1 pr-2 text-base text-stone-500">+52</span>
                <input id="whatsapp" type="tel" autoComplete="tel-national" inputMode="numeric" placeholder="81 2345 6789" value={formatNationalMX(phoneInput)} onChange={(event) => setPhoneInput(nationalDigitsMX(event.target.value))} required className="min-h-12 w-full min-w-0 bg-transparent px-1 text-base tracking-wide outline-none" />
              </div>
              <p className="-mt-3 text-xs leading-5 text-stone-600">Las tiendas ven tu nombre, tu Facebook y tu WhatsApp solo cuando les apartas una prenda, para saber con quién tratan.</p>
            </>
          )}
          <label htmlFor="email" className={label}>Tu correo</label>
          <input id="email" type="email" autoComplete="email" inputMode="email" autoCapitalize="none" autoCorrect="off" placeholder="ana@gmail.com" value={emailInput} onChange={(event) => setEmailInput(event.target.value)} maxLength={254} required className={field} />
          <button type="submit" disabled={isBusy} className={primaryButton}>
            {isBusy ? "Enviando código…" : mode === "login" ? "Enviar código" : "Crear cuenta"}
          </button>
        </form>
      ) : (
        <form onSubmit={verifyCode} className="space-y-5">
          <p className="text-sm leading-6 text-stone-600">
            Escribe el código que enviamos a <span className="font-medium text-stone-900">{email}</span>. Si no lo ves, revisa tu carpeta de spam o promociones.
          </p>
          <label htmlFor="otp" className={label}>Código de verificación</label>
          <input
            id="otp"
            type="text"
            autoComplete="one-time-code"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            placeholder="••••••"
            value={otp}
            onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))}
            required
            className="min-h-12 w-full border-b border-stone-400 bg-transparent px-1 text-center text-2xl tracking-[0.45em] outline-none focus:border-stone-900"
          />
          <button type="submit" disabled={isBusy} className={primaryButton}>
            {isBusy ? "Verificando…" : "Verificar código"}
          </button>
          <div className="flex gap-3">
            <button type="button" onClick={() => { setStep("email"); setOtp(""); setError(null); }} className={linkButton}>
              Cambiar correo
            </button>
            <button type="button" disabled={isBusy || cooldownLeft(email) > 0} onClick={() => requestCode()} className={`${linkButton} disabled:cursor-not-allowed disabled:no-underline disabled:opacity-60`}>
              {cooldownLeft(email) > 0 ? `Reenviar en ${cooldownLeft(email)} s` : "Reenviar código"}
            </button>
          </div>
        </form>
      )}

      {error && <p role="alert" className="mt-4 text-sm leading-5 text-red-700">{error}</p>}
    </div>
  );
}
