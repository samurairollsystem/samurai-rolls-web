import { validateZoneArea, type LatLng, type ZoneArea } from "@/lib/geo";
import { cn } from "@/lib/cn";
import type { PricingMode } from "@/services/delivery/types";

/**
 * Esquema de cobertura en SVG: dibuja los polígonos GeoJSON guardados y el
 * punto de despacho, a escala, SIN mapa de fondo (no hay proveedor de mapas
 * visual en el proyecto; ver docs/DATABASE.md §8.2). Proyección
 * equirectangular local con corrección por coseno de la latitud: a escala de
 * ciudad la deformación es despreciable.
 */
export type MapZone = { id: string; name: string; mode: PricingMode; area: unknown; active: boolean; emphasis?: "draft" | "selected" | "overlap" };

const W = 1000;
const PAD = 40;
const MAX_H = 640;

const FILL: Record<PricingMode, string> = { free: "text-success", distance: "text-gold", fixed: "text-fg-muted" };

export function ZoneMap({ zones, origin, className, label = "Esquema de cobertura" }: { zones: MapZone[]; origin: LatLng | null; className?: string; label?: string }) {
  const drawable = zones.flatMap((z) => {
    const v = validateZoneArea(z.area);
    return v.ok ? [{ ...z, geo: v.value }] : [];
  });
  const points: [number, number][] = drawable.flatMap((z) => polygons(z.geo).flat(2));
  if (origin) points.push([origin.lng, origin.lat]);
  if (points.length === 0)
    return (
      <div className={cn("flex aspect-[16/9] items-center justify-center rounded-card bg-bg p-6 text-center text-sm text-fg-subtle ring-1 ring-line", className)}>
        Sin polígonos que dibujar todavía.
      </div>
    );

  const lngs = points.map((p) => p[0]);
  const lats = points.map((p) => p[1]);
  let [minLng, maxLng, minLat, maxLat] = [Math.min(...lngs), Math.max(...lngs), Math.min(...lats), Math.max(...lats)];
  // Un solo punto: ventana mínima de ~1 km
  if (maxLng - minLng < 0.01) [minLng, maxLng] = [minLng - 0.005, maxLng + 0.005];
  if (maxLat - minLat < 0.01) [minLat, maxLat] = [minLat - 0.005, maxLat + 0.005];
  const k = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
  const spanX = (maxLng - minLng) * k;
  const spanY = maxLat - minLat;
  const scale = Math.min((W - PAD * 2) / spanX, (MAX_H - PAD * 2) / spanY);
  const H = Math.max(260, Math.round(spanY * scale + PAD * 2));
  const offX = (W - PAD * 2 - spanX * scale) / 2;
  const offY = (H - PAD * 2 - spanY * scale) / 2;
  const x = (lng: number) => PAD + offX + (lng - minLng) * k * scale;
  const y = (lat: number) => H - PAD - offY - (lat - minLat) * scale;
  const path = (area: ZoneArea) =>
    polygons(area)
      .flat()
      .map((ring) => ring.map(([lng, lat], i) => `${i ? "L" : "M"}${x(lng).toFixed(1)},${y(lat).toFixed(1)}`).join("") + "Z")
      .join("");

  // Barra de escala: 1 grado de latitud ≈ 111,2 km
  const kmPerPx = 111.195 / scale;
  const barKm = [0.5, 1, 2, 5, 10, 20, 50].find((v) => v / kmPerPx >= 80) ?? 50;
  const barPx = barKm / kmPerPx;

  // Etiquetas sin encimarse: primero las zonas pequeñas; se omite la que no
  // cabe en su polígono o choca con otra (el nombre sigue en el título al pasar el ratón)
  type Box = { x0: number; x1: number; y0: number; y1: number };
  const taken: Box[] = origin ? [{ x0: x(origin.lng) - 14, x1: x(origin.lng) + 130, y0: y(origin.lat) - 32, y1: y(origin.lat) + 14 }] : [];
  const hit = (a: Box) => taken.some((t) => a.x0 < t.x1 && t.x0 < a.x1 && a.y0 < t.y1 && t.y0 < a.y1);
  const pxBox = (area: ZoneArea): Box => {
    const pts = polygons(area).flat(2);
    const xs = pts.map((p) => x(p[0]));
    const ys = pts.map((p) => y(p[1]));
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  };
  const labels: { id: string; name: string; x: number; y: number }[] = [];
  for (const z of [...drawable].sort((a, b) => area(pxBox(a.geo)) - area(pxBox(b.geo)))) {
    const [lng, lat] = centroid(z.geo);
    const box = pxBox(z.geo);
    const half = (z.name.length * 12) / 2;
    const cx = Math.min(Math.max(x(lng), box.x0 + half), box.x1 - half);
    const candidates = [y(lat), box.y0 + 22, box.y1 - 22];
    if (box.x1 - box.x0 < half * 2 + 8 || box.y1 - box.y0 < 30) continue;
    for (const cy of candidates) {
      const b: Box = { x0: cx - half, x1: cx + half, y0: cy - 14, y1: cy + 14 };
      if (!hit(b)) {
        taken.push(b);
        labels.push({ id: z.id, name: z.name, x: cx, y: cy });
        break;
      }
    }
  }

  // Dibujo: inactivas abajo, borrador/seleccionada encima
  const order = (z: MapZone) => (z.emphasis === "draft" || z.emphasis === "selected" ? 2 : z.active ? 1 : 0);
  return (
    <figure className={cn("flex flex-col gap-2", className)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="w-full rounded-card bg-bg ring-1 ring-line">
        <defs>
          <pattern id="sr-grid" width="50" height="50" patternUnits="userSpaceOnUse">
            <path d="M50 0H0V50" fill="none" className="stroke-line" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width={W} height={H} fill="url(#sr-grid)" />
        {[...drawable].sort((a, b) => order(a) - order(b)).map((z) => (
          <g key={z.id} className={FILL[z.mode]}>
            <path
              d={path(z.geo)}
              fillRule="evenodd"
              fill="currentColor"
              fillOpacity={z.emphasis === "draft" ? 0.22 : z.active ? 0.16 : 0.05}
              stroke="currentColor"
              strokeOpacity={z.active || z.emphasis ? 0.95 : 0.35}
              strokeWidth={z.emphasis ? 4 : 2}
              strokeDasharray={!z.active && !z.emphasis ? "8 6" : z.emphasis === "draft" ? "12 6" : undefined}
              className={cn(z.emphasis === "overlap" && "text-danger")}
            >
              <title>{`${z.name}${z.active ? "" : " (inactiva)"}`}</title>
            </path>
          </g>
        ))}
        {labels.map((l) => (
          <text key={`t-${l.id}`} x={l.x} y={l.y} textAnchor="middle" dominantBaseline="middle" className="fill-fg text-[22px] font-bold" style={{ paintOrder: "stroke" }} stroke="#080808" strokeWidth={5}>
            {l.name}
          </text>
        ))}
        {origin && (
          <g>
            <circle cx={x(origin.lng)} cy={y(origin.lat)} r={11} className="fill-primary stroke-cream" strokeWidth={3} />
            <text x={x(origin.lng) + 16} y={y(origin.lat) - 14} className="fill-cream text-[20px] font-bold" style={{ paintOrder: "stroke" }} stroke="#080808" strokeWidth={5}>
              Despacho
            </text>
          </g>
        )}
        <g transform={`translate(${PAD},${H - 16})`}>
          <line x1={0} x2={barPx} y1={0} y2={0} className="stroke-fg-muted" strokeWidth={3} />
          <text x={barPx + 8} y={5} className="fill-fg-muted text-[18px]">
            {barKm} km
          </text>
        </g>
        <text x={W - 12} y={24} textAnchor="end" className="fill-fg-subtle text-[16px]">
          N ↑ · esquema sin mapa de fondo
        </text>
      </svg>
      <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-subtle">
        <Legend className="bg-success" label="Gratuita" />
        <Legend className="bg-gold" label="Por distancia" />
        <Legend className="bg-fg-muted" label="Fija" />
        <span>Trazo discontinuo: inactiva{zones.some((z) => z.emphasis === "draft") ? " o borrador" : ""}</span>
        {zones.some((z) => z.emphasis === "overlap") && <Legend className="bg-danger" label="Superpuesta con igual prioridad" />}
      </figcaption>
    </figure>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden className={cn("size-2.5 rounded-sm", className)} />
      {label}
    </span>
  );
}

const area = (b: { x0: number; x1: number; y0: number; y1: number }) => (b.x1 - b.x0) * (b.y1 - b.y0);

function polygons(area: ZoneArea): [number, number][][][] {
  return area.type === "Polygon" ? [area.coordinates] : area.coordinates;
}

/** Centro aproximado (media de vértices del anillo exterior más grande): solo para la etiqueta. */
function centroid(area: ZoneArea): [number, number] {
  const outer = polygons(area)
    .map((p) => p[0]!)
    .sort((a, b) => b.length - a.length)[0]!;
  const pts = outer.slice(0, -1);
  return [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
}
