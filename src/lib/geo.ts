/**
 * Geometría del motor de delivery. Funciones PURAS: no leen la red, la
 * base ni el reloj, y nunca modifican sus argumentos.
 *
 * Convenciones (RFC 7946, GeoJSON):
 * - Las posiciones van como [longitud, latitud], en grados WGS 84.
 * - Las aristas de un polígono son segmentos rectos en ese plano lon/lat,
 *   así que la prueba de "punto en polígono" se hace en ese mismo plano.
 *   Es exacta para lo que GeoJSON define, a cualquier escala.
 * - Un punto sobre el borde cuenta como DENTRO (regla inclusiva). El borde
 *   de un hueco también es borde del polígono: cuenta como dentro.
 * - La distancia en línea recta (haversine) existe solo como control de
 *   cordura de la ruta. NUNCA sustituye la distancia por carretera.
 */

export type LatLng = { lat: number; lng: number };
/** [longitud, latitud] */
export type Position = [number, number];
export type Ring = Position[];
export type GeoPolygon = { type: "Polygon"; coordinates: Ring[] };
export type GeoMultiPolygon = { type: "MultiPolygon"; coordinates: Ring[][] };
export type ZoneArea = GeoPolygon | GeoMultiPolygon;
export type BBox = { minLat: number; maxLat: number; minLng: number; maxLng: number };

export type GeoIssue =
  | "not_object"
  | "unsupported_type"
  | "bad_coordinates"
  | "empty"
  | "bad_position"
  | "ring_too_short"
  | "ring_not_closed"
  | "too_many_vertices"
  | "zero_area"
  | "self_intersection"
  | "crosses_antimeridian";
export type GeoValidation<T> = { ok: true; value: T } | { ok: false; issue: GeoIssue; detail?: string };

/** Máximo de vértices por zona (el mismo tope que usará el editor del panel). */
export const MAX_ZONE_VERTICES = 500;
/** Tolerancia para decidir que un punto está sobre una arista (grados ≈ 1 mm). */
const EDGE_EPSILON = 1e-8;
const EARTH_RADIUS_M = 6_371_008.8;

// ---------------------------------------------------------------------------
// Coordenadas
// ---------------------------------------------------------------------------

export function isValidLatLng(value: unknown): value is LatLng {
  if (!value || typeof value !== "object") return false;
  const { lat, lng } = value as Record<string, unknown>;
  return (
    typeof lat === "number" && typeof lng === "number" &&
    Number.isFinite(lat) && Number.isFinite(lng) &&
    lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180
  );
}

/** Redondea a 6 decimales (≈ 11 cm), la precisión con que se guardan en la base (numeric(9,6)). */
export function roundCoordinate(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

function isPosition(value: unknown): value is Position {
  return (
    Array.isArray(value) && value.length >= 2 &&
    typeof value[0] === "number" && typeof value[1] === "number" &&
    Number.isFinite(value[0]) && Number.isFinite(value[1]) &&
    value[0] >= -180 && value[0] <= 180 && value[1] >= -90 && value[1] <= 90
  );
}

// ---------------------------------------------------------------------------
// Validación de polígonos GeoJSON
// ---------------------------------------------------------------------------

/** Área con signo (fórmula del cordón) en grados²; solo importa si es cero. */
function ringArea(ring: Ring): number {
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x1, y1] = ring[i]!;
    const [x2, y2] = ring[i + 1]!;
    sum += x1 * y2 - x2 * y1;
  }
  return sum / 2;
}

function orientation(a: Position, b: Position, c: Position): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function onSegment(p: Position, a: Position, b: Position): boolean {
  return (
    Math.min(a[0], b[0]) - EDGE_EPSILON <= p[0] && p[0] <= Math.max(a[0], b[0]) + EDGE_EPSILON &&
    Math.min(a[1], b[1]) - EDGE_EPSILON <= p[1] && p[1] <= Math.max(a[1], b[1]) + EDGE_EPSILON
  );
}

