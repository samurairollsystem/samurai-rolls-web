-- =====================================================================
-- SAMURAI ROLLS · 0800 · Pedidos, pagos, entregas e impresión
-- =====================================================================
-- Reglas que viven en la base de datos (no se pueden saltar desde la app):
--   · Un pedido solo pasa a "confirmed" si tiene un pago APROBADO.
--   · Los importes no cambian después de confirmar el pedido.
--   · Precios, moneda y tasa se copian al pedido (instantánea histórica).
--   · Una sola comanda de cocina y un solo comprobante por pedido
--     (idempotency_key única); las reimpresiones son trabajos explícitos.

create type public.order_status as enum
  ('pending_payment', 'confirmed', 'preparing', 'ready', 'out_for_delivery', 'delivered', 'cancelled');
create type public.fulfillment_type as enum ('delivery', 'pickup');
create type public.payment_status as enum ('pending', 'under_review', 'approved', 'rejected', 'refund_recorded');
create type public.delivery_status as enum ('unassigned', 'assigned', 'picked_up', 'delivered', 'failed');
create type public.print_job_type as enum ('kitchen_ticket', 'sale_receipt');
create type public.print_job_status as enum ('pending', 'processing', 'completed', 'failed');

-- Número público SR-000001: secuencia de PostgreSQL → nunca se repite,
-- ni siquiera con pedidos simultáneos.
create sequence public.order_number_seq;

create table public.orders (
  id                        uuid primary key default gen_random_uuid(),
  order_number              text not null unique default ('SR-' || lpad(nextval('public.order_number_seq')::text, 6, '0')),
  -- Token secreto para que un cliente invitado consulte SU pedido
  public_token              uuid not null unique default gen_random_uuid(),
  -- Idempotencia: el mismo envío del checkout nunca crea dos pedidos
  client_request_id         uuid unique,
  customer_id               uuid not null references public.customers (id) on delete restrict,
  customer_name             text not null,
  customer_phone            text not null,
  customer_email            text not null default '',
  fulfillment               public.fulfillment_type not null,
  delivery_zone_id          uuid references public.delivery_zones (id) on delete set null,
  delivery_zone_name        text not null default '',
  delivery_address          text not null default '',
  delivery_reference        text not null default '',
  currency                  public.currency_code not null,
  exchange_rate_ves_per_usd numeric(18, 6),
  subtotal_cents            bigint not null check (subtotal_cents >= 0),
  discount_cents            bigint not null default 0 check (discount_cents >= 0),
  delivery_fee_cents        bigint not null default 0 check (delivery_fee_cents >= 0),
  total_cents               bigint not null,
  delivery_fee_pending      boolean not null default false,
  payment_method_id         uuid references public.payment_methods (id) on delete set null,
  status                    public.order_status not null default 'pending_payment',
  customer_notes            text not null default '' check (char_length(customer_notes) <= 500),
  staff_notes               text not null default '' check (char_length(staff_notes) <= 1000),
  confirmed_at              timestamptz,
  ready_at                  timestamptz,
  delivered_at              timestamptz,
  cancelled_at              timestamptz,
  cancel_reason             text,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  constraint orders_total_consistent check (total_cents = subtotal_cents - discount_cents + delivery_fee_cents),
  constraint orders_total_nonnegative check (total_cents >= 0),
  constraint orders_delivery_has_address check (fulfillment = 'pickup' or char_length(delivery_address) >= 3),
  constraint orders_cancel_has_reason check (status <> 'cancelled' or coalesce(cancel_reason, '') <> '')
);
create index orders_status_idx on public.orders (status, created_at desc);
create index orders_customer_idx on public.orders (customer_id, created_at desc);
create index orders_created_idx on public.orders (created_at desc);

create table public.order_items (
  id                   bigint generated always as identity primary key,
  order_id             uuid not null references public.orders (id) on delete restrict,
  product_id           uuid references public.products (id) on delete restrict,
  product_name         text not null,
  product_kind         public.product_kind not null default 'item',
  unit_price_cents     bigint not null check (unit_price_cents >= 0),
  options              jsonb not null default '[]'::jsonb check (jsonb_typeof(options) = 'array'),
  options_price_cents  bigint not null default 0 check (options_price_cents >= 0),
  quantity             integer not null check (quantity between 1 and 99),
  line_total_cents     bigint not null,
  notes                text not null default '' check (char_length(notes) <= 200),
  constraint order_items_line_total check (line_total_cents = (unit_price_cents + options_price_cents) * quantity)
);
create index order_items_order_idx on public.order_items (order_id);

create table public.order_events (
  id           bigint generated always as identity primary key,
  order_id     uuid not null references public.orders (id) on delete restrict,
  event_type   text not null,
  from_status  public.order_status,
  to_status    public.order_status,
  details      jsonb not null default '{}'::jsonb,
  actor_id     uuid default auth.uid(),
  created_at   timestamptz not null default now()
);
create index order_events_order_idx on public.order_events (order_id, created_at);

