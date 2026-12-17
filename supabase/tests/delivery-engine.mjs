/**
 * Pruebas de la migración del motor de delivery (Fase 2), con PGlite.
 * A diferencia de run-migrations.mjs, aplica primero las migraciones
 * ANTERIORES al motor, crea zonas y pedidos "históricos" con el flujo
 * viejo, y solo después aplica la migración nueva: así comprueba que
 * zonas y pedidos existentes se conservan. Uso: npm run test:db
 */
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { STUB } from "./stub.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const ENGINE_FROM = "20261217000100";
const db = new PGlite();

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? "✓" : "✗"} ${name}${ok ? "" : `  → ${detail}`}`);
}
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
const denied = (r) => !!r.error || r.result?.rows.length === 0;
const apply = async (file) => db.exec(readFileSync(join(root, "migrations", file), "utf8"));

// ---------------------------------------------------------------------
// 1. Base con las migraciones anteriores al motor y datos "históricos"
// ---------------------------------------------------------------------
await db.exec(STUB);
const all = readdirSync(join(root, "migrations")).filter((f) => f.endsWith(".sql")).sort();
const before = all.filter((f) => f < ENGINE_FROM);
const engine = all.filter((f) => f >= ENGINE_FROM);
for (const f of before) await apply(f);
await db.exec(readFileSync(join(root, "seed.sql"), "utf8"));

const U = {
  admin: "00000000-0000-0000-0000-00000000000a",
  cashier: "00000000-0000-0000-0000-00000000000c",
  kitchen: "00000000-0000-0000-0000-00000000000b",
  driver: "00000000-0000-0000-0000-00000000000d",
  customer: "00000000-0000-0000-0000-0000000000ff",
};
await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values
  ${Object.entries(U).map(([k, id]) => `('${id}', '${k}@test', '{"full_name":"${k}"}')`).join(",")};`);
await as("service_role", null, "select public.bootstrap_first_admin($1, 'Dueña')", [U.admin]);
for (const [uid, role] of [[U.cashier, "cashier"], [U.kitchen, "kitchen"], [U.driver, "driver"]]) {
  await as("authenticated", U.admin, "insert into public.user_roles (user_id, role) values ($1, $2)", [uid, role]);
}
await as("authenticated", U.admin, "update public.store_settings set orders_enabled = true");
await as("authenticated", U.admin, "insert into public.exchange_rates (ves_per_usd, source) values (300, 'prueba')");
let r = await as("authenticated", U.admin, `
  with m as (insert into public.payment_methods (kind, display_name, customer_instructions, accepted_currencies, is_active)
             values ('pago_movil', 'Pago Móvil', 'Comprobante por WhatsApp.', '{USD,VES}', true) returning id)
  insert into public.payment_method_details (method_id, details) select id, '{"banco":"PRUEBA"}' from m returning method_id`);
const METHOD = one(r)?.method_id;
r = await as("authenticated", U.admin, `insert into public.delivery_zones (name, description, fee_usd_cents, fee_ves_cents, sort_order)
  values ('Chacao', 'Zona histórica', 200, null, 1), ('Altamira', '', 350, 105000, 2) returning id, name`);
const ZONE = Object.fromEntries((r.result?.rows ?? []).map((z) => [z.name, z.id]));
await as("authenticated", U.admin, "update public.delivery_zones set is_active = false where name = 'Altamira'");

const P = (await db.query("select id from public.products where slug = 'demo-acevichado-roll'")).rows[0].id;
const payload = (over = {}) => ({
  client_request_id: crypto.randomUUID(),
  currency: "USD",
  fulfillment: "delivery",
  customer: { name: "Cliente Prueba", phone: "04141234567", email: "" },
  payment_method_id: METHOD,
  address: { line: "Av. Francisco de Miranda, edificio 1", reference: "", zone_id: ZONE.Chacao },
  items: [{ product_id: P, quantity: 1 }],
  ...over,
});
const createOrder = (p) => as("service_role", null, "select public.create_order($1::jsonb) o", [JSON.stringify(p)]);
const orderById = async (id) => (await db.query("select * from public.orders where id = $1", [id])).rows[0];

