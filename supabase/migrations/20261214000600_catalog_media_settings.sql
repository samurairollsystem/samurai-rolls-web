-- =====================================================================
-- SAMURAI ROLLS · 0600 · Catálogo, multimedia y configuración del restaurante
-- =====================================================================

create type public.currency_code as enum ('USD', 'VES');

-- ---------------------------------------------------------------------
-- Catálogo
-- ---------------------------------------------------------------------
-- combo_items → combo_components (nombre del modelo de datos acordado)
alter table public.combo_items rename to combo_components;
alter table public.combo_components rename constraint combo_items_pkey to combo_components_pkey;
alter table public.combo_components rename constraint combo_items_combo_id_fkey to combo_components_combo_id_fkey;
alter table public.combo_components rename constraint combo_items_item_id_fkey to combo_components_item_id_fkey;

-- Precios independientes por moneda: cada uno es opcional, pero al menos uno
-- es obligatorio. Una compra en una moneda exige precio en esa moneda (salvo
-- que store_settings.ves_price_policy permita convertir explícitamente).
alter table public.products alter column price_usd_cents drop not null;
alter table public.products alter column price_ves_cents drop not null;
alter table public.products add constraint products_has_some_price
  check (price_usd_cents is not null or price_ves_cents is not null);

create table public.product_option_groups (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references public.products (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 80),
  min_select  integer not null default 0 check (min_select >= 0),
  max_select  integer not null default 1 check (max_select >= 1),
  sort_order  integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (max_select >= min_select)
);
create index product_option_groups_product_idx on public.product_option_groups (product_id, sort_order);

