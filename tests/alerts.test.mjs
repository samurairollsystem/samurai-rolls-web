// Título de la pestaña con el número de pedidos nuevos sin abrir.
import { test } from "node:test";
import assert from "node:assert/strict";
import { baseTitle, titleWithCount } from "@/lib/alerts/state";

test("agrega el contador al título y no lo duplica", () => {
  const t1 = titleWithCount("Pedidos | Samurai Rolls", 1);
  assert.equal(t1, "(1) Nuevo pedido · Pedidos | Samurai Rolls");
  assert.equal(titleWithCount(t1, 3), "(3) Nuevo pedido · Pedidos | Samurai Rolls");
});

test("sin pedidos nuevos, el título vuelve a ser el original", () => {
  assert.equal(titleWithCount("(2) Nuevo pedido · Panel", 0), "Panel");
  assert.equal(baseTitle("Panel"), "Panel");
});