// Pedidos creados con la versión vieja de create_order()
const H1 = one(await createOrder(payload()))?.o; // delivery USD, tarifa fija 200
const H2 = one(await createOrder(payload({ currency: "VES" })))?.o; // zona sin tarifa en Bs. → por definir
await createOrder(payload({ fulfillment: "pickup", address: undefined })); // retiro (histórico)
const zonesBefore = (await db.query("select * from public.delivery_zones order by name")).rows;
const ordersBefore = (await db.query("select * from public.orders order by order_number")).rows;

// ---------------------------------------------------------------------
// 2. Migración del motor
// ---------------------------------------------------------------------
console.log("— Migración del motor de delivery");
let migrationError = null;
for (const f of engine) {
  try {
    await apply(f);
    console.log(`· migración aplicada: ${f}`);
  } catch (e) {
    migrationError = `${f}: ${e.message}`;
  }
}
check("1. la migración se aplica sin errores", engine.length > 0 && !migrationError, migrationError ?? "no hay migración del motor");
if (migrationError) process.exit(1);

const zonesAfter = (await db.query("select * from public.delivery_zones order by name")).rows;
const sameZones = zonesBefore.every((z) => {
  const a = zonesAfter.find((x) => x.id === z.id);
  return a && ["name", "description", "fee_usd_cents", "fee_ves_cents", "is_active", "sort_order"].every((k) => String(a[k]) === String(z[k]));
});
check("2. las zonas existentes conservan nombre, tarifas y estado", zonesAfter.length === zonesBefore.length && sameZones, JSON.stringify(zonesAfter));
check("2. las zonas existentes quedan como 'fixed', sin polígono ni tarifas nuevas",
  zonesAfter.every((z) => z.pricing_mode === "fixed" && z.priority === 0 && z.area === null && z.base_usd_cents === null && z.per_km_usd_cents === null));

r = await db.query("select * from public.delivery_config");
const cfg = r.rows[0];
check("3. el origen queda guardado: Samurai Rolls 10.492200, -66.852100",
  r.rows.length === 1 && cfg.origin_name === "Samurai Rolls" && Number(cfg.origin_lat) === 10.4922 && Number(cfg.origin_lng) === -66.8521,
  JSON.stringify(cfg));
check("3. sin dirección ni Place ID inventados", cfg.origin_address === "" && cfg.origin_place_id === null);
check("3. valores iniciales: Google, 15 min, política manual", cfg.provider === "google" && cfg.quote_ttl_minutes === 15 && cfg.fallback_policy === "manual");
check("4. engine_enabled = false", cfg.engine_enabled === false);
r = await as("service_role", null, "insert into public.delivery_config (id, origin_name, origin_lat, origin_lng) values (2, 'Otro', 0, 0)");
check("4. solo puede existir un origen (fila única)", !!r.error);

// ---------------------------------------------------------------------
// 3. Pedidos antiguos y flujo con el motor apagado
// ---------------------------------------------------------------------
console.log("— Pedidos antiguos y motor apagado");
const ordersAfter = (await db.query("select * from public.orders order by order_number")).rows;
const sameOrders = ordersBefore.every((o) => {
  const a = ordersAfter.find((x) => x.id === o.id);
  return a && Object.keys(o).every((k) => JSON.stringify(a[k]) === JSON.stringify(o[k]));
});
check("5. los pedidos antiguos no cambian ni un dato", sameOrders && ordersAfter.length === 3);
check("5. pedidos antiguos: desglose vacío y fuente sin reinterpretar",
  ordersAfter.every((o) => JSON.stringify(o.delivery_fee_breakdown) === "{}" && o.delivery_fee_source === null && o.delivery_quote_id === null));
