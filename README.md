# Samurai Rolls — Plataforma e-commerce

Tienda en línea y panel administrativo para un restaurante de sushi. Plantilla modular: logotipo, colores, tipografías, productos, precios y datos comerciales se reemplazan sin tocar la arquitectura.

**Estado:** Fase 1 — fundamentos técnicos (estructura, sistema visual, navegación). Todo el contenido es de demostración.

## Stack

| Pieza | Versión |
| --- | --- |
| Next.js (App Router, Turbopack, Cache Components) | 16.5.1 |
| React | 19.3 |
| TypeScript (strict) | 5.x |
| Tailwind CSS | 4.3 |
| Supabase (`@supabase/ssr`, `@supabase/supabase-js`) | 0.12 / 2.120 (clientes listos, aún sin uso) |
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

## Rutas

**Tienda:** `/`, `/menu`, `/menu/[categoria]`, `/producto/[slug]`, `/combos`, `/promociones`, `/carrito`, `/checkout`
**Panel:** `/admin` y `/admin/[modulo]` (13 módulos, ver `src/config/navigation.ts`)

## Personalizar la marca

| Qué | Dónde |
| --- | --- |
| Colores, radios, sombras | `src/styles/theme.css` |
| Tipografías | `src/styles/fonts/*.woff2` + `src/config/fonts.ts` |
| Nombre, contacto, WhatsApp, dirección, horario | `src/config/brand.ts` |
| Logotipo | `src/components/layout/wordmark.tsx` |
| Menús de tienda y panel | `src/config/navigation.ts` |
| Moneda y tasa demo | `src/config/currency.ts` |
| Productos de demostración | `src/data/demo/catalog.ts` |

Los componentes no contienen colores hexadecimales ni datos del negocio: todo sale de esos archivos.

Ver [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) para la arquitectura completa y el plan por fases.
