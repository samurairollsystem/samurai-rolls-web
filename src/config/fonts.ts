import localFont from "next/font/local";

/**
 * Fuentes autoalojadas (no dependen de Google Fonts).
 * - Titulares: Big Shoulders Display — condensada y contundente,
 *   con la energía de las publicaciones de la marca; legible en español.
 * - Lectura: Manrope — sans serif limpia para textos, precios y controles.
 * Para cambiarlas: reemplaza los .woff2 en src/styles/fonts y estas rutas.
 */
export const displayFont = localFont({
  src: "../styles/fonts/big-shoulders-display-latin-wght-normal.woff2",
  variable: "--font-brand-display",
  weight: "100 900",
  display: "swap",
});

export const sansFont = localFont({
  src: "../styles/fonts/manrope-latin-wght-normal.woff2",
  variable: "--font-brand-sans",
  weight: "200 800",
  display: "swap",
});
