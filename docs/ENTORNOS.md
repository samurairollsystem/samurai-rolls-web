# Entornos: pruebas (staging) y producción

Ningún cambio llega a la tienda real sin pasar antes por el entorno de pruebas.

```
 Tu PC                 GitHub                          Vercel                         Supabase
 ─────                 ──────                          ──────                         ────────
 subir-cambios.cmd ──▶ rama staging ──▶ Verificar ✓ ──▶ samurai-rolls-pruebas.vercel.app ──▶ proyecto de PRUEBAS
                            │
 publicar-produccion.cmd    │ merge
                            ▼
                       rama main ────▶ Verificar ✓ ──▶ samurai-rolls-web.vercel.app ──────▶ proyecto REAL
```

| | Pruebas (staging) | Producción |
| --- | --- | --- |
| Rama de Git | `staging` | `main` |
| Vercel | Preview, con dominio fijo | Production |
| Base de datos | Proyecto Supabase de pruebas | Proyecto Supabase real |
| Quién la ve | Solo quien inicia sesión en Vercel con acceso al proyecto | Todo el mundo |
| Aviso en pantalla | Franja dorada «Entorno de pruebas» y pestaña `[PRUEBAS]` | Ninguno |
| Buscadores | `noindex` (no aparece en Google) | Normal |
| WhatsApp automático | Bloqueado: nunca escribe a clientes reales | Activo si está configurado |
| Tarea diaria de tasa BCV | No corre (Vercel solo ejecuta crons en producción) | Corre a diario |

---

## Configuración inicial (una sola vez)

### 0. Activar la verificación automática de GitHub
El workflow viene en `docs\ci\ci.yml` y GitHub solo lo lee desde `.github\workflows\`. En PowerShell, dentro de la carpeta del proyecto:
```powershell
New-Item -ItemType Directory -Force .github\workflows | Out-Null
Move-Item docs\ci\ci.yml .github\workflows\ci.yml
Remove-Item docs\ci\verificar.yml
```
Al subirlo, aparece en la pestaña **Actions** del repositorio y corre lint, tipos, pruebas unitarias, pruebas de la base de datos y build.

### 1. Crear la rama `staging`
Doble clic en **`preparar-entorno-pruebas.cmd`**. Crea `staging` a partir de `main`, la sube a GitHub y te deja trabajando en ella.

Si prefieres la terminal:
```powershell
git switch main
git pull
git switch -c staging
git push -u origin staging
```

### 2. Crear la base de datos de pruebas en Supabase
El plan gratuito permite **2 proyectos activos** (los pausados no cuentan).

1. En [supabase.com/dashboard](https://supabase.com/dashboard) → **New project**.
   - **Name:** `samurai-rolls-pruebas`
   - **Region:** la misma que el proyecto real.
   - Guarda la contraseña de la base de datos en tu gestor de contraseñas.
2. **SQL Editor → New query**: pega **todo** `supabase/deploy/instalar-base-de-datos.sql` y pulsa **Run**. Debe decir *Success*.
3. *(Opcional)* Pega también `supabase/seed.sql` para tener un menú de demostración con el que probar. **En pruebas sí conviene; en producción nunca.**
4. **Authentication → URL Configuration**:
   - **Site URL:** `https://samurai-rolls-pruebas.vercel.app` (la dirección que elijas en el paso 3).
   - **Redirect URLs:** agrega `https://samurai-rolls-pruebas.vercel.app/**` y `http://localhost:3000/**`.
5. **Authentication → Sign In / Providers → Email**: desactiva **Allow new users to sign up**, igual que en producción.
6. **Project Settings → API Keys**: copia la **Project URL**, la **Publishable key** (`sb_publishable_…`) y la **Secret key** (`sb_secret_…`). Las usarás en el paso 3.

> Un proyecto gratuito se **pausa tras 7 días sin actividad**. Si el entorno de pruebas deja de cargar datos, entra a Supabase y pulsa **Restore project**.

### 3. Configurar Vercel
Proyecto **samurai-rolls-web** → **Settings**.

**a) Dominio fijo para pruebas** (*Domains*)
1. **Add Domain** → escribe `samurai-rolls-pruebas.vercel.app`. Si está ocupado, prueba otro nombre terminado en `.vercel.app`.
2. En la conexión del dominio elige **Preview** y en **Git Branch** escribe `staging`. Guarda.

**b) Variables de entorno separadas** (*Environment Variables*)

Hoy tus tres variables de Supabase valen para **Production y Preview**, así que una prueba escribiría en la base real. Hay que separarlas:

