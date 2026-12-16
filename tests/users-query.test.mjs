// Búsqueda, filtros y paginación de la lista de usuarios del panel.
import { test } from "node:test";
import assert from "node:assert/strict";
import { filterStaffUsers, parseStaffQuery, STAFF_PAGE_SIZE } from "@/services/admin/users.query";

const user = (i, extra = {}) => ({
  id: `u${i}`,
  email: `persona${i}@samurai.test`,
  fullName: `Persona ${i}`,
  roles: ["cashier"],
  active: true,
  lastSignInAt: null,
  createdAt: "2026-12-01T00:00:00Z",
  ...extra,
});

test("parseStaffQuery sanea valores desconocidos", () => {
  assert.deepEqual(parseStaffQuery({ q: "  ana ", rol: "superadmin", estado: "x", pagina: "-3" }), { q: "ana", rol: "", estado: "", pagina: 1 });
  assert.deepEqual(parseStaffQuery({ rol: "kitchen", estado: "activos", pagina: "2" }), { q: "", rol: "kitchen", estado: "activos", pagina: 2 });
  assert.equal(parseStaffQuery({ rol: "sin-rol" }).rol, "sin-rol");
});

test("busca por nombre y correo, sin importar acentos ni mayúsculas", () => {
  const users = [user(1, { fullName: "José Pérez" }), user(2, { email: "caja@samurai.test", fullName: "" }), user(3)];
  assert.deepEqual(filterStaffUsers(users, parseStaffQuery({ q: "jose" })).items.map((u) => u.id), ["u1"]);
  assert.deepEqual(filterStaffUsers(users, parseStaffQuery({ q: "CAJA" })).items.map((u) => u.id), ["u2"]);
  assert.equal(filterStaffUsers(users, parseStaffQuery({ q: "nadie" })).total, 0);
});

test("filtra por rol (incluido «sin rol») y por estado", () => {
  const users = [user(1, { roles: ["admin"] }), user(2, { roles: [] }), user(3, { active: false, roles: [] }), user(4, { roles: ["kitchen", "cashier"] })];
  assert.deepEqual(filterStaffUsers(users, parseStaffQuery({ rol: "admin" })).items.map((u) => u.id), ["u1"]);
  assert.deepEqual(filterStaffUsers(users, parseStaffQuery({ rol: "kitchen" })).items.map((u) => u.id), ["u4"]);
  assert.deepEqual(filterStaffUsers(users, parseStaffQuery({ rol: "sin-rol" })).items.map((u) => u.id), ["u2", "u3"]);
  assert.deepEqual(filterStaffUsers(users, parseStaffQuery({ estado: "desactivados" })).items.map((u) => u.id), ["u3"]);
  assert.deepEqual(filterStaffUsers(users, parseStaffQuery({ rol: "sin-rol", estado: "activos" })).items.map((u) => u.id), ["u2"]);
});

test("pagina sin perder usuarios (más de 200 también)", () => {
  const users = Array.from({ length: 250 }, (_, i) => user(i));
  const first = filterStaffUsers(users, parseStaffQuery({}));
  assert.equal(first.total, 250);
  assert.equal(first.pages, Math.ceil(250 / STAFF_PAGE_SIZE));
  assert.equal(first.items.length, STAFF_PAGE_SIZE);
  const seen = new Set();
  for (let p = 1; p <= first.pages; p++) for (const u of filterStaffUsers(users, parseStaffQuery({ pagina: String(p) })).items) seen.add(u.id);
  assert.equal(seen.size, 250, "cada usuario aparece en alguna página");
  // Página fuera de rango → la última
  const beyond = filterStaffUsers(users, parseStaffQuery({ pagina: "999" }));
  assert.equal(beyond.page, first.pages);
});
