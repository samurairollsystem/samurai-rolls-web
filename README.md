# Samurai Rolls — Plataforma e-commerce

Tienda en línea y panel administrativo para un restaurante de sushi. Plantilla modular: logotipo, colores, tipografías, productos, precios y datos comerciales se reemplazan sin tocar la arquitectura.

**Estado:** Etapa 1 del rediseño: identidad negro/rojo/dorado, tienda pública, base de datos con RLS, acceso del personal y Biblioteca multimedia. Sin Supabase conectado, la tienda muestra contenido de demostración. Para conectarlo, ver [`docs/SUPABASE.md`](docs/SUPABASE.md).

## Stack

| Pieza | Versión |
| --- | --- |
| Next.js (App Router, Turbopack, Cache Components) | 16.5.1 |
| React | 19.3 |
| TypeScript (strict) | 5.x |
| Tailwind CSS | 4.3 |
| Supabase (`@supabase/ssr`, `@supabase/supabase-js`) | 0.12 / 2.120 |
| Zod | 4.6 |

Requiere Node.js 20.9 o superior.

## Puesta en marcha

```bash
npm install
cp .env.example .env.local   # opcional en Fase 1: la app funciona sin Supabase
npm run dev                  # http://localhost:3000
```

| Script | Qué hace |
| --- | --- |
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Compilación de producción (incluye chequeo de tipos) |
| `npm start` | Sirve la compilación |
| `npm run lint` | ESLint |
| `npm run test:db` | 112 pruebas de migraciones, RLS y funciones transaccionales en un Postgres embebido |
| `npm run gen:types` | Regenera `src/types/database.ts` desde las migraciones |

## Rutas

**Tienda:** `/`, `/menu`, `/menu/[categoria]`, `/producto/[slug]`, `/combos`, `/promociones`, `/carrito`, `/checkout`
**Panel:** `/admin` y `/admin/[modulo]` (13 módulos, ver `src/config/navigation.ts`)

## Personalizar la marca

**Desde el panel, sin tocar código** (con Supabase conectado):

| Qué | Dónde |
| --- | --- |
| Logotipo, favicon, foto de portada, foto de la sección de marca | Panel → Marca y contacto |
| Nombre, frase, descripción, WhatsApp, Instagram, dirección, zona de delivery, horario | Panel → Marca y contacto |
| Todas las imágenes (subir, sustituir, eliminar, texto alternativo) | Panel → Biblioteca multimedia |

**En código** (diseño):

| Qué | Dónde |
| --- | --- |
| Colores, radios, sombras | `src/styles/theme.css` |
| Tipografías | `src/styles/fonts/*.woff2` + `src/config/fonts.ts` |
| Menús de tienda y panel | `src/config/navigation.ts` |
| Valores iniciales de la marca (sin Supabase) | `src/config/brand.ts` |

Ver [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) (arquitectura y fases), [`docs/DATABASE.md`](docs/DATABASE.md) (modelo de datos, RLS y funciones) y [`docs/SUPABASE.md`](docs/SUPABASE.md) (despliegue).