1. Edita cada una de estas tres y deja marcado **solo Production**:
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`.
2. Créalas de nuevo con los valores del proyecto **de pruebas**, marcando **solo Preview** y, en el selector de rama, **`staging`**:

| Key | Value | Entorno |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | URL del proyecto de pruebas | Preview → `staging` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_…` de pruebas | Preview → `staging` |
| `SUPABASE_SECRET_KEY` | `sb_secret_…` de pruebas (marca **Sensitive**) | Preview → `staging` |
| `SETUP_TOKEN` | Un token largo, **temporal** | Preview → `staging` |

3. Variables que deben quedar **solo en Production**: `CRON_SECRET`, `WHATSAPP_*` y `NEXT_PUBLIC_SITE_URL` si existen. En pruebas el código ya bloquea WhatsApp y nunca genera enlaces al dominio real, pero así no hay claves reales donde no hacen falta.
4. *(Opcional)* Si quieres que los enlaces de seguimiento de pruebas usen tu dominio fijo de pruebas, crea `NEXT_PUBLIC_SITE_URL=https://samurai-rolls-pruebas.vercel.app` **solo** en Preview → `staging`. Si por error pones ahí el dominio de producción, el código lo ignora.

**c) Desplegar con las variables nuevas**
Las variables no se aplican a despliegues ya hechos. Haz cualquier `subir-cambios.cmd` en `staging`, o en **Deployments** abre el último de `staging` → **⋯ → Redeploy**.

### 4. Crear el administrador de pruebas
1. Abre `https://samurai-rolls-pruebas.vercel.app/setup`. Vercel te pedirá iniciar sesión con tu cuenta: es la protección de los entornos de prueba.
2. Escribe el `SETUP_TOKEN`, tu nombre, un correo y una contraseña. Puede ser distinta de la de producción.
3. **Borra `SETUP_TOKEN`** de Vercel.

### 5. Comprobar
- Arriba se ve la franja dorada **«Entorno de pruebas · los pedidos aquí no son reales»**.
- La pestaña del navegador empieza por `[PRUEBAS]`.
- Un pedido hecho aquí aparece en el panel de **pruebas** y **no** en el de la tienda real.
- La tienda real (`samurai-rolls-web.vercel.app`) sigue igual y **sin** franja.

### 6. (Recomendado) Tu PC contra la base de pruebas
Tu `.env.local` hoy apunta a la base **real**: lo que hagas en `localhost:3000` toca pedidos y productos reales. Cambia sus tres valores de Supabase por los del proyecto de pruebas. Guarda una copia de los de producción en tu gestor de contraseñas, no en la carpeta.

---

## Flujo de trabajo diario

1. **Trabaja en `staging`.** Comprueba la rama con `git branch --show-current`.
2. **Sube los cambios:** doble clic en `subir-cambios.cmd`. Vercel publica en el entorno de pruebas y GitHub ejecuta **Verificar** (pestaña *Actions* del repositorio).
3. **Prueba** en `samurai-rolls-pruebas.vercel.app`: compra de punta a punta, panel, impresión, desde el teléfono.
4. **Publica:** doble clic en `publicar-produccion.cmd`. El script:
   - comprueba que estés en `staging` y sin cambios sueltos;
   - ejecuta `npm run check` (lint, tipos, pruebas unitarias, pruebas de la base de datos y build). **Si algo falla, no publica nada**;
   - te muestra los commits que van a salir y pide que escribas `SI`;
   - une `staging` en `main` y lo sube. Vercel actualiza la tienda real;
   - te deja otra vez en `staging`, al día.

### Cambios en la base de datos
Cuando un cambio traiga un archivo nuevo en `supabase/deploy/` (por ejemplo `actualizar-1300-….sql`):
1. Ejecútalo **primero en el proyecto de pruebas** y prueba la app.
2. **Justo antes** de `publicar-produccion.cmd`, ejecútalo en el proyecto **real**.

Los archivos de actualización se pueden ejecutar dos veces sin romper nada. El script de publicación te lo recuerda.

### Si algo sale mal en producción
**Vercel → Deployments** → el despliegue anterior que funcionaba → **⋯ → Promote to Production**. La tienda vuelve atrás en segundos. Luego corrige en `staging` y publica de nuevo.

### Urgencia: arreglar directo en producción
Solo para algo crítico que no puede esperar. `subir-cambios.cmd` estando en `main` pide escribir `PRODUCCION` para confirmar. Después vuelve a `staging` y trae el arreglo con `git switch staging` y `git merge main`.

---

## Qué hace el código distinto en cada entorno
`src/config/environment.ts` decide el entorno a partir de `VERCEL_ENV`, que Vercel define solo:

| `VERCEL_ENV` | Entorno |
| --- | --- |
| `production` | `production` |
| `preview` | `staging` |
| sin Vercel, `next dev` | `development` |
| sin Vercel, `next build && next start` | `production` |

