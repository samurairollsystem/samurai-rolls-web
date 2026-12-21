-- =====================================================================
-- SAMURAI ROLLS · Actualización: ubicación GPS en el checkout (migración 20261221000100)
-- =====================================================================
-- Cómo usarlo: Supabase → SQL Editor → New query → pega TODO este archivo → Run.
-- Va dentro de una transacción: si algo falla, NO se aplica nada.
-- Solo reemplaza la función create_order() (misma firma y permisos). No toca
-- tablas ni datos. Se puede ejecutar más de una vez sin problema.
-- Requiere la actualización 20261217 (motor de delivery) ya aplicada.
-- Generado desde supabase/migrations: 20261221000100_checkout_location.sql

begin;

-- ▼▼▼ 20261221000100_checkout_location.sql ▼▼▼
-- =====================================================================
-- SAMURAI ROLLS · 20261221000100 · Ubicación GPS en el checkout
-- =====================================================================
-- El checkout puede enviar la ubicación del cliente (latitud y longitud del
-- navegador). Con el motor de delivery APAGADO, create_order() ahora:
--   · valida esas coordenadas y las guarda en orders.delivery_lat/lng y en la
--     dirección del cliente (para el enlace de Google Maps del repartidor);
--   · registra en delivery_fee_breakdown si hubo GPS y de dónde salió la zona
--     («polygon»: la detectó el servidor; «list»: la eligió el cliente).
-- El precio sigue saliendo SOLO de la tarifa fija de la zona: las coordenadas
-- no cambian el monto. Con el motor encendido no cambia nada.
-- Misma firma y mismos permisos: solo el servidor (service_role) la ejecuta.
-- Se puede ejecutar más de una vez (create or replace).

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
  -- Ubicación del cliente (GPS del navegador) con el motor apagado
  v_gps_lat        numeric;
  v_gps_lng        numeric;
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

    -- Coordenadas opcionales del cliente (botón «Detectar mi ubicación»). Solo
    -- se guardan con el motor apagado: con el motor encendido mandan las de la
    -- cotización verificada. Nunca deciden el precio aquí: la zona la elige el
    -- servidor de la tienda (por polígono) o el cliente en la lista.
    if jsonb_typeof(p_order #> '{address,lat}') = 'number' and jsonb_typeof(p_order #> '{address,lng}') = 'number' then
      v_gps_lat := (p_order #>> '{address,lat}')::numeric;
      v_gps_lng := (p_order #>> '{address,lng}')::numeric;
      if v_gps_lat not between -90 and 90 or v_gps_lng not between -180 and 180 then
        raise exception 'La ubicación enviada no es válida.' using errcode = '22023';
      end if;
    elsif (p_order #> '{address,lat}') is not null or (p_order #> '{address,lng}') is not null then
      raise exception 'La ubicación enviada no es válida.' using errcode = '22023';
    end if;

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
      if v_gps_lat is not null then
        v_lat := round(v_gps_lat, 6);
        v_lng := round(v_gps_lng, 6);
      end if;
      v_breakdown := jsonb_build_object('rule', 'zone_fixed', 'zone_id', v_zone.id, 'zone_name', v_zone.name,
        'currency', v_currency, 'fee_cents', v_fee, 'pending', v_fee is null or v_zone.id is null,
        'location', case when v_gps_lat is null then 'none' else 'gps' end,
        'zone_from', case when p_order #>> '{address,zone_source}' = 'polygon' then 'polygon' else 'list' end);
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
  elsif v_fulfillment = 'delivery' and v_lat is not null then
    -- Misma dirección de antes, ahora con ubicación: se actualiza la ubicación guardada
    update public.customer_addresses set lat = v_lat, lng = v_lng
     where customer_id = v_customer_id and address_line = v_address;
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

-- ▲▲▲ fin ▲▲▲

commit;
