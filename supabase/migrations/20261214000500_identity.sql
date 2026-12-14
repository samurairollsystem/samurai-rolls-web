-- =====================================================================
-- SAMURAI ROLLS · 0500 · Identidad: profiles, user_roles, primer administrador
-- =====================================================================
-- Reemplaza el modelo de un solo rol (staff_profiles) por perfiles +
-- roles múltiples. Migración NO destructiva:
--   · el valor 'courier' del enum se RENOMBRA a 'driver' (sin perder datos)
--   · los datos de staff_profiles se COPIAN a profiles / user_roles
--   · staff_profiles se archiva como staff_profiles_legacy (no se borra)

-- 1. courier → driver
do $$
begin
  if exists (
    select 1 from pg_enum e join pg_type t on t.oid = e.enumtypid
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public' and t.typname = 'staff_role' and e.enumlabel = 'courier'
  ) then
    alter type public.staff_role rename value 'courier' to 'driver';
  end if;
end $$;

-- 2. Perfiles: uno por usuario de Supabase Auth
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null default '' check (char_length(full_name) <= 120),
  phone       text not null default '' check (phone ~ '^[0-9]{0,15}$'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on table public.profiles is 'Perfil de cada usuario autenticado. No contiene permisos: los permisos están en user_roles.';

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- Crea el perfil automáticamente al registrarse un usuario
create function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- 3. Roles del personal (un usuario puede tener varios)
create table public.user_roles (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  role        public.staff_role not null,
  granted_by  uuid references auth.users (id) on delete set null,
  granted_at  timestamptz not null default now(),
  primary key (user_id, role)
);

create index user_roles_role_idx on public.user_roles (role);

create trigger user_roles_audit after insert or update or delete on public.user_roles
  for each row execute function public.audit_row();

-- 4. Copia de datos existentes
insert into public.profiles (id)
select u.id from auth.users u
on conflict (id) do nothing;

insert into public.profiles (id, full_name)
select sp.user_id, sp.full_name from public.staff_profiles sp
on conflict (id) do update set full_name = excluded.full_name
where public.profiles.full_name = '';

insert into public.user_roles (user_id, role)
select sp.user_id, sp.role from public.staff_profiles sp where sp.is_active
on conflict do nothing;

-- 5. Archivo del modelo anterior (sin borrar datos)
alter table public.staff_profiles rename to staff_profiles_legacy;
comment on table public.staff_profiles_legacy is
  'ARCHIVADA en la migración 0500. Reemplazada por profiles + user_roles. Se conserva como histórico.';
revoke all on public.staff_profiles_legacy from anon, authenticated;

-- 6. Funciones de autorización (misma firma: las políticas existentes siguen funcionando)
create or replace function public.has_role(roles public.staff_role[])
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles ur
    where ur.user_id = auth.uid() and ur.role = any (roles)
  )
$$;

-- Rol principal (para compatibilidad): admin > cashier > kitchen > driver
create or replace function public.current_staff_role()
returns public.staff_role
language sql stable security definer set search_path = ''
as $$
  select ur.role from public.user_roles ur
  where ur.user_id = auth.uid()
  order by case ur.role when 'admin' then 1 when 'cashier' then 2 when 'kitchen' then 3 else 4 end
  limit 1
$$;

create function public.my_roles()
returns public.staff_role[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(ur.role order by ur.role), '{}')
  from public.user_roles ur where ur.user_id = auth.uid()
$$;

create function public.is_staff()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.user_roles ur where ur.user_id = auth.uid())
$$;

-- granted_by siempre es quien ejecuta (no se puede falsificar)
create function public.user_roles_set_grantor()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.granted_by := auth.uid();
  new.granted_at := now();
  return new;
end;
$$;

create trigger user_roles_grantor before insert on public.user_roles
  for each row execute function public.user_roles_set_grantor();

-- 7. RLS
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;

create policy "perfiles: propio, o personal de caja/admin" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.has_role(array['admin', 'cashier']::public.staff_role[])));
create policy "perfiles: cada uno edita el suyo" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "perfiles: admin edita" on public.profiles for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "roles: ver los propios; admin ve todos" on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
-- Un admin asigna o retira roles a OTROS usuarios, nunca a sí mismo.
create policy "roles: admin asigna a otros" on public.user_roles for insert to authenticated
  with check ((select public.is_admin()) and user_id <> (select auth.uid()));
create policy "roles: admin retira a otros" on public.user_roles for delete to authenticated
  using ((select public.is_admin()) and user_id <> (select auth.uid()));
-- Sin política de UPDATE: un rol se retira y se asigna, no se edita.

-- 8. Primer administrador
-- Solo lo puede ejecutar el servidor (rol service_role) desde la pantalla
-- /setup, protegida con un token de inicialización. Se autodeshabilita:
-- falla en cuanto existe cualquier administrador.
create function public.has_any_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.user_roles where role = 'admin')
$$;

create function public.bootstrap_first_admin(p_user_id uuid, p_full_name text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  -- Serializa intentos simultáneos
  perform pg_advisory_xact_lock(hashtext('samurai.bootstrap_first_admin'));
  if exists (select 1 from public.user_roles where role = 'admin') then
    raise exception 'Ya existe un administrador. La configuración inicial está deshabilitada.'
      using errcode = 'P0001';
  end if;
  insert into public.profiles (id, full_name) values (p_user_id, left(coalesce(p_full_name, ''), 120))
  on conflict (id) do update set full_name = excluded.full_name;
  insert into public.user_roles (user_id, role) values (p_user_id, 'admin');
end;
$$;

revoke all on function public.bootstrap_first_admin(uuid, text) from public, anon, authenticated;
grant execute on function public.bootstrap_first_admin(uuid, text) to service_role;

revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.user_roles_set_grantor() from public, anon, authenticated;
