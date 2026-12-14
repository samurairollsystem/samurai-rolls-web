import "server-only";

/**
 * Tasa oficial del dólar publicada por el Banco Central de Venezuela.
 *
 * 1. Fuente principal: la portada de https://www.bcv.org.ve (bloque #dolar
 *    y su «Fecha Valor»). El BCV publica la tasa la tarde anterior al día
 *    en que rige; por eso se guarda con su fecha valor.
 * 2. Respaldo: DolarAPI (https://ve.dolarapi.com/v1/dolares/oficial), que
 *    replica la misma tasa oficial. Se usa si el sitio del BCV no responde
 *    (es frecuente que falle o tenga problemas de certificado).
 *
 * Nunca se desactiva la verificación TLS: si una fuente no se puede leer
 * de forma segura, se pasa a la siguiente.
 */
export type OfficialRate = {
  /** Bolívares por 1 USD */
  vesPerUsd: number;
  /** Desde cuándo rige (fecha valor del BCV) */
  effectiveAt: Date;
  source: "BCV" | "DolarAPI (oficial BCV)";
};

const TIMEOUT_MS = 8000;
// Límites de cordura: evita guardar un número mal leído (p. ej. 3,6 o 3.600.000)
const MIN_RATE = 1;
const MAX_RATE = 1_000_000;

/** "300,12345678" o "1.234,56" → número. */
export function parseVesNumber(text: string): number | null {
  const clean = text.replace(/\s/g, "");
  if (!/^\d{1,3}(\.\d{3})*(,\d+)?$|^\d+(,\d+)?$/.test(clean)) return null;
  const n = Number(clean.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) && n >= MIN_RATE && n <= MAX_RATE ? n : null;
}

/** Extrae la tasa y la fecha valor del HTML de la portada del BCV. */
export function parseBcvHtml(html: string): { vesPerUsd: number; effectiveAt: Date | null } | null {
  const block = html.match(/id=["']dolar["'][\s\S]{0,1500}?<strong>\s*([\d.,]+)\s*<\/strong>/i);
  const vesPerUsd = block ? parseVesNumber(block[1]) : null;
  if (vesPerUsd === null) return null;
  const date = html.match(/Fecha Valor:[\s\S]{0,300}?content=["'](\d{4}-\d{2}-\d{2}T[\d:]+[-+]\d{2}:\d{2})["']/i);
  const effectiveAt = date ? new Date(date[1]) : null;
  return { vesPerUsd, effectiveAt: effectiveAt && !Number.isNaN(effectiveAt.getTime()) ? effectiveAt : null };
}

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { "user-agent": "SamuraiRolls/1.0 (+tasa oficial)", accept: "text/html,application/json" },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

async function fromBcv(): Promise<OfficialRate> {
  const parsed = parseBcvHtml(await fetchText("https://www.bcv.org.ve/"));
  if (!parsed) throw new Error("no se encontró la tasa en la página");
  return { vesPerUsd: parsed.vesPerUsd, effectiveAt: parsed.effectiveAt ?? new Date(), source: "BCV" };
}

async function fromDolarApi(): Promise<OfficialRate> {
  const data = JSON.parse(await fetchText("https://ve.dolarapi.com/v1/dolares/oficial")) as {
    promedio?: unknown;
    fechaActualizacion?: unknown;
    fuente?: unknown;
  };
  const rate = typeof data.promedio === "number" ? data.promedio : Number.NaN;
  if (!(rate >= MIN_RATE && rate <= MAX_RATE)) throw new Error("respuesta sin tasa válida");
  // La fecha de actualización de DolarAPI no es la fecha valor: la tasa rige desde ya.
  return { vesPerUsd: rate, effectiveAt: new Date(), source: "DolarAPI (oficial BCV)" };
}

/** Intenta el BCV y, si falla, el respaldo. Devuelve también qué falló. */
export async function fetchOfficialRate(): Promise<{ rate: OfficialRate | null; errors: string[] }> {
  const errors: string[] = [];
  for (const [name, source] of [["BCV", fromBcv], ["DolarAPI", fromDolarApi]] as const) {
    try {
      return { rate: await source(), errors };
    } catch (e) {
      errors.push(`${name}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return { rate: null, errors };
}
