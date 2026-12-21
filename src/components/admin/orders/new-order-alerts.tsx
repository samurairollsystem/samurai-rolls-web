"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, BellOff, X } from "lucide-react";
import { pollNewOrders } from "@/app/admin/alerts-actions";
import { formatCents } from "@/lib/money";
import { audioReady, playChime, unlockAudio } from "@/lib/alerts/chime";
import { SEEN_EVENT, SOUND_EVENT, readCursor, readMuted, titleWithCount, writeCursor, writeMuted } from "@/lib/alerts/state";
import type { NewOrderAlert } from "@/services/admin/ordering.admin";

const POLL_MS = 8_000;
const ORDER_PAGE = /^\/admin\/pedidos\/([0-9a-f-]{36})$/;

/**
 * Alertas de pedido nuevo para caja y administración, en todo el panel:
 *  - aviso flotante arriba con número, monto y «Abrir pedido»;
 *  - timbre corto (se puede silenciar; el navegador lo permite tras el primer toque);
 *  - «(n) Nuevo pedido · …» en el título de la pestaña mientras haya avisos sin abrir.
 * Consulta cada 8 s solo con la pestaña visible. Un pedido deja de contar
 * cuando se abre o se cierra su aviso.
 */
export function NewOrderAlerts() {
  const pathname = usePathname();
  const [alerts, setAlerts] = useState<NewOrderAlert[]>([]);
  const [muted, setMuted] = useState(false);
  const [soundBlocked, setSoundBlocked] = useState(false);
  const cursor = useRef<string | null>(null);
  const busy = useRef(false);

  const dismiss = useCallback((id: string) => setAlerts((list) => list.filter((a) => a.id !== id)), []);

  // Preferencia de sonido y desbloqueo del audio con el primer toque o tecla
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- preferencia guardada en el navegador
    setMuted(readMuted());
    const onSound = (e: Event) => setMuted((e as CustomEvent<boolean>).detail);
    const onSeen = (e: Event) => dismiss((e as CustomEvent<string>).detail);
    const unlock = () => {
      unlockAudio();
      setSoundBlocked(false);
    };
    window.addEventListener(SOUND_EVENT, onSound);
    window.addEventListener(SEEN_EVENT, onSeen);
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener(SOUND_EVENT, onSound);
      window.removeEventListener(SEEN_EVENT, onSeen);
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [dismiss]);

  // Consulta periódica, solo con la pestaña visible
  useEffect(() => {
    // Si el panel estuvo cerrado más de 12 h, no se avisa de pedidos tan viejos
    const saved = readCursor();
    cursor.current = saved && Date.now() - Date.parse(saved) < 12 * 3600_000 ? saved : null;
    let timer: number | undefined;
    const poll = async () => {
      if (busy.current || document.visibilityState !== "visible") return;
      busy.current = true;
      try {
        const r = await pollNewOrders(cursor.current);
        if ("error" in r) return;
        cursor.current = r.cursor;
        writeCursor(r.cursor);
        if (r.orders.length === 0) return;
        setAlerts((list) => {
          const known = new Set(list.map((a) => a.id));
          return [...list, ...r.orders.filter((o) => !known.has(o.id))];
        });
        if (!readMuted()) setSoundBlocked(!playChime());
      } catch {
        // Sin conexión: se reintenta en el siguiente turno
      } finally {
        busy.current = false;
      }
    };
    const start = () => {
      void poll();
      if (timer === undefined) timer = window.setInterval(poll, POLL_MS);
    };
    const stop = () => {
      window.clearInterval(timer);
      timer = undefined;
    };
    const onVisibility = () => (document.visibilityState === "visible" ? start() : stop());
    if (document.visibilityState === "visible") start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  // Abrir la página de un pedido lo marca como visto
  useEffect(() => {
    const id = ORDER_PAGE.exec(pathname)?.[1];
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reacción a la navegación
    if (id) dismiss(id);
  }, [pathname, dismiss]);

  // Título de la pestaña con el número de avisos sin abrir (también tras navegar)
  const count = alerts.length;
  useEffect(() => {
    const apply = () => {
      const next = titleWithCount(document.title, count);
      if (next !== document.title) document.title = next;
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => {
      observer.disconnect();
      document.title = titleWithCount(document.title, 0);
    };
  }, [count]);

  if (alerts.length === 0) return null;
  const visible = alerts.slice(-3).reverse();

  return (
    <div className="pointer-events-none fixed inset-x-3 top-3 z-[60] flex flex-col gap-2 sm:left-auto sm:right-4 sm:w-96" role="status" aria-live="polite">
      {visible.map((a, i) => (
        <article
          key={a.id}
          className="pointer-events-auto flex animate-[fade-in_200ms_ease-out] flex-col gap-3 rounded-card bg-surface-2 p-4 shadow-lift ring-1 ring-gold"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col">
              <span className="text-xs font-extrabold uppercase tracking-[0.18em] text-gold">Nuevo pedido</span>
              <span className="font-bold">
                {a.orderNumber} · <span className="whitespace-nowrap tabular-nums">{formatCents(a.totalCents, a.currency)}</span>
              </span>
              <span className="truncate text-sm text-fg-muted">{a.customerName}</span>
            </div>
            <button
              type="button"
              onClick={() => dismiss(a.id)}
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-control text-fg-muted ring-1 ring-inset ring-line-strong hover:text-fg"
            >
              <X className="size-4" aria-hidden />
              <span className="sr-only">Cerrar aviso de {a.orderNumber}</span>
            </button>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href={`/admin/pedidos/${a.id}`}
              onClick={() => dismiss(a.id)}
              className="inline-flex h-10 flex-1 items-center justify-center rounded-control bg-primary px-4 text-sm font-bold text-on-primary hover:bg-primary-hover"
            >
              Abrir pedido
            </Link>
            {i === 0 && (
              <button
                type="button"
                onClick={() => writeMuted(!muted)}
                aria-pressed={muted}
                className="inline-flex h-10 shrink-0 items-center gap-2 rounded-control px-3 text-sm font-bold text-fg ring-1 ring-inset ring-line-strong"
              >
                {muted ? <BellOff className="size-4" aria-hidden /> : <Bell className="size-4" aria-hidden />}
                {muted ? "Activar sonido" : "Silenciar"}
              </button>
            )}
          </div>
          {i === 0 && !muted && soundBlocked && !audioReady() && (
            <p className="text-xs text-fg-muted">Toca cualquier parte del panel para que el timbre pueda sonar.</p>
          )}
          {i === 0 && alerts.length > 3 && <p className="text-xs text-fg-muted">Y {alerts.length - 3} pedidos nuevos más en Pedidos.</p>}
        </article>
      ))}
    </div>
  );
}

/** Botón para silenciar o activar el timbre de pedidos nuevos (cabecera de Pedidos y Caja). */
export function SoundToggle() {
  const [muted, setMuted] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- preferencia guardada en el navegador
    setMuted(readMuted());
    const onSound = (e: Event) => setMuted((e as CustomEvent<boolean>).detail);
    window.addEventListener(SOUND_EVENT, onSound);
    return () => window.removeEventListener(SOUND_EVENT, onSound);
  }, []);
  return (
    <button
      type="button"
      onClick={() => {
        unlockAudio();
        writeMuted(!muted);
      }}
      aria-pressed={muted}
      className="inline-flex h-10 shrink-0 items-center gap-2 self-start rounded-control px-3 text-sm font-bold text-fg-muted ring-1 ring-inset ring-line-strong hover:text-fg"
    >
      {muted ? <BellOff className="size-4" aria-hidden /> : <Bell className="size-4" aria-hidden />}
      {muted ? "Timbre silenciado" : "Timbre activado"}
    </button>
  );
}

