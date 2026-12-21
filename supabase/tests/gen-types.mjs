/**
 * Genera src/types/database.ts a partir de las migraciones, sin conectarse
 * a Supabase: aplica las migraciones en PGlite y lee el catálogo de Postgres.
 * Produce el mismo formato `Database` que `supabase gen types typescript`.
 *
 * Uso: npm run gen:types
 * Cuando el proyecto remoto esté enlazado, también se puede usar la CLI
 * oficial: npx supabase gen types typescript --linked > src/types/database.ts
 */
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const out = join(here, "..", "..", "src", "types", "database.ts");
const db = new PGlite();

await db.exec(`
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
create function storage.foldername(name text) returns text[] language sql immutable as $$ select '{}'::text[] $$;
`);
for (const f of readdirSync(join(root, "migrations")).filter((x) => x.endsWith(".sql")).sort()) {
  await db.exec(readFileSync(join(root, "migrations", f), "utf8"));
}

const q = async (sql) => (await db.query(sql)).rows;

const enums = await q(`
  select t.typname as name, array_agg(e.enumlabel order by e.enumsortorder) as labels
  from pg_type t join pg_enum e on e.enumtypid = t.oid join pg_namespace n on n.oid = t.typnamespace
  where n.nspname = 'public' group by t.typname order by t.typname`);
const enumNames = new Set(enums.map((e) => e.name));

const SCALAR = {
  uuid: "string", text: "string", varchar: "string", date: "string", timestamptz: "string", timestamp: "string",
  time: "string", timetz: "string", interval: "string",
  int2: "number", int4: "number", int8: "number", numeric: "number", float4: "number", float8: "number",
  bool: "boolean", jsonb: "Json", json: "Json", void: "undefined",
};
function tsType(udt) {
  if (udt.startsWith("_")) return `${tsType(udt.slice(1))}[]`;
  if (enumNames.has(udt)) return `Database["public"]["Enums"]["${udt}"]`;
  return SCALAR[udt] ?? "unknown";
}

const relations = await q(`
  select c.relname as name, c.relkind as kind
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'v') and c.relname not like '%_legacy'
  order by c.relname`);

const columns = await q(`
  select c.relname as rel, a.attname as col, t.typname as udt, not a.attnotnull as nullable,
         (a.atthasdef or a.attidentity <> '') as has_default, a.attidentity as identity, a.attgenerated as generated
  from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
  join pg_type t on t.oid = a.atttypid
  where n.nspname = 'public' and a.attnum > 0 and not a.attisdropped and c.relkind in ('r', 'v')
  order by c.relname, a.attnum`);

const fks = await q(`
  select con.conname as name, c.relname as rel, rc.relname as ref,
         array(select a.attname from unnest(con.conkey) with ordinality k(num, ord) join pg_attribute a on a.attrelid = con.conrelid and a.attnum = k.num order by k.ord) as cols,
         array(select a.attname from unnest(con.confkey) with ordinality k(num, ord) join pg_attribute a on a.attrelid = con.confrelid and a.attnum = k.num order by k.ord) as refcols,
         exists (select 1 from pg_constraint u where u.conrelid = con.conrelid and u.contype in ('p', 'u') and u.conkey @> con.conkey and con.conkey @> u.conkey) as one_to_one
  from pg_constraint con join pg_class c on c.oid = con.conrelid join pg_class rc on rc.oid = con.confrelid
  join pg_namespace n on n.oid = c.relnamespace join pg_namespace rn on rn.oid = rc.relnamespace
  where con.contype = 'f' and n.nspname = 'public' and rn.nspname = 'public'
  order by con.conname`);

const functions = await q(`
  select p.proname as name, p.proretset as setof, rt.typname as ret,
         coalesce(p.proargnames, '{}') as argnames, array(select t.typname from unnest(p.proargtypes::oid[]) with ordinality a(oid, ord) join pg_type t on t.oid = a.oid order by a.ord) as argtypes,
         p.pronargdefaults as ndefaults
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace join pg_type rt on rt.oid = p.prorettype
  where n.nspname = 'public' and rt.typname <> 'trigger'
  order by p.proname`);

const ind = (n) => "  ".repeat(n);
const key = (k) => (/^[a-z_][a-z0-9_]*$/.test(k) ? k : JSON.stringify(k));
let o = "";
o += `/**\n * Tipos de la base de datos de Samurai Rolls.\n * GENERADO por supabase/tests/gen-types.mjs a partir de supabase/migrations.\n * No editar a mano: ejecutar \`npm run gen:types\` tras cambiar una migración.\n */\n\n`;
o += `export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];\n\n`;
o += `export type Database = {\n${ind(1)}__InternalSupabase: { PostgrestVersion: "12" };\n${ind(1)}public: {\n`;

