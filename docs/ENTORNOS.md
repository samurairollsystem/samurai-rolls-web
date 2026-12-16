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
El archivo viene en `docs\ci\verificar.yml` y GitHub solo lo lee desde `.github\workflows\`. En PowerShell, dentro de la carpeta del proyecto:
```powershell
New-Item -ItemType Directory -Force .github\workflows | Out-Null
Move-Item docs\ci\verificar.yml .github\workflows\verificar.yml
```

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

3. Variables que deben quedar **solo en Production**: `CRON_SECRET`, `WHATSAPP_*` y `NEXT_PUBLIC_SITE_URL` si existen. En pruebas el código ya bloquea WhatsApp, pero así no hay claves reales donde no hacen falta.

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
   - ejecuta `npm run check` (lint, tipos, pruebas de la base de datos y build). **Si algo falla, no publica nada**;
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

Puedes forzarlo con `APP_ENV=staging` en `.env.local`, por ejemplo para ver la franja en tu PC.

Lo que cambia:
- `src/components/layout/environment-banner.tsx`: franja de aviso, solo en staging.
- `src/app/layout.tsx`: prefijo `[PRUEBAS]` en el título y `noindex`.
- `src/integrations/whatsapp/cloud-api.ts`: la API de WhatsApp solo envía en producción. Para probar plantillas a propósito, usa `WHATSAPP_ALLOW_NON_PRODUCTION=1` y **un número tuyo**.
- `src/services/notifications.service.ts`: en staging, los enlaces de seguimiento apuntan a la URL de la rama `staging` (`VERCEL_BRANCH_URL`), nunca a la tienda real.
- `.github/workflows/verificar.yml`: verificación automática en GitHub (lint, tipos, pruebas de BD y build).