function segmentsIntersect(a: Position, b: Position, c: Position, d: Position): boolean {
  const o1 = orientation(a, b, c);
  const o2 = orientation(a, b, d);
  const o3 = orientation(c, d, a);
  const o4 = orientation(c, d, b);
  if (((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) && ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0))) return true;
  if (o1 === 0 && onSegment(c, a, b)) return true;
  if (o2 === 0 && onSegment(d, a, b)) return true;
  if (o3 === 0 && onSegment(a, c, d)) return true;
  if (o4 === 0 && onSegment(b, c, d)) return true;
  return false;
}

/** Un anillo no puede cortarse a sí mismo (aristas no contiguas que se tocan). */
function ringSelfIntersects(ring: Ring): boolean {
  const n = ring.length - 1; // aristas (el último punto repite el primero)
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const adjacent = j === i + 1 || (i === 0 && j === n - 1);
      if (adjacent) continue;
      if (segmentsIntersect(ring[i]!, ring[i + 1]!, ring[j]!, ring[j + 1]!)) return true;
    }
  }
  return false;
}

function validateRing(ring: unknown): GeoValidation<Ring> {
  if (!Array.isArray(ring)) return { ok: false, issue: "bad_coordinates" };
  if (!ring.every(isPosition)) return { ok: false, issue: "bad_position" };
  const positions = ring.map((p) => [p[0], p[1]] as Position);
  if (positions.length < 4) return { ok: false, issue: "ring_too_short", detail: "Un anillo necesita al menos 4 posiciones (3 vértices y el cierre)." };
  const first = positions[0]!;
  const last = positions[positions.length - 1]!;
  if (first[0] !== last[0] || first[1] !== last[1]) return { ok: false, issue: "ring_not_closed" };
  for (let i = 0; i < positions.length - 1; i++) {
    if (Math.abs(positions[i + 1]![0] - positions[i]![0]) > 180) return { ok: false, issue: "crosses_antimeridian" };
  }
  if (ringSelfIntersects(positions)) return { ok: false, issue: "self_intersection" };
  if (Math.abs(ringArea(positions)) < 1e-14) return { ok: false, issue: "zero_area" };
  return { ok: true, value: positions };
}

function validatePolygonRings(rings: unknown): GeoValidation<Ring[]> {
  if (!Array.isArray(rings)) return { ok: false, issue: "bad_coordinates" };
  if (rings.length === 0) return { ok: false, issue: "empty" };
  const out: Ring[] = [];
  for (const ring of rings) {
    const r = validateRing(ring);
    if (!r.ok) return r;
    out.push(r.value);
  }
  return { ok: true, value: out };
}

/**
 * Valida un área GeoJSON (Polygon o MultiPolygon) y devuelve una COPIA
 * normalizada. Rechaza anillos abiertos, cortos, degenerados o que se
 * cortan a sí mismos, posiciones fuera de rango y más de 500 vértices.
 */
export function validateZoneArea(value: unknown): GeoValidation<ZoneArea> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return { ok: false, issue: "not_object" };
  const { type, coordinates } = value as Record<string, unknown>;
  let area: ZoneArea;
  if (type === "Polygon") {
    const rings = validatePolygonRings(coordinates);
    if (!rings.ok) return rings;
    area = { type: "Polygon", coordinates: rings.value };
  } else if (type === "MultiPolygon") {
    if (!Array.isArray(coordinates)) return { ok: false, issue: "bad_coordinates" };
    if (coordinates.length === 0) return { ok: false, issue: "empty" };
    const polygons: Ring[][] = [];
    for (const polygon of coordinates) {
      const rings = validatePolygonRings(polygon);
      if (!rings.ok) return rings;
      polygons.push(rings.value);
    }
    area = { type: "MultiPolygon", coordinates: polygons };
  } else {
    return { ok: false, issue: "unsupported_type", detail: `Tipo ${String(type)}: solo se admiten Polygon y MultiPolygon.` };
  }
  const vertices = polygonsOf(area).reduce((n, rings) => n + rings.reduce((m, r) => m + r.length - 1, 0), 0);
  if (vertices > MAX_ZONE_VERTICES) return { ok: false, issue: "too_many_vertices", detail: `${vertices} vértices; máximo ${MAX_ZONE_VERTICES}.` };
  return { ok: true, value: area };
}