for (const section of ["Tables", "Views"]) {
  o += `${ind(2)}${section}: {\n`;
  for (const rel of relations.filter((r) => (section === "Tables" ? r.kind === "r" : r.kind === "v"))) {
    const cols = columns.filter((c) => c.rel === rel.name);
    o += `${ind(3)}${key(rel.name)}: {\n${ind(4)}Row: {\n`;
    for (const c of cols) o += `${ind(5)}${key(c.col)}: ${tsType(c.udt)}${c.nullable || section === "Views" ? " | null" : ""};\n`;
    o += `${ind(4)}};\n`;
    if (section === "Tables") {
      o += `${ind(4)}Insert: {\n`;
      for (const c of cols) {
        if (c.generated === "s" || c.identity === "a") o += `${ind(5)}${key(c.col)}?: never;\n`;
        else o += `${ind(5)}${key(c.col)}${c.nullable || c.has_default ? "?" : ""}: ${tsType(c.udt)}${c.nullable ? " | null" : ""};\n`;
      }
      o += `${ind(4)}};\n${ind(4)}Update: {\n`;
      for (const c of cols) {
        if (c.generated === "s" || c.identity === "a") o += `${ind(5)}${key(c.col)}?: never;\n`;
        else o += `${ind(5)}${key(c.col)}?: ${tsType(c.udt)}${c.nullable ? " | null" : ""};\n`;
      }
      o += `${ind(4)}};\n`;
    }
    const rels = fks.filter((f) => f.rel === rel.name && relations.some((r) => r.name === f.ref));
    o += `${ind(4)}Relationships: [\n`;
    for (const f of rels) {
      o += `${ind(5)}{\n${ind(6)}foreignKeyName: "${f.name}";\n${ind(6)}columns: [${f.cols.map((c) => `"${c}"`).join(", ")}];\n`;
      o += `${ind(6)}isOneToOne: ${f.one_to_one};\n${ind(6)}referencedRelation: "${f.ref}";\n${ind(6)}referencedColumns: [${f.refcols.map((c) => `"${c}"`).join(", ")}];\n${ind(5)}},\n`;
    }
    o += `${ind(4)}];\n${ind(3)}};\n`;
  }
  o += `${ind(2)}};\n`;
}

o += `${ind(2)}Functions: {\n`;
// Funciones sobrecargadas (mismo nombre, distintos argumentos): una sola
// entrada con la unión de sus Args, como hace `supabase gen types`.
const byName = new Map();
for (const f of functions) {
  const required = f.argtypes.length - f.ndefaults;
  const args = f.argtypes.map((t, i) => `${key(f.argnames[i] ?? `arg${i}`)}${i >= required ? "?" : ""}: ${tsType(t)}`);
  let ret = f.ret === "void" ? "undefined" : tsType(f.ret);
  if (relations.some((r) => r.name === f.ret)) ret = `Database["public"]["Tables"]["${f.ret}"]["Row"]`;
  if (f.setof) ret = `${ret}[]`;
  const entry = byName.get(f.name) ?? { args: [], ret };
  entry.args.push(args.length ? `{ ${args.join("; ")} }` : "never");
  byName.set(f.name, entry);
}
for (const [name, { args, ret }] of byName) {
  o += `${ind(3)}${key(name)}: {\n${ind(4)}Args: ${args.join(" | ")};\n${ind(4)}Returns: ${ret};\n${ind(3)}};\n`;
}
o += `${ind(2)}};\n${ind(2)}Enums: {\n`;
for (const e of enums) o += `${ind(3)}${key(e.name)}: ${e.labels.map((l) => JSON.stringify(l)).join(" | ")};\n`;
o += `${ind(2)}};\n${ind(2)}CompositeTypes: { [_ in never]: never };\n${ind(1)}};\n};\n\n`;
o += `type PublicSchema = Database["public"];\nexport type Tables<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Row"];\n`;
o += `export type TablesInsert<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Insert"];\n`;
o += `export type TablesUpdate<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Update"];\n`;
o += `export type Enums<T extends keyof PublicSchema["Enums"]> = PublicSchema["Enums"][T];\n`;

writeFileSync(out, o);
console.log(`Tipos generados: ${relations.length} tablas/vistas, ${functions.length} funciones, ${enums.length} enums → src/types/database.ts`);
