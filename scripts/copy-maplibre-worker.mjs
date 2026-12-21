// Copia el «worker» de MapLibre a public/ para que el navegador lo cargue.
// MapLibre lo busca junto a su propio archivo, y al empaquetarlo Next.js no
// lo incluye: el mapa del panel llama a setWorkerUrl("/vendor/maplibre-gl-worker.mjs").
// Se ejecuta solo al instalar dependencias (npm install / npm ci).
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const from = join(root, "node_modules", "maplibre-gl", "dist", "maplibre-gl-worker.mjs");
const to = join(root, "public", "vendor", "maplibre-gl-worker.mjs");

if (!existsSync(from)) {
  console.warn("[maplibre] no se encontró el worker; el mapa del panel no cargará hasta reinstalar dependencias.");
} else {
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(from, to);
  console.log("[maplibre] worker copiado a public/vendor/");
}
