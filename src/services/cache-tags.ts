/**
 * Etiquetas de caché del contenido público.
 * Las acciones del panel llaman a updateTag() con estas etiquetas para
 * que la tienda muestre los cambios al instante, sin volver a publicar.
 */
export const CACHE_TAGS = {
  site: "site",
  catalog: "catalog",
  promotions: "promotions",
  banners: "banners",
  /** Ajustes de venta: pedidos activos, monedas, entrega, métodos de pago y zonas */
  ordering: "ordering",
} as const;

/** Todo lo que puede mostrar una imagen: se usa al sustituir o borrar media. */
export const MEDIA_DEPENDENT_TAGS = Object.values(CACHE_TAGS);
