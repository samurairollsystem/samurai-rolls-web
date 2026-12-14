-- =====================================================================
-- SAMURAI ROLLS · Actualización: permisos explícitos (migración 1000)
-- =====================================================================
-- Cómo usarlo: Supabase → SQL Editor → New query → pega TODO este archivo → Run.
-- Va dentro de una transacción: si algo falla, NO se aplica nada.
-- Para una base ya instalada con las migraciones 0100–0900. Se puede ejecutar más de una vez sin problema.
-- Generado desde supabase/migrations: 20261214001000_explicit_grants.sql

begin;

-- ▼▼▼ 20261214001000_explicit_grants.sql ▼▼▼
-- =====================================================================
-- SAMURAI ROLLS · 1000 · Permisos explícitos para la API de Supabase
-- =====================================================================
-- Los proyectos nuevos de Supabase ya no conceden permisos automáticos a
-- las tablas y funciones creadas en "public". Sin estos GRANT, la API
-- responde "permission denied" aunque RLS lo permita.
--
-- Modelo: los GRANT abren la puerta de cada ROL; RLS decide qué FILAS ve
-- o modifica cada usuario. Es el mismo modelo con el que se probaron las
-- políticas, pero más estricto: anon (visitantes) solo puede LEER.

grant usage on schema public to anon, authenticated, service_role;

-- ---------------------------------------------------------------------
-- Tablas y vistas
-- ---------------------------------------------------------------------
grant select on all tables in schema public to anon, authenticated;
grant insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- Nunca expuestas a la API
revoke all on public.staff_profiles_legacy from anon, authenticated;
revoke all on public.audit_log from anon;

-- Defensa adicional (además de RLS): tablas que solo se escriben con funciones
revoke insert, update, delete on
  public.audit_log, public.order_items, public.order_events, public.payments,
  public.print_jobs, public.driver_settlement_items, public.driver_settlements
from authenticated;
-- Historiales: se agregan registros, no se editan ni se borran
revoke update, delete on public.exchange_rates from authenticated;
revoke delete on public.expenses, public.orders, public.deliveries from authenticated;
-- Datos privados: los visitantes no los leen ni siquiera vacíos
revoke select on public.payment_method_details, public.customers, public.customer_addresses,
  public.orders, public.payments, public.deliveries, public.print_jobs, public.expenses,
  public.driver_settlements, public.driver_settlement_items, public.order_items, public.order_events,
  public.user_roles, public.profiles, public.drivers
from anon;

-- ---------------------------------------------------------------------
-- Funciones
-- ---------------------------------------------------------------------
-- Usadas por las políticas RLS de lectura pública y por el cliente invitado
grant execute on function
  public.has_role(public.staff_role[]),
  public.is_admin(),
  public.is_staff(),
  public.current_staff_role(),
  public.my_roles(),
  public.has_any_admin(),
  public.current_exchange_rate(),
  public.get_order_status(text, uuid),
  public.get_order_payment_instructions(text, uuid),
  public.report_payment(text, uuid, text)
to anon, authenticated;

-- Personal: cada función verifica el rol por dentro (require_role)
grant execute on function
  public.current_driver_id(),
  public.order_transition_allowed(public.order_status, public.order_status, public.fulfillment_type),
  public.require_role(public.staff_role[]),
  public.approve_payment(uuid),
  public.start_payment_review(uuid, text),
  public.reject_payment(uuid, text),
  public.create_payment_for_order(uuid, uuid, text),
  public.record_refund(uuid, text),
  public.set_order_adjustments(uuid, bigint, bigint),
  public.set_order_status(uuid, public.order_status, text),
  public.assign_delivery(uuid, uuid, bigint, public.currency_code),
  public.driver_update_delivery(uuid, public.delivery_status, text),
  public.retry_print_job(uuid),
  public.reprint_order_ticket(uuid, public.print_job_type),
  public.create_driver_settlement(uuid, date, public.currency_code),
  public.close_driver_settlement(uuid, bigint, text)
to authenticated;

-- Servidor (checkout, configuración inicial, servicio de impresión)
grant execute on all functions in schema public to service_role;

commit;

-- Si ves «Success. No rows returned», terminó correctamente.
