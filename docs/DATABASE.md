# Base de datos — Samurai Rolls

PostgreSQL en Supabase. Todo el esquema vive en `supabase/migrations/` (migraciones incrementales, sin operaciones destructivas). Los tipos TypeScript se generan desde ahí: `npm run gen:types` → `src/types/database.ts`.

> **Regla:** toda la información comercial (productos, precios, métodos de pago, datos bancarios, tasas, horarios, zonas, personal) se carga **desde el panel**. Las migraciones solo crean estructura. La única fila que crean es la configuración inicial de la tienda, que nace **con pedidos desactivados** (`orders_enabled = false`).

## 1. Relaciones

```mermaid
erDiagram
  auth_users ||--|| profiles : "perfil"
  profiles ||--o{ user_roles : "roles"
  profiles |o--o| drivers : "cuenta del repartidor"

  categories ||--o{ products : ""
  products ||--o{ product_images : ""
  media_assets ||--o{ product_images : ""
  products ||--o{ product_option_groups : ""
  product_option_groups ||--o{ product_options : ""
  products ||--o{ combo_components : "combo"
  promotions ||--o{ promotion_products : ""
  products ||--o{ promotion_products : ""
  media_assets ||--o{ banners : ""
  media_assets |o--o{ store_settings : "logo, favicon, portada"

  customers ||--o{ customer_addresses : ""
  delivery_zones |o--o{ customer_addresses : ""
  customers ||--o{ orders : ""
  payment_methods ||--o| payment_method_details : "datos privados"
  payment_methods |o--o{ orders : ""
  orders ||--|{ order_items : "instantánea"
  orders ||--o{ order_events : "historial"
  orders ||--o{ payments : ""
  orders ||--o| deliveries : ""
  drivers |o--o{ deliveries : ""
  orders ||--o{ print_jobs : ""
  drivers ||--o{ driver_settlements : ""
  driver_settlements ||--|{ driver_settlement_items : ""
  deliveries ||--o| driver_settlement_items : "se liquida una vez"
```

## 2. Tablas

| Módulo | Tablas |
| --- | --- |
| Usuarios y personal | `profiles`, `user_roles` (roles `admin`, `cashier`, `kitchen`, `driver`; un usuario puede tener varios) |
| Clientes | `customers` (identificados por teléfono, sin cuenta obligatoria), `customer_addresses` |
| Catálogo | `categories`, `products`, `product_images`, `product_option_groups`, `product_options`, `combo_components` |
| Multimedia | `media_assets` + vista `media_usage` |
| Contenido | `banners`, `promotions`, `promotion_products` |
| Configuración | `store_settings` (fila única), `payment_methods`, `payment_method_details`, `exchange_rates` |
| Delivery | `delivery_zones`, `drivers`, `deliveries`; motor de delivery: `delivery_config` (fila única con el origen), `delivery_surcharges`, `delivery_quotes`, `delivery_provider_calls` |
| Pedidos | `orders`, `order_items`, `order_events` |
| Pagos | `payments` |
| Finanzas | `driver_settlements`, `driver_settlement_items`, `expenses` |
| Impresión | `print_jobs` |
| Sistema | `audit_log` (todo cambio en tablas clave; nadie lo puede borrar) |
| Archivada | `staff_profiles_legacy` (modelo anterior; conservada, sin acceso desde la API) |

### Decisiones de diseño
- **Montos en centavos enteros** (`bigint`): sin errores de redondeo.
- **Precios independientes por moneda.** `price_usd_cents` y `price_ves_cents` son opcionales, pero cada plato necesita al menos uno. Comprar en una moneda exige precio en esa moneda. La única excepción es `store_settings.ves_price_policy = 'convert_from_usd'`, y por defecto está en `manual_only`.
- **Instantánea histórica.** Cada pedido copia nombre y precio de cada plato, las opciones elegidas, la moneda y la tasa vigente. Cambiar el catálogo después no altera pedidos pasados.
- **Delivery cobrado ≠ pago al repartidor.** `deliveries.fee_charged_cents` guarda lo que pagó el cliente y `deliveries.driver_pay_cents` lo que se paga al repartidor. Son columnas separadas y pueden ser distintas.
- **Nada se borra.** Pedidos, pagos, gastos y tasas no tienen política de DELETE. Los gastos se anulan con motivo, las tasas se corrigen registrando una nueva y los productos se desactivan.
- **Número de pedido** `SR-000001`: proviene de una secuencia de PostgreSQL, que no se repite ni con pedidos simultáneos.