create table public.payments (
  id                    uuid primary key default gen_random_uuid(),
  order_id              uuid not null references public.orders (id) on delete restrict,
  method_id             uuid references public.payment_methods (id) on delete set null,
  method_kind           public.payment_method_kind not null,
  amount_cents          bigint not null check (amount_cents > 0),
  currency              public.currency_code not null,
  reference             text not null default '' check (char_length(reference) <= 120),
  status                public.payment_status not null default 'pending',
  -- Lo que el cliente DICE (botón «Ya pagué»). No es una verificación.
  customer_reported_at  timestamptz,
  customer_reference    text not null default '' check (char_length(customer_reference) <= 120),
  reviewed_by           uuid references auth.users (id) on delete set null,
  reviewed_at           timestamptz,
  rejection_reason      text,
  refund_note           text,
  refunded_by           uuid references auth.users (id) on delete set null,
  refunded_at           timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint payments_rejected_has_reason check (status <> 'rejected' or coalesce(rejection_reason, '') <> ''),
  constraint payments_reviewed_has_reviewer check (status not in ('approved', 'rejected') or (reviewed_by is not null and reviewed_at is not null))
);
-- Como máximo UN pago aprobado por pedido
create unique index payments_one_approved_per_order on public.payments (order_id) where status = 'approved';
create index payments_status_idx on public.payments (status, created_at desc);
create index payments_order_idx on public.payments (order_id);

create table public.deliveries (
  id                   uuid primary key default gen_random_uuid(),
  order_id             uuid not null unique references public.orders (id) on delete restrict,
  driver_id            uuid references public.drivers (id) on delete restrict,
  zone_id              uuid references public.delivery_zones (id) on delete set null,
  status               public.delivery_status not null default 'unassigned',
  -- (1) Lo que se le COBRÓ al cliente por el delivery (copia del pedido)
  fee_charged_cents    bigint not null check (fee_charged_cents >= 0),
  fee_currency         public.currency_code not null,
  -- (2) Lo que se le PAGA al repartidor. Independiente de (1).
  driver_pay_cents     bigint check (driver_pay_cents is null or driver_pay_cents >= 0),
  driver_pay_currency  public.currency_code,
  assigned_at          timestamptz,
  picked_up_at         timestamptz,
  delivered_at         timestamptz,
  failure_reason       text,
  notes                text not null default '' check (char_length(notes) <= 500),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint deliveries_pay_currency check ((driver_pay_cents is null) = (driver_pay_currency is null)),
  constraint deliveries_assigned_has_driver check (status = 'unassigned' or driver_id is not null),
  constraint deliveries_failed_has_reason check (status <> 'failed' or coalesce(failure_reason, '') <> '')
);
create index deliveries_driver_idx on public.deliveries (driver_id, status);

