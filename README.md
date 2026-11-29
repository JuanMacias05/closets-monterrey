# closets-monterrey-nl

## Autenticación por teléfono

`auth.enable_signup = false` en `supabase/config.toml` es temporal durante el bloque de login. Hay que habilitar el registro en la fase de registro de vendedoras, cuando exista el flujo controlado para dar de alta sus cuentas.

Para crear una cuenta administradora en un proyecto remoto:

1. Crea la cuenta de Auth desde **Supabase Dashboard → Authentication → Users → Add user** y confirma su teléfono. No guardes el teléfono en este repositorio.
2. Copia el UUID de esa cuenta y ejecuta en **SQL Editor**:

```sql
update public.profiles
set role = 'admin', status = 'approved'
where id = 'PEGA-AQUI-EL-UUID-DE-AUTH';

insert into public.seller_private_settings (seller_id)
select id
from public.profiles
where id = 'PEGA-AQUI-EL-UUID-DE-AUTH'
on conflict (seller_id) do nothing;
```

El esquema actual asigna un solo rol (`admin` o `seller`). La admin aprobada puede administrar productos de vendedoras; si se requiere una tienda propia independiente para esa misma cuenta, habrá que definir roles/capacidades múltiples en una fase posterior.

GoTrue guarda el teléfono de Auth sin el `+`; la tabla de datos privados de vendedora conserva el formato E.164 con `+`. El trigger de la migración mantiene esa conversión automáticamente, así que el SQL de asignación por UUID no necesita consultar ni guardar el teléfono.

Si cambias `supabase/config.toml`, reinicia Supabase local para que Auth y los demás servicios relean la configuración:

```bash
npx supabase stop && npx supabase start
```

`npx supabase db reset` reinicia la base de datos, pero no relee la configuración de servicios.

### Seed local únicamente

`supabase/seed.sql` contiene usuarios y prendas ficticios con UUID fijos y solo se usa en la base local. Nunca ejecutes contra un proyecto remoto `npx supabase db push --include-seed`, `npx supabase db reset --linked` ni `npx supabase db reset --remote`. Ejecuta `npx supabase db reset` únicamente con el stack local iniciado y sin opciones `--linked` o `--remote`. Para producción, aplica solo migraciones con `npx supabase db push --linked`, sin `--include-seed`.

## Inicio de sesión por correo (producción)

Desde `20261129000100` todas entran y se registran con un código de 6 dígitos que llega a su correo; el celular solo se guarda como WhatsApp de contacto. En el proyecto remoto hay que configurar (Dashboard de Supabase):

1. **Authentication → Emails → SMTP Settings**: SMTP propio (por ejemplo Resend: host `smtp.resend.com`, puerto `465`, usuario `resend`, contraseña = API key de Resend, remitente con tu dominio verificado). Sin SMTP propio Supabase casi no envía correos.
2. **Authentication → Emails → Templates**: en *Confirm signup* y *Magic Link* pega el HTML de `supabase/templates/codigo-registro.html` y `supabase/templates/codigo-entrar.html` (muestran `{{ .Token }}`, el código que pide la app). Asuntos: los de `[auth.email.template.*]` en `supabase/config.toml`.
3. **Authentication → Sign In / Providers → Email**: activado, con *Confirm email* encendido.
4. **Authentication → Rate Limits**: sube los correos por hora según lo que necesites.

El login por SMS sigue en el código, apagado. Para volver a ofrecerlo (con un proveedor de SMS de pago) pon `NEXT_PUBLIC_PHONE_LOGIN_ENABLED=true` en Vercel.

## SMS en producción

El proveedor y sus credenciales se configuran en **Supabase Dashboard → Authentication → Providers → Phone**. La configuración local de `supabase/config.toml` no configura el proveedor del proyecto remoto. Usa las credenciales en el dashboard/gestor de secretos y nunca subas tokens al repositorio.
