-- =====================================================================
-- SAMURAI ROLLS · Actualización: avisos al cliente por WhatsApp (migración 1200)
-- =====================================================================
-- Cómo usarlo: Supabase → SQL Editor → New query → pega TODO este archivo → Run.
-- Va dentro de una transacción: si algo falla, NO se aplica nada.
-- Solo crea la tabla order_notifications. No toca datos existentes.
-- Ejecútalo UNA vez (si lo repites, dirá que la tabla ya existe y no hará nada).
-- Generado desde supabase/migrations: 20261214001200_order_notifications.sql

begin;

-- ▼▼▼ 20261214001200_order_notifications.sql ▼▼▼
-- =====================================================================
-- SAMURAI ROLLS · 1200 · Mensajes al cliente por WhatsApp
-- ---------------------------------------------------------------------
-- Registro de cada aviso al cliente (pedido recibido, pago verificado y
-- en preparación, en camino / listo para retirar, y la encuesta una hora
-- después de entregado). Dos canales:
--   · whatsapp_link: el personal pulsa el botón; se abre WhatsApp con el
--     mensaje escrito y lo envía. Se registra quién y cuándo.
--   · whatsapp_api: envío automático con la API oficial de WhatsApp
--     (cuando se configure). El servidor reserva el aviso antes de
--     enviarlo, así nunca se envía dos veces.
-- Solo agrega una tabla nueva. No modifica ni borra datos.
-- =====================================================================

create table public.order_notifications (
  id          bigint generated always as identity primary key,
  order_id    uuid not null references public.orders (id) on delete restrict,
  kind        text not null check (kind in ('order_received', 'preparing', 'out_for_delivery', 'ready_for_pickup', 'feedback')),
  channel     text not null check (channel in ('whatsapp_link', 'whatsapp_api')),
  status      text not null default 'sent' check (status in ('sending', 'sent', 'failed')),
  error       text check (char_length(error) <= 500),
  created_by  uuid default auth.uid() references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
-- Un aviso automático por tipo y pedido (evita envíos duplicados)
create unique index order_notifications_api_once on public.order_notifications (order_id, kind) where channel = 'whatsapp_api';
create index order_notifications_order_idx on public.order_notifications (order_id, created_at);

create trigger order_notifications_touch before update on public.order_notifications
  for each row execute function public.touch_updated_at();

alter table public.order_notifications enable row level security;

create policy "avisos: caja y admin ven" on public.order_notifications for select to authenticated
  using ((select public.has_role(array['admin', 'cashier']::public.staff_role[])));
-- El personal solo registra avisos enviados a mano (los automáticos los registra el servidor)
create policy "avisos: caja y admin registran envíos manuales" on public.order_notifications for insert to authenticated
  with check ((select public.has_role(array['admin', 'cashier']::public.staff_role[]))
              and channel = 'whatsapp_link' and status = 'sent');

grant select, insert on public.order_notifications to authenticated;
grant all on public.order_notifications to service_role;
revoke all on public.order_notifications from anon;

commit;
