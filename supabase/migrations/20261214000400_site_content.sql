-- =====================================================================
-- SAMURAI ROLLS · 0400 · Contenido del sitio: marca, contacto, banners
-- =====================================================================

create table public.site_settings (
  id                    boolean primary key default true check (id),  -- fila única
  business_name         text not null default 'Samurai Rolls',
  tagline               text not null default '',
  description           text not null default '',
  whatsapp              text not null default '' check (whatsapp ~ '^[0-9]*$'),
  instagram             text not null default '' check (instagram ~ '^[A-Za-z0-9._]*$'),
  email                 text not null default '',
  address_line          text not null default '',
  city                  text not null default '',
  delivery_area         text not null default '',
  opening_hours         jsonb not null default '[]'::jsonb check (jsonb_typeof(opening_hours) = 'array'),
  hero_title            text not null default '',
  hero_subtitle         text not null default '',
  logo_id               uuid references public.media_assets (id) on delete restrict,
  favicon_id            uuid references public.media_assets (id) on delete restrict,
  hero_image_id         uuid references public.media_assets (id) on delete restrict,
  brand_image_id        uuid references public.media_assets (id) on delete restrict,
  contact_confirmed_at  timestamptz,
  updated_at            timestamptz not null default now()
);

comment on column public.site_settings.contact_confirmed_at is
  'Null mientras los datos de contacto iniciales no hayan sido revisados y guardados por un administrador.';

-- Valores iniciales tomados de la referencia (@samurairoll_ccs). PENDIENTES DE CONFIRMACIÓN.
insert into public.site_settings (business_name, tagline, description, whatsapp, instagram, city, delivery_area)
values (
  'Samurai Rolls',
  'Japanese food experience',
  'Sushi y rolls preparados al momento. Pide en línea y recibe en casa o pasa a buscarlo.',
  '584142114675',
  'samurairoll_ccs',
  'Caracas',
  'Chacao'
)
on conflict (id) do nothing;

create type public.banner_placement as enum ('home_promo', 'editorial');

create table public.banners (
  id          uuid primary key default gen_random_uuid(),
  placement   public.banner_placement not null,
  title       text not null default '' check (char_length(title) <= 120),
  subtitle    text not null default '' check (char_length(subtitle) <= 300),
  cta_label   text not null default '' check (char_length(cta_label) <= 40),
  -- Solo rutas internas o URLs https: impide javascript: y similares
  cta_href    text not null default '' check (cta_href = '' or cta_href ~ '^/' or cta_href ~ '^https://'),
  image_id    uuid not null references public.media_assets (id) on delete restrict,
  is_active   boolean not null default true,
  sort_order  integer not null default 0,
  starts_at   timestamptz,
  ends_at     timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);

create index banners_placement_idx on public.banners (placement, sort_order);

create trigger site_settings_touch before update on public.site_settings for each row execute function public.touch_updated_at();
create trigger banners_touch       before update on public.banners       for each row execute function public.touch_updated_at();
create trigger site_settings_audit after insert or update or delete on public.site_settings for each row execute function public.audit_row();
create trigger banners_audit       after insert or update or delete on public.banners       for each row execute function public.audit_row();

alter table public.site_settings enable row level security;
alter table public.banners       enable row level security;

create policy "ajustes: lectura pública" on public.site_settings for select to anon, authenticated using (true);
create policy "ajustes: admin edita" on public.site_settings for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "banners: públicos vigentes" on public.banners for select to anon, authenticated
  using (
    (is_active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()))
    or (select public.is_admin())
  );
create policy "banners: admin gestiona" on public.banners for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- ---------------------------------------------------------------------
-- Uso de cada imagen (para la biblioteca: "en uso en N lugares")
-- ---------------------------------------------------------------------
create view public.media_usage with (security_invoker = true) as
select m.id as media_id, count(u.ref)::int as usage_count, coalesce(array_agg(u.ref) filter (where u.ref is not null), '{}') as used_in
from public.media_assets m
left join (
  select image_id as media_id, 'categoría: ' || name as ref from public.categories where image_id is not null
  union all
  select pi.media_id, 'producto: ' || p.name from public.product_images pi join public.products p on p.id = pi.product_id
  union all
  select image_id, 'promoción: ' || title from public.promotions where image_id is not null
  union all
  select image_id, 'banner: ' || coalesce(nullif(title, ''), placement::text) from public.banners
  union all
  select logo_id, 'logotipo' from public.site_settings where logo_id is not null
  union all
  select favicon_id, 'favicon' from public.site_settings where favicon_id is not null
  union all
  select hero_image_id, 'portada (hero)' from public.site_settings where hero_image_id is not null
  union all
  select brand_image_id, 'sección de marca' from public.site_settings where brand_image_id is not null
) u on u.media_id = m.id
group by m.id;
