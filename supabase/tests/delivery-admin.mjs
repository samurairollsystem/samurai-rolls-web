/**
 * Panel de Entregas (Fase 5) contra la base, con PGlite: las escrituras que
 * hace el panel (con la sesión del administrador) pasan RLS y quedan en
 * audit_log; los demás roles no pueden tocar tarifas. Sin migraciones nuevas.
 * Uso: npm run test:db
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
const rows = (r) => r.result?.rows ?? [];
/** Escritura sin efecto: error o 0 filas afectadas (RLS filtra en silencio). */
const blocked = (r) => !!r.error || (r.result?.affectedRows ?? rows(r).length) === 0;

await db.exec(STUB);
for (const f of readdirSync(join(root, "migrations")).filter((f) => f.endsWith(".sql")).sort()) await db.exec(readFileSync(join(root, "migrations", f), "utf8"));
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

const AREA = JSON.stringify({ type: "Polygon", coordinates: [[[-66.86, 10.485], [-66.843, 10.485], [-66.843, 10.5], [-66.86, 10.5], [-66.86, 10.485]]] });
const version = async () => (await db.query("select tariff_version v from public.delivery_config")).rows[0].v;

// ---------------------------------------------------------------------
console.log("— Zonas: crear y editar como lo hace el panel");
const v0 = await version();
let r = await as("authenticated", U.admin, `insert into public.delivery_zones
  (name, description, is_active, pricing_mode, priority, sort_order, area, min_lat, max_lat, min_lng, max_lng,
   fee_usd_cents, fee_ves_cents, base_usd_cents, per_km_usd_cents, min_fee_usd_cents, max_fee_usd_cents, max_distance_km)
  values ('Prueba distancia', '', true, 'distance', 0, 0, $1::jsonb, 10.485, 10.5, -66.86, -66.843, null, null, 150, 40, 200, 800, 7.5)
  returning id`, [AREA]);
const ZD = rows(r)[0]?.id;
check("admin crea una zona por distancia con polígono", !!ZD, r.error?.message);
r = await as("authenticated", U.admin, `insert into public.delivery_zones (name, pricing_mode, area, min_lat, max_lat, min_lng, max_lng, fee_usd_cents, fee_ves_cents, priority)
  values ('Prueba gratis', 'free', $1::jsonb, 10.485, 10.5, -66.86, -66.843, 0, 0, 10) returning id`, [AREA]);
const ZF = rows(r)[0]?.id;
check("admin crea una zona gratuita (USD 0 también para el checkout actual)", !!ZF, r.error?.message);
r = await as("authenticated", U.admin, "insert into public.delivery_zones (name, pricing_mode, fee_usd_cents, fee_ves_cents) values ('Prueba fija', 'fixed', 300, 15050) returning id");
const ZX = rows(r)[0]?.id;
check("admin crea una zona fija sin polígono (compatibilidad)", !!ZX, r.error?.message);
check("cada alta sube la versión de tarifas", (await version()) === v0 + 3);

r = await as("authenticated", U.admin, "update public.delivery_zones set base_usd_cents = 100 where id = $1", [ZF]);
check("la base rechaza tarifas en una zona gratuita", !!r.error);
r = await as("authenticated", U.admin, "update public.delivery_zones set pricing_mode = 'distance', base_usd_cents = null where id = $1", [ZD]);
check("la base rechaza una zona por distancia sin tarifa base", !!r.error);

r = await as("authenticated", U.admin, "update public.delivery_zones set priority = 5, per_km_usd_cents = 50 where id = $1 returning priority", [ZD]);
check("admin edita prioridad y tarifa", rows(r)[0]?.priority === 5, r.error?.message);
r = await db.query(`select actor_id, action, old_data->>'priority' op, new_data->>'priority' np, old_data->>'per_km_usd_cents' ok, new_data->>'per_km_usd_cents' nk
  from public.audit_log where table_name = 'delivery_zones' and record_id = $1 order by id desc limit 1`, [ZD]);
const a = r.rows[0];
check("auditoría: quién, acción, valores anteriores y nuevos", a?.actor_id === U.admin && a.action === "UPDATE" && a.op === "0" && a.np === "5" && a.ok === "40" && a.nk === "50", JSON.stringify(a));

console.log("— Roles sin permiso");
for (const [name, uid, role] of [["caja", U.cashier, "authenticated"], ["cocina", U.kitchen, "authenticated"], ["repartidor", U.driver, "authenticated"], ["cliente", U.customer, "authenticated"], ["público", null, "anon"]]) {
  const zone = await as(role, uid, "update public.delivery_zones set per_km_usd_cents = 1 where id = $1", [ZD]);
  const ins = await as(role, uid, "insert into public.delivery_zones (name) values ('intrusa')");
  const cfg = await as(role, uid, "update public.delivery_config set rounding_step_usd_cents = 99, origin_lat = 0");
  const sur = await as(role, uid, "insert into public.delivery_surcharges (name, amount_usd_cents) values ('x', 1)");
  const del = await as(role, uid, "delete from public.delivery_zones where id = $1", [ZX]);
  check(`${name} no cambia zonas, tarifas, origen ni recargos`, blocked(zone) && !!ins.error && blocked(cfg) && !!sur.error && blocked(del),
    JSON.stringify([zone, ins, cfg, sur, del].map((x) => x.error?.message ?? x.result?.affectedRows)));
}
r = await db.query("select per_km_usd_cents k from public.delivery_zones where id = $1", [ZD]);
check("las tarifas siguen intactas", r.rows[0].k === 50);
r = await db.query("select rounding_step_usd_cents s, origin_lat::text lat from public.delivery_config");
check("la configuración sigue intacta", r.rows[0].s === 1 && r.rows[0].lat === "10.492200", JSON.stringify(r.rows[0]));

