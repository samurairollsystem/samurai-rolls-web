// Mensaje de pedido por WhatsApp construido desde el carrito.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCartMessage } from "@/lib/whatsapp/messages";

test("lista platos, cantidades, notas y subtotal estimado", () => {
  const msg = buildCartMessage(
    "Samurai Rolls",
    [
      { name: "Acevichado roll", quantity: 2, notes: "  sin   cebollín ", lineCents: 2200 },
      { name: "Gyozas", quantity: 1, notes: "", lineCents: 600 },
    ],
    "USD",
  );
  assert.match(msg, /^Hola Samurai Rolls, quisiera hacer este pedido:/);
  assert.match(msg, /• 2 x Acevichado roll\n {3}Nota: sin cebollín/);
  assert.match(msg, /• 1 x Gyozas\n\n/);
  assert.match(msg, /Subtotal estimado: USD\s?28,00 \(sin delivery\)/);
});

test("sin precio en la moneda elegida no inventa un total", () => {
  const msg = buildCartMessage("Samurai Rolls", [{ name: "Combo", quantity: 1, lineCents: null }], "VES");
  assert.doesNotMatch(msg, /Subtotal/);
  assert.match(msg, /confírmenme el total/);
});

test("carrito vacío → saludo simple", () => {
  assert.equal(buildCartMessage("Samurai Rolls", [], "USD"), "Hola Samurai Rolls, quisiera hacer un pedido.");
});

test("no incluye datos personales: solo lo que hay en el carrito", () => {
  const msg = buildCartMessage("Samurai Rolls", [{ name: "Roll", quantity: 1, lineCents: 100 }], "USD");
  assert.doesNotMatch(msg, /@|\+58|dirección|teléfono/i);
});
