/**
 * Pruebas de migraciones, RLS y funciones transaccionales sin un proyecto Supabase.
 * Usa PGlite (Postgres 17 en WASM) con un "stub" de los esquemas auth y storage
 * y los mismos privilegios por defecto que concede Supabase (anon,
 * authenticated, service_role). Uso: npm run test:db
 */
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const db = new PGlite();

const STUB = `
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

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? "✓" : "✗"} ${name}${ok ? "" : `  → ${detail}`}`);
}
const denied = (r) => !!r.error || r.result?.rows.length === 0;

async function as(role, userId, sql, params) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${userId ?? ""}', false); set role ${role};`);
  try {
    return { result: await db.query(sql, params) };
  } catch (error) {
    return { error };
  } finally {
    await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false);");
  }
}
const one = (r) => r.result?.rows[0];

await db.exec(STUB);
const migrations = readdirSync(join(root, "migrations")).filter((f) => f.endsWith(".sql")).sort();
for (const file of migrations) {
  try {
    await db.exec(readFileSync(join(root, "migrations", file), "utf8"));
    console.log(`· migración aplicada: ${file}`);
  } catch (e) {
    console.error(`✗ FALLÓ la migración ${file}: ${e.message}`);
    process.exit(1);
  }
}
await db.exec(readFileSync(join(root, "seed.sql"), "utf8"));
console.log("· semilla demo aplicada\n");