Puedes forzarlo con `APP_ENV=staging` (o `development`) en `.env.local`, por ejemplo para ver la franja de pruebas en tu PC.

**Configuración ambigua.** Si `APP_ENV` o `VERCEL_ENV` tienen un valor desconocido, o si `APP_ENV=production` aparece en un despliegue Preview, el entorno se considera **ambiguo**: la app se muestra como pruebas (franja, `[PRUEBAS]`, sin indexar) y **bloquea WhatsApp**. Nunca se asume producción por error.

| | Producción | Pruebas (staging) | Desarrollo (tu PC) |
| --- | --- | --- | --- |
| Franja superior | Ninguna | Dorada: «Entorno de pruebas» | Gris: «Desarrollo local» |
| Título de la pestaña | Normal | `[PRUEBAS] …` | `[DEV] …` |
| Buscadores | Se indexa | `noindex, nofollow` | `noindex, nofollow` |
| WhatsApp automático | Activo si está configurado | **Bloqueado** | **Bloqueado** |
| Enlaces de seguimiento | `NEXT_PUBLIC_SITE_URL` o dominio productivo | Dominio de pruebas, URL de la rama o del despliegue: **nunca** el de producción | `NEXT_PUBLIC_SITE_URL` o `http://localhost:PORT` |

El panel nunca se indexa, en ningún entorno.

### Probar WhatsApp de verdad fuera de producción
Bloqueado por defecto. Para probar las plantillas a propósito hacen falta **las dos** variables (en `.env.local` o en Preview → `staging`):

```
WHATSAPP_ALLOW_NON_PRODUCTION=1
WHATSAPP_TEST_RECIPIENTS=584140000000,584121111111
```

Solo se envía a esos números (con código de país; se ignoran espacios, `+` y guiones). A cualquier otro cliente, el envío se bloquea y queda registrado como fallido, sin guardar el número en los logs. Sin la lista, aunque pongas el `1`, sigue bloqueado. Si no hay envío automático, el panel ofrece el botón manual de WhatsApp como siempre.

### Google Routes (motor de delivery) fuera de producción
Bloqueado por defecto, aunque `MAPS_SERVER_KEY` exista: cada consulta gasta cuota de Google. Para probarlo a propósito (en `.env.local` o en Preview → `staging`):

```
MAPS_SERVER_KEY=tu-clave-de-pruebas
MAPS_ALLOW_NON_PRODUCTION=1
```

Sin la clave, o bloqueado, las zonas por distancia quedan en «Costo por confirmar». En producción se usa la clave si está definida. Además, `delivery_config.engine_enabled` debe estar en `true` para que el servicio cotice, y `daily_route_cap` limita las consultas por día (hora de Caracas).

### Mapa del panel de Entregas (Google Maps)
El editor gráfico de zonas usa una clave **de navegador**, distinta de la del servidor:

| Variable | Dónde se usa | Restricciones en Google Cloud |
| --- | --- | --- |
| `NEXT_PUBLIC_MAPS_BROWSER_KEY` | Navegador (mapa del panel) | HTTP referrer: dominios del panel (producción, pruebas y `localhost` si la usas en tu PC). API: solo Maps JavaScript API |
| `MAPS_SERVER_KEY` | Solo servidor (Routes API) | API: solo Routes API. Nunca con prefijo `NEXT_PUBLIC_` |

Si la clave del navegador falta, no tiene formato de clave de Google o es igual a la del servidor, el panel muestra un aviso y sigue funcionando con el editor GeoJSON. Cada vez que se abre el mapa cuenta como una carga de Maps JavaScript API (Dynamic Maps).

### Archivos involucrados
- `src/config/environment.ts`: detección del entorno (normal y estricta).
- `src/config/site-url.ts`: URL de los enlaces de seguimiento.
- `src/integrations/whatsapp/send-policy.ts`: qué se puede enviar en cada entorno.
- `src/integrations/whatsapp/cloud-api.ts`: aplica la política antes de cada envío.
- `src/integrations/routes/call-policy.ts`: cuándo se puede consultar Google Routes y lectura de `MAPS_SERVER_KEY`.
- `src/integrations/maps/browser-key.ts`: estado de `NEXT_PUBLIC_MAPS_BROWSER_KEY` (sin exponer la del servidor).
- `src/components/layout/environment-banner.tsx`: la franja, en el layout raíz (tienda y panel).
- `src/app/layout.tsx` y `src/app/admin/layout.tsx`: prefijo del título y `noindex`.
- `.github/workflows/ci.yml` (llega en `docs/ci/ci.yml`; ver paso 0): verificación automática (lint, tipos, pruebas unitarias, pruebas de BD y build).
- `tests/environment.test.mjs`: pruebas de todo lo anterior (`npm run test:unit`).
