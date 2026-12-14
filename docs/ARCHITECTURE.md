# Arquitectura — Samurai Rolls

## 1. Principios

1. **Configuración centralizada.** Identidad visual y datos comerciales viven en `src/config` y `src/styles/theme.css`. Los componentes solo consumen tokens.
2. **Capas separadas.** UI → servicios → fuente de datos. Las páginas nunca consultan Supabase directamente; llaman a `src/services/*`.
3. **El servidor decide.** Precios, totales, estados de pedido y aprobación de pagos se calculan y validan en servidor. El cliente solo muestra y envía intenciones.
4. **Nada se borra.** Pedidos, pagos e impresiones cambian de estado; no se eliminan. Toda transición queda en un historial.
5. **Datos demo aislados.** `src/data/demo` no se importa fuera de `src/services`. Ninguna venta se registra con datos demo.

## 2. Estructura de carpetas

```
src/
├── app/
│   ├── (store)/            Tienda pública (grupo de rutas: no afecta la URL)
│   │   ├── layout.tsx      Header, footer y barra inferior móvil
│   │   ├── page.tsx        Inicio
│   │   ├── menu/           Catálogo y filtro por categoría
│   │   ├── producto/[slug] Ficha de producto / combo
│   │   ├── combos/  promociones/  carrito/  checkout/
│   ├── admin/              Panel administrativo
│   │   ├── layout.tsx      Barra lateral (escritorio) / fila desplazable (móvil)
│   │   ├── page.tsx        Dashboard
│   │   └── [module]/       Comodín para módulos pendientes
│   ├── layout.tsx          Raíz: fuentes, metadata, <html lang="es">
│   └── not-found.tsx
├── components/
│   ├── ui/                 Primitivas sin lógica de negocio (Button, Badge, Container…)
│   ├── layout/             Header, footer, navegación, logotipo
│   ├── store/              Componentes de la tienda (ProductCard, Price, CategoryRail…)
│   └── admin/              Componentes del panel
├── config/                 brand, fonts, currency, navigation
├── data/demo/              Contenido ficticio
├── integrations/           Servicios externos (whatsapp; luego impresión)
├── lib/                    Utilidades puras (cn, money, env, paths) y clientes Supabase
├── services/               Acceso a datos (catalog.service.ts)
├── styles/                 theme.css + fuentes autoalojadas
└── types/                  Tipos de dominio (catalog, auth)
supabase/migrations/        SQL versionado (desde la fase de Base de datos)
docs/                       Esta documentación
```

## 3. Decisiones técnicas

| Decisión | Motivo |
| --- | --- |
| **Cache Components + Partial Prefetching** (por defecto en Next 16.5) | El catálogo se prerenderiza; lo dinámico (sesión, carrito) se transmite después. Las rutas con parámetros usan `generateStaticParams`. `dynamicParams` no es compatible y no se usa. |
| **Fuentes autoalojadas** (`next/font/local`) | La compilación no depende de Google Fonts y no hay petición a terceros en producción. |
| **Montos en centavos enteros** (`Money.usdCents`, `vesCents`) | Evita errores de coma flotante en totales y conversiones. |
| **Precios en ambas monedas por producto** | El negocio fija precios en Bs. por separado; la tasa es solo de referencia. Cada pedido guardará moneda, precios y tasa usados. |
| **Tokens en `@theme` de Tailwind 4** | Una sola fuente para colores: generan clases (`bg-brand`) y variables CSS. |
| **Ruta `admin/[module]` comodín** | Navegación completa desde ya. Al construir un módulo se crea su carpeta propia, que tiene prioridad. |
| **Barra inferior en móvil** | La mayoría de pedidos llega desde el teléfono; todas las secciones quedan al alcance del pulgar. |
| **Sin botones decorativos** | Las funciones de fases futuras se muestran como avisos con un enlace real, nunca como botones sin acción. |

## 4. Seguridad (plan)

- Solo `NEXT_PUBLIC_SUPABASE_URL` y la clave **publicable** llegan al navegador (`src/lib/env.ts` lo valida con Zod). La clave secreta solo en servidor.
- `src/lib/supabase/server.ts` importa `server-only`: no puede terminar en un bundle de cliente.
- Fase Auth: `proxy.ts` (antes `middleware.ts`) refresca la sesión; cada página del panel verifica el rol en servidor; RLS en todas las tablas.
- **Aprobación de pago** como función SQL transaccional (`approve_payment`): cambia el estado del pago y del pedido, escribe en el historial y crea el trabajo de impresión de la comanda, todo o nada. Clave de idempotencia para impedir duplicados.
- Los pedidos se crean con un `client_request_id` único para que un doble clic no genere dos pedidos.

## 5. Plan por fases

| Fase | Contenido | Estado |
| --- | --- | --- |
| 1 | Estructura, Next.js + TS, Tailwind, sistema visual, navegación | ✅ Lista para revisión |
| 2 | Base de datos: esquema, migraciones, RLS, tipos generados, semillas demo | Pendiente |
| 3 | Autenticación del personal y roles (proxy.ts, guardas en servidor) | Pendiente |
| 4 | Catálogo dinámico desde Supabase + CRUD de productos, categorías y banners | Pendiente |
| 5 | Carrito, checkout, monedas, delivery/retiro, instrucciones de pago, WhatsApp | Pendiente |
| 6 | Verificación de pagos y gestión de pedidos (transacciones, historial) | Pendiente |
| 7 | Servicio local de impresión (cola, reintentos, control de duplicados, 80 mm) | Pendiente |
| 8 | Delivery, repartidores y liquidaciones | Pendiente |
| 9 | Clientes, gastos, reportes y configuración | Pendiente |

## 6. Servicio de impresión (diseño previsto)

Proceso Node independiente que corre en una PC del local junto a la impresora térmica de 80 mm (ESC/POS):

1. Escucha la tabla `print_jobs` (Supabase Realtime, con sondeo de respaldo).
2. Reclama un trabajo con `UPDATE … WHERE status = 'pending' RETURNING` (evita que dos instancias impriman lo mismo).
3. Estados: `pending → printing → printed | failed`, con contador de reintentos y backoff.
4. Unicidad `(order_id, template)` en BD: una comanda por pedido, un comprobante por pedido. Las reimpresiones son trabajos explícitos marcados como tales.
