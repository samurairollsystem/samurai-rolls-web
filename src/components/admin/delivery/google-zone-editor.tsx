"use client";

/**
 * Editor gráfico de cobertura sobre Google Maps (Maps JavaScript API) con
 * Terra Draw para dibujar y editar polígonos. NO usa la Drawing Library
 * (google.maps.drawing.DrawingManager), retirada en la versión 3.65.
 *
 * - Solo edita el polígono de la zona abierta; las demás zonas se muestran
 *   en una capa aparte, sin edición, coloreadas por modalidad.
 * - Cada cambio se devuelve como GeoJSON (onChange). Nada se guarda aquí:
 *   el formulario lo envía al servidor, que vuelve a validarlo con el motor
 *   geográfico y pide confirmación antes de modificar una zona existente.
 * - Usa la clave de NAVEGADOR (NEXT_PUBLIC_MAPS_BROWSER_KEY). La del servidor
 *   (MAPS_SERVER_KEY) nunca llega aquí.
 */
import { importLibrary, setOptions } from "@googlemaps/js-api-loader";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { TerraDraw, TerraDrawPolygonMode, TerraDrawSelectMode, ValidateNotSelfIntersecting, type GeoJSONStoreFeatures } from "terra-draw";
import { TerraDrawGoogleMapsAdapter } from "terra-draw-google-maps-adapter";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { bboxOf, type LatLng, type ZoneArea } from "@/lib/geo";
import { PRICING_MODE_LABELS } from "@/services/delivery/admin-rules";
import { areaToPolygons, polygonsToArea } from "@/services/delivery/area-features";
import type { PricingMode } from "@/services/delivery/types";

export type MapOtherZone = { id: string; name: string; mode: PricingMode; active: boolean; area: ZoneArea; overlapTie: boolean };

/** Colores de la marca por modalidad. */
const COLORS: Record<PricingMode, string> = { free: "#7fb77e", distance: "#e5ab4f", fixed: "#aba69e" };
const RED = "#bd060b";
const CREAM = "#f5f2ec";

let configured = false;
function loadMaps(key: string) {
  if (!configured) {
    setOptions({ key, v: "weekly", language: "es", region: "VE" });
    configured = true;
  }
  return importLibrary("maps");
}

type Status = "loading" | "ready" | "error";
type Tool = "select" | "polygon";

