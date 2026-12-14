import type { z } from "zod";

/** Primer mensaje de error por campo, para mostrarlo junto a cada input. */
export function fieldErrorsOf(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) out[String(issue.path[0] ?? "form")] ??= issue.message;
  return out;
}

/** Traduce errores de Postgres frecuentes a mensajes para el panel. */
export function describeDbError(error: { code?: string; message: string; details?: string | null }, labels: { slug?: string } = {}) {
  switch (error.code) {
    case "23505":
      return { error: "Ya existe un registro con esa dirección web.", fieldErrors: { slug: labels.slug ?? "Esa dirección ya está en uso: cámbiala." } };
    case "23503":
    case "23001":
      return { error: "Está relacionado con otros datos (por ejemplo, pedidos). Desactívalo en vez de borrarlo." };
    case "23514":
      return { error: "Algún valor no cumple las reglas (revisa los precios: el precio anterior debe ser mayor que el actual)." };
    case "42501":
      return { error: "Tu usuario no tiene permiso para esta acción." };
    default:
      return { error: "No se pudo guardar. Inténtalo de nuevo." };
  }
}

export const checkbox = (v: FormDataEntryValue | null) => v === "on";