## 3. Ciclo del pedido

```
pending_payment ──(approve_payment: pago aprobado a mano)──▶ confirmed ──▶ preparing ──▶ ready ──┬─▶ out_for_delivery ──▶ delivered   (delivery)
       │                                                         │                               └─▶ delivered                       (recogida)
       └──────────────────────────── cancelled ◀─────────────────┴── (con motivo; nunca desde delivered)
```

Un trigger (`orders_guard`) aplica estas reglas a **cualquier** cambio, venga de donde venga:
- Solo se permiten las transiciones del diagrama.
- `confirmed` exige un pago con estado `approved`.
- Los importes quedan congelados al salir de `pending_payment`.

Los efectos los produce otro trigger (`orders_after_status_change`), así ocurren siempre una sola vez:

| Al pasar a… | Ocurre |
| --- | --- |
| `confirmed` | Se crea la entrega (si es delivery) y **una** comanda `kitchen_ticket` |
| `ready` | Se crea **un** comprobante `sale_receipt` |
| `cancelled` | Los trabajos de impresión pendientes se anulan |
| Cualquier cambio | Se registra en `order_events` |

## 4. Funciones transaccionales

| Función | Quién | Qué hace |
| --- | --- | --- |
| `create_order(jsonb)` | Servidor (`service_role`) | Checkout de invitados. Calcula precios **desde el catálogo** (ignora los del navegador), valida moneda, opciones y zona, y crea cliente, pedido, líneas, pago pendiente y evento. Es idempotente por `client_request_id`. |
| `approve_payment(id)` | Caja, admin | Bloquea pago y pedido (`FOR UPDATE`), aprueba y confirma; el trigger crea la comanda. **Idempotente**: aprobar dos veces no duplica nada. |
| `start_payment_review`, `reject_payment` (motivo obligatorio), `create_payment_for_order` | Caja, admin | Verificación manual |
| `record_refund` | Admin | Registra un reembolso sobre un pago aprobado |
| `set_order_adjustments` | Caja, admin | Descuento y costo de delivery manual (solo antes del pago), con **motivo obligatorio** que queda en `order_events` junto al costo anterior y el nuevo. Actualiza el pago pendiente. La versión sin motivo ya no se puede ejecutar desde la API. |
| `purge_delivery_quotes` | Servidor (`service_role`) | Borra cotizaciones de delivery vencidas y sin usar |
| `set_order_status` | Cocina (preparing/ready), caja, admin | Cambios de estado con permisos por rol |
| `assign_delivery` | Caja, admin | Asigna repartidor y su pago |
| `driver_update_delivery` | Repartidor | Solo **sus** entregas y solo el estado; el pedido avanza con la entrega |
| `claim_print_jobs`, `complete_print_job`, `fail_print_job` | Servicio de impresión (`service_role`) | Cola con `FOR UPDATE SKIP LOCKED`, reintentos y recuperación de trabajos huérfanos |
| `retry_print_job`, `reprint_order_ticket` | Caja, admin | Reintento de fallidos y reimpresión **explícita** (trabajo nuevo marcado) |
| `create_driver_settlement`, `close_driver_settlement` | Admin | Liquidación diaria; una entrega se liquida una sola vez; las cerradas no se modifican |
| `get_order_status`, `get_order_payment_instructions`, `report_payment` | Cliente invitado (con su token) | Consultar su pedido, ver los datos para pagar e informar «Ya pagué». Esto último **no** aprueba nada. |
| `bootstrap_first_admin` | Servidor (`/setup`) | Crea el primer administrador y se desactiva sola cuando ya existe uno |

