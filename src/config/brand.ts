/**
 * Información comercial del restaurante.
 * ---------------------------------------------------------------
 * Contenido PROVISIONAL de demostración. Cuando el panel de
 * Configuración esté listo, estos valores se leerán de la base de
 * datos (tabla `settings`) y este archivo quedará como fallback.
 *
 * Ningún componente debe escribir el nombre, teléfono o dirección
 * directamente: siempre se importa desde aquí.
 */
export const brand = {
  name: "Samurai Rolls",
  shortName: "Samurai",
  tagline: "Sushi hecho al momento, directo a tu mesa.",
  description:
    "Rolls, combos y sashimi preparados al momento. Pide en línea y recibe en casa o pasa a buscarlo.",
  locale: "es-VE",
  contact: {
    /** Formato internacional sin "+" ni espacios, requerido por wa.me */
    whatsapp: "584140000000",
    whatsappDisplay: "+58 414-000-0000",
    email: "hola@samurairolls.demo",
    instagram: "samurairolls.demo",
  },
  address: {
    line1: "Av. Principal, Local 12",
    city: "Maracaibo",
    state: "Zulia",
  },
  /** Horario mostrado al cliente. day: 0 = domingo … 6 = sábado */
  openingHours: [
    { days: "Martes a jueves", hours: "12:00 – 22:00" },
    { days: "Viernes y sábado", hours: "12:00 – 23:30" },
    { days: "Domingo", hours: "12:00 – 21:00" },
  ],
} as const;

export type Brand = typeof brand;
