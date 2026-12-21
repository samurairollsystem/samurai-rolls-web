"use client";

/**
 * Editor gráfico de cobertura con software libre y sin costo:
 *  - MapLibre GL JS (licencia BSD) para mostrar el mapa;
 *  - OpenFreeMap como fuente de mapas de OpenStreetMap: sin clave, sin
 *    registro ni límites, uso comercial permitido. El crédito de
 *    OpenStreetMap lo muestra MapLibre automáticamente (obligatorio);
 *  - Terra Draw (MIT) con su adaptador para MapLibre para dibujar y editar.
 *
 * - Solo edita el polígono de la zona abierta; las demás zonas van en una
 *   capa aparte, sin edición, coloreadas por modalidad.
 * - Cada cambio se devuelve como GeoJSON (onChange). Nada se guarda aquí:
 *   el formulario lo envía al servidor, que lo valida con el motor
 *   geográfico y pide confirmación antes de modificar una zona existente.
 */
import "maplibre-gl/dist/maplibre-gl.css";
import { Map as MapLibreMap, Marker, NavigationControl, Popup, setWorkerUrl, type GeoJSONSource } from "maplibre-gl";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { TerraDraw, TerraDrawPolygonMode, TerraDrawSelectMode, ValidateNotSelfIntersecting, type GeoJSONStoreFeatures } from "terra-draw";
import { TerraDrawMapLibreGLAdapter } from "terra-draw-maplibre-gl-adapter";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { bboxOf, type LatLng, type ZoneArea } from "@/lib/geo";
import { PRICING_MODE_LABELS } from "@/services/delivery/admin-rules";
import { areaToPolygons, polygonsToArea } from "@/services/delivery/area-features";
import type { PricingMode } from "@/services/delivery/types";

// MapLibre busca su worker junto a su propio archivo; al empaquetar con Next.js
// no queda ahí, así que se sirve desde public/ (lo copia scripts/copy-maplibre-worker.mjs).
setWorkerUrl("/vendor/maplibre-gl-worker.mjs");

/** Estilo de OpenFreeMap (gratuito, sin clave). */
export const MAP_STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";

export type MapOtherZone = { id: string; name: string; mode: PricingMode; active: boolean; area: ZoneArea; overlapTie: boolean };

/** Colores de la marca por modalidad. */
const COLORS: Record<PricingMode, string> = { free: "#4f9a4e", distance: "#e5ab4f", fixed: "#6b6760" };
const RED = "#bd060b";
const BLACK = "#080808";
const CREAM = "#f5f2ec";
const OTHERS = "sr-otras-zonas";

type Status = "loading" | "ready" | "error";
type Tool = "select" | "polygon";

