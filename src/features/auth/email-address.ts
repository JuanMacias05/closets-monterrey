// Login and sign-up send a 6-digit code by email (20261129000100). Lowercase and trimmed so
// "Ana@Gmail.com " and "ana@gmail.com" are one account, not two.
export function normalizeEmail(value: string) {
  const email = value.trim().toLowerCase();
  // Deliberately loose: Supabase does the real check when it sends the code. This only catches
  // the typos a person makes (no @, no domain, a space) before spending a send on them.
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? email : null;
}