create table public.print_jobs (
  id               uuid primary key default gen_random_uuid(),
  job_type         public.print_job_type not null,
  order_id         uuid not null references public.orders (id) on delete restrict,
  idempotency_key  text not null unique,
  status           public.print_job_status not null default 'pending',
  payload          jsonb not null,
  attempts         integer not null default 0 check (attempts >= 0),
  max_attempts     integer not null default 5 check (max_attempts between 1 and 50),
  last_error       text,
  claimed_by       text,
  claimed_at       timestamptz,
  printed_at       timestamptz,
  is_reprint       boolean not null default false,
  created_by       uuid default auth.uid(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index print_jobs_queue_idx on public.print_jobs (status, created_at);

create trigger orders_touch     before update on public.orders     for each row execute function public.touch_updated_at();
create trigger payments_touch   before update on public.payments   for each row execute function public.touch_updated_at();
create trigger deliveries_touch before update on public.deliveries for each row execute function public.touch_updated_at();
create trigger print_jobs_touch before update on public.print_jobs for each row execute function public.touch_updated_at();

create trigger orders_audit     after insert or update or delete on public.orders     for each row execute function public.audit_row();
create trigger payments_audit   after insert or update or delete on public.payments   for each row execute function public.audit_row();
create trigger deliveries_audit after insert or update or delete on public.deliveries for each row execute function public.audit_row();

-- =====================================================================
-- Reglas de estado del pedido
-- =====================================================================
create function public.order_transition_allowed(
  p_from public.order_status, p_to public.order_status, p_fulfillment public.fulfillment_type
) returns boolean
language sql immutable set search_path = ''
as $$
  select case
    when p_from = p_to then true
    when p_to = 'cancelled' then p_from not in ('delivered', 'cancelled')
    when p_from = 'pending_payment' then p_to = 'confirmed'
    when p_from = 'confirmed' then p_to = 'preparing'
    when p_from = 'preparing' then p_to = 'ready'
    when p_from = 'ready' then (p_to = 'out_for_delivery' and p_fulfillment = 'delivery')
                            or (p_to = 'delivered' and p_fulfillment = 'pickup')
    when p_from = 'out_for_delivery' then p_to = 'delivered'
    else false
  end
$$;

create function public.orders_guard()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  -- Campos que nunca cambian
  if new.order_number <> old.order_number or new.public_token <> old.public_token
     or new.client_request_id is distinct from old.client_request_id
     or new.currency <> old.currency or new.created_at <> old.created_at
     or new.customer_id <> old.customer_id then
    raise exception 'Estos datos del pedido no se pueden modificar.' using errcode = '42501';
  end if;

  -- Importes congelados una vez que el pedido sale de "pendiente de pago"
  if old.status <> 'pending_payment' and (
       new.subtotal_cents <> old.subtotal_cents or new.discount_cents <> old.discount_cents
    or new.delivery_fee_cents <> old.delivery_fee_cents or new.total_cents <> old.total_cents
    or new.exchange_rate_ves_per_usd is distinct from old.exchange_rate_ves_per_usd) then
    raise exception 'Los importes de un pedido confirmado no se pueden modificar.' using errcode = '42501';
  end if;

  if new.status <> old.status then
    if not public.order_transition_allowed(old.status, new.status, old.fulfillment) then
      raise exception 'Cambio de estado no permitido: % → %.', old.status, new.status using errcode = '22023';
    end if;
    if new.status = 'confirmed' and not exists (
      select 1 from public.payments p where p.order_id = new.id and p.status = 'approved'
    ) then
      raise exception 'El pedido solo se confirma con un pago aprobado manualmente.' using errcode = '42501';
    end if;
    if new.status = 'confirmed' then new.confirmed_at := now(); end if;
    if new.status = 'ready' then new.ready_at := now(); end if;
    if new.status = 'delivered' then new.delivered_at := now(); end if;
    if new.status = 'cancelled' then new.cancelled_at := now(); end if;
  end if;
  return new;
end;
$$;

create trigger orders_guard before update on public.orders
  for each row execute function public.orders_guard();

-- Instantánea del pedido para imprimir (no depende del catálogo actual)
create function public.order_print_payload(p_order_id uuid, p_type public.print_job_type)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'type', p_type,
    'order_number', o.order_number,
    'created_at', o.created_at,
    'customer_name', o.customer_name,
    'customer_phone', o.customer_phone,
    'fulfillment', o.fulfillment,
    'delivery_address', o.delivery_address,
    'delivery_reference', o.delivery_reference,
    'delivery_zone', o.delivery_zone_name,
    'customer_notes', o.customer_notes,
    'currency', o.currency,
    'subtotal_cents', o.subtotal_cents,
    'discount_cents', o.discount_cents,
    'delivery_fee_cents', o.delivery_fee_cents,
    'total_cents', o.total_cents,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', i.product_name, 'quantity', i.quantity, 'options', i.options, 'notes', i.notes,
        'unit_price_cents', i.unit_price_cents + i.options_price_cents, 'line_total_cents', i.line_total_cents
      ) order by i.id)
      from public.order_items i where i.order_id = o.id), '[]'::jsonb)
  )
  from public.orders o where o.id = p_order_id
$$;

-- Efectos de cada cambio de estado: historial, entrega, comanda, comprobante.
-- Al vivir en un trigger, ocurren igual sin importar desde dónde se cambie el estado.
create function public.orders_after_status_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = old.status then
    return new;
  end if;

  insert into public.order_events (order_id, event_type, from_status, to_status, details)
  values (new.id, 'status_changed', old.status, new.status,
          case when new.status = 'cancelled' then jsonb_build_object('reason', new.cancel_reason) else '{}'::jsonb end);

  if new.status = 'confirmed' then
    if new.fulfillment = 'delivery' then
      insert into public.deliveries (order_id, zone_id, fee_charged_cents, fee_currency)
      values (new.id, new.delivery_zone_id, new.delivery_fee_cents, new.currency)
      on conflict (order_id) do nothing;
    end if;
    insert into public.print_jobs (job_type, order_id, idempotency_key, payload)
    values ('kitchen_ticket', new.id, 'kitchen_ticket:' || new.id, public.order_print_payload(new.id, 'kitchen_ticket'))
    on conflict (idempotency_key) do nothing;
  end if;

  if new.status = 'ready' then
    insert into public.print_jobs (job_type, order_id, idempotency_key, payload)
    values ('sale_receipt', new.id, 'sale_receipt:' || new.id, public.order_print_payload(new.id, 'sale_receipt'))
    on conflict (idempotency_key) do nothing;
  end if;

  if new.status = 'cancelled' then
    update public.print_jobs
       set status = 'failed', last_error = 'Pedido cancelado antes de imprimir.', attempts = max_attempts
     where order_id = new.id and status = 'pending';
  end if;

  return new;
end;
$$;

create trigger orders_after_status_change after update on public.orders
  for each row execute function public.orders_after_status_change();

