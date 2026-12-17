-- =====================================================================
-- SAMURAI ROLLS · Actualización: motor de delivery híbrido, Fase 2 (migración 20261217000100)
-- =====================================================================
-- Cómo usarlo: Supabase → SQL Editor → New query → pega TODO este archivo → Run.
-- Va dentro de una transacción: si algo falla, NO se aplica nada.
-- Aditiva: crea tablas y columnas nuevas, conserva zonas, pedidos y tarifas.
-- El motor queda APAGADO: los pedidos se siguen cobrando con la tarifa fija de la zona.
-- IMPORTANTE: después de aplicarla, publica la versión de la app que pide el
-- motivo del ajuste (la pantalla anterior de caja ya no podrá ajustar sin motivo).
-- Ejecútalo UNA vez. Aplicarlo primero en el entorno de Pruebas.
-- Generado desde supabase/migrations: 20261217000100_delivery_engine.sql

begin;

-- ▼▼▼ 20261217000100_delivery_engine.sql ▼▼▼
-- =====================================================================
-- SAMURAI ROLLS · 2026-12-17 · Motor de delivery híbrido (Fase 2: base de datos)
-- ---------------------------------------------------------------------
-- Migración ADITIVA. No borra tablas, columnas, datos, políticas ni
-- funciones. Prepara la base para cotizar el delivery por zona
-- geográfica, distancia real por carretera y tarifas configurables.
--
-- El motor nace APAGADO (delivery_config.engine_enabled = false): con el
-- motor apagado create_order() calcula el delivery exactamente como antes
-- (tarifa fija de la zona elegida). Encenderlo es una decisión posterior.
--
-- Incluye:
--   · delivery_config (fila única con el origen de despacho aprobado)
--   · delivery_zones ampliada (modo, prioridad, polígono, tarifas)
--   · delivery_surcharges, delivery_quotes, delivery_provider_calls
--   · orders y customer_addresses ampliadas (coordenadas y desglose)
--   · create_order() nueva versión (cotizaciones con FOR UPDATE)
--   · set_order_adjustments() con motivo obligatorio
--   · orders_delivery_guard: el costo de delivery solo cambia por función
--   · purge_delivery_quotes()
-- =====================================================================

-- ---------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------
create type public.delivery_provider as enum ('google', 'mapbox');
create type public.delivery_fallback_policy as enum ('manual', 'block');
create type public.delivery_pricing_mode as enum ('free', 'distance', 'fixed');
create type public.delivery_quote_status as enum ('verified', 'free', 'out_of_coverage', 'unverified', 'rejected');
create type public.delivery_call_kind as enum ('route', 'geocode');
create type public.delivery_fee_source as enum ('engine', 'zone_fixed', 'manual');

-- ---------------------------------------------------------------------
-- A. Configuración global (una sola fila)
-- ---------------------------------------------------------------------
create table public.delivery_config (
  id                       smallint primary key default 1 check (id = 1),
  origin_name              text not null check (char_length(origin_name) between 1 and 120),
  origin_address           text not null default '' check (char_length(origin_address) <= 300),
  origin_lat               numeric(9,6) not null check (origin_lat between -90 and 90),
  origin_lng               numeric(9,6) not null check (origin_lng between -180 and 180),
  origin_place_id          text check (origin_place_id is null or char_length(origin_place_id) between 1 and 300),
  origin_active            boolean not null default true,
  provider                 public.delivery_provider not null default 'google',
  max_distance_km          numeric(6,2) check (max_distance_km is null or (max_distance_km > 0 and max_distance_km <= 200)),
  quote_ttl_minutes        integer not null default 15 check (quote_ttl_minutes between 1 and 120),
  route_cache_hours        integer not null default 24 check (route_cache_hours between 0 and 720),
  fallback_policy          public.delivery_fallback_policy not null default 'manual',
  -- 1 = sin redondeo. El paso real lo define el propietario más adelante.
  rounding_step_usd_cents  integer not null default 1 check (rounding_step_usd_cents between 1 and 1000),
  daily_route_cap          integer not null default 500 check (daily_route_cap between 0 and 100000),
  tariff_version           integer not null default 1 check (tariff_version >= 1),
  engine_enabled           boolean not null default false,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);

-- Origen aprobado por el propietario. Sin dirección ni Place ID inventados.
insert into public.delivery_config (id, origin_name, origin_lat, origin_lng)
values (1, 'Samurai Rolls', 10.492200, -66.852100);

