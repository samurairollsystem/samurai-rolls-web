/**
 * Enlace a la ubicación del cliente en OpenStreetMap (libre, sin clave ni
 * costo). En el teléfono del repartidor abre el navegador con el punto
 * marcado; desde ahí se puede compartir a cualquier app de navegación.
 */
export function mapsLink(lat: number | null | undefined, lng: number | null | undefined): string | null {
  if (lat === null || lat === undefined || lng === null || lng === undefined) return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`;
}