export function ZoneMapEditor({
  value = null,
  initial = null,
  onChange,
  others,
  origin,
  mode = "fixed",
  name = "",
  readOnly = false,
}: {
  /** Área actual del formulario */
  value?: ZoneArea | null;
  /** Área guardada (para «Cancelar cambios») */
  initial?: ZoneArea | null;
  onChange?: (area: ZoneArea | null) => void;
  others: MapOtherZone[];
  origin: LatLng | null;
  mode?: PricingMode;
  name?: string;
  /** Solo ver (página Cobertura): sin herramientas de dibujo */
  readOnly?: boolean;
}) {
  const elementId = `mapa-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const mapRef = useRef<MapLibreMap | null>(null);
  const drawRef = useRef<TerraDraw | null>(null);
  const labelsRef = useRef<Marker[]>([]);
  const lastEmitted = useRef<string>(JSON.stringify(value));
  const onChangeRef = useRef(onChange);
  const [status, setStatus] = useState<Status>("loading");
  const [drawReady, setDrawReady] = useState(false);
  const [tool, setTool] = useState<Tool>("select");
  const [holes, setHoles] = useState(false);
  const [rejected, setRejected] = useState<string | null>(null);
  const [askDelete, setAskDelete] = useState(false);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  /** Lee los polígonos dibujados y los entrega como GeoJSON. */
  const emit = useCallback(() => {
    const draw = drawRef.current;
    if (!draw) return;
    const area = polygonsToArea(draw.getSnapshot() as unknown as Parameters<typeof polygonsToArea>[0]);
    const json = JSON.stringify(area);
    if (json === lastEmitted.current) return;
    lastEmitted.current = json;
    onChangeRef.current?.(area);
  }, []);

  /** Carga un área en Terra Draw (reemplaza lo que haya). */
  const load = useCallback((area: ZoneArea | null) => {
    const draw = drawRef.current;
    if (!draw) return;
    draw.clear();
    const parts = areaToPolygons(area, () => crypto.randomUUID());
    setHoles(!parts.ok);
    if (!parts.ok) return;
    const results = draw.addFeatures(parts.features as unknown as GeoJSONStoreFeatures[]);
    const bad = results.find((r) => !r.valid);
    setRejected(bad ? "El polígono guardado no pasa la validación del editor (por ejemplo, bordes que se cruzan). Corrígelo en GeoJSON." : null);
    lastEmitted.current = JSON.stringify(area);
  }, []);

  // Mapa y Terra Draw: una sola vez
  useEffect(() => {
    let cancelled = false;
    let draw: TerraDraw | null = null;
    let debounce: ReturnType<typeof setTimeout> | undefined;
    const center: [number, number] = origin ? [origin.lng, origin.lat] : [-66.8521, 10.4922];
    let map: MapLibreMap;
    try {
      map = new MapLibreMap({ container: elementId, style: MAP_STYLE_URL, center, zoom: 13, attributionControl: { compact: true } });
    } catch {
      // Sin WebGL u otro fallo del navegador
      queueMicrotask(() => !cancelled && setStatus("error"));
      return;
    }
    mapRef.current = map;
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");
    map.on("error", (e) => {
      // Solo si el estilo base no carga (sin conexión a OpenFreeMap)
      if (!map.isStyleLoaded() && (e.error as { status?: number } | undefined)) setStatus((s) => (s === "loading" ? "error" : s));
    });
    if (origin) {
      const dot = document.createElement("div");
      dot.title = "Samurai Rolls · punto de despacho";
      dot.style.cssText = `width:18px;height:18px;border-radius:9999px;background:${RED};border:3px solid ${CREAM};box-shadow:0 0 0 2px ${BLACK}`;
      new Marker({ element: dot }).setLngLat(center).addTo(map);
    }
    map.on("style.load", () => {
      if (cancelled) return;
      map.addSource(OTHERS, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({
        id: `${OTHERS}-fill`,
        type: "fill",
        source: OTHERS,
        paint: { "fill-color": ["get", "color"], "fill-opacity": ["case", ["get", "active"], 0.22, 0.06] },
      });
      map.addLayer({
        id: `${OTHERS}-line`,
        type: "line",
        source: OTHERS,
        paint: {
          "line-color": ["case", ["get", "tie"], RED, ["get", "color"]],
          "line-width": ["case", ["get", "tie"], 4, 2],
          "line-opacity": ["case", ["get", "active"], 0.95, 0.45],
        },
      });
      map.on("click", `${OTHERS}-fill`, (e) => {
        // Mientras se dibuja, un clic es un vértice, no una consulta
        if (drawRef.current?.getMode() === "polygon") return;
        const p = e.features?.[0]?.properties as { name: string; mode: PricingMode; active: boolean; tie: boolean } | undefined;
        if (!p) return;
        const box = document.createElement("div");
        box.style.cssText = `color:${BLACK};font:600 13px system-ui;line-height:1.4`;
        const title = document.createElement("strong");
        title.textContent = p.name;
        box.append(title, document.createElement("br"), `${PRICING_MODE_LABELS[p.mode]} · ${p.active ? "Activa" : "Inactiva"}`);
        if (p.tie) box.append(document.createElement("br"), "Superpuesta con igual prioridad");
        new Popup({ closeButton: true }).setLngLat(e.lngLat).setDOMContent(box).addTo(map);
      });
      map.on("mouseenter", `${OTHERS}-fill`, () => (map.getCanvas().style.cursor = "pointer"));
      map.on("mouseleave", `${OTHERS}-fill`, () => (map.getCanvas().style.cursor = ""));
      setStatus("ready");

      if (readOnly) return;
      draw = new TerraDraw({
        adapter: new TerraDrawMapLibreGLAdapter({ map, coordinatePrecision: 9 }),
        modes: [
          new TerraDrawPolygonMode({
            validation: (feature, { updateType }) =>
              updateType === "finish" || updateType === "commit" ? ValidateNotSelfIntersecting(feature) : { valid: true },
            styles: { fillColor: COLORS[mode] as `#${string}`, fillOpacity: 0.35, outlineColor: BLACK as `#${string}`, outlineWidth: 2, closingPointColor: RED as `#${string}` },
          }),
          new TerraDrawSelectMode({
            flags: { polygon: { feature: { draggable: true, coordinates: { midpoints: true, draggable: true, deletable: true } } } },
            styles: { selectedPolygonColor: COLORS[mode] as `#${string}`, selectedPolygonOutlineColor: BLACK as `#${string}`, selectionPointColor: RED as `#${string}` },
          }),
        ],
      });
      drawRef.current = draw;
      draw.start();
      load(value);
      draw.setMode("select");
      setDrawReady(true);
      draw.on("finish", () => {
        // Tras cerrar un polígono, se pasa a editar
        if (draw?.getMode() === "polygon") {
          draw.setMode("select");
          setTool("select");
        }
        emit();
      });
      draw.on("change", (_ids, type, context) => {
        if ((context && "origin" in context && context.origin === "api") || type === "styling") return;
        clearTimeout(debounce);
        debounce = setTimeout(emit, 150);
      });
    });
    return () => {
      cancelled = true;
      clearTimeout(debounce);
      try {
        draw?.stop();
      } catch {
        /* el mapa ya no existe */
      }
      drawRef.current = null;
      map.remove();
      mapRef.current = null;
    };
    // El mapa se crea una vez; los cambios llegan por los efectos de abajo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elementId]);

  // Cambios hechos fuera del mapa (editor GeoJSON): se recargan en el mapa
  useEffect(() => {
    if (!drawReady) return;
    if (JSON.stringify(value) !== lastEmitted.current) load(value);
  }, [value, drawReady, load]);

  // Demás zonas: capa propia, sin edición, con su nombre
  useEffect(() => {
    const map = mapRef.current;
    if (status !== "ready" || !map) return;
    (map.getSource(OTHERS) as GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: others.map((z) => ({
        type: "Feature",
        id: z.id,
        geometry: z.area,
        properties: { name: z.name, mode: z.mode, active: z.active, tie: z.overlapTie, color: COLORS[z.mode] },
      })),
    });
    labelsRef.current.forEach((m) => m.remove());
    labelsRef.current = others.map((z) => {
      const b = bboxOf(z.area);
      const el = document.createElement("div");
      el.textContent = `${z.name}${z.active ? "" : " (inactiva)"}`;
      el.style.cssText = `pointer-events:none;padding:2px 6px;border-radius:6px;background:${BLACK}cc;color:${CREAM};font:700 12px system-ui;white-space:nowrap`;
      return new Marker({ element: el }).setLngLat([(b.minLng + b.maxLng) / 2, (b.minLat + b.maxLat) / 2]).addTo(map);
    });
  }, [others, status]);

  const fit = (area: ZoneArea | null) => {
    const map = mapRef.current;
    if (!map) return;
    if (!area) {
      if (origin) map.flyTo({ center: [origin.lng, origin.lat], zoom: 14 });
      return;
    }
    const b = bboxOf(area);
    map.fitBounds(
      [
        [b.minLng, b.minLat],
        [b.maxLng, b.maxLat],
      ],
      { padding: 40, maxZoom: 16 },
    );
  };

  const chooseTool = (t: Tool) => {
    drawRef.current?.setMode(t);
    setTool(t);
  };

  const canvas = (
    <div className="relative">
      <div id={elementId} className="h-[420px] w-full overflow-hidden rounded-card bg-bg ring-1 ring-line xl:h-[520px]" />
      {status !== "ready" && <MapOverlay status={status} />}
    </div>
  );

  if (readOnly)
    return (
      <div className="flex flex-col gap-3">
        <label className="flex flex-wrap items-center gap-2 text-sm font-semibold">
          Centrar en
          <select
            className="field h-10 w-auto font-normal"
            defaultValue=""
            disabled={status !== "ready"}
            onChange={(e) => {
              const z = others.find((o) => o.id === e.target.value);
              fit(z ? z.area : null);
            }}
          >
            <option value="">Punto de despacho</option>
            {others.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
                {z.active ? "" : " (inactiva)"}
              </option>
            ))}
          </select>
        </label>
        {canvas}
        <p className="text-xs text-fg-subtle">Haz clic en una zona para ver su modalidad y estado. Para editar un polígono, abre la zona.</p>
      </div>
    );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2" role="toolbar" aria-label="Herramientas del mapa">
        <Button size="sm" variant={tool === "polygon" ? "gold" : "secondary"} disabled={!drawReady || holes} onClick={() => chooseTool("polygon")} aria-pressed={tool === "polygon"}>
          Dibujar polígono
        </Button>
        <Button size="sm" variant={tool === "select" ? "gold" : "secondary"} disabled={!drawReady || holes} onClick={() => chooseTool("select")} aria-pressed={tool === "select"}>
          Seleccionar y editar
        </Button>
        <Button size="sm" variant="secondary" disabled={status !== "ready"} onClick={() => fit(value)}>
          Centrar en esta zona
        </Button>
        <Button size="sm" variant="secondary" disabled={status !== "ready" || !origin} onClick={() => fit(null)}>
          Centrar en el despacho
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={!drawReady || JSON.stringify(value) === JSON.stringify(initial)}
          onClick={() => {
            load(initial);
            onChangeRef.current?.(initial);
            chooseTool("select");
          }}
        >
          Cancelar cambios
        </Button>
        <Button size="sm" variant="danger" disabled={!drawReady || !value} onClick={() => setAskDelete(true)}>
          Eliminar geometría
        </Button>
      </div>
      {canvas}
      <p className="text-xs text-fg-subtle">
        {tool === "polygon"
          ? "Haz clic para agregar vértices. Para cerrar el polígono, haz clic en el primer punto (o pulsa Enter). Escape cancela el trazo."
          : "Haz clic en el polígono para seleccionarlo. Arrastra los vértices para moverlos; arrastra un punto intermedio para agregar un vértice; clic derecho sobre un vértice lo elimina."}{" "}
        Sigue las calles reales al trazar el borde.
      </p>
      {holes && <p className="text-xs text-warning">Este polígono tiene huecos: se muestra en el mapa, pero se edita en GeoJSON para no perderlos.</p>}
      {rejected && <p className="text-xs text-warning">{rejected}</p>}
      <ConfirmDialog
        open={askDelete}
        title={`¿Eliminar la geometría de «${name}»?`}
        message="Se quita el polígono del formulario. La zona no cambia hasta que guardes y confirmes."
        confirmLabel="Eliminar geometría"
        cancelLabel="Cancelar"
        onCancel={() => setAskDelete(false)}
        onConfirm={() => {
          setAskDelete(false);
          drawRef.current?.clear();
          lastEmitted.current = "null";
          onChangeRef.current?.(null);
        }}
      />
    </div>
  );
}

function MapOverlay({ status }: { status: Status }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center rounded-card bg-bg/90 p-6 text-center text-sm text-fg-muted">
      {status === "loading" ? "Cargando el mapa…" : "No se pudo cargar el mapa (sin conexión o navegador sin WebGL). La administración por GeoJSON sigue disponible."}
    </div>
  );
}
