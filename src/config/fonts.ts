import localFont from "next/font/local";

/**
 * Fuentes autoalojadas (no dependen de Google Fonts en build ni en runtime).
 * Para cambiar tipografías: reemplaza los .woff2 en src/styles/fonts y
 * actualiza las rutas. Las variables CSS se mapean en src/styles/theme.css.
 */
export const displayFont = localFont({
  src: "../styles/fonts/fraunces-latin-wght-normal.woff2",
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
