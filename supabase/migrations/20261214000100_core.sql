-- =====================================================================
-- SAMURAI ROLLS · 0100 · Núcleo: personal, roles, auditoría
-- =====================================================================
-- Roles del personal y funciones auxiliares usadas por todas las
-- políticas RLS. Las funciones son SECURITY DEFINER con search_path
-- vacío para que no puedan ser secuestradas por objetos del usuario.

create type public.staff_role as enum ('admin', 'cashier', 'kitchen', 'courier');

create table public.staff_profiles (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null default '',
  role        public.staff_role not null,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on table public.staff_profiles is
  'Personal con acceso al panel. Un usuario de Supabase Auth sin fila aquí no tiene ningún permiso administrativo.';

-- Rol del usuario autenticado (null si no es personal activo)
create function public.current_staff_role()
returns public.staff_role
language sql stable security definer set search_path = ''
as $$
  select sp.role
  from public.staff_profiles sp
  where sp.user_id = auth.uid() and sp.is_active
$$;

create function public.has_role(roles public.staff_role[])
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(public.current_staff_role() = any (roles), false)
$$;

create function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.has_role(array['admin']::public.staff_role[])
$$;

-- Mantiene updated_at en cada UPDATE
create function public.touch_updated_at()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger staff_profiles_touch before update on public.staff_profiles
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- Historial de operaciones (solo inserción; nadie puede editarlo ni borrarlo)
-- ---------------------------------------------------------------------
create table public.audit_log (
  id          bigint generated always as identity primary key,
  table_name  text not null,
  record_id   text,
  action      text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  old_data    jsonb,
  new_data    jsonb,
  actor_id    uuid,
  created_at  timestamptz not null default now()
);

create index audit_log_table_record_idx on public.audit_log (table_name, record_id);
create index audit_log_created_idx on public.audit_log (created_at desc);

create function public.audit_row()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  rec jsonb := to_jsonb(coalesce(new, old));
begin
  insert into public.audit_log (table_name, record_id, action, old_data, new_data, actor_id)
  values (
    tg_table_name,
    coalesce(rec ->> 'id', rec ->> 'user_id'),
    tg_op,
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end,
    auth.uid()
  );
  return coalesce(new, old);
end;
$$;

create trigger staff_profiles_audit after insert or update or delete on public.staff_profiles
  for each row execute function public.audit_row();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.staff_profiles enable row level security;
alter table public.audit_log enable row level security;

create policy "staff: cada uno ve su perfil; admin ve todos"
  on public.staff_profiles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

-- Altas, cambios de rol y bajas del personal: solo administradores.
create policy "staff: admin gestiona" on public.staff_profiles for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "auditoría: solo admin lee" on public.audit_log for select to authenticated
  using ((select public.is_admin()));
-- Sin políticas de insert/update/delete: solo el trigger (security definer) escribe.

revoke all on function public.audit_row() from public, anon, authenticated;
