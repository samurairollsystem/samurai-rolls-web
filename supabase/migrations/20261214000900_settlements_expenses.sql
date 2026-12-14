-- =====================================================================
-- SAMURAI ROLLS · 0900 · Liquidaciones de repartidores y gastos
-- =====================================================================
-- Sin inventario en esta versión.

create type public.settlement_status as enum ('open', 'closed');

-- Liquidación diaria de un repartidor en una moneda
create table public.driver_settlements (
  id                   uuid primary key default gen_random_uuid(),
  driver_id            uuid not null references public.drivers (id) on delete restrict,
  settlement_date      date not null,
  currency             public.currency_code not null,
  deliveries_count     integer not null default 0 check (deliveries_count >= 0),
  -- Delivery cobrado a los clientes (informativo) y lo que corresponde al repartidor
  fees_charged_cents   bigint not null default 0 check (fees_charged_cents >= 0),
  driver_pay_cents     bigint not null default 0 check (driver_pay_cents >= 0),
  amount_paid_cents    bigint not null default 0 check (amount_paid_cents >= 0),
  balance_cents        bigint generated always as (driver_pay_cents - amount_paid_cents) stored,
  status               public.settlement_status not null default 'open',
  notes                text not null default '' check (char_length(notes) <= 500),
  created_by           uuid default auth.uid() references auth.users (id) on delete set null,
  closed_by            uuid references auth.users (id) on delete set null,
  closed_at            timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (driver_id, settlement_date, currency)
);

create table public.driver_settlement_items (
  settlement_id       uuid not null references public.driver_settlements (id) on delete restrict,
  -- Una entrega se liquida una sola vez
  delivery_id         uuid not null unique references public.deliveries (id) on delete restrict,
  order_number        text not null,
  fee_charged_cents   bigint not null check (fee_charged_cents >= 0),
  fee_currency        public.currency_code not null,
  driver_pay_cents    bigint not null check (driver_pay_cents >= 0),
  primary key (settlement_id, delivery_id)
);

create table public.expenses (
  id            uuid primary key default gen_random_uuid(),
  expense_date  date not null default current_date,
  category      text not null check (char_length(category) between 1 and 60),
  description   text not null default '' check (char_length(description) <= 500),
  amount_cents  bigint not null check (amount_cents > 0),
  currency      public.currency_code not null,
  paid_with     text not null default '' check (char_length(paid_with) <= 60),
  -- Los gastos no se borran: se anulan con motivo
  is_void       boolean not null default false,
  void_reason   text,
  recorded_by   uuid default auth.uid() references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (not is_void or coalesce(void_reason, '') <> '')
);
create index expenses_date_idx on public.expenses (expense_date desc);

create trigger driver_settlements_touch before update on public.driver_settlements for each row execute function public.touch_updated_at();
create trigger expenses_touch           before update on public.expenses           for each row execute function public.touch_updated_at();
create trigger driver_settlements_audit after insert or update or delete on public.driver_settlements for each row execute function public.audit_row();
create trigger expenses_audit           after insert or update or delete on public.expenses           for each row execute function public.audit_row();

-- Una liquidación cerrada no se modifica
create function public.driver_settlements_guard()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if old.status = 'closed' then
    raise exception 'La liquidación ya está cerrada.' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger driver_settlements_guard before update on public.driver_settlements
  for each row execute function public.driver_settlements_guard();

alter table public.driver_settlements enable row level security;
alter table public.driver_settlement_items enable row level security;
alter table public.expenses enable row level security;

create policy "liquidaciones: admin ve todo" on public.driver_settlements for select to authenticated
  using ((select public.is_admin()));
create policy "liquidaciones: repartidor ve las suyas" on public.driver_settlements for select to authenticated
  using (driver_id = (select public.current_driver_id()));
create policy "liquidación detalle: visible con su liquidación" on public.driver_settlement_items for select to authenticated
  using (exists (select 1 from public.driver_settlements s where s.id = settlement_id));
-- Escritura solo con las funciones de abajo

create policy "gastos: admin registra y consulta" on public.expenses for select to authenticated
  using ((select public.is_admin()));
create policy "gastos: admin registra" on public.expenses for insert to authenticated
  with check ((select public.is_admin()));
create policy "gastos: admin corrige o anula" on public.expenses for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
-- Sin DELETE

-- Genera la liquidación del día con las entregas completadas aún no liquidadas
create function public.create_driver_settlement(p_driver_id uuid, p_date date, p_currency public.currency_code)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_tz  text;
  v_id  uuid;
  v_missing integer;
begin
  perform public.require_role(array['admin']::public.staff_role[]);
  select timezone into v_tz from public.store_settings where id;

  select count(*) into v_missing
  from public.deliveries d
  where d.driver_id = p_driver_id and d.status = 'delivered'
    and (d.delivered_at at time zone coalesce(v_tz, 'America/Caracas'))::date = p_date
    and d.driver_pay_cents is null
    and not exists (select 1 from public.driver_settlement_items i where i.delivery_id = d.id);
  if v_missing > 0 then
    raise exception 'Hay % entrega(s) de ese día sin pago al repartidor definido.', v_missing using errcode = 'P0001';
  end if;

  insert into public.driver_settlements (driver_id, settlement_date, currency)
  values (p_driver_id, p_date, p_currency)
  returning id into v_id;

  insert into public.driver_settlement_items (settlement_id, delivery_id, order_number, fee_charged_cents, fee_currency, driver_pay_cents)
  select v_id, d.id, o.order_number, d.fee_charged_cents, d.fee_currency, d.driver_pay_cents
  from public.deliveries d join public.orders o on o.id = d.order_id
  where d.driver_id = p_driver_id and d.status = 'delivered'
    and d.driver_pay_currency = p_currency
    and (d.delivered_at at time zone coalesce(v_tz, 'America/Caracas'))::date = p_date
    and not exists (select 1 from public.driver_settlement_items i where i.delivery_id = d.id);

  update public.driver_settlements s
     set deliveries_count = t.n, driver_pay_cents = t.pay,
         fees_charged_cents = t.fees
    from (select count(*)::int n, coalesce(sum(driver_pay_cents), 0) pay,
                 coalesce(sum(fee_charged_cents) filter (where fee_currency = p_currency), 0) fees
          from public.driver_settlement_items where settlement_id = v_id) t
   where s.id = v_id;
  return v_id;
end;
$$;

create function public.close_driver_settlement(p_settlement_id uuid, p_amount_paid_cents bigint, p_notes text default '')
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.require_role(array['admin']::public.staff_role[]);
  if p_amount_paid_cents < 0 then
    raise exception 'El monto pagado no puede ser negativo.' using errcode = '22023';
  end if;
  update public.driver_settlements
     set amount_paid_cents = p_amount_paid_cents, notes = left(coalesce(p_notes, ''), 500),
         status = 'closed', closed_by = auth.uid(), closed_at = now()
   where id = p_settlement_id and status = 'open';
  if not found then
    raise exception 'Liquidación no encontrada o ya cerrada.' using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.driver_settlements_guard() from public, anon, authenticated;
revoke all on function public.create_driver_settlement(uuid, date, public.currency_code) from public, anon;
revoke all on function public.close_driver_settlement(uuid, bigint, text) from public, anon;