r = await as("authenticated", U.cashier, "select public.set_order_adjustments($1, 0, 15000, 'Delivery confirmado con el cliente')", [H2.order_id]);
const h2 = await orderById(H2.order_id);
check("5. un pedido antiguo «por definir» se sigue ajustando (con motivo)", !r.error && h2.delivery_fee_pending === false && Number(h2.delivery_fee_cents) === 15000, r.error?.message);
const pay1 = (await db.query("select id from public.payments where order_id = $1", [H1.order_id])).rows[0].id;
r = await as("authenticated", U.cashier, "select public.approve_payment($1)", [pay1]);
check("5. un pedido antiguo se sigue confirmando", !r.error && (await orderById(H1.order_id)).status === "confirmed", r.error?.message);

r = await createOrder(payload());
let o = one(r)?.o;
let row = o && (await orderById(o.order_id));
check("6. con el motor apagado, delivery = tarifa fija de la zona (1100 + 200)", !r.error && o.total_cents === 1300 && o.delivery_fee_pending === false, r.error?.message ?? JSON.stringify(o));
check("6. y queda registrada la fuente 'zone_fixed' con su desglose",
  row?.delivery_fee_source === "zone_fixed" && row?.delivery_fee_breakdown?.rule === "zone_fixed" && row?.delivery_fee_breakdown?.zone_name === "Chacao");
r = await createOrder(payload({ address: { line: "Calle sin zona 1" } }));
o = one(r)?.o;
check("6. con el motor apagado, sin zona → «costo por confirmar» como antes", !r.error && o.delivery_fee_pending === true && o.total_cents === 1100, r.error?.message);
r = await createOrder(payload({ address: { line: "Calle 3", zone_id: ZONE.Altamira } }));
check("6. una zona inactiva se sigue rechazando", r.error?.message?.includes("no está disponible"), r.error?.message);
r = await createOrder(payload({ fulfillment: "pickup", address: undefined }));
o = one(r)?.o;
check("6. los pedidos para retirar no cambian", !r.error && o.total_cents === 1100 && (await orderById(o.order_id)).delivery_fee_source === null, r.error?.message);

// ---------------------------------------------------------------------
// 4. Cotizaciones con el motor encendido (solo en esta base de prueba)
// ---------------------------------------------------------------------
console.log("— Cotizaciones (motor encendido solo para la prueba)");
r = await as("authenticated", U.cashier, "update public.delivery_config set engine_enabled = true returning id");
check("caja no puede encender el motor", denied(r));
r = await as("authenticated", U.admin, "update public.delivery_config set engine_enabled = true returning id");
check("admin sí puede (lo hará desde el panel en una fase posterior)", !denied(r), r.error?.message);
const tv = (await db.query("select tariff_version v from public.delivery_config")).rows[0].v;

const quote = async (status, fee, extra = "") => {
  const q = await as("service_role", null, `insert into public.delivery_quotes
      (status, dest_lat, dest_lng, address_text, zone_id, distance_m, provider, fee_usd_cents, breakdown, tariff_version, created_at, expires_at)
    values ($1, 10.4950, -66.8480, 'Prueba', $2, $3, $4, $5, $6::jsonb, $7, ${extra || "now(), now() + interval '15 minutes'"}) returning id`,
    [status, ZONE.Chacao, status === "verified" ? 4200 : null, status === "verified" ? "google" : null, fee,
     JSON.stringify({ rule: status, fee_usd_cents: fee }), tv]);
  if (q.error) console.error(q.error.message);
  return one(q)?.id;
};
const withQuote = (id, over = {}) => payload({ delivery: { quote_id: id }, ...over });

const QV = await quote("verified", 350);
r = await createOrder(withQuote(QV));
o = one(r)?.o;
row = o && (await orderById(o.order_id));
check("el costo sale de la cotización verificada (1100 + 350)", !r.error && o.total_cents === 1450 && o.delivery_fee_pending === false, r.error?.message ?? JSON.stringify(o));
check("el pedido copia cotización, desglose, coordenadas y fuente 'engine'",
  row?.delivery_quote_id === QV && row?.delivery_fee_breakdown?.quote_id === QV && Number(row?.delivery_lat) === 10.495 && row?.delivery_fee_source === "engine");
