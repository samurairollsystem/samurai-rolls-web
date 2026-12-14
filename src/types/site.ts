import type { MediaRef } from "./catalog";

export type OpeningHours = { days: string; hours: string };

/** Marca, contacto y portada. Editables desde Panel → Configuración. */
export type SiteSettings = {
  businessName: string;
  tagline: string;
  description: string;
  /** Formato internacional sin "+" ni espacios, como lo exige wa.me */
  whatsapp: string;
  instagram: string;
  email: string;
  addressLine: string;
  city: string;
  deliveryArea: string;
  openingHours: OpeningHours[];
  heroTitle: string;
  heroSubtitle: string;
  logo?: MediaRef;
  favicon?: MediaRef;
  heroImage?: MediaRef;
  brandImage?: MediaRef;
  /** false mientras el administrador no revise los datos iniciales */
  contactConfirmed: boolean;
};