## 5. RLS por rol

| Recurso | Visitante | Cliente con cuenta | Repartidor | Cocina | Caja | Admin |
| --- | --- | --- | --- | --- | --- | --- |
| Catálogo, banners, promociones vigentes, zonas activas, tasa | Leer | Leer | Leer | Leer | Leer | Gestionar |
| Métodos de pago activos (nombre, instrucciones) | Leer | Leer | — | — | Leer | Gestionar |
| Datos bancarios (`payment_method_details`) | Solo los de **su** pedido, vía token | Igual | — | — | Leer | Gestionar |
| Configuración de la tienda | Leer | Leer | Leer | Leer | Leer | Editar |
| Clientes y direcciones | — | Los suyos | — | — | Gestionar | Gestionar |
| Pedidos y líneas | Su pedido vía token | Los suyos | Los de sus entregas | Confirmados / en preparación / listos | Todos | Todos |
| Pagos | — | — | — | — | Leer + funciones | Leer + funciones |
| Entregas | — | — | Las suyas (cambios vía función) | — | Gestionar | Gestionar |
| Cola de impresión | — | — | — | Leer | Leer, reintentar | Leer, reintentar |
| Liquidaciones | — | — | Las suyas | — | — | Gestionar |
| Gastos, auditoría | — | — | — | — | — | Leer / registrar |
| Roles del personal | — | — | Los propios | Los propios | Los propios | Asignar a **otros** |

- **Nadie puede asignarse roles a sí mismo**, ni siquiera un admin.
- Todas las tablas de `public` tienen RLS activado. Ninguna función privilegiada se puede ejecutar como `anon`. Ambas cosas las verifica `npm run test:db`.
- Supabase concede `EXECUTE` a `anon` y `authenticated` en cada función nueva; las migraciones lo retiran explícitamente en las funciones sensibles.

## 6. Storage

- **Bucket `storefront-media`:** público para lectura, máximo 5 MB, solo JPG, PNG, WebP y AVIF. Es donde se suben las imágenes nuevas.
- **Bucket `media`:** se conserva para las imágenes que ya existían. La columna `media_assets.bucket` indica en cuál está cada imagen.
- **Escritura:** solo `admin`, y solo dentro de `brand-assets/`, `product-images/`, `category-images/`, `promotional-banners/` y `homepage-media/`.
- **Base de datos:** guarda solo referencias y metadatos, nunca archivos.

## 7. Contrato del servicio local de impresión (para desarrollarlo aparte)

El servicio corre en la PC del local, junto a la impresora térmica de 80 mm, con la clave secreta guardada **solo en esa PC**:

1. `claim_print_jobs('pos-cocina', 5)` devuelve trabajos en `processing`, cada uno con su `payload` ya armado.
2. Imprime el `payload`, que es una instantánea del pedido. No necesita consultar nada más.
3. Si sale bien llama a `complete_print_job(id, 'pos-cocina')`; si falla, a `fail_print_job(id, 'pos-cocina', 'motivo')`. Tras un fallo, el trabajo vuelve a la cola hasta `max_attempts` intentos.
4. Si el servicio se cae a mitad de un trabajo, ese trabajo se vuelve a tomar pasados 5 minutos.

## 8. Motor de delivery (migración 20261217000100)