r = await db.query("select used_by_order_id, used_at from public.delivery_quotes where id = $1", [QV]);
check("la cotización queda marcada como usada por ese pedido", r.rows[0].used_by_order_id === o?.order_id && r.rows[0].used_at !== null);
r = await createOrder(withQuote(QV));
check("7. no se puede consumir dos veces la misma cotización", r.error?.message?.includes("ya se usó"), r.error?.message);
r = await db.query("select count(*)::int n from public.orders where delivery_quote_id = $1", [QV]);
check("7. un pedido por cotización (único en orders.delivery_quote_id)", r.rows[0].n === 1);

const QE = await quote("verified", 300, "now() - interval '30 minutes', now() - interval '15 minutes'");
r = await createOrder(withQuote(QE));
check("8. una cotización vencida se rechaza", r.error?.message?.includes("venció"), r.error?.message);
const QO = await quote("out_of_coverage", null);
r = await createOrder(withQuote(QO));
check("8. una cotización fuera de cobertura se rechaza", r.error?.message?.includes("fuera de nuestra zona"), r.error?.message);
r = await createOrder(withQuote(crypto.randomUUID()));
check("8. una cotización inexistente se rechaza", r.error?.message?.includes("no existe"), r.error?.message);
r = await createOrder(withQuote("no-es-un-uuid"));
check("8. un identificador mal formado se rechaza", r.error?.message?.includes("no es válida"), r.error?.message);

const QF = await quote("free", 0);
r = await createOrder(withQuote(QF, {
  delivery: { quote_id: QF, fee_usd_cents: 99999, total_cents: 1 },
  address: { line: "Av. 2", zone_id: ZONE.Chacao },
  items: [{ product_id: P, quantity: 1, unit_price_cents: 1 }],
}));
o = one(r)?.o;
check("9. importes del navegador ignorados: zona gratuita = 0 aunque se envíe otro costo", !r.error && o.total_cents === 1100 && o.delivery_fee_pending === false, r.error?.message ?? JSON.stringify(o));
const QV2 = await quote("verified", 350);
r = await createOrder(withQuote(QV2, { currency: "VES" }));
o = one(r)?.o;
const sub = (await db.query("select subtotal_cents from public.orders where id = $1", [o?.order_id])).rows[0]?.subtotal_cents;
check("en Bs. la tarifa del motor se convierte con la tasa vigente (350 × 300)", !r.error && o.total_cents === Number(sub) + 105000, r.error?.message ?? JSON.stringify(o));
const QU = await quote("unverified", null);
r = await createOrder(withQuote(QU));
o = one(r)?.o;
check("contingencia: sin tarifa verificada → «costo por confirmar» (política manual)", !r.error && o.delivery_fee_pending === true && o.total_cents === 1100, r.error?.message);
r = await createOrder(payload());
o = one(r)?.o;
check("contingencia: con el motor encendido y sin cotización → «costo por confirmar»", !r.error && o.delivery_fee_pending === true, r.error?.message);
const pendingOrder = o.order_id;
await as("authenticated", U.admin, "update public.delivery_config set fallback_policy = 'block'");
r = await createOrder(withQuote(await quote("unverified", null)));
check("con política 'block', una cotización sin verificar se rechaza", r.error?.message?.includes("No pudimos calcular"), r.error?.message);
await as("authenticated", U.admin, "update public.delivery_config set fallback_policy = 'manual'");