export function GoogleZoneEditor({
  apiKey,
  value,
  initial,
  onChange,
  others,
  origin,
  mode,
  name,
  readOnly = false,
}: {
  apiKey: string;
  /** Solo ver (página Cobertura): sin Terra Draw ni herramientas de dibujo */
  readOnly?: boolean;
  /** Área actual del formulario */
  value: ZoneArea | null;
  /** Área guardada (para «Cancelar cambios») */
  initial: ZoneArea | null;
  /** Opcional en modo solo lectura */
  onChange?: (area: ZoneArea | null) => void;
  others: MapOtherZone[];
  origin: LatLng | null;
  mode: PricingMode;
  name: string;
}) {
  const elementId = `mapa-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const mapRef = useRef<google.maps.Map | null>(null);
  const drawRef = useRef<TerraDraw | null>(null);
  const infoRef = useRef<google.maps.InfoWindow | null>(null);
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

  /** Lee los polígonos del mapa y los entrega como GeoJSON. */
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
    loadMaps(apiKey)
      .then(() => {
        if (cancelled) return;
        const el = document.getElementById(elementId);
        if (!el) return;
        const map = new google.maps.Map(el, {
          center: origin ?? { lat: 10.4922, lng: -66.8521 },
          zoom: 13,
          clickableIcons: false,
          streetViewControl: false,
          mapTypeControl: false,
          fullscreenControl: true,
          gestureHandling: "greedy",
        });
        mapRef.current = map;
        infoRef.current = new google.maps.InfoWindow();
        if (origin) {
          // Punto de despacho (sin AdvancedMarker: no requiere Map ID)
          new google.maps.Circle({ map, center: origin, radius: 45, fillColor: RED, fillOpacity: 1, strokeColor: CREAM, strokeWeight: 3, clickable: false, zIndex: 20 });
        }
        if (readOnly) {
          setStatus("ready");
          return;
        }
        const listener = map.addListener("projection_changed", () => {
          google.maps.event.removeListener(listener);
          if (cancelled) return;
          draw = new TerraDraw({
            adapter: new TerraDrawGoogleMapsAdapter({ lib: google.maps, map, coordinatePrecision: 9, isolatedData: true }),
            modes: [
              new TerraDrawPolygonMode({
                validation: (feature, { updateType }) =>
                  updateType === "finish" || updateType === "commit" ? ValidateNotSelfIntersecting(feature) : { valid: true },
                styles: { fillColor: COLORS[mode] as `#${string}`, fillOpacity: 0.3, outlineColor: CREAM as `#${string}`, outlineWidth: 2, closingPointColor: RED as `#${string}` },
              }),
              new TerraDrawSelectMode({
                flags: {
                  polygon: {
                    feature: {
                      draggable: true,
                      coordinates: {
                        midpoints: true,
                        draggable: true,
                        deletable: true,
                      },
                    },
                  },
                },
                styles: { selectedPolygonColor: COLORS[mode] as `#${string}`, selectedPolygonOutlineColor: CREAM as `#${string}`, selectionPointColor: RED as `#${string}` },
              }),
            ],
          });
          drawRef.current = draw;
          draw.start();
          draw.on("ready", () => {
            if (cancelled || !draw) return;
            load(value);
            draw.setMode("select");
            setDrawReady(true);
            setStatus("ready");
          });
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
      })
      .catch(() => !cancelled && setStatus("error"));
    return () => {
      cancelled = true;
      clearTimeout(debounce);
      try {
        draw?.stop();
      } catch {
        /* el mapa ya no existe */
      }
      drawRef.current = null;
    };
    // El mapa se crea una vez por clave; los cambios llegan por los efectos de abajo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiKey, elementId]);

  // Cambios hechos fuera del mapa (editor GeoJSON): se recargan en el mapa
  useEffect(() => {
    if (!drawReady) return;
    if (JSON.stringify(value) !== lastEmitted.current) load(value);
  }, [value, drawReady, load]);

  // Demás zonas: capa propia, sin edición
  useEffect(() => {
    const map = mapRef.current;
    if (status !== "ready" || !map) return;
    const layer = new google.maps.Data({ map });
    layer.addGeoJson({
      type: "FeatureCollection",
      features: others.map((z) => ({ type: "Feature", id: z.id, geometry: z.area, properties: { name: z.name, mode: z.mode, active: z.active, tie: z.overlapTie } })),
    });
    layer.setStyle((f) => {
      const m = f.getProperty("mode") as PricingMode;
      const active = f.getProperty("active") as boolean;
      const tie = f.getProperty("tie") as boolean;
      return {
        fillColor: COLORS[m],
        fillOpacity: active ? 0.18 : 0.05,
        strokeColor: tie ? RED : COLORS[m],
        strokeWeight: tie ? 4 : 2,
        strokeOpacity: active ? 0.9 : 0.4,
        clickable: true,
        zIndex: 1,
      };
    });
    const click = layer.addListener("click", (e: google.maps.Data.MouseEvent) => {
      const f = e.feature;
      const box = document.createElement("div");
      box.style.cssText = "color:#080808;font:600 13px system-ui;line-height:1.4";
      const title = document.createElement("strong");
      title.textContent = String(f.getProperty("name"));
      box.append(title, document.createElement("br"));
      box.append(`${PRICING_MODE_LABELS[f.getProperty("mode") as PricingMode]} · ${f.getProperty("active") ? "Activa" : "Inactiva"}`);
      if (f.getProperty("tie")) box.append(document.createElement("br"), "Superpuesta con igual prioridad");
      infoRef.current?.setContent(box);
      infoRef.current?.setPosition(e.latLng);
      infoRef.current?.open({ map });
    });
    return () => {
      google.maps.event.removeListener(click);
      layer.setMap(null);
    };
  }, [others, status]);

  const fit = (area: ZoneArea | null) => {
    const map = mapRef.current;
    if (!map) return;
    if (!area) {
      if (origin) map.panTo(origin);
      return;
    }
    const b = bboxOf(area);
    map.fitBounds({ north: b.maxLat, south: b.minLat, east: b.maxLng, west: b.minLng }, 40);
  };

  const chooseTool = (t: Tool) => {
    drawRef.current?.setMode(t);
    setTool(t);
  };

  if (readOnly)
    return (
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-sm font-semibold">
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
        </div>
        <div className="relative">
          <div id={elementId} className="h-[420px] w-full overflow-hidden rounded-card bg-bg ring-1 ring-line xl:h-[560px]" />
          {status !== "ready" && <MapOverlay status={status} />}
        </div>
        <p className="text-xs text-fg-subtle">Haz clic en una zona para ver su nombre, modalidad y estado. Para editar un polígono, abre la zona.</p>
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
      <div className="relative">
        <div id={elementId} className="h-[420px] w-full overflow-hidden rounded-card bg-bg ring-1 ring-line xl:h-[520px]" />
        {status !== "ready" && <MapOverlay status={status} />}
      </div>
      <p className="text-xs text-fg-subtle">
        {tool === "polygon"
          ? "Haz clic para agregar vértices. Para cerrar el polígono, haz clic en el primer punto (o pulsa Enter). Escape cancela el trazo."
          : "Haz clic en el polígono para seleccionarlo. Arrastra los vértices para moverlos; arrastra un punto intermedio para agregar un vértice; clic derecho sobre un vértice lo elimina."}{" "}
        Haz clic en otra zona para ver su nombre y estado.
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
      {status === "loading"
        ? "Cargando Google Maps…"
        : "No se pudo cargar Google Maps (clave restringida a otro dominio, API no habilitada o sin conexión). La administración por GeoJSON sigue disponible."}
    </div>
  );
}