console.log(process.env.SUPABASE_LEGACY_GRANTS ? "Modo: proyecto antiguo (permisos automáticos)\n" : "Modo: proyecto nuevo (sin permisos automáticos)\n");
const U = {
  admin: "00000000-0000-0000-0000-00000000000a",
  admin2: "00000000-0000-0000-0000-0000000000a2",
  cashier: "00000000-0000-0000-0000-00000000000c",
  kitchen: "00000000-0000-0000-0000-00000000000b",
  driver: "00000000-0000-0000-0000-00000000000d",
  driver2: "00000000-0000-0000-0000-0000000000d2",
  customer: "00000000-0000-0000-0000-0000000000ff",
};
await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values
  ${Object.entries(U).map(([k, id]) => `('${id}', '${k}@test', '{"full_name":"${k}"}')`).join(",")};`);

console.log("— Identidad y roles");
let r = await db.query("select count(*)::int n from public.profiles");
check("cada usuario de Auth recibe un perfil automático", r.rows[0].n === 7);
r = await db.query("select string_agg(enumlabel, ',' order by enumsortorder) l from pg_enum e join pg_type t on t.oid = e.enumtypid where t.typname = 'staff_role'");
check("rol courier renombrado a driver", r.rows[0].l === "admin,cashier,kitchen,driver", r.rows[0].l);

r = await as("anon", null, "select public.bootstrap_first_admin($1, 'X')", [U.admin]);
check("anon no puede crear el primer admin", !!r.error);
r = await as("authenticated", U.customer, "select public.bootstrap_first_admin($1, 'X')", [U.customer]);
check("un usuario autenticado no puede crear el primer admin", !!r.error);
r = await as("anon", null, "select public.has_any_admin() v");
check("has_any_admin = false antes de configurar", one(r)?.v === false);
r = await as("service_role", null, "select public.bootstrap_first_admin($1, 'Dueña')", [U.admin]);
check("el servidor (service_role) crea el primer admin", !r.error, r.error?.message);
r = await as("service_role", null, "select public.bootstrap_first_admin($1, 'Otro')", [U.admin2]);
check("la configuración inicial se deshabilita tras el primer admin", !!r.error);

r = await as("authenticated", U.admin, "insert into public.user_roles (user_id, role) values ($1, 'cashier')", [U.admin]);
check("un admin no puede asignarse roles a sí mismo", !!r.error);
r = await as("authenticated", U.admin, "delete from public.user_roles where user_id = $1 returning role", [U.admin]);
check("un admin no puede quitarse sus propios roles", denied(r));
for (const [uid, role] of [[U.cashier, "cashier"], [U.kitchen, "kitchen"], [U.driver, "driver"], [U.driver2, "driver"]]) {
  r = await as("authenticated", U.admin, "insert into public.user_roles (user_id, role) values ($1, $2)", [uid, role]);
  if (r.error) console.error(r.error.message);
}
r = await db.query("select count(*)::int n, bool_and(granted_by = $1) g from public.user_roles where user_id <> $1", [U.admin]);
check("admin asigna roles a otros (granted_by registrado)", r.rows[0].n === 4 && r.rows[0].g);
r = await as("authenticated", U.cashier, "insert into public.user_roles (user_id, role) values ($1, 'admin')", [U.customer]);
check("un cajero no puede asignar roles", !!r.error);
r = await as("authenticated", U.customer, "insert into public.user_roles (user_id, role) values ($1, 'admin')", [U.customer]);
check("un cliente no puede darse rol admin", !!r.error);
r = await as("authenticated", U.admin, "select count(*)::int n from public.staff_profiles_legacy");
check("la tabla archivada no es accesible desde la API", !!r.error);

console.log("— Catálogo y configuración");
r = await as("anon", null, "select count(*)::int n from public.products");
check("anon ve productos activos", one(r)?.n === 7, JSON.stringify(r.error?.message));
r = await as("anon", null, "update public.products set price_usd_cents = 1 returning id");
check("anon no puede cambiar precios", denied(r));
r = await as("authenticated", U.cashier, "update public.products set price_usd_cents = 1 returning id");
check("cajero no puede cambiar precios", denied(r));
r = await as("authenticated", U.admin, "insert into public.products (slug, category_id, name, price_usd_cents) select 'sin-precio-x', id, 'X', null from public.categories limit 1");
check("un producto necesita precio en al menos una moneda", !!r.error);
r = await as("anon", null, "select instagram, orders_enabled from public.store_settings");
check("anon lee la configuración pública de la tienda", one(r)?.instagram === "samurairoll_ccs" && one(r)?.orders_enabled === false);
r = await as("authenticated", U.cashier, "update public.store_settings set whatsapp = '1' returning id");
check("cajero no puede editar la configuración", denied(r));

r = await as("authenticated", U.cashier, "insert into public.exchange_rates (ves_per_usd) values (100)");
check("cajero no registra tasas", !!r.error);
r = await as("authenticated", U.admin, "insert into public.exchange_rates (ves_per_usd, source) values (250, 'prueba') returning id");
check("admin registra la tasa de referencia", !r.error, r.error?.message);
r = await as("authenticated", U.admin, "update public.exchange_rates set ves_per_usd = 1 returning id");
check("el historial de tasas no se edita", denied(r));
r = await as("anon", null, "select public.current_exchange_rate()::float v");
check("anon consulta la tasa vigente", one(r)?.v === 250);

// Configuración operativa (como lo haría el admin desde el panel)
r = await as("authenticated", U.admin, `
  with m as (insert into public.payment_methods (kind, display_name, customer_instructions, accepted_currencies, is_active)
             values ('pago_movil', 'Pago Móvil', 'Envía el comprobante por WhatsApp.', '{USD,VES}', true) returning id)
  insert into public.payment_method_details (method_id, details) select id, '{"telefono":"04140000000","banco":"PRUEBA"}' from m returning method_id`);
check("admin configura un método de pago con sus datos", !r.error, r.error?.message);
const METHOD = one(r)?.method_id;
r = await as("anon", null, "select count(*)::int n from public.payment_method_details");
check("anon NO puede listar datos bancarios", one(r)?.n === 0 || !!r.error);
r = await as("authenticated", U.cashier, "select count(*)::int n from public.payment_method_details");
check("caja ve los datos de recepción", one(r)?.n === 1);
r = await as("authenticated", U.admin, "insert into public.delivery_zones (name, fee_usd_cents, fee_ves_cents) values ('Chacao', 200, null) returning id");
const ZONE = one(r)?.id;
r = await as("authenticated", U.admin, `
  with g as (insert into public.product_option_groups (product_id, name, min_select, max_select)
             select id, 'Salsa', 1, 1 from public.products where slug = 'demo-philadelphia-roll' returning id)
  insert into public.product_options (group_id, name, price_delta_usd_cents, price_delta_ves_cents)
  select id, x.n, x.u, x.v from g, (values ('Anguila', 50, 12500::bigint), ('Sin salsa', 0, null::bigint)) as x(n, u, v) returning id, name`);
const OPT_ANGUILA = r.result?.rows.find((x) => x.name === "Anguila")?.id;
await as("authenticated", U.admin, "update public.products set price_ves_cents = null where slug = 'demo-gyozas'");

const prod = async (slug) => (await db.query("select id from public.products where slug = $1", [slug])).rows[0].id;
const P_PHILA = await prod("demo-philadelphia-roll");
const P_GYOZA = await prod("demo-gyozas");

const orderPayload = (over = {}) => ({
  client_request_id: crypto.randomUUID(),
  currency: "USD",
  fulfillment: "pickup",
  customer: { name: "Cliente Prueba", phone: "+58 414-123-4567", email: "c@test.com" },
  payment_method_id: METHOD,
  items: [{ product_id: P_PHILA, quantity: 2, option_ids: [OPT_ANGUILA], unit_price_cents: 1 }],
  ...over,
});
const createOrder = (payload) => as("service_role", null, "select public.create_order($1::jsonb) o", [JSON.stringify(payload)]);

console.log("— Pedidos");
r = await createOrder(orderPayload());
check("con la tienda cerrada no se aceptan pedidos", r.error?.message?.includes("no está recibiendo"), r.error?.message);
await as("authenticated", U.admin, "update public.store_settings set orders_enabled = true");

r = await as("anon", null, "select public.create_order($1::jsonb)", [JSON.stringify(orderPayload())]);
check("anon no puede llamar create_order directamente", !!r.error);
r = await as("authenticated", U.customer, "select public.create_order($1::jsonb)", [JSON.stringify(orderPayload())]);
check("un usuario autenticado tampoco", !!r.error);

const pickup = orderPayload();
r = await createOrder(pickup);
const O1 = one(r)?.o;
check("el servidor crea el pedido SR-000001", O1?.order_number === "SR-000001", r.error?.message ?? JSON.stringify(O1));
check("precio calculado desde el catálogo, no desde el navegador ((950+50)×2)", O1?.total_cents === 2000, JSON.stringify(O1));
r = await createOrder(pickup);
check("mismo client_request_id → mismo pedido (idempotente)", one(r)?.o?.order_number === "SR-000001" && one(r)?.o?.duplicate === true);
r = await db.query("select count(*)::int n from public.orders");
check("no se duplicó el pedido", r.rows[0].n === 1);

r = await createOrder(orderPayload({ items: [{ product_id: P_PHILA, quantity: 1, option_ids: [] }] }));
check("respeta el mínimo de opciones obligatorias", r.error?.message?.includes("Revisa las opciones"), r.error?.message);
r = await createOrder(orderPayload({ currency: "VES", items: [{ product_id: P_GYOZA, quantity: 1 }] }));
check("sin precio en Bs. y sin política de conversión → rechazado", r.error?.message?.includes("no tiene precio en VES"), r.error?.message);
r = await createOrder(orderPayload({ items: [{ product_id: P_PHILA, quantity: 0, option_ids: [OPT_ANGUILA] }] }));
check("cantidad 0 rechazada", !!r.error);

const deliv = orderPayload({ fulfillment: "delivery", address: { line: "Av. Principal, edificio 1", zone_id: ZONE } });
r = await createOrder(deliv);
const O2 = one(r)?.o;
check("pedido a domicilio suma la tarifa fija de la zona (2000+200)", O2?.total_cents === 2200, r.error?.message ?? JSON.stringify(O2));
r = await createOrder(orderPayload({ currency: "VES", fulfillment: "delivery", address: { line: "Calle 2, casa 3", zone_id: ZONE },
  items: [{ product_id: P_PHILA, quantity: 1, option_ids: [OPT_ANGUILA] }] }));
const O3 = one(r)?.o;
check("zona sin tarifa en Bs. → delivery «por definir»", O3?.delivery_fee_pending === true && O3?.total_cents === 237500 + 12500, r.error?.message ?? JSON.stringify(O3));

r = await db.query("select count(distinct order_number)::int n, bool_and(order_number ~ '^SR-[0-9]{6}$') f from public.orders");
check("números de pedido únicos con formato SR-000000", r.rows[0].n === 3 && r.rows[0].f);
r = await as("anon", null, "select count(*)::int n from public.orders");
check("anon no ve pedidos", one(r)?.n === 0 || !!r.error);
r = await as("authenticated", U.customer, "select count(*)::int n from public.orders");
check("un usuario sin rol no ve pedidos ajenos", one(r)?.n === 0);

const orderRow = async (num) => (await db.query("select * from public.orders where order_number = $1", [num])).rows[0];
const o1 = await orderRow("SR-000001");
r = await as("anon", null, "select public.get_order_status($1, $2) s", ["SR-000001", o1.public_token]);
check("el cliente consulta su pedido con su token", one(r)?.s?.status === "pending_payment");
r = await as("anon", null, "select public.get_order_status($1, $2) s", ["SR-000001", crypto.randomUUID()]);
check("con otro token no ve nada", one(r)?.s === null);
r = await as("anon", null, "select public.get_order_payment_instructions($1, $2) s", ["SR-000001", o1.public_token]);
check("el cliente ve los datos de pago de SU pedido", one(r)?.s?.details?.banco === "PRUEBA");
r = await as("anon", null, "select public.report_payment($1, $2, 'REF123')", ["SR-000001", o1.public_token]);
r = await db.query("select status, customer_reference from public.payments where order_id = $1", [o1.id]);
check("«Ya pagué» registra la referencia pero NO aprueba", r.rows[0].status === "pending" && r.rows[0].customer_reference === "REF123");

console.log("— Pagos y confirmación");
r = await as("authenticated", U.cashier, "update public.orders set status = 'confirmed' where order_number = 'SR-000001' returning id");
check("no se confirma un pedido sin pago aprobado", !!r.error);
const pay1 = (await db.query("select id from public.payments where order_id = $1", [o1.id])).rows[0].id;
r = await as("authenticated", U.kitchen, "select public.approve_payment($1)", [pay1]);
check("cocina no aprueba pagos", !!r.error);
r = await as("anon", null, "select public.approve_payment($1)", [pay1]);
check("anon no aprueba pagos", !!r.error);
r = await as("authenticated", U.cashier, "select public.approve_payment($1) a", [pay1]);
check("caja aprueba el pago → pedido confirmado", one(r)?.a?.status === "confirmed", r.error?.message);
r = await as("authenticated", U.cashier, "select public.approve_payment($1) a", [pay1]);
check("aprobar dos veces es idempotente", one(r)?.a?.already_approved === true, r.error?.message);
r = await db.query("select count(*)::int n from public.print_jobs where order_id = $1 and job_type = 'kitchen_ticket'", [o1.id]);
check("se creó UNA sola comanda de cocina", r.rows[0].n === 1);
r = await db.query("select reviewed_by from public.payments where id = $1", [pay1]);
check("el pago registra quién lo verificó", r.rows[0].reviewed_by === U.cashier);

await as("authenticated", U.admin, "update public.products set price_usd_cents = 9999 where slug = 'demo-philadelphia-roll'");
r = await db.query("select unit_price_cents from public.order_items where order_id = $1", [o1.id]);
check("cambiar el precio del catálogo no altera pedidos existentes", Number(r.rows[0].unit_price_cents) === 950);
r = await as("authenticated", U.admin, "update public.orders set total_cents = 1, subtotal_cents = 1 where order_number = 'SR-000001' returning id");
check("los importes de un pedido confirmado no se modifican", !!r.error);
r = await as("authenticated", U.admin, "update public.order_items set quantity = 9 returning id");
check("las líneas del pedido son inmutables", denied(r));

const o3 = await orderRow("SR-000003");
const pay3 = (await db.query("select id from public.payments where order_id = $1", [o3.id])).rows[0].id;
r = await as("authenticated", U.cashier, "select public.approve_payment($1)", [pay3]);
check("no se aprueba si el delivery está por definir", r.error?.message?.includes("costo de delivery"), r.error?.message);
r = await as("authenticated", U.cashier, "select public.set_order_adjustments($1, 0, 50000)", [o3.id]);
check("caja define el delivery manual", !r.error, r.error?.message);
r = await db.query("select o.total_cents, p.amount_cents from public.orders o join public.payments p on p.order_id = o.id where o.id = $1", [o3.id]);
check("el pago pendiente se ajusta al nuevo total", Number(r.rows[0].total_cents) === 300000 && Number(r.rows[0].amount_cents) === 300000);
r = await as("authenticated", U.cashier, "select public.reject_payment($1, '')", [pay3]);
check("rechazar exige un motivo", !!r.error);
r = await as("authenticated", U.cashier, "select public.reject_payment($1, 'Referencia no encontrada')", [pay3]);
check("caja rechaza un pago con motivo", !r.error, r.error?.message);
r = await as("authenticated", U.cashier, "select public.approve_payment($1)", [pay3]);
check("un pago rechazado no se puede aprobar", !!r.error);

console.log("— Cocina, estados y comprobante");
r = await as("authenticated", U.kitchen, "select order_number from public.orders order by order_number");
check("cocina solo ve pedidos confirmados", r.result?.rows.map((x) => x.order_number).join() === "SR-000001", JSON.stringify(r.result?.rows));
r = await as("authenticated", U.kitchen, "select public.set_order_status($1, 'preparing')", [o1.id]);
check("cocina pasa el pedido a preparación", !r.error, r.error?.message);
r = await as("authenticated", U.kitchen, "select public.set_order_status($1, 'cancelled', 'x')", [o1.id]);
check("cocina no puede cancelar", !!r.error);
r = await as("authenticated", U.kitchen, "select public.set_order_status($1, 'delivered')", [o1.id]);
check("no se salta estados (preparing → delivered)", !!r.error);
r = await as("authenticated", U.kitchen, "select public.set_order_status($1, 'ready')", [o1.id]);
r = await db.query("select count(*)::int n from public.print_jobs where order_id = $1 and job_type = 'sale_receipt'", [o1.id]);
check("al quedar listo se crea UN comprobante de venta", r.rows[0].n === 1);
r = await as("authenticated", U.cashier, "select public.set_order_status($1, 'delivered')", [o1.id]);
check("caja entrega un pedido de recogida", !r.error, r.error?.message);
r = await as("authenticated", U.cashier, "select public.set_order_status($1, 'cancelled', 'tarde')", [o1.id]);
check("un pedido entregado no se puede cancelar", !!r.error);
r = await as("authenticated", U.admin, "delete from public.order_events returning id");
check("el historial del pedido no se borra", denied(r));
r = await db.query("select count(*)::int n from public.order_events where order_id = $1", [o1.id]);
check("historial completo del pedido (creado, pago, 4 estados…)", r.rows[0].n >= 6, String(r.rows[0].n));

console.log("— Delivery y repartidores");
await as("authenticated", U.admin, "insert into public.drivers (profile_id, full_name) values ($1, 'Repartidor 1'), ($2, 'Repartidor 2')", [U.driver, U.driver2]);
const D1 = (await db.query("select id from public.drivers where profile_id = $1", [U.driver])).rows[0].id;
const o2 = await orderRow("SR-000002");
const pay2 = (await db.query("select id from public.payments where order_id = $1", [o2.id])).rows[0].id;
await as("authenticated", U.cashier, "select public.approve_payment($1)", [pay2]);
r = await db.query("select * from public.deliveries where order_id = $1", [o2.id]);
const DEL = r.rows[0];
check("al confirmar un pedido a domicilio se crea su entrega", DEL?.status === "unassigned" && Number(DEL?.fee_charged_cents) === 200);
r = await as("authenticated", U.cashier, "select public.assign_delivery($1, $2, 150, 'USD')", [DEL.id, D1]);
check("caja asigna repartidor y su pago (distinto del cobrado)", !r.error, r.error?.message);
r = await db.query("select fee_charged_cents, driver_pay_cents from public.deliveries where id = $1", [DEL.id]);
check("se conservan por separado cobrado (200) y pagado al repartidor (150)", Number(r.rows[0].fee_charged_cents) === 200 && Number(r.rows[0].driver_pay_cents) === 150);
r = await as("authenticated", U.driver2, "select count(*)::int n from public.deliveries");
check("otro repartidor no ve esta entrega", one(r)?.n === 0);
r = await as("authenticated", U.driver, "select count(*)::int n from public.deliveries");
check("el repartidor ve su entrega", one(r)?.n === 1);
r = await as("authenticated", U.driver, "update public.deliveries set driver_pay_cents = 9999 returning id");
check("el repartidor no puede editar su pago", denied(r));
r = await as("authenticated", U.driver2, "select public.driver_update_delivery($1, 'picked_up')", [DEL.id]);
check("otro repartidor no puede actualizarla", !!r.error);
await as("authenticated", U.kitchen, "select public.set_order_status($1, 'preparing')", [o2.id]);
await as("authenticated", U.kitchen, "select public.set_order_status($1, 'ready')", [o2.id]);
r = await as("authenticated", U.driver, "select public.driver_update_delivery($1, 'picked_up')", [DEL.id]);
check("el repartidor marca «recogido»", !r.error, r.error?.message);
check("→ el pedido pasa a «en camino»", (await orderRow("SR-000002")).status === "out_for_delivery");
r = await as("authenticated", U.driver, "select public.driver_update_delivery($1, 'delivered')", [DEL.id]);
check("→ al entregar, el pedido queda «entregado»", !r.error && (await orderRow("SR-000002")).status === "delivered", r.error?.message);

console.log("— Cola de impresión");
r = await as("authenticated", U.cashier, "select * from public.claim_print_jobs('pos-1', 5)");
check("el personal no puede tomar trabajos de la cola (solo el servicio)", !!r.error);
r = await as("service_role", null, "select id, status, attempts from public.claim_print_jobs('pos-1', 10)");
const claimed = r.result?.rows ?? [];
check("el servicio local toma los trabajos pendientes", claimed.length === 4 && claimed.every((j) => j.status === "processing"), r.error?.message ?? JSON.stringify(claimed));
r = await as("service_role", null, "select id from public.claim_print_jobs('pos-2', 10)");
check("un trabajo en proceso no lo toma otro servicio (sin duplicados)", r.result?.rows.length === 0);
r = await as("service_role", null, "select public.fail_print_job($1, 'pos-1', 'Impresora sin papel')", [claimed[0].id]);
r = await db.query("select status, attempts, last_error from public.print_jobs where id = $1", [claimed[0].id]);
check("un fallo devuelve el trabajo a la cola para reintentar", r.rows[0].status === "pending" && r.rows[0].last_error === "Impresora sin papel");
r = await as("service_role", null, "select public.complete_print_job($1, 'pos-1')", [claimed[1].id]);
r = await db.query("select status, printed_at from public.print_jobs where id = $1", [claimed[1].id]);
check("trabajo completado con fecha de impresión", r.rows[0].status === "completed" && r.rows[0].printed_at !== null);
r = await as("authenticated", U.cashier, "select public.reprint_order_ticket($1, 'kitchen_ticket')", [o1.id]);
check("caja puede pedir una reimpresión explícita", !r.error, r.error?.message);

console.log("— Liquidaciones y gastos");
const today = (await db.query("select (now() at time zone 'America/Caracas')::date::text d")).rows[0].d;
r = await as("authenticated", U.cashier, "select public.create_driver_settlement($1, $2::date, 'USD')", [D1, today]);
check("cajero no liquida repartidores", !!r.error);
r = await as("authenticated", U.admin, "select public.create_driver_settlement($1, $2::date, 'USD') id", [D1, today]);
const SET = one(r)?.id;
r = await db.query("select deliveries_count, driver_pay_cents, fees_charged_cents, balance_cents from public.driver_settlements where id = $1", [SET]);
check("liquidación diaria con entregas, cobrado y adeudado", r.rows[0]?.deliveries_count === 1 && Number(r.rows[0].driver_pay_cents) === 150 && Number(r.rows[0].fees_charged_cents) === 200, JSON.stringify(r.rows[0]));
r = await as("authenticated", U.admin, "select public.close_driver_settlement($1, 100, 'Pago parcial')", [SET]);
r = await db.query("select status, balance_cents from public.driver_settlements where id = $1", [SET]);
check("al cerrar queda el saldo pendiente (150 − 100 = 50)", r.rows[0].status === "closed" && Number(r.rows[0].balance_cents) === 50);
r = await as("authenticated", U.admin, "update public.driver_settlements set amount_paid_cents = 0 where id = $1 returning id", [SET]);
check("una liquidación cerrada no se modifica", denied(r));
r = await db.query("update public.driver_settlements set amount_paid_cents = 0 where id = $1", [SET]).catch((e) => ({ error: e }));
check("…ni siquiera con permisos totales (trigger de cierre)", !!r.error);
r = await as("authenticated", U.admin, "select public.create_driver_settlement($1, $2::date, 'USD')", [D1, today]);
check("no se repite la liquidación del mismo día y moneda", !!r.error, "se creó otra");
r = await db.query("select count(*)::int n from public.driver_settlement_items");
check("…la entrega sigue en una sola liquidación", r.rows[0].n === 1);
r = await as("authenticated", U.driver, "select count(*)::int n from public.driver_settlements");
check("el repartidor ve su liquidación", one(r)?.n === 1);
r = await as("authenticated", U.cashier, "insert into public.expenses (category, amount_cents, currency) values ('Gas', 1000, 'USD')");
check("cajero no registra gastos", !!r.error);
r = await as("authenticated", U.admin, "insert into public.expenses (category, amount_cents, currency) values ('Gas', 1000, 'USD') returning id");
check("admin registra un gasto", !r.error, r.error?.message);
r = await as("authenticated", U.admin, "delete from public.expenses returning id");
check("los gastos no se borran (se anulan)", denied(r));

console.log("— Biblioteca multimedia y Storage");
const MEDIA = "insert into public.media_assets (folder, storage_path, mime_type, size_bytes, width, height, alt_text) values ($1, $2, 'image/webp', 1000, 800, 600, 'roll') returning id, bucket";
r = await as("authenticated", U.cashier, MEDIA, ["product-images", "product-images/a.webp"]);
check("cajero no puede subir imágenes", !!r.error);
r = await as("authenticated", U.admin, MEDIA, ["product-images", "homepage-media/a.webp"]);
check("la ruta debe coincidir con la carpeta", !!r.error);
r = await as("authenticated", U.admin, MEDIA, ["product-images", "product-images/a.webp"]);
const mediaId = one(r)?.id;
check("las imágenes nuevas van al bucket storefront-media", one(r)?.bucket === "storefront-media", r.error?.message);
await as("authenticated", U.admin, "insert into public.product_images (product_id, media_id, is_primary) values ($1, $2, true)", [P_PHILA, mediaId]);
await as("authenticated", U.admin, "update public.store_settings set logo_id = $1", [mediaId]);
r = await as("authenticated", U.admin, "select usage_count from public.media_usage where media_id = $1", [mediaId]);
check("media_usage cuenta producto + logotipo", one(r)?.usage_count === 2);
r = await as("authenticated", U.admin, "delete from public.media_assets where id = $1", [mediaId]);
check("no se puede borrar una imagen en uso", ["23001", "23503"].includes(r.error?.code), r.error?.message);
r = await as("anon", null, "select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'storefront-media'");
check("bucket storefront-media: público, 5 MB, solo imágenes", one(r)?.public === true && Number(one(r)?.file_size_limit) === 5242880 && one(r)?.allowed_mime_types.length === 4);
const OBJ = "insert into storage.objects (bucket_id, name) values ('storefront-media', $1) returning id";
r = await as("authenticated", U.admin, OBJ, ["product-images/x.webp"]);
check("admin sube a una carpeta válida", !r.error, r.error?.message);
r = await as("authenticated", U.admin, OBJ, ["otra-carpeta/x.webp"]);
check("admin no sube fuera de las carpetas", !!r.error);
r = await as("authenticated", U.cashier, OBJ, ["product-images/y.webp"]);
check("cajero no sube archivos", !!r.error);
r = await as("authenticated", U.customer, "delete from storage.objects returning id");
check("un cliente no borra archivos", denied(r));

console.log("— Auditoría");
r = await as("authenticated", U.admin, "select count(distinct table_name)::int n from public.audit_log");
check("la auditoría registra cambios en muchas tablas", one(r)?.n >= 8, String(one(r)?.n));
r = await as("authenticated", U.admin, "delete from public.audit_log returning id");
check("ni el admin puede borrar la auditoría", denied(r));
r = await as("authenticated", U.cashier, "select count(*)::int n from public.audit_log");
check("cajero no lee la auditoría", one(r)?.n === 0);

console.log("— Tasa BCV (1100)");
{
  await db.query("insert into public.exchange_rates (ves_per_usd, source) values (300, 'BCV prueba')");
  await as("authenticated", U.admin, "update public.store_settings set ves_price_policy = 'convert_from_usd'");
  const gy = (await db.query("select price_usd_cents from public.products where slug = 'demo-gyozas'")).rows[0].price_usd_cents;
  const z = (await db.query("select fee_usd_cents from public.delivery_zones where id = $1", [ZONE])).rows[0].fee_usd_cents;
  r = await createOrder(orderPayload({ currency: "VES", fulfillment: "delivery", address: { line: "Calle BCV 1", zone_id: ZONE },
    items: [{ product_id: P_GYOZA, quantity: 2 }] }));
  const ob = one(r)?.o;
  const sub = (await db.query("select subtotal_cents from public.orders where order_number = $1", [ob?.order_number ?? ""])).rows[0]?.subtotal_cents;
  check("con conversión, el plato sin precio en Bs. usa la tasa vigente", Number(sub) === gy * 300 * 2, r.error?.message ?? `${sub} vs ${gy * 600}`);
  check("con conversión, el delivery de la zona también se convierte", ob && ob.delivery_fee_pending === false && ob.total_cents === gy * 300 * 2 + z * 300, JSON.stringify(ob));
  r = await db.query("select exchange_rate_ves_per_usd::numeric r from public.orders where order_number = $1", [ob?.order_number]);
  check("el pedido guarda la tasa usada", Number(r.rows[0]?.r) === 300);
  await as("authenticated", U.admin, "update public.store_settings set ves_price_policy = 'manual_only'");
}

console.log("— Avisos por WhatsApp (1200)");
{
  const oid = (await db.query("select id from public.orders order by created_at limit 1")).rows[0].id;
  r = await as("authenticated", U.cashier, "insert into public.order_notifications (order_id, kind, channel) values ($1, 'preparing', 'whatsapp_link') returning id", [oid]);
  check("caja registra un aviso enviado a mano", !r.error, r.error?.message);
  r = await as("authenticated", U.cashier, "insert into public.order_notifications (order_id, kind, channel) values ($1, 'feedback', 'whatsapp_api') returning id", [oid]);
  check("caja NO puede registrar avisos automáticos", !!r.error);
  r = await as("authenticated", U.kitchen, "insert into public.order_notifications (order_id, kind, channel) values ($1, 'preparing', 'whatsapp_link') returning id", [oid]);
  check("cocina no registra avisos", !!r.error);
  r = await as("anon", null, "select count(*)::int n from public.order_notifications");
  check("anon no ve avisos", !!r.error || one(r)?.n === 0);
  r = await as("service_role", null, "insert into public.order_notifications (order_id, kind, channel, status) values ($1, 'feedback', 'whatsapp_api', 'sending')", [oid]);
  check("el servidor reserva un aviso automático", !r.error, r.error?.message);
  r = await as("service_role", null, "insert into public.order_notifications (order_id, kind, channel, status) values ($1, 'feedback', 'whatsapp_api', 'sending')", [oid]);
  check("no se reserva dos veces el mismo aviso automático", r.error?.code === "23505", r.error?.message);
}

// Toda tabla de public tiene RLS
r = await db.query(`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`);
check("TODAS las tablas de public tienen RLS activado", r.rows.length === 0, r.rows.map((x) => x.relname).join());
// Ninguna función SECURITY DEFINER sensible queda ejecutable por anon
r = await db.query(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')
  and p.proname not in ('has_role','is_admin','current_staff_role','my_roles','is_staff','has_any_admin','current_exchange_rate',
                        'get_order_status','get_order_payment_instructions','report_payment')`);
check("anon no puede ejecutar funciones privilegiadas", r.rows.length === 0, r.rows.map((x) => x.proname).join());

console.log(`\n${passed} correctas, ${failed} fallidas`);
process.exit(failed ? 1 : 0);
