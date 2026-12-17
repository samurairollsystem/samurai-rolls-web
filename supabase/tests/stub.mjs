/**
 * Esquemas auth y storage simulados y los roles de Supabase (anon,
 * authenticated, service_role) para probar migraciones con PGlite.
 * Compartido por run-migrations.mjs y delivery-engine.mjs.
 */
export const STUB = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text, owner uuid);
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
alter table storage.objects enable row level security;
grant usage on schema auth, storage, public to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
grant all on storage.objects, storage.buckets to anon, authenticated, service_role;
-- Modo de proyecto Supabase NUEVO: sin permisos automáticos. Las migraciones
-- deben conceder todo explícitamente (migración 1000). Con SUPABASE_LEGACY_GRANTS=1
-- se simula el modo antiguo (todo concedido por defecto) para probar ambos.
alter default privileges revoke execute on functions from public;
${process.env.SUPABASE_LEGACY_GRANTS ? `
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;` : ""}
`;
