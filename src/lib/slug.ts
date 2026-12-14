/**
 * Convierte un nombre en un slug de URL: "Roll Acevichado ñ" → "roll-acevichado-n".
 * Coincide con el check de la base de datos: ^[a-z0-9]+(-[a-z0-9]+)*$. O(n).
 */
export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