// Manipulación directa del costo desde la API
for (const [who, uid] of [["caja", U.cashier], ["admin", U.admin]]) {
  r = await as("authenticated", uid, "update public.orders set delivery_fee_cents = 500, total_cents = subtotal_cents + 500 where id = $1 returning id", [pendingOrder]);
  check(`9. ${who} no puede cambiar delivery_fee_cents directamente`, !!r.error, r.error?.message ?? "se permitió");
  r = await as("authenticated", uid, "update public.orders set delivery_fee_pending = false where id = $1 returning id", [pendingOrder]);
  check(`9. ${who} no puede quitar «por confirmar» sin ajuste`, !!r.error);
  r = await as("authenticated", uid, "update public.orders set delivery_fee_breakdown = '{\"rule\":\"x\"}' where id = $1 returning id", [pendingOrder]);
  check(`9. ${who} no puede editar el desglose`, !!r.error);
  r = await as("authenticated", uid, "update public.orders set delivery_lat = 10, delivery_lng = -66 where id = $1 returning id", [pendingOrder]);
  check(`9. ${who} no puede editar las coordenadas`, !!r.error);
  r = await as("authenticated", uid, "update public.orders set delivery_quote_id = $2 where id = $1 returning id", [pendingOrder, QF]);
  check(`9. ${who} no puede cambiar la cotización`, !!r.error);
}
r = await as("authenticated", U.cashier, "update public.orders set staff_notes = 'Llamar al llegar' where id = $1 returning id", [pendingOrder]);
check("caja sigue pudiendo editar otros datos del pedido (notas)", !denied(r), r.error?.message);
for (const [who, uid] of [["admin", U.admin], ["cliente", U.customer]]) {
  r = await as("authenticated", uid, "insert into public.delivery_quotes (status, dest_lat, dest_lng, fee_usd_cents, tariff_version, expires_at) values ('free', 10.49, -66.85, 0, 1, now() + interval '1 hour')");
  check(`9. ${who} no puede crear cotizaciones (solo el servidor)`, !!r.error);
}
r = await as("anon", null, "insert into public.delivery_quotes (status, dest_lat, dest_lng, fee_usd_cents, tariff_version, expires_at) values ('free', 10.49, -66.85, 0, 1, now() + interval '1 hour')");
check("9. un visitante no puede crear cotizaciones", !!r.error);
r = await as("authenticated", U.admin, "update public.delivery_quotes set fee_usd_cents = 0 where id = $1 returning id", [QV2]);
check("9. nadie del personal puede alterar una cotización", denied(r));

// ---------------------------------------------------------------------
// 5. Ajustes manuales con motivo
// ---------------------------------------------------------------------
console.log("— Ajustes manuales");
r = await as("authenticated", U.cashier, "select public.set_order_adjustments($1, 0, 400, '')", [pendingOrder]);
check("10. sin motivo, el ajuste se rechaza", r.error?.message?.includes("motivo"), r.error?.message);
r = await as("authenticated", U.cashier, "select public.set_order_adjustments($1, 0, 400, 'ok')", [pendingOrder]);
check("10. un motivo de menos de 3 caracteres se rechaza", !!r.error);
r = await as("authenticated", U.cashier, "select public.set_order_adjustments($1, 0, 400)", [pendingOrder]);
check("10. la versión antigua sin motivo ya no está disponible para el personal", !!r.error, r.error?.message);
r = await as("service_role", null, "select public.set_order_adjustments($1, 0, 400)", [pendingOrder]);
check("10. ni siquiera el servidor puede ajustar sin motivo", r.error?.message?.includes("motivo"), r.error?.message);
r = await as("authenticated", U.cashier, "select public.set_order_adjustments($1, 0, 400, 'Google no respondió; delivery confirmado por WhatsApp')", [pendingOrder]);
row = await orderById(pendingOrder);
check("10. con motivo, caja fija el costo", !r.error && Number(row.delivery_fee_cents) === 400 && row.delivery_fee_pending === false && row.delivery_fee_source === "manual", r.error?.message);
r = await db.query("select details, actor_id, created_at from public.order_events where order_id = $1 and event_type = 'adjusted' order by id desc limit 1", [pendingOrder]);
const ev = r.rows[0];
check("10. el evento guarda motivo, costo anterior, costo nuevo, autor y fecha",
  ev?.details?.reason?.startsWith("Google no respondió") && ev.details.previous_delivery_fee_cents === 0 && ev.details.delivery_fee_cents === 400
  && ev.details.previous_delivery_fee_pending === true && ev.actor_id === U.cashier && ev.created_at instanceof Date, JSON.stringify(ev));