console.log("— Recargos");
r = await as("authenticated", U.admin, "insert into public.delivery_surcharges (name, amount_usd_cents, days, starts_at, ends_at, zone_id) values ('Nocturno', 75, '{5,6}', '22:00', '02:00', $1) returning id", [ZD]);
const S = rows(r)[0]?.id;
check("admin crea un recargo con franja que cruza la medianoche", !!S, r.error?.message);
r = await as("authenticated", U.admin, "update public.delivery_surcharges set is_active = false where id = $1 returning is_active", [S]);
check("admin desactiva el recargo", rows(r)[0]?.is_active === false);
r = await db.query("select actor_id from public.audit_log where table_name = 'delivery_surcharges' and record_id = $1 and action = 'UPDATE'", [S]);
check("el cambio del recargo queda auditado con el administrador", r.rows[0]?.actor_id === U.admin);
r = await as("authenticated", U.admin, "insert into public.delivery_surcharges (name, amount_usd_cents, starts_at) values ('Mal', 10, '10:00')");
check("la base rechaza un horario con solo inicio", !!r.error);

console.log("— Punto de despacho y configuración");
const vBefore = await version();
r = await as("authenticated", U.admin, "update public.delivery_config set origin_name = 'Samurai Rolls', origin_address = '', origin_lat = 10.4923, origin_lng = -66.8521 where id = 1 returning engine_enabled, tariff_version");
check("admin cambia el origen; el motor sigue apagado", rows(r)[0]?.engine_enabled === false, r.error?.message);
check("cambiar el origen sube la versión de tarifas", rows(r)[0]?.tariff_version === vBefore + 1);
r = await db.query("select count(*)::int n from public.delivery_config");
check("sigue habiendo un solo punto de despacho", r.rows[0].n === 1);
r = await as("authenticated", U.admin, "insert into public.delivery_config (id, origin_name, origin_lat, origin_lng) values (2, 'Otro', 10, -66)");
check("no se puede crear un segundo origen", !!r.error);
r = await as("authenticated", U.admin, "update public.delivery_config set origin_lat = 95 where id = 1");
check("la base rechaza coordenadas fuera de rango", !!r.error);
r = await as("authenticated", U.admin, "update public.delivery_config set provider = 'google', quote_ttl_minutes = 20, fallback_policy = 'manual', daily_route_cap = 300 where id = 1 returning daily_route_cap");
check("admin guarda la configuración del proveedor", rows(r)[0]?.daily_route_cap === 300);
r = await db.query("select actor_id, old_data->>'origin_lat' o, new_data->>'origin_lat' n from public.audit_log where table_name = 'delivery_config' and new_data->>'origin_lat' = '10.492300' order by id limit 1");
check("el cambio de origen queda auditado (antes y después)", r.rows[0]?.actor_id === U.admin && r.rows[0].o === "10.492200", JSON.stringify(r.rows[0]));
r = await db.query("select count(*)::int n from public.audit_log where new_data::text ilike '%MAPS_SERVER_KEY%' or new_data::text ilike '%api_key%'");
check("la auditoría no contiene claves", r.rows[0].n === 0);
r = await db.query("select engine_enabled from public.delivery_config");
check("engine_enabled sigue en false", r.rows[0].engine_enabled === false);

console.log("— Borrado seguro de zonas");
r = await as("authenticated", U.admin, "insert into public.customers (full_name, phone) values ('Cliente', '04141234567') returning id");
const C = rows(r)[0]?.id;
await as("authenticated", U.admin, "insert into public.customer_addresses (customer_id, address_line, zone_id) values ($1, 'Calle 1', $2)", [C, ZX]);
const counts = async (zone) => {
  const q = async (sql) => rows(await as("authenticated", U.admin, sql, [zone]))[0]?.n;
  return {
    addresses: await q("select count(*)::int n from public.customer_addresses where zone_id = $1"),
    orders: await q("select count(*)::int n from public.orders where delivery_zone_id = $1"),
    deliveries: await q("select count(*)::int n from public.deliveries where zone_id = $1"),
    quotes: await q("select count(*)::int n from public.delivery_quotes where zone_id = $1"),
    surcharges: await q("select count(*)::int n from public.delivery_surcharges where zone_id = $1"),
  };
};
let c = await counts(ZX);
check("admin puede contar las referencias de una zona (las 5 tablas)", Object.values(c).every((n) => typeof n === "number") && c.addresses === 1, JSON.stringify(c));
c = await counts(ZD);
check("una zona con recargos propios figura como en uso", c.surcharges === 1);
c = await counts(ZF);
check("una zona sin referencias se puede borrar", Object.values(c).every((n) => n === 0));
r = await as("authenticated", U.admin, "delete from public.delivery_zones where id = $1 returning id", [ZF]);
check("admin borra la zona sin referencias", rows(r).length === 1);
r = await db.query("select action, actor_id from public.audit_log where table_name = 'delivery_zones' and record_id = $1 and action = 'DELETE'", [ZF]);
check("el borrado queda auditado", r.rows[0]?.actor_id === U.admin);

console.log(`\n${passed} correctas, ${failed} fallidas`);
process.exit(failed ? 1 : 0);
