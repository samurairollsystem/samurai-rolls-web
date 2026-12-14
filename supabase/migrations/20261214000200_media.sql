-- =====================================================================
-- SAMURAI ROLLS · 0200 · Biblioteca multimedia + Supabase Storage
-- =====================================================================
-- Modelo: cada imagen es una fila en media_assets con un id estable.
-- Productos, categorías, banners y la marca guardan ese id (no la URL).
--   · Sustituir = subir un archivo nuevo y apuntar la MISMA fila a él:
--     todo lo que usa la imagen se actualiza a la vez, sin tocar código.
--   · Eliminar una imagen en uso está bloqueado por las FK (ON DELETE RESTRICT).

create type public.media_folder as enum (
  'brand-assets',
  'product-images',
  'category-images',
  'promotional-banners',
  'homepage-media'
);

create table public.media_assets (
  id                 uuid primary key default gen_random_uuid(),
  folder             public.media_folder not null,
  storage_path       text not null unique,
  mime_type          text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'image/avif')),
  size_bytes         integer not null check (size_bytes > 0 and size_bytes <= 5242880),
  width              integer not null check (width > 0),
  height             integer not null check (height > 0),
  alt_text           text not null default '' check (char_length(alt_text) <= 300),
  original_filename  text not null default '' check (char_length(original_filename) <= 255),
  uploaded_by        uuid references auth.users (id) on delete set null default auth.uid(),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint media_path_matches_folder check (storage_path like folder::text || '/%')
);

create index media_assets_folder_created_idx on public.media_assets (folder, created_at desc);

create trigger media_assets_touch before update on public.media_assets
  for each row execute function public.touch_updated_at();
create trigger media_assets_audit after insert or update or delete on public.media_assets
  for each row execute function public.audit_row();

alter table public.media_assets enable row level security;

-- La tienda pública necesita resolver las URL de las imágenes.
create policy "media: lectura pública" on public.media_assets for select to anon, authenticated
  using (true);

create policy "media: admin inserta" on public.media_assets for insert to authenticated
  with check ((select public.is_admin()));
create policy "media: admin edita" on public.media_assets for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "media: admin elimina" on public.media_assets for delete to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------
-- Bucket de Storage
-- ---------------------------------------------------------------------
-- Público para lectura (las URL públicas no pasan por RLS). Límite de
-- tamaño y tipos MIME aplicados por el propio servidor de Storage.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Solo administradores escriben, y solo dentro de las carpetas permitidas.
create policy "storage media: admin lee metadatos" on storage.objects for select to authenticated
  using (bucket_id = 'media' and (select public.is_admin()));

create policy "storage media: admin sube" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'media'
    and (select public.is_admin())
    and (storage.foldername(name))[1] in
        ('brand-assets', 'product-images', 'category-images', 'promotional-banners', 'homepage-media')
  );

create policy "storage media: admin reemplaza" on storage.objects for update to authenticated
  using (bucket_id = 'media' and (select public.is_admin()))
  with check (bucket_id = 'media' and (select public.is_admin()));

create policy "storage media: admin elimina" on storage.objects for delete to authenticated
  using (bucket_id = 'media' and (select public.is_admin()));