r = await db.query("select amount_cents from public.payments where order_id = $1", [pendingOrder]);
check("10. el pago pendiente se actualiza al nuevo total", Number(r.rows[0].amount_cents) === 1500);

// ---------------------------------------------------------------------
// 6. Cocina y repartidores no tocan tarifas
// ---------------------------------------------------------------------
console.log("— Permisos sobre tarifas");
for (const [who, uid] of [["cocina", U.kitchen], ["repartidor", U.driver]]) {
  r = await as("authenticated", uid, "update public.delivery_zones set fee_usd_cents = 1 returning id");
  check(`11. ${who} no puede cambiar tarifas de zonas`, denied(r));
  r = await as("authenticated", uid, "update public.delivery_zones set pricing_mode = 'free', fee_usd_cents = null returning id");
  check(`11. ${who} no puede volver gratuita una zona`, denied(r));
  r = await as("authenticated", uid, "insert into public.delivery_surcharges (name, amount_usd_cents) values ('X', 100)");
  check(`11. ${who} no puede crear recargos`, !!r.error);
  r = await as("authenticated", uid, "update public.delivery_config set origin_lat = 0 returning id");
  check(`11. ${who} no puede cambiar la configuración`, denied(r));
  r = await as("authenticated", uid, "select public.set_order_adjustments($1, 0, 1, 'intento')", [pendingOrder]);
  check(`11. ${who} no puede ajustar el costo de un pedido`, !!r.error);
  r = await as("authenticated", uid, "update public.orders set delivery_fee_cents = 1 where id = $1 returning id", [pendingOrder]);
  check(`11. ${who} no puede cambiar el delivery de un pedido`, denied(r));
}

// ---------------------------------------------------------------------
// 7. Reglas de zonas, recargos y versión de tarifas
// ---------------------------------------------------------------------
console.log("— Zonas, recargos y versión de tarifas");
r = await as("authenticated", U.admin, "insert into public.delivery_zones (name, pricing_mode, fee_usd_cents) values ('Gratis con tarifa', 'free', 300)");
check("una zona gratuita no admite tarifas", !!r.error);
r = await as("authenticated", U.admin, "insert into public.delivery_zones (name, pricing_mode, base_usd_cents) values ('Gratis con base', 'free', 100)");
check("una zona gratuita no admite tarifa base", !!r.error);
r = await as("authenticated", U.admin, "insert into public.delivery_zones (name, pricing_mode, per_km_usd_cents) values ('Por km sin base', 'distance', 40)");
check("una zona por distancia exige tarifa base y precio por km", !!r.error);
r = await as("authenticated", U.admin, "insert into public.delivery_zones (name, pricing_mode, base_usd_cents, per_km_usd_cents, min_fee_usd_cents, max_fee_usd_cents) values ('Min > max', 'distance', 100, 40, 900, 200)");
check("mínimo mayor que máximo se rechaza", !!r.error);
r = await as("authenticated", U.admin, `insert into public.delivery_zones (name, pricing_mode, area, min_lat, max_lat, min_lng, max_lng)
  values ('Polígono raro', 'fixed', '{"type":"Point","coordinates":[0,0]}', 0, 1, 0, 1)`);
check("el área debe ser un Polygon o MultiPolygon GeoJSON", !!r.error);
const v0 = (await db.query("select tariff_version v from public.delivery_config")).rows[0].v;
r = await as("authenticated", U.admin, "insert into public.delivery_zones (name, pricing_mode) values ('Zona prueba gratis', 'free') returning id");
check("admin crea una zona gratuita (sin tarifas)", !r.error, r.error?.message);
r = await as("authenticated", U.admin, "insert into public.delivery_surcharges (name, amount_usd_cents, days, starts_at, ends_at) values ('Nocturno', 50, '{5,6}', '21:00', '23:59') returning id");
check("admin crea un recargo por horario", !r.error, r.error?.message);
const v1 = (await db.query("select tariff_version v from public.delivery_config")).rows[0].v;
check("cada cambio de zonas o recargos sube la versión de tarifas", v1 === v0 + 2, `${v0} → ${v1}`);
r = await as("authenticated", U.admin, "update public.delivery_config set origin_lat = origin_lat returning tariff_version");
check("guardar sin cambios no sube la versión", one(r)?.tariff_version === v1);

