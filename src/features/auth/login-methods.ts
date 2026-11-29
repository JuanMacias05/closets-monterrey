// Everyone logs in and signs up with an email code. SMS login stays in the code, off, until
// there is a paid SMS provider (Twilio's trial only reaches verified numbers): set
// NEXT_PUBLIC_PHONE_LOGIN_ENABLED=true and the login and sign-up pages offer the phone too.
export const PHONE_LOGIN_ENABLED = process.env.NEXT_PUBLIC_PHONE_LOGIN_ENABLED === "true";
