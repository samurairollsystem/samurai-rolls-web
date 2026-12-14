-- =====================================================================
-- SAMURAI ROLLS · 0300 · Catálogo: categorías, productos, combos, promociones
-- =====================================================================
-- Precios en centavos enteros, en USD y en Bs. por separado (el negocio
-- fija ambos; la tasa es solo referencia). Los productos no se borran:
-- se desactivan (is_active = false) para preservar el historial.

create type public.product_kind as enum ('item', 'combo');

create table public.categories (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name         text not null check (char_length(name) between 1 and 80),
  description  text not null default '',
  image_id     uuid references public.media_assets (id) on delete restrict,
  sort_order   integer not null default 0,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table public.products (
  id                 uuid primary key default gen_random_uuid(),
  slug               text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  category_id        uuid not null references public.categories (id) on delete restrict,
  kind               public.product_kind not null default 'item',
  name               text not null check (char_length(name) between 1 and 120),
  description        text not null default '',
  ingredients        text[] not null default '{}',
  pieces             integer check (pieces is null or pieces > 0),
  price_usd_cents    integer not null check (price_usd_cents >= 0),
  price_ves_cents    bigint  not null check (price_ves_cents >= 0),
  compare_usd_cents  integer check (compare_usd_cents is null or compare_usd_cents > price_usd_cents),
  compare_ves_cents  bigint  check (compare_ves_cents is null or compare_ves_cents > price_ves_cents),
  tags               text[] not null default '{}',
  is_available       boolean not null default true,
  is_featured        boolean not null default false,
  is_active          boolean not null default true,
  sort_order         integer not null default 0,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create index products_category_idx on public.products (category_id, sort_order);
create index products_featured_idx on public.products (is_featured) where is_featured and is_active;

-- Varias fotos por producto, una principal
create table public.product_images (
  product_id  uuid not null references public.products (id) on delete cascade,
  media_id    uuid not null references public.media_assets (id) on delete restrict,
  sort_order  integer not null default 0,
  is_primary  boolean not null default false,
  primary key (product_id, media_id)
);

create unique index product_images_one_primary on public.product_images (product_id) where is_primary;
create index product_images_media_idx on public.product_images (media_id);

create table public.combo_items (
  combo_id  uuid not null references public.products (id) on delete cascade,
  item_id   uuid not null references public.products (id) on delete restrict,
  quantity  integer not null default 1 check (quantity > 0),
  primary key (combo_id, item_id),
  check (combo_id <> item_id)
);

create table public.promotions (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title        text not null check (char_length(title) between 1 and 120),
  description  text not null default '',
  image_id     uuid references public.media_assets (id) on delete restrict,
  starts_at    timestamptz not null default now(),
  ends_at      timestamptz,
  is_active    boolean not null default true,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at)
);

create table public.promotion_products (
  promotion_id  uuid not null references public.promotions (id) on delete cascade,
  product_id    uuid not null references public.products (id) on delete restrict,
  sort_order    integer not null default 0,
  primary key (promotion_id, product_id)
);

-- updated_at + auditoría
create trigger categories_touch before update on public.categories for each row execute function public.touch_updated_at();
create trigger products_touch   before update on public.products   for each row execute function public.touch_updated_at();
create trigger promotions_touch before update on public.promotions for each row execute function public.touch_updated_at();

create trigger categories_audit after insert or update or delete on public.categories for each row execute function public.audit_row();
create trigger products_audit   after insert or update or delete on public.products   for each row execute function public.audit_row();
create trigger promotions_audit after insert or update or delete on public.promotions for each row execute function public.audit_row();

-- ---------------------------------------------------------------------
-- RLS: lectura pública de lo activo; escritura solo admin
-- ---------------------------------------------------------------------
alter table public.categories         enable row level security;
alter table public.products           enable row level security;
alter table public.product_images     enable row level security;
alter table public.combo_items        enable row level security;
alter table public.promotions         enable row level security;
alter table public.promotion_products enable row level security;

create policy "categorías: públicas activas" on public.categories for select to anon, authenticated
  using (is_active or (select public.is_admin()));
create policy "categorías: admin gestiona" on public.categories for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "productos: públicos activos" on public.products for select to anon, authenticated
  using (is_active or (select public.is_admin()));
create policy "productos: admin gestiona" on public.products for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "fotos de producto: lectura pública" on public.product_images for select to anon, authenticated
  using (true);
create policy "fotos de producto: admin gestiona" on public.product_images for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "combos: lectura pública" on public.combo_items for select to anon, authenticated
  using (true);
create policy "combos: admin gestiona" on public.combo_items for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- La vigencia se evalúa con el reloj de la base de datos
create policy "promociones: públicas vigentes" on public.promotions for select to anon, authenticated
  using (
    (is_active and starts_at <= now() and (ends_at is null or ends_at > now()))
    or (select public.is_admin())
  );
create policy "promociones: admin gestiona" on public.promotions for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "productos en promo: lectura pública" on public.promotion_products for select to anon, authenticated
  using (true);
create policy "productos en promo: admin gestiona" on public.promotion_products for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
