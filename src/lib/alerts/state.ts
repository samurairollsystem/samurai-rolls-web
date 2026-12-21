/**
 * Preferencias y avisos compartidos entre los componentes de alertas del
 * panel (y entre pestañas, vía localStorage). Todo en try/catch: el
 * almacenamiento del navegador puede no estar disponible.
 */
export const MUTED_KEY = "sr-alertas-silencio";
export const CURSOR_KEY = "sr-alertas-cursor";
export const SOUND_EVENT = "sr:sonido";
export const SEEN_EVENT = "sr:pedido-visto";

export function readMuted(): boolean {
  try {
    return window.localStorage.getItem(MUTED_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeMuted(muted: boolean): void {
  try {
    window.localStorage.setItem(MUTED_KEY, muted ? "1" : "0");
  } catch {}
  window.dispatchEvent(new CustomEvent(SOUND_EVENT, { detail: muted }));
}

export function readCursor(): string | null {
  try {
    return window.localStorage.getItem(CURSOR_KEY);
  } catch {
    return null;
  }
}

export function writeCursor(cursor: string): void {
  try {
    window.localStorage.setItem(CURSOR_KEY, cursor);
  } catch {}
}

/** Avisa a las alertas que este pedido ya se abrió (deja de contar como nuevo). */
export function markOrderSeen(id: string): void {
  window.dispatchEvent(new CustomEvent(SEEN_EVENT, { detail: id }));
}

/** «(2) Nuevo pedido · Pedidos | Samurai Rolls» → sin el prefijo. */
export function baseTitle(title: string): string {
  return title.replace(/^\(\d+\) Nuevo pedido · /, "");
}

export function titleWithCount(title: string, count: number): string {
  const base = baseTitle(title);
  return count > 0 ? `(${count}) Nuevo pedido · ${base}` : base;
}
