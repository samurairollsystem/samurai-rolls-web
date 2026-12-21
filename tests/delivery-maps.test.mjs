// Editor gráfico (Google Maps + Terra Draw): conversión GeoJSON, clave del
// navegador y barreras de seguridad. Sin navegador, sin red y sin claves reales.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { areaToPolygons, polygonsToArea } from "@/services/delivery/area-features";
import { browserKeyStatus, readMapsBrowserKey } from "@/integrations/maps/browser-key";
import { parseAreaText, parseZoneForm } from "@/services/delivery/admin-rules";

const ROOT = new URL("..", import.meta.url).pathname;
const src = (p) => readFileSync(join(ROOT, p), "utf8");
/** Código sin comentarios (los comentarios pueden nombrar lo que el código evita). */
const code = (p) => src(p).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const ring = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d], [a, b]];
let n = 0;
const ids = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;

// Texto con la forma de una clave de Google, inventado para la prueba (no es una clave).
const FORMAT_ONLY = "AIza" + "x".repeat(35);

test("área → polígonos de Terra Draw y de vuelta, sin pérdidas", () => {
  const poly = { type: "Polygon", coordinates: [ring(-66.86, 10.485, -66.843, 10.5)] };
  const r = areaToPolygons(poly, ids);
  assert.ok(r.ok);
  assert.equal(r.features.length, 1);
  assert.deepEqual(r.features[0].properties, { mode: "polygon" });
  assert.deepEqual(polygonsToArea(r.features), poly);

  const multi = { type: "MultiPolygon", coordinates: [[ring(-66.86, 10.485, -66.843, 10.5)], [ring(-66.9, 10.45, -66.88, 10.47)]] };
  const m = areaToPolygons(multi, ids);
  assert.equal(m.features.length, 2);
  assert.deepEqual(polygonsToArea(m.features), multi);
  assert.deepEqual(areaToPolygons(null, ids), { ok: true, features: [] });
});

test("polígonos con huecos: no se editan en el mapa para no perderlos", () => {
  const holed = { type: "Polygon", coordinates: [ring(-66.9, 10.45, -66.8, 10.55), ring(-66.86, 10.485, -66.843, 10.5)] };
  assert.deepEqual(areaToPolygons(holed, ids), { ok: false, reason: "holes" });
});

test("lo dibujado se redondea a 6 decimales, se cierra y omite el trazo en curso", () => {
  const drawn = [
    { geometry: { type: "Polygon", coordinates: [[[-66.8600001234, 10.485], [-66.843, 10.4850000009], [-66.843, 10.5], [-66.86, 10.5]]] }, properties: { mode: "polygon" } },
    { geometry: { type: "Polygon", coordinates: [[[-66.9, 10.4], [-66.8, 10.4], [-66.8, 10.5], [-66.9, 10.4]]] }, properties: { mode: "polygon", currentlyDrawing: true } },
    { geometry: { type: "Point", coordinates: [-66.85, 10.49] }, properties: { mode: "select" } },
  ];
  const area = polygonsToArea(drawn);
  assert.deepEqual(area, { type: "Polygon", coordinates: [[[-66.86, 10.485], [-66.843, 10.485], [-66.843, 10.5], [-66.86, 10.5], [-66.86, 10.485]]] });
  assert.ok(parseAreaText(JSON.stringify(area)).ok, "lo que sale del mapa pasa la validación del motor");
  assert.equal(polygonsToArea([]), null);
});

test("el servidor no acepta un polígono inválido aunque venga del mapa", () => {
  const bowtie = polygonsToArea([{ geometry: { type: "Polygon", coordinates: [[[-66.86, 10.48], [-66.84, 10.5], [-66.84, 10.48], [-66.86, 10.5]]] }, properties: {} }]);
  const r = parseZoneForm({ name: "Prueba", pricingMode: "free", priority: "0", sortOrder: "0", area: JSON.stringify(bowtie) });
  assert.equal(r.ok, false);
  assert.match(r.errors.area, /se cruzan/);
});

// ---------------------------------------------------------------------------
// Clave del navegador
// ---------------------------------------------------------------------------

beforeEach(() => {
  delete process.env.NEXT_PUBLIC_MAPS_BROWSER_KEY;
  delete process.env.MAPS_SERVER_KEY;
});

test("clave del navegador: ausente, igual a la del servidor, con formato inválido o utilizable", () => {
  assert.deepEqual(browserKeyStatus(undefined, undefined), { state: "missing" });
  assert.deepEqual(browserKeyStatus(FORMAT_ONLY, FORMAT_ONLY), { state: "same_as_server" });
  assert.deepEqual(browserKeyStatus("mi-clave", undefined), { state: "malformed" });
  assert.deepEqual(browserKeyStatus(FORMAT_ONLY, undefined), { state: "ready" });
  assert.deepEqual(browserKeyStatus(FORMAT_ONLY, "AIza" + "y".repeat(35)), { state: "ready" });
  process.env.NEXT_PUBLIC_MAPS_BROWSER_KEY = `  "${FORMAT_ONLY}" `;
  assert.equal(readMapsBrowserKey(), FORMAT_ONLY);
});

test("la clave del navegador solo se entrega si es utilizable y distinta de la del servidor", () => {
  const s = src("src/services/admin/delivery.admin.ts");
  assert.match(s, /key: status\.state === "ready" \? key! : null/);
});

// ---------------------------------------------------------------------------
// Barreras en el código
// ---------------------------------------------------------------------------

test("editor: Terra Draw sobre Maps JavaScript API, sin la Drawing Library retirada", () => {
  const editor = code("src/components/admin/delivery/google-zone-editor.tsx");
  assert.ok(!/DrawingManager|google\.maps\.drawing|libraries:\s*\[[^\]]*drawing/.test(editor), "no usa DrawingManager");
  assert.match(editor, /from "terra-draw"/);
  assert.match(editor, /from "terra-draw-google-maps-adapter"/);
  assert.match(editor, /TerraDrawPolygonMode/);
  assert.match(editor, /TerraDrawSelectMode/);
  assert.match(editor, /midpoints: true,\s*draggable: true,\s*deletable: true/);
  assert.match(editor, /ValidateNotSelfIntersecting/);
  assert.match(editor, /isolatedData: true/, "las demás zonas van en otra capa, no editable");
  // No guarda nada por su cuenta: solo entrega GeoJSON al formulario
  assert.ok(!/app\/admin\/entregas\/actions|createSupabase|fetch\(/.test(editor));
  // Borrar la geometría pide confirmación
  assert.match(editor, /<ConfirmDialog[\s\S]*Eliminar geometría/);
});

test("claves: el mapa usa solo la del navegador; la del servidor nunca llega al cliente", () => {
  for (const f of ["src/components/admin/delivery/google-zone-editor.tsx", "src/components/admin/delivery/maps-panel.tsx", "src/components/admin/delivery/zone-editor.tsx"]) {
    const s = code(f).replace(/"[^"\n]*"/g, '""');
    assert.ok(!s.includes("MAPS_SERVER_KEY"), `${f} usa la clave del servidor`);
    assert.ok(!s.includes("readMapsServerKey"), f);
  }
  const panel = src("src/components/admin/delivery/maps-panel.tsx");
  assert.match(panel, /ssr: false/, "Google Maps solo se carga en el navegador");
  assert.ok(!src("src/integrations/maps/browser-key.ts").includes("server-only"));
  assert.ok(!/NEXT_PUBLIC_MAPS_SERVER|NEXT_PUBLIC_[A-Z_]*ROUTES/.test(src("src/integrations/routes/call-policy.ts")));
});
