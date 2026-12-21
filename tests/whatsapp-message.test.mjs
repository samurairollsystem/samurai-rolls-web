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
  assert.match(msg, /Subtotal estimado: 28,00\s?USD \(sin delivery\)/);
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

test("formato de moneda: cifra primero y la moneda al final", async () => {
  const { formatCents, parseMoneyInput } = await import("@/lib/money");
  assert.equal(formatCents(1250, "USD"), "12,50\u00a0USD");
  assert.equal(formatCents(115000, "VES"), "1.150,00\u00a0Bs");
  assert.equal(formatCents(0, "USD"), "0,00\u00a0USD");
  // Lo que se muestra también se puede volver a escribir en un campo
  assert.equal(parseMoneyInput("1.150,00 Bs"), 115000);
  assert.equal(parseMoneyInput("12,50 USD"), 1250);
  assert.equal(parseMoneyInput("Bs.S 10"), 1000);
});
