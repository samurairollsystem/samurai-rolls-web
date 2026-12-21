// Editor gráfico (Google Maps + Terra Draw): conversión GeoJSON, clave del
// navegador y barreras de seguridad. Sin navegador, sin red y sin claves reales.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { areaToPolygons, polygonsToArea } from "@/services/delivery/area-features";
import { parseAreaText, parseZoneForm } from "@/services/delivery/admin-rules";

const ROOT = new URL("..", import.meta.url).pathname;
const src = (p) => readFileSync(join(ROOT, p), "utf8");
/** Código sin comentarios (los comentarios pueden nombrar lo que el código evita). */
const code = (p) => src(p).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const ring = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d], [a, b]];
let n = 0;
const ids = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;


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
// Barreras en el código
// ---------------------------------------------------------------------------

test("editor: software libre sin costo (MapLibre + OpenFreeMap + Terra Draw), sin Google Maps", () => {
  const editor = code("src/components/admin/delivery/zone-map-editor.tsx");
  assert.match(editor, /from "maplibre-gl"/);
  assert.match(editor, /from "terra-draw"/);
  assert.match(editor, /from "terra-draw-maplibre-gl-adapter"/);
  assert.match(editor, /https:\/\/tiles\.openfreemap\.org\/styles\//, "mapas de OpenFreeMap: sin clave ni costo");
  assert.match(editor, /TerraDrawPolygonMode/);
  assert.match(editor, /TerraDrawSelectMode/);
  assert.match(editor, /midpoints: true, draggable: true, deletable: true/);
  assert.match(editor, /ValidateNotSelfIntersecting/);
  assert.ok(!/attributionControl:\s*false/.test(editor), "el crédito de OpenStreetMap es obligatorio");
  // No guarda nada por su cuenta: solo entrega GeoJSON al formulario
  assert.ok(!/app\/admin\/entregas\/actions|createSupabase|fetch\(/.test(editor));
  // Borrar la geometría pide confirmación
  assert.match(editor, /<ConfirmDialog[\s\S]*Eliminar geometría/);
});

test("ninguna dependencia ni clave de Google Maps en el panel", () => {
  const pkg = JSON.parse(src("package.json"));
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  for (const d of ["@googlemaps/js-api-loader", "terra-draw-google-maps-adapter", "@types/google.maps"]) assert.ok(!(d in deps), d);
  assert.ok("maplibre-gl" in deps && "terra-draw-maplibre-gl-adapter" in deps);
  for (const f of ["src/components/admin/delivery/zone-map-editor.tsx", "src/components/admin/delivery/maps-panel.tsx", "src/components/admin/delivery/zone-editor.tsx", "src/app/admin/entregas/cobertura/page.tsx"]) {
    const s = code(f);
    assert.ok(!/google\.maps|@googlemaps|MAPS_BROWSER_KEY|MAPS_SERVER_KEY|apiKey/.test(s), f);
  }
  assert.match(src("src/components/admin/delivery/maps-panel.tsx"), /ssr: false/, "el mapa solo se carga en el navegador");
});

test("sin Google Maps en todo el proyecto: ni adaptadores, ni claves, ni enlaces", async () => {
  const { readdirSync, readFileSync, statSync } = await import("node:fs");
  const { join } = await import("node:path");
  const walk = (dir) => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)]));
  for (const f of walk("src").filter((x) => /\.(ts|tsx)$/.test(x))) {
    const s = readFileSync(f, "utf8");
    assert.ok(!/googleapis\.com|maps\.google\.|google\.com\/maps|MAPS_SERVER_KEY|MAPS_BROWSER_KEY|@googlemaps/.test(s), `${f} depende de Google Maps`);
  }
  const pkg = JSON.parse(readFileSync("package.json", "utf8"));
  const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
  assert.deepEqual(deps.filter((d) => /google/i.test(d)), []);
});