- **Apagado por defecto** (`delivery_config.engine_enabled = false`). Apagado, `create_order()` cobra la tarifa fija de la zona elegida, igual que antes, y guarda `delivery_fee_source = 'zone_fixed'` con su desglose.
- **Encendido**, `create_order()` solo acepta el costo de una cotización (`delivery.quote_id`) que escribió el servidor: la bloquea (`FOR UPDATE`), rechaza las vencidas, usadas o fuera de cobertura, copia costo y desglose al pedido y la marca como usada. Sin cotización verificada aplica la contingencia «costo por confirmar» (política `manual`) o rechaza (política `block`).
- **Copia inmutable:** `orders.delivery_fee_breakdown`, `delivery_quote_id`, `delivery_lat` y `delivery_lng` no se modifican después de crear el pedido. El costo, el estado «por confirmar» y su fuente solo cambian con `set_order_adjustments` (activador `orders_delivery_guard`).
- **Zonas:** las existentes quedan en `pricing_mode = 'fixed'` con sus tarifas. Una zona `free` no admite tarifas; una zona `distance` exige base y precio por km. Cada cambio de zonas, recargos u origen sube `delivery_config.tariff_version`.
- **RLS:** cotizaciones y registro de llamadas solo los escribe el servidor; caja y admin leen cotizaciones; solo admin edita configuración, zonas y recargos.
- Pruebas: `supabase/tests/delivery-engine.mjs` (parte de `npm run test:db`).

### 8.1 Distancias de Google: qué se guarda (Fase 4)

Condiciones revisadas el 20-12-2026 (Google Maps Platform Service Specific Terms, §19 Routes API, y la página «Policies» de Routes API). De Routes API solo se pueden **cachear latitud y longitud hasta 30 días** (y los `place_id` sin límite). La **distancia** (`routes.distanceMeters`) es contenido de Google sin permiso de caché ni de almacenamiento. Por eso:

| Dato | Qué hace el código |
| --- | --- |
| Coordenadas del cliente | Son del cliente (no salen de Google): se guardan en la cotización y en el pedido, como en la Fase 2. |
| Caché de rutas | **No existe.** `route_cache_hours` no se usa. Cada cotización por distancia es una consulta. |
| Cotización (`delivery_quotes`) | `distance_m` siempre `null`. El desglose no lleva `distance_m` ni `distance_km`; sí los importes (base, por distancia, recargos, mínimo, máximo, final) y el código técnico del proveedor. |
| Registro (`delivery_provider_calls`) | Proveedor, tipo, código normalizado en `status`, latencia, cotización y fecha. Sin clave, dirección ni respuesta. |
| Pedido (`orders.delivery_fee_breakdown`) | Copia del desglose de la cotización: tampoco lleva la distancia. |
| Navegador | Recibe el precio o «Costo por confirmar». Nunca la distancia. |

Los importes son el precio de Samurai Rolls, no contenido de Google; aun así, el importe por distancia permite deducir los km aproximados. Si quieres máxima prudencia, confírmalo con Google o con un asesor legal.

**Conflicto con el esquema actual.** El check `delivery_quotes_verified_has_route` exige `distance_m` para el estado `verified`, así que hoy una cotización verificada (por distancia o de zona fija) no se puede guardar: el servicio la degrada a «costo por confirmar». **Migración mínima propuesta (NO aplicada, pendiente de aprobación):**

```sql
alter table public.delivery_quotes drop constraint delivery_quotes_verified_has_route;
-- La distancia de Google no se almacena
alter table public.delivery_quotes add constraint delivery_quotes_no_route_distance check (distance_m is null);
-- verified: o vino del proveedor (zona por distancia) o es tarifa fija de zona
alter table public.delivery_quotes add constraint delivery_quotes_verified_source
  check (status <> 'verified' or provider is not null or breakdown ->> 'rule' = 'fixed');
alter table public.delivery_config alter column route_cache_hours set default 0;
update public.delivery_config set route_cache_hours = 0;
```

Probada en PGlite sobre todas las migraciones: rechaza `verified` sin origen y cualquier `distance_m`; acepta `verified` por distancia y de zona fija, `unverified` y `free`. No toca pedidos ni cotizaciones existentes (el motor nunca se activó, así que no hay ninguna).

**Servicio:** `src/services/delivery/quote.service.ts` (`requestDeliveryQuote`). Aislado: nada lo llama todavía, y con `engine_enabled = false` responde `disabled` sin leer zonas ni llamar a Google.

### 8.2 Panel de Entregas (Fase 5)

