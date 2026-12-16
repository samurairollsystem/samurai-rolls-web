import type { SiteSettings } from "@/types/site";

/**
 * Valores INICIALES de la marca.
 * ---------------------------------------------------------------
 * Se usan solo mientras Supabase no esté conectado. Con Supabase,
 * la fuente de verdad es la tabla `store_settings`, editable desde
 * Panel → Configuración (no hace falta tocar código).
 *
 * WhatsApp, Instagram y zona provienen de la referencia @samurairoll_ccs
 * y están PENDIENTES DE CONFIRMACIÓN por el restaurante.
 */
export const defaultSiteSettings: SiteSettings = {
  businessName: "Samurai Rolls",
  tagline: "Japanese food experience",
  description: "Sushi y rolls preparados al momento. Pide en línea y recibe en casa o pasa a buscarlo.",
  whatsapp: "584142114675",
  instagram: "samurairoll_ccs",
  email: "",
  addressLine: "",
  city: "Caracas",
  deliveryArea: "Chacao",
  openingHours: [],
  heroTitle: "",
  heroSubtitle: "",
  contactConfirmed: false,
};

export const brandLocale = "es-VE";

/**
 * Versiones oficiales del logotipo (archivos de marca sin redibujar,
 * solo con el fondo transparente). Se usan cuando el panel no tiene
 * logotipo cargado y donde la marca exige una versión concreta:
 * - logo: emblema rojo + SAMURAI dorado → fondos oscuros
 * - logoDark: versión negra → fondos claros (sección editorial)
 * - emblem: solo el círculo con el samurái → espacios pequeños (header)
 */
export const brandAssets = {
  logo: { src: "/brand/samurai-logo.png", width: 553, height: 677 },
  logoDark: { src: "/brand/samurai-logo-negro.png", width: 436, height: 506 },
  emblem: { src: "/brand/samurai-emblema.png", width: 384, height: 384 },
} as const;

/** Muestra un número wa.me (584142114675) como +58 414 211 4675. */
export function formatWhatsApp(digits: string): string {
  const m = digits.match(/^(58)(\d{3})(\d{3})(\d{4})$/);
  return m ? `+${m[1]} ${m[2]} ${m[3]} ${m[4]}` : digits ? `+${digits}` : "";
}
