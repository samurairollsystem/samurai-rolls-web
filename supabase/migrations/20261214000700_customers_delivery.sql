-- =====================================================================
-- SAMURAI ROLLS · 0700 · Clientes, zonas de delivery y repartidores
-- =====================================================================

-- Clientes: no necesitan cuenta. Se identifican por teléfono (solo dígitos).
create table public.customers (
  id          uuid primary key default gen_random_uuid(),
  full_name   text not null check (char_length(full_name) between 1 and 120),
  phone       text not null unique check (phone ~ '^[0-9]{10,15}$'),
  email       text not null default '' check (email = '' or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  -- Opcional: vínculo con una cuenta, si en el futuro el cliente se registra
  user_id     uuid unique references auth.users (id) on delete set null,
  notes       text not null default '' check (char_length(notes) <= 1000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.delivery_zones (
  id             uuid primary key default gen_random_uuid(),
  name           text not null unique check (char_length(name) between 1 and 80),
  description    text not null default '' check (char_length(description) <= 300),
  -- Tarifa fija opcional en cada moneda. Si falta en la moneda del pedido,
  -- el costo queda "por definir" y caja lo introduce manualmente.
  fee_usd_cents  integer check (fee_usd_cents is null or fee_usd_cents >= 0),
  fee_ves_cents  bigint  check (fee_ves_cents is null or fee_ves_cents >= 0),
  is_active      boolean not null default true,
  sort_order     integer not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table public.customer_addresses (
  id            uuid primary key default gen_random_uuid(),
  customer_id   uuid not null references public.customers (id) on delete cascade,
  label         text not null default '' check (char_length(label) <= 40),
  address_line  text not null check (char_length(address_line) between 3 and 300),
  reference     text not null default '' check (char_length(reference) <= 300),
  zone_id       uuid references public.delivery_zones (id) on delete set null,
  is_default    boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index customer_addresses_customer_idx on public.customer_addresses (customer_id);
create unique index customer_addresses_one_default on public.customer_addresses (customer_id) where is_default;

-- Repartidores. profile_id es opcional: un repartidor con cuenta puede
-- ver y actualizar SOLO sus entregas desde el panel.
create table public.drivers (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid unique references public.profiles (id) on delete set null,
  full_name   text not null check (char_length(full_name) between 1 and 120),
  phone       text not null default '' check (phone ~ '^[0-9]{0,15}$'),
  vehicle     text not null default '' check (char_length(vehicle) <= 80),
  is_active   boolean not null default true,
  notes       text not null default '' check (char_length(notes) <= 500),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Repartidor vinculado al usuario actual (o null)
create function public.current_driver_id()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select d.id from public.drivers d where d.profile_id = auth.uid() and d.is_active
$$;

create trigger customers_touch          before update on public.customers          for each row execute function public.touch_updated_at();
create trigger delivery_zones_touch     before update on public.delivery_zones     for each row execute function public.touch_updated_at();
create trigger customer_addresses_touch before update on public.customer_addresses for each row execute function public.touch_updated_at();
create trigger drivers_touch            before update on public.drivers            for each row execute function public.touch_updated_at();

create trigger customers_audit          after insert or update or delete on public.customers          for each row execute function public.audit_row();
create trigger delivery_zones_audit     after insert or update or delete on public.delivery_zones     for each row execute function public.audit_row();
create trigger customer_addresses_audit after insert or update or delete on public.customer_addresses for each row execute function public.audit_row();
create trigger drivers_audit            after insert or update or delete on public.drivers            for each row execute function public.audit_row();

alter table public.customers enable row level security;
alter table public.customer_addresses enable row level security;
alter table public.delivery_zones enable row level security;
alter table public.drivers enable row level security;

-- Clientes: caja y admin gestionan; un cliente con cuenta ve lo suyo.
create policy "clientes: caja y admin gestionan" on public.customers for all to authenticated
  using ((select public.has_role(array['admin', 'cashier']::public.staff_role[])))
  with check ((select public.has_role(array['admin', 'cashier']::public.staff_role[])));
create policy "clientes: el cliente ve su ficha" on public.customers for select to authenticated
  using (user_id = (select auth.uid()));

create policy "direcciones: caja y admin gestionan" on public.customer_addresses for all to authenticated
  using ((select public.has_role(array['admin', 'cashier']::public.staff_role[])))
  with check ((select public.has_role(array['admin', 'cashier']::public.staff_role[])));
create policy "direcciones: el cliente ve las suyas" on public.customer_addresses for select to authenticated
  using (exists (select 1 from public.customers c where c.id = customer_id and c.user_id = (select auth.uid())));

create policy "zonas: públicas activas" on public.delivery_zones for select to anon, authenticated
  using (is_active or (select public.is_staff()));
create policy "zonas: admin gestiona" on public.delivery_zones for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "repartidores: caja y admin leen" on public.drivers for select to authenticated
  using ((select public.has_role(array['admin', 'cashier']::public.staff_role[])) or profile_id = (select auth.uid()));
create policy "repartidores: admin gestiona" on public.drivers for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

revoke all on function public.current_driver_id() from public, anon;
grant execute on function public.current_driver_id() to authenticated, service_role;
