/**
 * Ubicación GPS en el checkout (migración 20261221000100), con PGlite.
 * Con el motor apagado, create_order() guarda las coordenadas del cliente
 * sin cambiar el precio, y rechaza coordenadas inválidas. Uso: npm run test:db
 */
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { STUB } from "./stub.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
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

await db.exec(STUB);
for (const f of readdirSync(join(root, "migrations")).filter((x) => x.endsWith(".sql")).sort()) {
  await db.exec(readFileSync(join(root, "migrations", f), "utf8"));
}
await db.exec(readFileSync(join(root, "seed.sql"), "utf8"));
const ADMIN = "00000000-0000-0000-0000-00000000000a";
await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('${ADMIN}', 'a@test', '{"full_name":"A"}')`);
await as("service_role", null, "select public.bootstrap_first_admin($1, 'Dueña')", [ADMIN]);
await as("authenticated", ADMIN, "update public.store_settings set orders_enabled = true");
let r = await as("authenticated", ADMIN, `
  with m as (insert into public.payment_methods (kind, display_name, customer_instructions, accepted_currencies, is_active)
             values ('pago_movil', 'Pago Móvil', '', '{USD,VES}', true) returning id)
  insert into public.payment_method_details (method_id, details) select id, '{}' from m returning method_id`);
const METHOD = one(r)?.method_id;
r = await as("authenticated", ADMIN, "insert into public.delivery_zones (name, fee_usd_cents) values ('Anillo 1', 300) returning id");
const ZONE = one(r)?.id;
const P = (await db.query("select id from public.products where slug = 'demo-acevichado-roll'")).rows[0].id;

const payload = (address) => ({
  client_request_id: crypto.randomUUID(),
  currency: "USD",
  fulfillment: "delivery",
  customer: { name: "Cliente GPS", phone: "04141234567" },
  payment_method_id: METHOD,
  address: { line: "Calle 1, casa 2", ...address },
  items: [{ product_id: P, quantity: 1 }],
});
const createOrder = (p) => as("service_role", null, "select public.create_order($1::jsonb) o", [JSON.stringify(p)]);
const order = async (id) => (await db.query("select * from public.orders where id = $1", [id])).rows[0];

console.log("— Ubicación GPS con el motor apagado");
const engine = await db.query("select engine_enabled from public.delivery_config where id = 1");
check("el motor sigue apagado por defecto", engine.rows[0].engine_enabled === false);

r = await createOrder(payload({ zone_id: ZONE }));
let o = await order(one(r)?.o?.order_id);
check("sin GPS: igual que antes (tarifa de la zona, sin coordenadas)", Number(o.delivery_fee_cents) === 300 && o.delivery_lat === null && o.delivery_fee_breakdown.location === "none", r.error?.message ?? JSON.stringify(o?.delivery_fee_breakdown));

r = await createOrder(payload({ zone_id: ZONE, lat: 10.4922001, lng: -66.8521009, zone_source: "polygon" }));
o = await order(one(r)?.o?.order_id);
check("con GPS: guarda las coordenadas (6 decimales)", Number(o?.delivery_lat) === 10.4922 && Number(o?.delivery_lng) === -66.852101, r.error?.message ?? `${o?.delivery_lat},${o?.delivery_lng}`);
check("…sin cambiar el precio (sigue la tarifa fija de la zona)", Number(o.delivery_fee_cents) === 300 && o.delivery_fee_pending === false);
check("…y registra que la zona salió del polígono", o.delivery_fee_breakdown.location === "gps" && o.delivery_fee_breakdown.zone_from === "polygon");
const addr = await db.query("select lat, lng from public.customer_addresses where customer_id = $1 order by created_at desc limit 1", [o.customer_id]);
check("la dirección del cliente guarda la ubicación", Number(addr.rows[0]?.lat) === 10.4922, JSON.stringify(addr.rows[0]));

r = await createOrder(payload({ lat: 10.5, lng: -66.9 }));
o = await order(one(r)?.o?.order_id);
check("GPS fuera de las zonas y sin elegir zona: delivery «por confirmar»", o?.delivery_fee_pending === true && Number(o.delivery_lat) === 10.5, r.error?.message);
check("un valor desconocido de origen de zona se registra como «list»", o.delivery_fee_breakdown.zone_from === "list");

r = await createOrder(payload({ zone_id: ZONE, lat: 95, lng: -66.9 }));
check("rechaza una latitud fuera de rango", r.error?.message?.includes("ubicación"), r.error?.message);
r = await createOrder(payload({ zone_id: ZONE, lat: "10.5", lng: -66.9 }));
check("rechaza coordenadas que no son números", r.error?.message?.includes("ubicación"), r.error?.message);
r = await createOrder(payload({ zone_id: ZONE, lat: 10.5 }));
check("rechaza una coordenada sin la otra", r.error?.message?.includes("ubicación"), r.error?.message);

r = await as("authenticated", ADMIN, "update public.orders set delivery_lat = 1 where delivery_lat is not null returning id");
check("la ubicación de un pedido no se modifica después", !!r.error || r.result?.rows.length === 0);

console.log(`\n${passed} correctas, ${failed} fallidas`);
process.exit(failed ? 1 : 0);