function polygonsOf(area: ZoneArea): Ring[][] {
  return area.type === "Polygon" ? [area.coordinates] : area.coordinates;
}

/** Rectángulo que contiene el área (para el filtro rápido y las columnas min/max de la zona). */
export function bboxOf(area: ZoneArea): BBox {
  let minLat = 90, maxLat = -90, minLng = 180, maxLng = -180;
  for (const rings of polygonsOf(area)) {
    for (const [lng, lat] of rings[0] ?? []) {
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
    }
  }
  return { minLat, maxLat, minLng, maxLng };
}

export function bboxContains(box: BBox, p: LatLng): boolean {
  return p.lat >= box.minLat - EDGE_EPSILON && p.lat <= box.maxLat + EDGE_EPSILON &&
    p.lng >= box.minLng - EDGE_EPSILON && p.lng <= box.maxLng + EDGE_EPSILON;
}

// ---------------------------------------------------------------------------
// Punto en polígono
// ---------------------------------------------------------------------------

type RingRelation = "inside" | "outside" | "boundary";

function pointOnEdge(p: Position, a: Position, b: Position): boolean {
  const cross = orientation(a, b, p);
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return Math.abs(cross) / len <= EDGE_EPSILON && onSegment(p, a, b);
}

/** Rayo horizontal (par/impar) con detección explícita del borde. */
function ringRelation(p: Position, ring: Ring): RingRelation {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]!;
    const b = ring[j]!;
    if (pointOnEdge(p, a, b)) return "boundary";
    if ((a[1] > p[1]) !== (b[1] > p[1])) {
      const xCross = ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0];
      if (p[0] < xCross) inside = !inside;
    }
  }
  return inside ? "inside" : "outside";
}

/**
 * ¿Está el punto dentro del área? El borde cuenta como dentro.
 * Con huecos: dentro del anillo exterior y no estrictamente dentro de un hueco.
 * El área debe venir validada (validateZoneArea).
 */
export function pointInArea(point: LatLng, area: ZoneArea): boolean {
  const p: Position = [point.lng, point.lat];
  for (const rings of polygonsOf(area)) {
    const [outer, ...holes] = rings;
    if (!outer) continue;
    const rel = ringRelation(p, outer);
    if (rel === "outside") continue;
    if (rel === "boundary") return true;
    if (holes.every((h) => ringRelation(p, h) !== "inside")) return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Distancia en línea recta (solo control de cordura)
// ---------------------------------------------------------------------------

/** Distancia ortodrómica (haversine) en metros. No es la distancia por carretera. */
export function haversineMeters(a: LatLng, b: LatLng): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

// ---------------------------------------------------------------------------
// Superposición de zonas (para el panel de Entregas)
// ---------------------------------------------------------------------------

const bboxesTouch = (a: BBox, b: BBox) => a.minLat <= b.maxLat && b.minLat <= a.maxLat && a.minLng <= b.maxLng && b.minLng <= a.maxLng;

/**
 * ¿Comparten las áreas algún punto? Incluye compartir solo un borde, porque
 * el borde cuenta como dentro de cada zona: en ese punto el motor ve las dos.
 * Áreas validadas. O(n·m) en vértices.
 */
export function areasIntersect(a: ZoneArea, b: ZoneArea): boolean {
  if (!bboxesTouch(bboxOf(a), bboxOf(b))) return false;
  const ringsA = polygonsOf(a).flat();
  const ringsB = polygonsOf(b).flat();
  for (const ra of ringsA) {
    for (const rb of ringsB) {
      for (let i = 0; i < ra.length - 1; i++) {
        for (let j = 0; j < rb.length - 1; j++) {
          if (segmentsIntersect(ra[i]!, ra[i + 1]!, rb[j]!, rb[j + 1]!)) return true;
        }
      }
    }
  }
  // Sin cruces de bordes: una puede estar entera dentro de la otra
  const firstVertex = (area: ZoneArea): LatLng => {
    const p = polygonsOf(area)[0]![0]![0]!;
    return { lat: p[1], lng: p[0] };
  };
  return pointInArea(firstVertex(a), b) || pointInArea(firstVertex(b), a);
}