// ---------------------------------------------------------------------
// 8. RLS y permisos
// ---------------------------------------------------------------------
console.log("— RLS");
r = await as("anon", null, "select count(*)::int n from public.delivery_quotes");
check("12. el público no lee cotizaciones", !!r.error || one(r)?.n === 0);
r = await as("anon", null, "select count(*)::int n from public.delivery_config");
check("12. el público no lee la configuración privada", !!r.error || one(r)?.n === 0);
r = await as("anon", null, "select count(*)::int n from public.delivery_provider_calls");
check("12. el público no lee el registro de llamadas", !!r.error || one(r)?.n === 0);
r = await as("authenticated", U.customer, "select count(*)::int n from public.delivery_quotes");
check("12. un usuario sin rol no lee cotizaciones", one(r)?.n === 0 || !!r.error);
r = await as("authenticated", U.kitchen, "select count(*)::int n from public.delivery_quotes");
check("12. cocina no lee cotizaciones", one(r)?.n === 0 || !!r.error);
r = await as("authenticated", U.cashier, "select count(*)::int n from public.delivery_quotes");
check("12. caja consulta cotizaciones para operar", one(r)?.n > 0, r.error?.message);
r = await as("authenticated", U.cashier, "select engine_enabled from public.delivery_config");
check("12. caja consulta la configuración (estado del motor)", one(r)?.engine_enabled === true, r.error?.message);
r = await as("authenticated", U.cashier, "select count(*)::int n from public.delivery_provider_calls");
check("12. caja no ve el registro de llamadas (solo admin)", one(r)?.n === 0 || !!r.error);
await as("service_role", null, "insert into public.delivery_provider_calls (provider, kind, status, latency_ms) values ('google', 'route', 'ok', 120)");
r = await as("authenticated", U.admin, "select count(*)::int n from public.delivery_provider_calls");
check("12. admin ve el registro de llamadas", one(r)?.n === 1, r.error?.message);
r = await as("anon", null, "select count(*)::int n from public.delivery_surcharges");
check("12. el público ve los recargos activos (como las zonas)", one(r)?.n === 1, r.error?.message);
r = await db.query(`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`);
check("12. todas las tablas de public siguen con RLS", r.rows.length === 0, r.rows.map((x) => x.relname).join());
r = await as("anon", null, "select public.purge_delivery_quotes()");
check("12. el público no puede purgar cotizaciones", !!r.error);
r = await as("authenticated", U.admin, "select public.purge_delivery_quotes()");
check("12. el personal tampoco (solo el servidor)", !!r.error);

// ---------------------------------------------------------------------
// 9. Limpieza
// ---------------------------------------------------------------------
console.log("— Limpieza de cotizaciones");
const before0 = (await db.query("select count(*)::int n from public.delivery_quotes")).rows[0].n;
r = await as("service_role", null, "select public.purge_delivery_quotes(interval '0') n");
const purged = one(r)?.n;
r = await db.query("select count(*)::int n, count(*) filter (where used_by_order_id is not null)::int u, count(*) filter (where used_by_order_id is null and expires_at < now())::int e from public.delivery_quotes");
check("purge_delivery_quotes borra solo las vencidas sin usar", purged >= 1 && r.rows[0].e === 0 && r.rows[0].n === before0 - purged, JSON.stringify({ purged, ...r.rows[0] }));
check("las cotizaciones usadas por un pedido se conservan", r.rows[0].u >= 3);

console.log(`\n${passed} correctas, ${failed} fallidas`);
process.exit(failed ? 1 : 0);