-- ---------------------------------------------------------------------
-- B. Zonas: se amplían; las existentes quedan como 'fixed' con su tarifa
-- ---------------------------------------------------------------------
alter table public.delivery_zones
  add column pricing_mode        public.delivery_pricing_mode not null default 'fixed',
  add column priority            integer not null default 0 check (priority between -1000 and 1000),
  add column area                jsonb,
  add column min_lat             numeric(9,6),
  add column max_lat             numeric(9,6),
  add column min_lng             numeric(9,6),
  add column max_lng             numeric(9,6),
  add column base_usd_cents      integer check (base_usd_cents is null or base_usd_cents between 0 and 100000),
  add column per_km_usd_cents    integer check (per_km_usd_cents is null or per_km_usd_cents between 0 and 100000),
  add column surcharge_usd_cents integer check (surcharge_usd_cents is null or surcharge_usd_cents between 0 and 100000),
  add column min_fee_usd_cents   integer check (min_fee_usd_cents is null or min_fee_usd_cents between 0 and 1000000),
  add column max_fee_usd_cents   integer check (max_fee_usd_cents is null or max_fee_usd_cents between 0 and 1000000),
  add column max_distance_km     numeric(6,2) check (max_distance_km is null or (max_distance_km > 0 and max_distance_km <= 200));

alter table public.delivery_zones
  -- Polígono GeoJSON (Polygon o MultiPolygon); la validación fina la hace el servidor
  add constraint delivery_zones_area_geojson check (
    area is null or (jsonb_typeof(area) = 'object' and area ->> 'type' in ('Polygon', 'MultiPolygon')
                     and jsonb_typeof(area -> 'coordinates') = 'array')),
  -- Rectángulo de búsqueda: los cuatro valores o ninguno, y coherentes
  add constraint delivery_zones_bbox check (
    (min_lat is null and max_lat is null and min_lng is null and max_lng is null)
    or (min_lat is not null and max_lat is not null and min_lng is not null and max_lng is not null
        and min_lat between -90 and 90 and max_lat between -90 and 90
        and min_lng between -180 and 180 and max_lng between -180 and 180
        and min_lat <= max_lat and min_lng <= max_lng)),
  add constraint delivery_zones_area_has_bbox check ((area is null) = (min_lat is null)),
  add constraint delivery_zones_min_le_max check (
    min_fee_usd_cents is null or max_fee_usd_cents is null or min_fee_usd_cents <= max_fee_usd_cents),
  -- Zona gratuita: siempre USD 0, sin ninguna tarifa cargada
  add constraint delivery_zones_free_is_zero check (
    pricing_mode <> 'free' or (
      base_usd_cents is null and per_km_usd_cents is null and surcharge_usd_cents is null
      and min_fee_usd_cents is null and max_fee_usd_cents is null
      and coalesce(fee_usd_cents, 0) = 0 and coalesce(fee_ves_cents, 0) = 0)),
  -- Zona por distancia: base y precio por km son obligatorios
  add constraint delivery_zones_distance_has_rates check (
    pricing_mode <> 'distance' or (base_usd_cents is not null and per_km_usd_cents is not null));

create index delivery_zones_bbox_idx on public.delivery_zones (min_lat, max_lat, min_lng, max_lng) where is_active;

-- ---------------------------------------------------------------------
-- C. Recargos configurables
-- ---------------------------------------------------------------------
create table public.delivery_surcharges (
  id                uuid primary key default gen_random_uuid(),
  name              text not null check (char_length(name) between 1 and 80),
  amount_usd_cents  integer not null check (amount_usd_cents between 0 and 100000),
  -- 0 = domingo … 6 = sábado
  days              smallint[] not null default '{0,1,2,3,4,5,6}'
                    check (cardinality(days) between 1 and 7 and days <@ array[0,1,2,3,4,5,6]::smallint[]),
  starts_at         time,
  ends_at           time,
  zone_id           uuid references public.delivery_zones (id) on delete cascade,
  is_active         boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint delivery_surcharges_window check (
    (starts_at is null and ends_at is null) or (starts_at is not null and ends_at is not null and starts_at <> ends_at))
);
create index delivery_surcharges_zone_idx on public.delivery_surcharges (zone_id);

-- ---------------------------------------------------------------------
-- D. Cotizaciones (solo las escribe el servidor)
-- ---------------------------------------------------------------------
create table public.delivery_quotes (
  id                uuid primary key default gen_random_uuid(),
  status            public.delivery_quote_status not null,
  dest_lat          numeric(9,6) not null check (dest_lat between -90 and 90),
  dest_lng          numeric(9,6) not null check (dest_lng between -180 and 180),
  address_text      text not null default '' check (char_length(address_text) <= 300),
  zone_id           uuid references public.delivery_zones (id) on delete set null,
  distance_m        integer check (distance_m is null or distance_m between 0 and 500000),
  provider          public.delivery_provider,
  fee_usd_cents     integer check (fee_usd_cents is null or fee_usd_cents between 0 and 1000000),
  breakdown         jsonb not null default '{}'::jsonb check (jsonb_typeof(breakdown) = 'object'),
  -- Huella del visitante (hash con sal). Nunca el IP ni datos personales.
  visitor_hash      text check (visitor_hash is null or char_length(visitor_hash) between 16 and 128),
  tariff_version    integer not null check (tariff_version >= 1),
  created_at        timestamptz not null default now(),
  expires_at        timestamptz not null,
  -- Un solo uso: una cotización pertenece como máximo a un pedido
  used_by_order_id  uuid unique references public.orders (id) on delete restrict,
  used_at           timestamptz,
  constraint delivery_quotes_expiry check (expires_at > created_at),
  constraint delivery_quotes_used_pair check ((used_by_order_id is null) = (used_at is null)),
  constraint delivery_quotes_priced check (status not in ('verified', 'free') or fee_usd_cents is not null),
  constraint delivery_quotes_free_is_zero check (status <> 'free' or fee_usd_cents = 0),
  constraint delivery_quotes_verified_has_route check (status <> 'verified' or (distance_m is not null and provider is not null))
);
create index delivery_quotes_unused_expiry_idx on public.delivery_quotes (expires_at) where used_by_order_id is null;
create index delivery_quotes_dest_idx on public.delivery_quotes (dest_lat, dest_lng, created_at desc);
create index delivery_quotes_visitor_idx on public.delivery_quotes (visitor_hash, created_at desc);