`/admin/entregas` (solo `admin`): resumen, zonas, cobertura, tarifas, recargos, despacho y proveedor, y calculadora. Escribe con la sesión del administrador sobre las tablas de la Fase 2 (`delivery_zones`, `delivery_surcharges`, `delivery_config`): RLS vuelve a comprobar el rol y `audit_row()` deja en `audit_log` quién, cuándo, la fila anterior y la nueva. No usa la clave secreta, no toca `engine_enabled` ni consulta a Google. Reglas compartidas por formulario y servidor: `src/services/delivery/admin-rules.ts`. Pruebas: `tests/delivery-admin.test.mjs` y `supabase/tests/delivery-admin.mjs`.

**Editor de cobertura.** Software libre y sin costo: MapLibre GL JS + mapas de OpenStreetMap vía OpenFreeMap (sin clave, sin límites, uso comercial permitido; el crédito de OpenStreetMap es obligatorio y lo muestra el mapa) + Terra Draw con su adaptador para MapLibre. Permite dibujar con clics, cerrar el polígono, seleccionar, mover y agregar o eliminar vértices, cancelar cambios, eliminar la geometría con confirmación, ver las demás zonas por modalidad y estado, resaltar superposiciones con igual prioridad y centrar en la zona o en el despacho. El mapa solo entrega GeoJSON al formulario; al guardar, el servidor lo valida con el motor geográfico y pide confirmación antes de modificar una zona existente. Los polígonos con huecos se muestran pero se editan en GeoJSON. Sin conexión a OpenFreeMap o sin WebGL, queda el editor GeoJSON.

**Cobrar por lejanía sin costo.** Las zonas por distancia necesitan un proveedor de rutas (Google Routes es de pago). La alternativa gratuita es dibujar zonas fijas anidadas (por ejemplo «hasta 3 km», «de 3 a 6 km») siguiendo las calles, con mayor prioridad en la interior: el motor elige la de mayor prioridad que contiene el destino y no consulta ningún servicio externo. Una opción libre futura para distancia exacta es OSRM en un servidor propio (requiere añadir `osrm` al tipo `delivery_provider` con una migración y un adaptador nuevo).

**Cambios de base de datos sugeridos (no aplicados):**
- `audit_log` no tiene columna de **motivo**. Hoy el panel registra quién, cuándo y los valores, pero no el porqué. Opción mínima: columna `reason text` y que el panel la envíe con una variable de sesión que lea `audit_row()`.
- La regla «una zona gratuita no tiene recargos propios» la valida el servidor, no la base. Un activador en `delivery_surcharges`/`delivery_zones` la haría inviolable.
- El borrado de zonas comprueba referencias antes de borrar; entre la comprobación y el borrado podría aparecer una referencia nueva (`ON DELETE SET NULL`). Una función `delete_delivery_zone(id)` que bloquee y compruebe en la misma transacción lo cerraría.
- `delivery_config` permite al admin cambiar `engine_enabled` por la API. El panel no lo expone; si se quiere que solo se active con un procedimiento explícito, separar ese permiso.

### 8.3 Ubicación GPS en el checkout (migración 20261221000100)
El checkout ofrece «Detectar mi ubicación (GPS)». El servidor de la tienda busca el polígono activo que contiene el punto (`services/delivery/locate.service.ts`, misma regla de prioridades del motor, sin proveedores de pago) y, si lo encuentra, usa esa zona aunque el navegador mande otra; si no, vale la zona elegida en la lista. `create_order()` (motor apagado) valida las coordenadas, las guarda en `orders.delivery_lat/lng` y en la dirección del cliente, y anota en `delivery_fee_breakdown` `location` (`gps`/`none`) y `zone_from` (`polygon`/`list`). Las coordenadas **no cambian el precio**: sigue siendo la tarifa fija de la zona. El panel muestra el enlace de Google Maps. Sin la migración aplicada, la función anterior ignora las coordenadas y todo sigue funcionando. Archivo para Supabase: `supabase/deploy/actualizar-20261221-ubicacion-checkout.sql` (se puede ejecutar más de una vez). Pruebas: `supabase/tests/checkout-location.mjs`.
