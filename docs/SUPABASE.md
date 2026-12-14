# Conectar y desplegar Supabase

> **Revisa las migraciones antes de aplicarlas.** Están en `supabase/migrations/` y su diseño se explica en `docs/DATABASE.md`. Nada de esto se ha aplicado todavía a tu proyecto.

## 0. Comprobar el estado actual del proyecto (solo lectura)
En **SQL Editor**, ejecuta:
```sql
select 'tabla' tipo, table_name nombre from information_schema.tables where table_schema = 'public'
union all select 'bucket', id from storage.buckets
order by 1, 2;
```
- **Sin tablas:** sigue con la opción A o B.
- **Ya existen tablas** (por ejemplo, porque ejecutaste a mano las migraciones 0100–0400): usa la opción B y antes marca esas migraciones como aplicadas (ver *Migraciones ya ejecutadas a mano*).
- **Existen tablas que no vienen de este proyecto:** detente y revisémoslas antes de aplicar nada.

## A. Aplicar con el SQL Editor (sin instalar nada)
Ejecuta **en orden** el contenido de cada archivo de `supabase/migrations/`, del `…000100_core.sql` al `…000900_settlements_expenses.sql`. Si una falla, no sigas con la siguiente y avísame del error.

> Con este método, Supabase no lleva un registro de qué migraciones están aplicadas. Para el futuro es mejor la opción B.

## B. Aplicar con la CLI de Supabase (recomendado)
En PowerShell, dentro de la carpeta del proyecto:
```powershell
npx supabase login                                   # abre el navegador; no pegues contraseñas en el chat
npx supabase link --project-ref fezhfasekoupgsyquvah # te pedirá la contraseña de la base de datos: escríbela solo en tu terminal
npx supabase db push --dry-run                       # muestra QUÉ se aplicaría, sin aplicar nada
npx supabase db push                                 # aplica las migraciones pendientes
```

### Migraciones ya ejecutadas a mano
Si ya ejecutaste algunas en el SQL Editor, márcalas como aplicadas **antes** de `db push`, para que no se ejecuten dos veces:
```powershell
npx supabase migration repair --status applied 20261214000100 20261214000200 20261214000300 20261214000400
```
Pon solo las versiones que de verdad ejecutaste.

`supabase/seed.sql` es **opcional** y solo tiene datos de demostración marcados "(demo)". No lo ejecutes en la tienda real.

## 1. Variables de entorno

| Variable | Dónde | Notas |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `.env.local` y Vercel | Project Settings → API |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `.env.local` y Vercel | Clave `sb_publishable_…` |
| `SUPABASE_SECRET_KEY` | `.env.local` y Vercel | Clave `sb_secret_…`. **Solo servidor**, nunca con `NEXT_PUBLIC_` |
| `SETUP_TOKEN` | Vercel (temporal) | Mínimo 24 caracteres. **Bórrala** después de crear el primer admin |

Después de cambiar variables en Vercel, haz **Redeploy**.

## 2. Primer administrador (desde la web)
1. Pon `SETUP_TOKEN` en Vercel con un valor largo y aleatorio. En PowerShell puedes generarlo así: `[guid]::NewGuid().ToString() + [guid]::NewGuid().ToString()`.
2. Abre `https://tu-sitio/setup`, escribe el token, tu nombre, tu correo y una contraseña de al menos 12 caracteres.
3. Inicia sesión en `/login`.
4. **Borra `SETUP_TOKEN`** de Vercel. La pantalla ya se habrá deshabilitado sola, porque existe un admin, pero así no queda ningún secreto suelto.
5. En **Authentication → Sign In / Providers → Email**, desactiva **Allow new users to sign up**. El personal nuevo lo crea un administrador.

## 3. Antes de abrir la tienda al público
Todo esto se hace desde el panel (las pantallas llegan en la Etapa 2):
- Cargar el catálogo real con sus fotos, y desactivar o borrar el demo si lo cargaste.
- Registrar la tasa de referencia.
- Configurar los métodos de pago con sus datos de recepción.
- Crear las zonas de delivery y sus tarifas.
- Activar **Recibir pedidos** (`orders_enabled`).

## Pruebas sin conectarse a Supabase
```bash
npm run test:db     # 112 pruebas: migraciones, RLS, transacciones, Storage
npm run gen:types   # regenera src/types/database.ts desde las migraciones
```
Con el proyecto ya enlazado, también puedes generar los tipos con la CLI oficial: `npx supabase gen types typescript --linked > src/types/database.ts`.