-- Entregas: al avanzar la entrega, el pedido avanza con ella.
create function public.deliveries_sync_order()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_status public.order_status;
begin
  if new.status = old.status then return new; end if;
  select status into v_status from public.orders where id = new.order_id for update;

  if new.status in ('picked_up', 'delivered') and v_status = 'ready' then
    update public.orders set status = 'out_for_delivery' where id = new.order_id;
    v_status := 'out_for_delivery';
  end if;
  if new.status = 'delivered' and v_status = 'out_for_delivery' then
    update public.orders set status = 'delivered' where id = new.order_id;
  end if;
  return new;
end;
$$;

create trigger deliveries_sync_order after update on public.deliveries
  for each row execute function public.deliveries_sync_order();

create function public.deliveries_guard()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.order_id <> old.order_id or new.fee_charged_cents <> old.fee_charged_cents or new.fee_currency <> old.fee_currency then
    raise exception 'El cobro de delivery del pedido no se modifica desde la entrega.' using errcode = '42501';
  end if;
  if new.status <> old.status then
    if old.status in ('delivered', 'failed') then
      raise exception 'Esta entrega ya está cerrada.' using errcode = '22023';
    end if;
    if new.status = 'assigned' then new.assigned_at := now(); end if;
    if new.status = 'picked_up' then new.picked_up_at := now(); end if;
    if new.status = 'delivered' then new.delivered_at := now(); end if;
  end if;
  return new;
end;
$$;

create trigger deliveries_guard before update on public.deliveries
  for each row execute function public.deliveries_guard();

-- =====================================================================
-- RLS
-- =====================================================================
alter table public.orders       enable row level security;
alter table public.order_items  enable row level security;
alter table public.order_events enable row level security;
alter table public.payments     enable row level security;
alter table public.deliveries   enable row level security;
alter table public.print_jobs   enable row level security;

create policy "pedidos: caja y admin ven todo" on public.orders for select to authenticated
  using ((select public.has_role(array['admin', 'cashier']::public.staff_role[])));
create policy "pedidos: cocina ve los que está preparando" on public.orders for select to authenticated
  using ((select public.has_role(array['kitchen']::public.staff_role[])) and status in ('confirmed', 'preparing', 'ready'));
create policy "pedidos: repartidor ve los suyos" on public.orders for select to authenticated
  using (exists (select 1 from public.deliveries d where d.order_id = orders.id and d.driver_id = (select public.current_driver_id())));
create policy "pedidos: cliente con cuenta ve los suyos" on public.orders for select to authenticated
  using (exists (select 1 from public.customers c where c.id = orders.customer_id and c.user_id = (select auth.uid())));
-- Caja y admin pueden editar notas, ajustes y estado; el trigger orders_guard
-- impide transiciones inválidas, confirmar sin pago y tocar importes confirmados.
create policy "pedidos: caja y admin editan" on public.orders for update to authenticated
  using ((select public.has_role(array['admin', 'cashier']::public.staff_role[])))
  with check ((select public.has_role(array['admin', 'cashier']::public.staff_role[])));
-- Sin INSERT/DELETE: los pedidos se crean con create_order() y nunca se borran.

create policy "líneas: visibles si el pedido es visible" on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));
-- Sin escritura: las líneas son una instantánea inmutable.

create policy "historial: personal ve el de pedidos visibles" on public.order_events for select to authenticated
  using ((select public.is_staff()) and exists (select 1 from public.orders o where o.id = order_id));

create policy "pagos: caja y admin leen" on public.payments for select to authenticated
  using ((select public.has_role(array['admin', 'cashier']::public.staff_role[])));
-- Sin escritura directa: solo mediante funciones (aprobar, rechazar, reembolso).

create policy "entregas: caja y admin ven todo" on public.deliveries for select to authenticated
  using ((select public.has_role(array['admin', 'cashier']::public.staff_role[])));
create policy "entregas: repartidor ve las suyas" on public.deliveries for select to authenticated
  using (driver_id is not null and driver_id = (select public.current_driver_id()));
create policy "entregas: caja y admin gestionan" on public.deliveries for update to authenticated
  using ((select public.has_role(array['admin', 'cashier']::public.staff_role[])))
  with check ((select public.has_role(array['admin', 'cashier']::public.staff_role[])));

create policy "impresión: personal de tienda ve la cola" on public.print_jobs for select to authenticated
  using ((select public.has_role(array['admin', 'cashier', 'kitchen']::public.staff_role[])));