create table public.product_options (
  id                     uuid primary key default gen_random_uuid(),
  group_id               uuid not null references public.product_option_groups (id) on delete cascade,
  name                   text not null check (char_length(name) between 1 and 80),
  price_delta_usd_cents  integer not null default 0 check (price_delta_usd_cents >= 0),
  price_delta_ves_cents  bigint check (price_delta_ves_cents is null or price_delta_ves_cents >= 0),
  is_available           boolean not null default true,
  sort_order             integer not null default 0,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
create index product_options_group_idx on public.product_options (group_id, sort_order);

create trigger product_option_groups_touch before update on public.product_option_groups for each row execute function public.touch_updated_at();
create trigger product_options_touch       before update on public.product_options       for each row execute function public.touch_updated_at();
create trigger product_option_groups_audit after insert or update or delete on public.product_option_groups for each row execute function public.audit_row();
create trigger product_options_audit       after insert or update or delete on public.product_options       for each row execute function public.audit_row();

alter table public.product_option_groups enable row level security;
alter table public.product_options enable row level security;

create policy "opciones: grupos públicos activos" on public.product_option_groups for select to anon, authenticated
  using (is_active or (select public.is_admin()));
create policy "opciones: admin gestiona grupos" on public.product_option_groups for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "opciones: lectura pública" on public.product_options for select to anon, authenticated
  using (true);
create policy "opciones: admin gestiona" on public.product_options for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- ---------------------------------------------------------------------
-- Biblioteca multimedia: bucket por imagen + bucket storefront-media
-- ---------------------------------------------------------------------
-- Las imágenes existentes siguen en el bucket 'media'; las nuevas van a
-- 'storefront-media'. La columna bucket indica dónde está cada una.
alter table public.media_assets add column bucket text not null default 'media';
alter table public.media_assets alter column bucket set default 'storefront-media';
alter table public.media_assets add constraint media_assets_bucket_known
  check (bucket in ('media', 'storefront-media'));
comment on column public.media_assets.uploaded_by is 'Usuario que cargó la imagen (auth.uid() al insertar).';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('storefront-media', 'storefront-media', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "storefront-media: admin lee metadatos" on storage.objects for select to authenticated
  using (bucket_id = 'storefront-media' and (select public.is_admin()));
create policy "storefront-media: admin sube" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'storefront-media'
    and (select public.is_admin())
    and (storage.foldername(name))[1] in
        ('brand-assets', 'product-images', 'category-images', 'promotional-banners', 'homepage-media')
  );
create policy "storefront-media: admin reemplaza" on storage.objects for update to authenticated
  using (bucket_id = 'storefront-media' and (select public.is_admin()))
  with check (bucket_id = 'storefront-media' and (select public.is_admin()));
create policy "storefront-media: admin elimina" on storage.objects for delete to authenticated
  using (bucket_id = 'storefront-media' and (select public.is_admin()));

-- ---------------------------------------------------------------------
-- Configuración del restaurante: site_settings → store_settings
-- ---------------------------------------------------------------------
alter table public.site_settings rename to store_settings;
alter table public.store_settings rename constraint site_settings_pkey to store_settings_pkey;
alter table public.store_settings rename constraint site_settings_logo_id_fkey to store_settings_logo_id_fkey;
alter table public.store_settings rename constraint site_settings_favicon_id_fkey to store_settings_favicon_id_fkey;
alter table public.store_settings rename constraint site_settings_hero_image_id_fkey to store_settings_hero_image_id_fkey;
alter table public.store_settings rename constraint site_settings_brand_image_id_fkey to store_settings_brand_image_id_fkey;

alter table public.store_settings
  add column enabled_currencies  public.currency_code[] not null default '{USD,VES}',
  add column default_currency    public.currency_code not null default 'USD',
  add column delivery_enabled    boolean not null default true,
  add column pickup_enabled      boolean not null default true,
  add column pickup_address      text not null default '',
  add column pickup_instructions text not null default '',
  add column ves_price_policy    text not null default 'manual_only',
  add column timezone            text not null default 'America/Caracas',
  -- La tienda NO acepta pedidos hasta que el administrador la active.
  add column orders_enabled      boolean not null default false;

alter table public.store_settings
  add constraint store_settings_currencies_nonempty check (cardinality(enabled_currencies) >= 1),
  add constraint store_settings_default_currency_enabled check (default_currency = any (enabled_currencies)),
  add constraint store_settings_some_fulfillment check (delivery_enabled or pickup_enabled),
  add constraint store_settings_ves_policy check (ves_price_policy in ('manual_only', 'convert_from_usd'));

comment on column public.store_settings.ves_price_policy is
  'manual_only: un plato sin precio en Bs. no se vende en Bs. convert_from_usd: se calcula con la tasa vigente al crear el pedido.';

-- ---------------------------------------------------------------------
-- Tasas de cambio (historial: no se editan ni se borran)
-- ---------------------------------------------------------------------
create table public.exchange_rates (
  id            bigint generated always as identity primary key,
  ves_per_usd   numeric(18, 6) not null check (ves_per_usd > 0),
  effective_at  timestamptz not null default now(),
  source        text not null default '' check (char_length(source) <= 80),
  notes         text not null default '' check (char_length(notes) <= 300),
  created_by    uuid references auth.users (id) on delete set null default auth.uid(),
  created_at    timestamptz not null default now()
);
create index exchange_rates_effective_idx on public.exchange_rates (effective_at desc);

create trigger exchange_rates_audit after insert or update or delete on public.exchange_rates
  for each row execute function public.audit_row();

alter table public.exchange_rates enable row level security;
create policy "tasas: lectura pública" on public.exchange_rates for select to anon, authenticated using (true);
create policy "tasas: admin registra" on public.exchange_rates for insert to authenticated
  with check ((select public.is_admin()));
-- Sin update ni delete: una tasa equivocada se corrige registrando otra.

create function public.current_exchange_rate()
returns numeric
language sql stable security definer set search_path = ''
as $$
  select er.ves_per_usd from public.exchange_rates er
  where er.effective_at <= now()
  order by er.effective_at desc, er.id desc
  limit 1
$$;

-- ---------------------------------------------------------------------
-- Métodos de pago
-- ---------------------------------------------------------------------
create type public.payment_method_kind as enum ('pago_movil', 'bank_transfer', 'binance');

create table public.payment_methods (
  id                     uuid primary key default gen_random_uuid(),
  kind                   public.payment_method_kind not null,
  display_name           text not null check (char_length(display_name) between 1 and 80),
  customer_instructions  text not null default '' check (char_length(customer_instructions) <= 1000),
  accepted_currencies    public.currency_code[] not null check (cardinality(accepted_currencies) >= 1),
  -- Nace inactivo: se activa cuando el administrador carga sus datos
  is_active              boolean not null default false,
  sort_order             integer not null default 0,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

-- Datos de recepción (teléfono, cédula/RIF, banco, cuenta, Binance ID…).
-- Tabla aparte: el cliente solo los ve para SU pedido, mediante
-- get_order_payment_instructions(), nunca listando la tabla.
create table public.payment_method_details (
  method_id   uuid primary key references public.payment_methods (id) on delete cascade,
  details     jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  updated_at  timestamptz not null default now()
);

create trigger payment_methods_touch before update on public.payment_methods for each row execute function public.touch_updated_at();
create trigger payment_method_details_touch before update on public.payment_method_details for each row execute function public.touch_updated_at();
create trigger payment_methods_audit after insert or update or delete on public.payment_methods for each row execute function public.audit_row();
create trigger payment_method_details_audit after insert or update or delete on public.payment_method_details for each row execute function public.audit_row();

alter table public.payment_methods enable row level security;
alter table public.payment_method_details enable row level security;

create policy "métodos de pago: públicos activos" on public.payment_methods for select to anon, authenticated
  using (is_active or (select public.has_role(array['admin', 'cashier']::public.staff_role[])));
create policy "métodos de pago: admin gestiona" on public.payment_methods for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "datos de pago: caja y admin leen" on public.payment_method_details for select to authenticated
  using ((select public.has_role(array['admin', 'cashier']::public.staff_role[])));
create policy "datos de pago: admin gestiona" on public.payment_method_details for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

revoke all on function public.current_exchange_rate() from public;
grant execute on function public.current_exchange_rate() to anon, authenticated, service_role;