-- ---------------------------------------------------------------------
-- E. Registro de llamadas al proveedor (sin claves ni datos del cliente)
-- ---------------------------------------------------------------------
create table public.delivery_provider_calls (
  id          bigint generated always as identity primary key,
  provider    public.delivery_provider not null,
  kind        public.delivery_call_kind not null,
  status      text not null check (status ~ '^[a-z_]{2,40}$'),
  latency_ms  integer check (latency_ms is null or latency_ms between 0 and 600000),
  quote_id    uuid references public.delivery_quotes (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index delivery_provider_calls_created_idx on public.delivery_provider_calls (created_at desc);
create index delivery_provider_calls_quote_idx on public.delivery_provider_calls (quote_id);

-- ---------------------------------------------------------------------
-- F. Pedidos: coordenadas y copia del cálculo aplicado
-- ---------------------------------------------------------------------
-- Pedidos históricos: breakdown '{}' y fuente NULL (no se reinterpreta su cobro).
alter table public.orders
  add column delivery_quote_id      uuid unique references public.delivery_quotes (id) on delete restrict,
  add column delivery_fee_breakdown jsonb not null default '{}'::jsonb,
  add column delivery_lat           numeric(9,6),
  add column delivery_lng           numeric(9,6),
  add column delivery_fee_source    public.delivery_fee_source;

alter table public.orders
  add constraint orders_delivery_breakdown_object check (jsonb_typeof(delivery_fee_breakdown) = 'object'),
  add constraint orders_delivery_point check (
    (delivery_lat is null and delivery_lng is null)
    or (delivery_lat between -90 and 90 and delivery_lng between -180 and 180)),
  add constraint orders_delivery_quote_only_delivery check (delivery_quote_id is null or fulfillment = 'delivery');

-- ---------------------------------------------------------------------
-- G. Direcciones: coordenadas opcionales (zone_id NO decide el cobro)
-- ---------------------------------------------------------------------
alter table public.customer_addresses
  add column lat numeric(9,6),
  add column lng numeric(9,6);
alter table public.customer_addresses
  add constraint customer_addresses_point check (
    (lat is null and lng is null) or (lat between -90 and 90 and lng between -180 and 180));

-- ---------------------------------------------------------------------
-- Mantenimiento: updated_at, auditoría y versión de tarifas
-- ---------------------------------------------------------------------
create trigger delivery_config_touch     before update on public.delivery_config     for each row execute function public.touch_updated_at();
create trigger delivery_surcharges_touch before update on public.delivery_surcharges for each row execute function public.touch_updated_at();
create trigger delivery_config_audit     after insert or update or delete on public.delivery_config     for each row execute function public.audit_row();
create trigger delivery_surcharges_audit after insert or update or delete on public.delivery_surcharges for each row execute function public.audit_row();

-- Cada cambio de tarifas sube tariff_version; cada cotización guarda la suya.
create function public.delivery_config_version_guard()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.tariff_version = old.tariff_version and (
       new.origin_lat is distinct from old.origin_lat or new.origin_lng is distinct from old.origin_lng
    or new.max_distance_km is distinct from old.max_distance_km
    or new.rounding_step_usd_cents is distinct from old.rounding_step_usd_cents) then
    new.tariff_version := old.tariff_version + 1;
  end if;
  if new.tariff_version < old.tariff_version then
    raise exception 'La versión de tarifas no puede retroceder.' using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger delivery_config_version before update on public.delivery_config
  for each row execute function public.delivery_config_version_guard();

create function public.delivery_bump_tariff_version()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.delivery_config set tariff_version = tariff_version + 1 where id = 1;
  return null;
end;
$$;
create trigger delivery_zones_tariff_version after insert or update or delete on public.delivery_zones
  for each statement execute function public.delivery_bump_tariff_version();
create trigger delivery_surcharges_tariff_version after insert or update or delete on public.delivery_surcharges
  for each statement execute function public.delivery_bump_tariff_version();

-- ---------------------------------------------------------------------
-- Protección de pedidos: el costo de delivery solo cambia por función
-- ---------------------------------------------------------------------
-- La política "pedidos: caja y admin editan" se conserva. Este activador
-- impide que, por esa vía, se cambie el costo de delivery sin motivo.
-- Solo set_order_adjustments() (con motivo) abre la marca de sesión
-- app.delivery_fee_write durante su propia transacción. La copia del
-- cálculo (desglose, cotización y coordenadas) no cambia nunca.
create function public.orders_delivery_guard()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.delivery_quote_id is distinct from old.delivery_quote_id
     or new.delivery_fee_breakdown is distinct from old.delivery_fee_breakdown
     or new.delivery_lat is distinct from old.delivery_lat
     or new.delivery_lng is distinct from old.delivery_lng then
    raise exception 'El registro del cálculo de delivery de un pedido no se modifica.' using errcode = '42501';
  end if;
  if (new.delivery_fee_cents <> old.delivery_fee_cents
      or new.delivery_fee_pending <> old.delivery_fee_pending
      or new.delivery_fee_source is distinct from old.delivery_fee_source)
     and coalesce(current_setting('app.delivery_fee_write', true), '') <> 'on' then
    raise exception 'El costo de delivery solo se cambia con el ajuste de caja, indicando el motivo.' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger orders_delivery_guard before update on public.orders
  for each row execute function public.orders_delivery_guard();

-- ---------------------------------------------------------------------
-- Ajuste manual con motivo obligatorio
-- ---------------------------------------------------------------------
create function public.set_order_adjustments(p_order_id uuid, p_discount_cents bigint, p_delivery_fee_cents bigint, p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_order  public.orders%rowtype;
  v_total  bigint;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_source public.delivery_fee_source;
begin
  perform public.require_role(array['admin', 'cashier']::public.staff_role[]);
  if char_length(v_reason) not between 3 and 300 then
    raise exception 'Escribe el motivo del ajuste (entre 3 y 300 caracteres).' using errcode = '22023';
  end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found or v_order.status <> 'pending_payment' then
    raise exception 'Solo se ajusta un pedido pendiente de pago.' using errcode = '22023';
  end if;
  if p_discount_cents < 0 or p_delivery_fee_cents < 0 then
    raise exception 'Los importes no pueden ser negativos.' using errcode = '22023';
  end if;
  if v_order.fulfillment = 'pickup' and p_delivery_fee_cents <> 0 then
    raise exception 'Un pedido para recoger no lleva delivery.' using errcode = '22023';
  end if;
  v_total := v_order.subtotal_cents - p_discount_cents + p_delivery_fee_cents;
  if v_total <= 0 then
    raise exception 'El total debe ser mayor que cero.' using errcode = '22023';
  end if;

  v_source := case
    when v_order.fulfillment = 'delivery'
         and (p_delivery_fee_cents <> v_order.delivery_fee_cents or v_order.delivery_fee_pending) then 'manual'
    else v_order.delivery_fee_source
  end;

  perform set_config('app.delivery_fee_write', 'on', true);
  update public.orders
     set discount_cents = p_discount_cents, delivery_fee_cents = p_delivery_fee_cents,
         total_cents = v_total, delivery_fee_pending = false, delivery_fee_source = v_source
   where id = p_order_id;
  perform set_config('app.delivery_fee_write', 'off', true);

  update public.payments set amount_cents = v_total
   where order_id = p_order_id and status in ('pending', 'under_review');
  -- actor_id y created_at los completa order_events (auth.uid() y now())
  insert into public.order_events (order_id, event_type, details)
  values (p_order_id, 'adjusted', jsonb_build_object(
    'reason', v_reason,
    'discount_cents', p_discount_cents, 'previous_discount_cents', v_order.discount_cents,
    'delivery_fee_cents', p_delivery_fee_cents, 'previous_delivery_fee_cents', v_order.delivery_fee_cents,
    'previous_delivery_fee_pending', v_order.delivery_fee_pending,
    'delivery_fee_source', v_source, 'previous_delivery_fee_source', v_order.delivery_fee_source,
    'previous_total_cents', v_order.total_cents, 'total_cents', v_total));
end;
$$;

-- La versión sin motivo se conserva (no se borra ninguna función), pero ya
-- no permite ajustar: responde pidiendo el motivo y pierde el permiso de la API.
create or replace function public.set_order_adjustments(p_order_id uuid, p_discount_cents bigint, p_delivery_fee_cents bigint)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  raise exception 'El ajuste requiere un motivo. Actualiza la página e inténtalo de nuevo.' using errcode = '22023';
end;
$$;

-- ---------------------------------------------------------------------
-- Limpieza de cotizaciones vencidas y no usadas (sin cron todavía)
-- ---------------------------------------------------------------------
create function public.purge_delivery_quotes(p_older_than interval default interval '1 day')
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_count integer;
begin
  if p_older_than < interval '0' then
    raise exception 'El margen no puede ser negativo.' using errcode = '22023';
  end if;
  -- Las usadas por un pedido nunca se borran (el pedido las referencia)
  delete from public.delivery_quotes
   where used_by_order_id is null and expires_at < now() - p_older_than;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------
-- create_order(): nueva versión (misma firma, mismos permisos)
-- ---------------------------------------------------------------------
create or replace function public.create_order(p_order jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  s                public.store_settings%rowtype;
  v_request_id     uuid;
  v_existing       public.orders%rowtype;
  v_currency       public.currency_code;
  v_fulfillment    public.fulfillment_type;
  v_name           text := btrim(coalesce(p_order #>> '{customer,name}', ''));
  v_phone          text := regexp_replace(coalesce(p_order #>> '{customer,phone}', ''), '\D', '', 'g');
  v_email          text := lower(btrim(coalesce(p_order #>> '{customer,email}', '')));
  v_rate           numeric := public.current_exchange_rate();
  v_method         public.payment_methods%rowtype;
  v_zone           public.delivery_zones%rowtype;
  v_address        text := btrim(coalesce(p_order #>> '{address,line}', ''));
  v_reference      text := btrim(coalesce(p_order #>> '{address,reference}', ''));
  v_fee            bigint := 0;
  v_fee_pending    boolean := false;
  -- Motor de delivery (2026-12-17)
  v_cfg            public.delivery_config%rowtype;
  v_engine         boolean := false;
  v_quote          public.delivery_quotes%rowtype;
  v_quote_id       uuid;
  v_fee_source     public.delivery_fee_source;
  v_breakdown      jsonb := '{}'::jsonb;
  v_lat            numeric(9,6);
  v_lng            numeric(9,6);
  v_subtotal       bigint := 0;
  v_customer_id    uuid;
  v_order          public.orders%rowtype;
  v_item           jsonb;
  v_prod           public.products%rowtype;
  v_qty            integer;
  v_unit           bigint;
  v_option_ids     uuid[];
  v_opts           jsonb;
  v_opts_total     bigint;
  v_opt            record;
  v_delta          bigint;
  v_group          record;
  v_lines          jsonb := '[]'::jsonb;
begin
  begin
    v_request_id  := (p_order ->> 'client_request_id')::uuid;
    v_currency    := (p_order ->> 'currency')::public.currency_code;
    v_fulfillment := (p_order ->> 'fulfillment')::public.fulfillment_type;
  exception when others then
    raise exception 'Datos del pedido no válidos.' using errcode = '22023';
  end;
  if v_request_id is null or v_currency is null or v_fulfillment is null then
    raise exception 'Datos del pedido incompletos.' using errcode = '22023';
  end if;

  -- Idempotencia: el mismo envío devuelve el mismo pedido
  select * into v_existing from public.orders where client_request_id = v_request_id;
  if found then
    return jsonb_build_object('order_id', v_existing.id, 'order_number', v_existing.order_number,
      'public_token', v_existing.public_token, 'total_cents', v_existing.total_cents,
      'currency', v_existing.currency, 'delivery_fee_pending', v_existing.delivery_fee_pending, 'duplicate', true);
  end if;

  select * into s from public.store_settings where id;
  if not found or not s.orders_enabled then
    raise exception 'La tienda no está recibiendo pedidos en este momento.' using errcode = 'P0001';
  end if;
  if not (v_currency = any (s.enabled_currencies)) then
    raise exception 'La moneda % no está habilitada.', v_currency using errcode = 'P0001';
  end if;
  if (v_fulfillment = 'delivery' and not s.delivery_enabled) or (v_fulfillment = 'pickup' and not s.pickup_enabled) then
    raise exception 'Esa modalidad de entrega no está disponible.' using errcode = 'P0001';
  end if;
  if char_length(v_name) not between 2 and 120 then
    raise exception 'Escribe tu nombre.' using errcode = '22023';
  end if;
  if v_phone !~ '^[0-9]{10,15}$' then
    raise exception 'Escribe un teléfono válido con código de área.' using errcode = '22023';
  end if;
  if v_email <> '' and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'El correo no es válido.' using errcode = '22023';
  end if;

  select * into v_method from public.payment_methods
  where id = nullif(p_order ->> 'payment_method_id', '')::uuid and is_active;
  if not found or not (v_currency = any (v_method.accepted_currencies)) then
    raise exception 'El método de pago elegido no está disponible para esta moneda.' using errcode = 'P0001';
  end if;

  if jsonb_typeof(p_order -> 'items') is distinct from 'array'
     or jsonb_array_length(p_order -> 'items') not between 1 and 50 then
    raise exception 'El pedido no tiene platos.' using errcode = '22023';
  end if;

  -- Precios SIEMPRE desde el catálogo (nunca los que envía el navegador)
  for v_item in select * from jsonb_array_elements(p_order -> 'items') loop
    v_qty := (v_item ->> 'quantity')::integer;
    if v_qty is null or v_qty not between 1 and 99 then
      raise exception 'Cantidad no válida.' using errcode = '22023';
    end if;

    select * into v_prod from public.products
    where id = (v_item ->> 'product_id')::uuid and is_active and is_available;
    if not found then
      raise exception 'Un plato del pedido ya no está disponible.' using errcode = 'P0001';
    end if;

    v_unit := case v_currency
      when 'USD' then v_prod.price_usd_cents
      else coalesce(v_prod.price_ves_cents,
             case when s.ves_price_policy = 'convert_from_usd' and v_prod.price_usd_cents is not null and v_rate is not null
                  then round(v_prod.price_usd_cents * v_rate)::bigint end)
    end;
    if v_unit is null then
      raise exception '% no tiene precio en %.', v_prod.name, v_currency using errcode = 'P0001';
    end if;

    -- Opciones: deben pertenecer al plato, estar disponibles y respetar mín./máx.
    select coalesce(array_agg(x::uuid), '{}') into v_option_ids
    from jsonb_array_elements_text(coalesce(v_item -> 'option_ids', '[]'::jsonb)) x;
    if cardinality(v_option_ids) <> (select count(distinct u) from unnest(v_option_ids) u) then
      raise exception 'Opción repetida.' using errcode = '22023';
    end if;

    v_opts := '[]'::jsonb;
    v_opts_total := 0;
    for v_opt in
      select o.id, o.name, o.price_delta_usd_cents, o.price_delta_ves_cents, g.name as group_name
      from public.product_options o join public.product_option_groups g on g.id = o.group_id
      where o.id = any (v_option_ids) and g.product_id = v_prod.id and g.is_active and o.is_available
    loop
      v_delta := case v_currency
        when 'USD' then v_opt.price_delta_usd_cents
        else coalesce(v_opt.price_delta_ves_cents,
               case when v_opt.price_delta_usd_cents = 0 then 0
                    when s.ves_price_policy = 'convert_from_usd' and v_rate is not null
                    then round(v_opt.price_delta_usd_cents * v_rate)::bigint end)
      end;
      if v_delta is null then
        raise exception 'La opción % no tiene precio en %.', v_opt.name, v_currency using errcode = 'P0001';
      end if;
      v_opts := v_opts || jsonb_build_object('group', v_opt.group_name, 'name', v_opt.name, 'price_cents', v_delta);
      v_opts_total := v_opts_total + v_delta;
    end loop;
    if jsonb_array_length(v_opts) <> cardinality(v_option_ids) then
      raise exception 'Una opción elegida no está disponible.' using errcode = 'P0001';
    end if;

    for v_group in
      select g.name, g.min_select, g.max_select,
             (select count(*) from public.product_options o where o.group_id = g.id and o.id = any (v_option_ids)) as chosen
      from public.product_option_groups g where g.product_id = v_prod.id and g.is_active
    loop
      if v_group.chosen < v_group.min_select or v_group.chosen > v_group.max_select then
        raise exception 'Revisa las opciones de «%» en %.', v_group.name, v_prod.name using errcode = 'P0001';
      end if;
    end loop;

    v_lines := v_lines || jsonb_build_object(
      'product_id', v_prod.id, 'product_name', v_prod.name, 'product_kind', v_prod.kind,
      'unit_price_cents', v_unit, 'options', v_opts, 'options_price_cents', v_opts_total,
      'quantity', v_qty, 'line_total_cents', (v_unit + v_opts_total) * v_qty,
      'notes', left(coalesce(v_item ->> 'notes', ''), 200));
    v_subtotal := v_subtotal + (v_unit + v_opts_total) * v_qty;
  end loop;

  -- Delivery. Con el motor APAGADO (por defecto) se calcula exactamente como
  -- antes: tarifa fija de la zona en la moneda del pedido, o "por definir".
  -- Con el motor ENCENDIDO el costo sale de una cotización verificada que
  -- guardó el servidor; nunca de un importe enviado por el navegador.
  if v_fulfillment = 'delivery' then
    if char_length(v_address) < 3 then
      raise exception 'Escribe la dirección de entrega.' using errcode = '22023';
    end if;
    select * into v_cfg from public.delivery_config where id = 1;
    v_engine := found and v_cfg.engine_enabled;

    if not v_engine then
      if nullif(p_order #>> '{address,zone_id}', '') is not null then
        select * into v_zone from public.delivery_zones where id = (p_order #>> '{address,zone_id}')::uuid and is_active;
        if not found then
          raise exception 'La zona de entrega no está disponible.' using errcode = 'P0001';
        end if;
        v_fee := case v_currency
          when 'USD' then v_zone.fee_usd_cents
          else coalesce(v_zone.fee_ves_cents,
                 case when s.ves_price_policy = 'convert_from_usd' and v_zone.fee_usd_cents is not null and v_rate is not null
                      then round(v_zone.fee_usd_cents * v_rate)::bigint end)
        end;
      end if;
      v_fee_source := 'zone_fixed';
      v_breakdown := jsonb_build_object('rule', 'zone_fixed', 'zone_id', v_zone.id, 'zone_name', v_zone.name,
        'currency', v_currency, 'fee_cents', v_fee, 'pending', v_fee is null or v_zone.id is null);
    else
      begin
        v_quote_id := nullif(p_order #>> '{delivery,quote_id}', '')::uuid;
      exception when others then
        raise exception 'La cotización de delivery no es válida.' using errcode = '22023';
      end;
      v_fee_source := 'engine';
      if v_quote_id is null then
        if v_cfg.fallback_policy = 'block' then
          raise exception 'No pudimos calcular el delivery a tu dirección. Inténtalo de nuevo.' using errcode = 'P0001';
        end if;
        v_breakdown := jsonb_build_object('rule', 'unverified', 'reason', 'no_quote');
      else
        -- Bloqueo de la cotización: dos pedidos no pueden consumirla a la vez
        select * into v_quote from public.delivery_quotes where id = v_quote_id for update;
        if not found then
          raise exception 'La cotización de delivery no existe.' using errcode = 'P0001';
        end if;
        if v_quote.used_by_order_id is not null then
          raise exception 'La cotización de delivery ya se usó en otro pedido.' using errcode = 'P0001';
        end if;
        if v_quote.expires_at <= now() then
          raise exception 'La cotización de delivery venció. Vuelve a calcular el envío.' using errcode = 'P0001';
        end if;
        if v_quote.status in ('out_of_coverage', 'rejected') then
          raise exception 'Esa dirección está fuera de nuestra zona de delivery.' using errcode = 'P0001';
        end if;
        if v_quote.status = 'unverified' and v_cfg.fallback_policy = 'block' then
          raise exception 'No pudimos calcular el delivery a tu dirección. Inténtalo de nuevo.' using errcode = 'P0001';
        end if;
        if v_quote.zone_id is not null then
          select * into v_zone from public.delivery_zones where id = v_quote.zone_id;
        end if;
        v_lat := v_quote.dest_lat;
        v_lng := v_quote.dest_lng;
        v_breakdown := v_quote.breakdown || jsonb_build_object('quote_id', v_quote.id, 'quote_status', v_quote.status,
          'tariff_version', v_quote.tariff_version);
        if v_quote.status in ('verified', 'free') then
          -- Tarifas del motor en USD; en Bs. se convierten con la tasa vigente
          v_fee := case v_currency
            when 'USD' then v_quote.fee_usd_cents::bigint
            else case when v_rate is not null then round(v_quote.fee_usd_cents * v_rate)::bigint end
          end;
          v_breakdown := v_breakdown || jsonb_build_object('currency', v_currency, 'fee_cents', v_fee,
            'exchange_rate', case when v_currency = 'VES' then v_rate end);
        end if;
      end if;
    end if;

    if v_fee is null or (not v_engine and v_zone.id is null) or (v_engine and v_quote.id is null)
       or (v_engine and v_quote.status = 'unverified') then
      v_fee := 0;
      v_fee_pending := true;
    end if;
  end if;

  -- Cliente (por teléfono) y su dirección
  insert into public.customers (full_name, phone, email)
  values (v_name, v_phone, v_email)
  on conflict (phone) do update
    set full_name = excluded.full_name,
        email = case when excluded.email <> '' then excluded.email else public.customers.email end
  returning id into v_customer_id;

  if v_fulfillment = 'delivery' and not exists (
    select 1 from public.customer_addresses where customer_id = v_customer_id and address_line = v_address
  ) then
    insert into public.customer_addresses (customer_id, address_line, reference, zone_id, lat, lng)
    values (v_customer_id, v_address, left(v_reference, 300), v_zone.id, v_lat, v_lng);
  end if;

  begin
    insert into public.orders (
      client_request_id, customer_id, customer_name, customer_phone, customer_email,
      fulfillment, delivery_zone_id, delivery_zone_name, delivery_address, delivery_reference,
      currency, exchange_rate_ves_per_usd, subtotal_cents, delivery_fee_cents, total_cents,
      delivery_fee_pending, payment_method_id, customer_notes,
      delivery_quote_id, delivery_fee_breakdown, delivery_lat, delivery_lng, delivery_fee_source)
    values (
      v_request_id, v_customer_id, v_name, v_phone, v_email,
      v_fulfillment, v_zone.id, coalesce(v_zone.name, ''),
      case when v_fulfillment = 'delivery' then left(v_address, 300) else '' end,
      case when v_fulfillment = 'delivery' then left(v_reference, 300) else '' end,
      v_currency, v_rate, v_subtotal, v_fee, v_subtotal + v_fee,
      v_fee_pending, v_method.id, left(coalesce(p_order ->> 'notes', ''), 500),
      v_quote.id, v_breakdown, v_lat, v_lng, v_fee_source)
    returning * into v_order;
  exception when unique_violation then
    -- Otro envío simultáneo con el mismo client_request_id ganó la carrera
    select * into v_existing from public.orders where client_request_id = v_request_id;
    return jsonb_build_object('order_id', v_existing.id, 'order_number', v_existing.order_number,
      'public_token', v_existing.public_token, 'total_cents', v_existing.total_cents,
      'currency', v_existing.currency, 'delivery_fee_pending', v_existing.delivery_fee_pending, 'duplicate', true);
  end;

  if v_quote.id is not null then
    update public.delivery_quotes set used_by_order_id = v_order.id, used_at = now() where id = v_quote.id;
  end if;

  insert into public.order_items (order_id, product_id, product_name, product_kind, unit_price_cents,
                                  options, options_price_cents, quantity, line_total_cents, notes)
  select v_order.id, (l ->> 'product_id')::uuid, l ->> 'product_name', (l ->> 'product_kind')::public.product_kind,
         (l ->> 'unit_price_cents')::bigint, l -> 'options', (l ->> 'options_price_cents')::bigint,
         (l ->> 'quantity')::integer, (l ->> 'line_total_cents')::bigint, l ->> 'notes'
  from jsonb_array_elements(v_lines) l;

  insert into public.payments (order_id, method_id, method_kind, amount_cents, currency)
  values (v_order.id, v_method.id, v_method.kind, greatest(v_order.total_cents, 1), v_currency);

  insert into public.order_events (order_id, event_type, to_status, details)
  values (v_order.id, 'created', 'pending_payment',
          jsonb_build_object('channel', 'web', 'delivery_fee_pending', v_fee_pending));

  return jsonb_build_object('order_id', v_order.id, 'order_number', v_order.order_number,
    'public_token', v_order.public_token, 'total_cents', v_order.total_cents, 'currency', v_order.currency,
    'delivery_fee_pending', v_fee_pending, 'duplicate', false);
end;
$$;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.delivery_config enable row level security;
alter table public.delivery_surcharges enable row level security;
alter table public.delivery_quotes enable row level security;
alter table public.delivery_provider_calls enable row level security;

-- Configuración: caja y admin leen; solo admin edita. Sin altas ni bajas (fila única).
create policy "config delivery: caja y admin leen" on public.delivery_config for select to authenticated
  using ((select public.has_role(array['admin', 'cashier']::public.staff_role[])));
create policy "config delivery: admin edita" on public.delivery_config for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Recargos: el público ve los activos (igual que las zonas); solo admin gestiona.
create policy "recargos: públicos activos" on public.delivery_surcharges for select to anon, authenticated
  using (is_active or (select public.is_staff()));
create policy "recargos: admin gestiona" on public.delivery_surcharges for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Cotizaciones: solo lectura para caja y admin. Escribe únicamente service_role.
create policy "cotizaciones: caja y admin leen" on public.delivery_quotes for select to authenticated
  using ((select public.has_role(array['admin', 'cashier']::public.staff_role[])));

-- Llamadas al proveedor: solo admin lee. Escribe únicamente service_role.
create policy "llamadas a mapas: admin lee" on public.delivery_provider_calls for select to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------
-- Permisos explícitos (mínimo privilegio; ver migración 1000)
-- ---------------------------------------------------------------------
grant select, update on public.delivery_config to authenticated;
grant select on public.delivery_surcharges to anon, authenticated;
grant insert, update, delete on public.delivery_surcharges to authenticated;
grant select on public.delivery_quotes, public.delivery_provider_calls to authenticated;
grant all on public.delivery_config, public.delivery_surcharges, public.delivery_quotes, public.delivery_provider_calls to service_role;
grant usage, select on all sequences in schema public to service_role;

-- En proyectos con permisos automáticos (modo antiguo), retirarlos aquí
revoke all on public.delivery_config, public.delivery_quotes, public.delivery_provider_calls from anon;
revoke insert, update, delete on public.delivery_surcharges from anon;
revoke insert, delete on public.delivery_config from authenticated;
revoke insert, update, delete on public.delivery_quotes, public.delivery_provider_calls from authenticated;

revoke all on function
  public.set_order_adjustments(uuid, bigint, bigint, text),
  public.set_order_adjustments(uuid, bigint, bigint),
  public.purge_delivery_quotes(interval),
  public.delivery_bump_tariff_version(),
  public.delivery_config_version_guard(),
  public.orders_delivery_guard()
from public, anon;
-- La versión sin motivo deja de estar disponible para la API
revoke execute on function public.set_order_adjustments(uuid, bigint, bigint) from authenticated;
grant execute on function public.set_order_adjustments(uuid, bigint, bigint, text) to authenticated, service_role;
revoke execute on function public.purge_delivery_quotes(interval) from authenticated;
grant execute on function public.purge_delivery_quotes(interval) to service_role;

-- ▲▲▲ fin ▲▲▲

commit;