-- =====================================================================
-- Crear pedido (checkout). Solo el servidor (service_role) puede llamarla.
-- =====================================================================
create function public.create_order(p_order jsonb)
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

  -- Delivery: tarifa fija de la zona en la moneda del pedido, o "por definir"
  if v_fulfillment = 'delivery' then
    if char_length(v_address) < 3 then
      raise exception 'Escribe la dirección de entrega.' using errcode = '22023';
    end if;
    if nullif(p_order #>> '{address,zone_id}', '') is not null then
      select * into v_zone from public.delivery_zones where id = (p_order #>> '{address,zone_id}')::uuid and is_active;
      if not found then
        raise exception 'La zona de entrega no está disponible.' using errcode = 'P0001';
      end if;
      v_fee := case v_currency when 'USD' then v_zone.fee_usd_cents else v_zone.fee_ves_cents end;
    end if;
    if v_fee is null or v_zone.id is null then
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
    insert into public.customer_addresses (customer_id, address_line, reference, zone_id)
    values (v_customer_id, v_address, left(v_reference, 300), v_zone.id);
  end if;

  begin
    insert into public.orders (
      client_request_id, customer_id, customer_name, customer_phone, customer_email,
      fulfillment, delivery_zone_id, delivery_zone_name, delivery_address, delivery_reference,
      currency, exchange_rate_ves_per_usd, subtotal_cents, delivery_fee_cents, total_cents,
      delivery_fee_pending, payment_method_id, customer_notes)
    values (
      v_request_id, v_customer_id, v_name, v_phone, v_email,
      v_fulfillment, v_zone.id, coalesce(v_zone.name, ''),
      case when v_fulfillment = 'delivery' then left(v_address, 300) else '' end,
      case when v_fulfillment = 'delivery' then left(v_reference, 300) else '' end,
      v_currency, v_rate, v_subtotal, v_fee, v_subtotal + v_fee,
      v_fee_pending, v_method.id, left(coalesce(p_order ->> 'notes', ''), 500))
    returning * into v_order;
  exception when unique_violation then
    -- Otro envío simultáneo con el mismo client_request_id ganó la carrera
    select * into v_existing from public.orders where client_request_id = v_request_id;
    return jsonb_build_object('order_id', v_existing.id, 'order_number', v_existing.order_number,
      'public_token', v_existing.public_token, 'total_cents', v_existing.total_cents,
      'currency', v_existing.currency, 'delivery_fee_pending', v_existing.delivery_fee_pending, 'duplicate', true);
  end;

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

-- =====================================================================
-- Pagos (verificación manual)
-- =====================================================================
create function public.require_role(p_roles public.staff_role[])
returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.has_role(p_roles) then
    raise exception 'Tu rol no tiene permiso para esta acción.' using errcode = '42501';
  end if;
end;
$$;

-- Aprobar: transaccional e idempotente. Confirma el pedido y, por el
-- trigger, crea la entrega y UNA comanda de cocina, todo o nada.
create function public.approve_payment(p_payment_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_payment public.payments%rowtype;
  v_order   public.orders%rowtype;
begin
  perform public.require_role(array['admin', 'cashier']::public.staff_role[]);

  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'Pago no encontrado.' using errcode = 'P0002';
  end if;
  select * into v_order from public.orders where id = v_payment.order_id for update;

  if v_payment.status = 'approved' then
    return jsonb_build_object('order_number', v_order.order_number, 'status', v_order.status, 'already_approved', true);
  end if;
  if v_payment.status not in ('pending', 'under_review') then
    raise exception 'Este pago está %, no se puede aprobar.', v_payment.status using errcode = '22023';
  end if;
  if v_order.status <> 'pending_payment' then
    raise exception 'El pedido % ya no está pendiente de pago (estado: %).', v_order.order_number, v_order.status using errcode = '22023';
  end if;
  if v_order.delivery_fee_pending then
    raise exception 'Define el costo de delivery del pedido antes de aprobar el pago.' using errcode = 'P0001';
  end if;
  if v_payment.currency <> v_order.currency or v_payment.amount_cents <> v_order.total_cents then
    raise exception 'El importe del pago no coincide con el total del pedido.' using errcode = 'P0001';
  end if;

  update public.payments
     set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now()
   where id = p_payment_id;

  insert into public.order_events (order_id, event_type, details)
  values (v_order.id, 'payment_approved', jsonb_build_object('payment_id', p_payment_id, 'reference', v_payment.reference));

  update public.orders set status = 'confirmed' where id = v_order.id;

  return jsonb_build_object('order_number', v_order.order_number, 'status', 'confirmed', 'already_approved', false);
end;
$$;

create function public.start_payment_review(p_payment_id uuid, p_reference text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.require_role(array['admin', 'cashier']::public.staff_role[]);
  update public.payments
     set status = 'under_review', reference = coalesce(left(nullif(btrim(p_reference), ''), 120), reference)
   where id = p_payment_id and status = 'pending';
  if not found then
    raise exception 'Solo un pago pendiente pasa a revisión.' using errcode = '22023';
  end if;
end;
$$;

create function public.reject_payment(p_payment_id uuid, p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_order_id uuid;
begin
  perform public.require_role(array['admin', 'cashier']::public.staff_role[]);
  if coalesce(btrim(p_reason), '') = '' then
    raise exception 'Indica el motivo del rechazo.' using errcode = '22023';
  end if;
  update public.payments
     set status = 'rejected', rejection_reason = left(btrim(p_reason), 300), reviewed_by = auth.uid(), reviewed_at = now()
   where id = p_payment_id and status in ('pending', 'under_review')
  returning order_id into v_order_id;
  if v_order_id is null then
    raise exception 'Solo se rechaza un pago pendiente o en revisión.' using errcode = '22023';
  end if;
  insert into public.order_events (order_id, event_type, details)
  values (v_order_id, 'payment_rejected', jsonb_build_object('payment_id', p_payment_id, 'reason', left(btrim(p_reason), 300)));
end;
$$;

-- Nuevo intento de pago (p. ej. después de un rechazo)
create function public.create_payment_for_order(p_order_id uuid, p_method_id uuid, p_reference text default '')
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_order  public.orders%rowtype;
  v_method public.payment_methods%rowtype;
  v_id     uuid;
begin
  perform public.require_role(array['admin', 'cashier']::public.staff_role[]);
  select * into v_order from public.orders where id = p_order_id for update;
  if not found or v_order.status <> 'pending_payment' then
    raise exception 'Solo un pedido pendiente de pago admite un nuevo pago.' using errcode = '22023';
  end if;
  select * into v_method from public.payment_methods where id = p_method_id;
  if not found or not (v_order.currency = any (v_method.accepted_currencies)) then
    raise exception 'Método de pago no válido para la moneda del pedido.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.payments where order_id = p_order_id and status in ('pending', 'under_review')) then
    raise exception 'El pedido ya tiene un pago abierto. Resuélvelo antes de crear otro.' using errcode = '22023';
  end if;
  insert into public.payments (order_id, method_id, method_kind, amount_cents, currency, reference)
  values (p_order_id, v_method.id, v_method.kind, greatest(v_order.total_cents, 1), v_order.currency, left(coalesce(p_reference, ''), 120))
  returning id into v_id;
  return v_id;
end;
$$;

create function public.record_refund(p_payment_id uuid, p_note text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_order_id uuid;
begin
  perform public.require_role(array['admin']::public.staff_role[]);
  if coalesce(btrim(p_note), '') = '' then
    raise exception 'Describe el reembolso realizado.' using errcode = '22023';
  end if;
  update public.payments
     set status = 'refund_recorded', refund_note = left(btrim(p_note), 300), refunded_by = auth.uid(), refunded_at = now()
   where id = p_payment_id and status = 'approved'
  returning order_id into v_order_id;
  if v_order_id is null then
    raise exception 'Solo se registra un reembolso sobre un pago aprobado.' using errcode = '22023';
  end if;
  insert into public.order_events (order_id, event_type, details)
  values (v_order_id, 'refund_recorded', jsonb_build_object('payment_id', p_payment_id, 'note', left(btrim(p_note), 300)));
end;
$$;

-- Ajustes antes del pago: descuento y costo de delivery manual
create function public.set_order_adjustments(p_order_id uuid, p_discount_cents bigint, p_delivery_fee_cents bigint)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_total bigint;
begin
  perform public.require_role(array['admin', 'cashier']::public.staff_role[]);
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

  update public.orders
     set discount_cents = p_discount_cents, delivery_fee_cents = p_delivery_fee_cents,
         total_cents = v_total, delivery_fee_pending = false
   where id = p_order_id;
  update public.payments set amount_cents = v_total
   where order_id = p_order_id and status in ('pending', 'under_review');
  insert into public.order_events (order_id, event_type, details)
  values (p_order_id, 'adjusted', jsonb_build_object('discount_cents', p_discount_cents, 'delivery_fee_cents', p_delivery_fee_cents,
          'previous_total_cents', v_order.total_cents, 'total_cents', v_total));
end;
$$;

-- =====================================================================
-- Estados operativos (con permisos por rol)
-- =====================================================================
create function public.set_order_status(p_order_id uuid, p_status public.order_status, p_reason text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Pedido no encontrado.' using errcode = 'P0002';
  end if;
  if p_status = 'confirmed' then
    raise exception 'Un pedido se confirma aprobando su pago.' using errcode = '42501';
  end if;
  if p_status = 'cancelled' and coalesce(btrim(p_reason), '') = '' then
    raise exception 'Indica el motivo de la cancelación.' using errcode = '22023';
  end if;
  -- Cocina: solo confirmed → preparing → ready
  if p_status in ('preparing', 'ready') then
    perform public.require_role(array['admin', 'cashier', 'kitchen']::public.staff_role[]);
  else
    perform public.require_role(array['admin', 'cashier']::public.staff_role[]);
  end if;

  update public.orders
     set status = p_status,
         cancel_reason = case when p_status = 'cancelled' then nullif(left(btrim(coalesce(p_reason, '')), 300), '') else cancel_reason end
   where id = p_order_id;
end;
$$;

-- =====================================================================
-- Entregas
-- =====================================================================
create function public.assign_delivery(
  p_delivery_id uuid, p_driver_id uuid, p_driver_pay_cents bigint default null, p_driver_pay_currency public.currency_code default null
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.require_role(array['admin', 'cashier']::public.staff_role[]);
  if not exists (select 1 from public.drivers where id = p_driver_id and is_active) then
    raise exception 'Repartidor no disponible.' using errcode = 'P0001';
  end if;
  update public.deliveries
     set driver_id = p_driver_id, status = 'assigned',
         driver_pay_cents = coalesce(p_driver_pay_cents, driver_pay_cents),
         driver_pay_currency = coalesce(p_driver_pay_currency, driver_pay_currency)
   where id = p_delivery_id and status in ('unassigned', 'assigned');
  if not found then
    raise exception 'Esta entrega ya no se puede reasignar.' using errcode = '22023';
  end if;
end;
$$;

-- El repartidor solo actualiza SUS entregas, y solo el estado.
create function public.driver_update_delivery(p_delivery_id uuid, p_status public.delivery_status, p_note text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_driver uuid := public.current_driver_id();
  v_d      public.deliveries%rowtype;
begin
  if v_driver is null then
    raise exception 'Tu usuario no está vinculado a un repartidor activo.' using errcode = '42501';
  end if;
  select * into v_d from public.deliveries where id = p_delivery_id for update;
  if not found or v_d.driver_id is distinct from v_driver then
    raise exception 'Esta entrega no está asignada a ti.' using errcode = '42501';
  end if;
  if not ((v_d.status = 'assigned' and p_status in ('picked_up', 'failed'))
       or (v_d.status = 'picked_up' and p_status in ('delivered', 'failed'))) then
    raise exception 'Cambio de estado de entrega no permitido.' using errcode = '22023';
  end if;
  update public.deliveries
     set status = p_status,
         failure_reason = case when p_status = 'failed' then nullif(left(btrim(coalesce(p_note, '')), 300), '') else failure_reason end,
         notes = case when p_status <> 'failed' and coalesce(btrim(p_note), '') <> '' then left(btrim(p_note), 500) else notes end
   where id = p_delivery_id;
end;
$$;

-- =====================================================================
-- Cola de impresión (servicio local con service_role)
-- =====================================================================
create function public.claim_print_jobs(p_worker text, p_limit integer default 5)
returns setof public.print_jobs
language plpgsql security definer set search_path = ''
as $$
begin
  return query
  update public.print_jobs j
     set status = 'processing', claimed_by = left(p_worker, 80), claimed_at = now(), attempts = j.attempts + 1
   where j.id in (
     select id from public.print_jobs
     where (status = 'pending' and attempts < max_attempts)
        -- Recupera trabajos huérfanos (el servicio se cayó a mitad)
        or (status = 'processing' and claimed_at < now() - interval '5 minutes' and attempts < max_attempts)
     order by created_at
     limit greatest(1, least(p_limit, 20))
     for update skip locked)
  returning j.*;
end;
$$;

create function public.complete_print_job(p_job_id uuid, p_worker text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.print_jobs
     set status = 'completed', printed_at = now(), last_error = null
   where id = p_job_id and status = 'processing' and claimed_by = left(p_worker, 80);
  if not found then
    raise exception 'El trabajo no está en proceso por este servicio.' using errcode = '22023';
  end if;
end;
$$;

create function public.fail_print_job(p_job_id uuid, p_worker text, p_error text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.print_jobs
     set status = case when attempts >= max_attempts then 'failed'::public.print_job_status else 'pending'::public.print_job_status end,
         last_error = left(coalesce(p_error, 'Error desconocido'), 500),
         claimed_by = null, claimed_at = null
   where id = p_job_id and status = 'processing' and claimed_by = left(p_worker, 80);
  if not found then
    raise exception 'El trabajo no está en proceso por este servicio.' using errcode = '22023';
  end if;
end;
$$;

create function public.retry_print_job(p_job_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.require_role(array['admin', 'cashier']::public.staff_role[]);
  update public.print_jobs j
     set status = 'pending', attempts = 0, last_error = null, claimed_by = null, claimed_at = null
   where j.id = p_job_id and j.status = 'failed'
     and exists (select 1 from public.orders o where o.id = j.order_id and o.status <> 'cancelled');
  if not found then
    raise exception 'Solo se reintenta un trabajo fallido de un pedido activo.' using errcode = '22023';
  end if;
end;
$$;

-- Reimpresión explícita: crea un trabajo NUEVO marcado como reimpresión
create function public.reprint_order_ticket(p_order_id uuid, p_type public.print_job_type)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform public.require_role(array['admin', 'cashier']::public.staff_role[]);
  if not exists (select 1 from public.print_jobs where order_id = p_order_id and job_type = p_type and not is_reprint) then
    raise exception 'Ese documento aún no se ha generado para este pedido.' using errcode = '22023';
  end if;
  insert into public.print_jobs (job_type, order_id, idempotency_key, payload, is_reprint)
  values (p_type, p_order_id, 'reprint:' || p_type || ':' || p_order_id || ':' || gen_random_uuid(),
          public.order_print_payload(p_order_id, p_type) || jsonb_build_object('reprint', true), true)
  returning id into v_id;
  return v_id;
end;
$$;

-- =====================================================================
-- Acceso del cliente invitado (con su token secreto de pedido)
-- =====================================================================
create function public.get_order_status(p_order_number text, p_token uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'order_number', o.order_number, 'status', o.status, 'fulfillment', o.fulfillment,
    'currency', o.currency, 'subtotal_cents', o.subtotal_cents, 'discount_cents', o.discount_cents,
    'delivery_fee_cents', o.delivery_fee_cents, 'delivery_fee_pending', o.delivery_fee_pending,
    'total_cents', o.total_cents, 'created_at', o.created_at,
    'items', (select coalesce(jsonb_agg(jsonb_build_object('name', i.product_name, 'quantity', i.quantity,
                'options', i.options, 'line_total_cents', i.line_total_cents) order by i.id), '[]'::jsonb)
              from public.order_items i where i.order_id = o.id),
    'payment_status', (select p.status from public.payments p where p.order_id = o.id order by p.created_at desc limit 1))
  from public.orders o
  where o.order_number = p_order_number and o.public_token = p_token
$$;

-- Datos para pagar SU pedido: solo con número + token
create function public.get_order_payment_instructions(p_order_number text, p_token uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'order_number', o.order_number, 'total_cents', o.total_cents, 'currency', o.currency,
    'delivery_fee_pending', o.delivery_fee_pending,
    'method', m.display_name, 'kind', m.kind, 'instructions', m.customer_instructions,
    'details', coalesce(d.details, '{}'::jsonb))
  from public.orders o
  join public.payment_methods m on m.id = o.payment_method_id
  left join public.payment_method_details d on d.method_id = m.id
  where o.order_number = p_order_number and o.public_token = p_token and o.status = 'pending_payment'
$$;

-- Botón «Ya pagué»: registra lo que el cliente informa. NO cambia el
-- estado del pago: la verificación siempre es manual.
create function public.report_payment(p_order_number text, p_token uuid, p_reference text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_order_id uuid;
begin
  select id into v_order_id from public.orders
  where order_number = p_order_number and public_token = p_token and status = 'pending_payment';
  if v_order_id is null then
    raise exception 'Pedido no encontrado o ya no está pendiente de pago.' using errcode = 'P0002';
  end if;
  update public.payments
     set customer_reported_at = now(), customer_reference = left(coalesce(btrim(p_reference), ''), 120)
   where order_id = v_order_id and status in ('pending', 'under_review');
  insert into public.order_events (order_id, event_type, details, actor_id)
  values (v_order_id, 'customer_reported_payment', jsonb_build_object('reference', left(coalesce(btrim(p_reference), ''), 120)), null);
end;
$$;

-- =====================================================================
-- Permisos de ejecución
-- =====================================================================
-- Supabase concede EXECUTE a anon/authenticated por defecto: se retira y
-- se concede explícitamente a quien corresponde.
revoke all on function public.order_transition_allowed(public.order_status, public.order_status, public.fulfillment_type) from public, anon;
revoke all on function public.orders_guard() from public, anon, authenticated;
revoke all on function public.orders_after_status_change() from public, anon, authenticated;
revoke all on function public.deliveries_sync_order() from public, anon, authenticated;
revoke all on function public.deliveries_guard() from public, anon, authenticated;
revoke all on function public.order_print_payload(uuid, public.print_job_type) from public, anon, authenticated;
revoke all on function public.require_role(public.staff_role[]) from public, anon;

revoke all on function public.create_order(jsonb) from public, anon, authenticated;
grant execute on function public.create_order(jsonb) to service_role;

revoke all on function public.claim_print_jobs(text, integer) from public, anon, authenticated;
revoke all on function public.complete_print_job(uuid, text) from public, anon, authenticated;
revoke all on function public.fail_print_job(uuid, text, text) from public, anon, authenticated;
grant execute on function public.claim_print_jobs(text, integer) to service_role;
grant execute on function public.complete_print_job(uuid, text) to service_role;
grant execute on function public.fail_print_job(uuid, text, text) to service_role;

-- Funciones del personal: verifican el rol por dentro
revoke all on function public.approve_payment(uuid) from public, anon;
revoke all on function public.start_payment_review(uuid, text) from public, anon;
revoke all on function public.reject_payment(uuid, text) from public, anon;
revoke all on function public.create_payment_for_order(uuid, uuid, text) from public, anon;
revoke all on function public.record_refund(uuid, text) from public, anon;
revoke all on function public.set_order_adjustments(uuid, bigint, bigint) from public, anon;
revoke all on function public.set_order_status(uuid, public.order_status, text) from public, anon;
revoke all on function public.assign_delivery(uuid, uuid, bigint, public.currency_code) from public, anon;
revoke all on function public.driver_update_delivery(uuid, public.delivery_status, text) from public, anon;
revoke all on function public.retry_print_job(uuid) from public, anon;
revoke all on function public.reprint_order_ticket(uuid, public.print_job_type) from public, anon;

-- Cliente invitado: protegidas por el token secreto del pedido
grant execute on function public.get_order_status(text, uuid) to anon, authenticated;
grant execute on function public.get_order_payment_instructions(text, uuid) to anon, authenticated;
grant execute on function public.report_payment(text, uuid, text) to anon, authenticated;
