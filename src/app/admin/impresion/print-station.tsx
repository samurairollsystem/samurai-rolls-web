"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Printer, RefreshCw } from "lucide-react";
import { cn } from "@/lib/cn";
import { PaperWidthSwitch, PrintOffsetControl, PrintPortal, printAfterPaint, usePaperWidth, usePrintOffset } from "@/components/admin/print/print-portal";
import { Ticket, type TicketPayload } from "@/components/admin/print/ticket";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { claimPrintJobs, completePrintJob, failPrintJob, listRecentPrintJobs, type RecentJob } from "./actions";

const STATION_KEY = "samurai-print-station";
const AUTO_KEY = "samurai-print-auto";
const POLL_MS = 5000;

const TYPE_LABEL = { kitchen_ticket: "Comanda", sale_receipt: "Comprobante" } as const;
const STATUS: Record<RecentJob["status"], { label: string; tone: "success" | "warning" | "danger" | "neutral" }> = {
  pending: { label: "En cola", tone: "warning" },
  processing: { label: "Imprimiendo", tone: "warning" },
  completed: { label: "Impreso", tone: "success" },
  failed: { label: "Falló", tone: "danger" },
};
const time = new Intl.DateTimeFormat("es-VE", { timeZone: "America/Caracas", hour: "numeric", minute: "2-digit" });

function stationId(): string {
  try {
    const existing = window.localStorage.getItem(STATION_KEY);
    if (existing) return existing;
    const id = `caja-${crypto.randomUUID().slice(0, 8)}`;
    window.localStorage.setItem(STATION_KEY, id);
    return id;
  } catch {
    return `caja-${crypto.randomUUID().slice(0, 8)}`;
  }
}

/** Pitido corto para avisar de una comanda nueva (sin archivos de audio). */
function beep() {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    osc.frequency.value = 880;
    osc.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
  } catch {}
}

export function PrintStation({ businessName }: { businessName: string }) {
  const [width] = usePaperWidth();
  const [offset] = usePrintOffset(width);
  const [auto, setAuto] = useState(false);
  const [current, setCurrent] = useState<TicketPayload | null>(null);
  const [recent, setRecent] = useState<RecentJob[]>([]);
  const [status, setStatus] = useState("Esperando comandas…");
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  const refreshRecent = useCallback(async () => {
    const r = await listRecentPrintJobs();
    if (r.ok) setRecent(r.data);
  }, []);

  const print = useCallback(async (payload: TicketPayload) => {
    setCurrent(payload);
    await printAfterPaint();
  }, []);

  // Recordar si la estación estaba activa en este equipo
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setAuto(window.localStorage.getItem(AUTO_KEY) === "1");
    } catch {}
    void refreshRecent();
  }, [refreshRecent]);

  // Ciclo: tomar trabajos → imprimir uno por uno → marcarlos impresos
  useEffect(() => {
    if (!auto) return;
    const station = stationId();
    let cancelled = false;

    async function tick() {
      if (busy.current || cancelled) return;
      busy.current = true;
      try {
        const claimed = await claimPrintJobs(station);
        if (!claimed.ok) {
          setError(claimed.error);
          return;
        }
        setError(null);
        if (claimed.data.length) beep();
        for (const job of claimed.data) {
          if (cancelled) break;
          setStatus(`Imprimiendo ${TYPE_LABEL[job.type].toLowerCase()} ${job.orderNumber}…`);
          try {
            await print(job.payload);
            const done = await completePrintJob(station, job.id);
            if (!done.ok) setError(done.error);
          } catch (e) {
            await failPrintJob(station, job.id, e instanceof Error ? e.message : "Error al imprimir");
          }
        }
        setStatus("Esperando comandas…");
        if (claimed.data.length) await refreshRecent();
      } finally {
        busy.current = false;
      }
    }

    void tick();
    const id = window.setInterval(() => void tick(), POLL_MS);
    const recentId = window.setInterval(() => void refreshRecent(), 15_000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
      window.clearInterval(recentId);
    };
  }, [auto, print, refreshRecent]);

  function toggle(on: boolean) {
    setAuto(on);
    try {
      window.localStorage.setItem(AUTO_KEY, on ? "1" : "0");
    } catch {}
  }

  return (
    <div className="flex flex-col gap-6 xl:grid xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] xl:items-start">
      <section className="flex flex-col gap-4 rounded-panel bg-surface p-5 ring-1 ring-line sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className={cn("size-2.5 shrink-0 rounded-full", auto ? "bg-success" : "bg-fg-subtle")} aria-hidden />
            <div className="flex min-w-0 flex-col">
              <span className="font-bold">{auto ? "Estación activa" : "Estación detenida"}</span>
              <span className="text-sm text-fg-muted" aria-live="polite">
                {auto ? status : "Actívala para imprimir las comandas automáticamente."}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <PaperWidthSwitch />
            <PrintOffsetControl />
            {auto ? (
              <Button variant="secondary" onClick={() => toggle(false)}>
                Detener
              </Button>
            ) : (
              <Button className="w-full whitespace-nowrap sm:w-auto" onClick={() => toggle(true)}>
                <Printer className="size-4 shrink-0" aria-hidden /> Activar estación
              </Button>
            )}
          </div>
        </div>
        {error && (
          <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">
            {error}
          </p>
        )}
        <p className="text-sm text-fg-muted">
          Deja esta página abierta en el equipo conectado a la impresora. Cada vez que apruebes un pago se imprime la comanda de cocina, y al marcar un pedido como «listo» se imprime el comprobante.
        </p>
        <Button
          variant="secondary"
          size="sm"
          className="self-start"
          onClick={() =>
            void print({
              type: "kitchen_ticket",
              order_number: "SR-PRUEBA",
              created_at: new Date().toISOString(),
              customer_name: "Prueba de impresora",
              customer_phone: "",
              fulfillment: "pickup",
              currency: "USD",
              subtotal_cents: 0,
              discount_cents: 0,
              delivery_fee_cents: 0,
              total_cents: 0,
              items: [{ name: "Roll de prueba", quantity: 2, notes: "Sin cebollín" }, { name: "Acevichado roll de langostino", quantity: 12, notes: "Salsa aparte" }],
              customer_notes: "Si lees esto, la impresora funciona.",
            })
          }
        >
          Imprimir página de prueba
        </Button>
        <p className="text-xs text-fg-subtle">
          Si se corta la primera letra, sube el margen izquierdo; si se corta el final de la línea, bájalo. Repite la prueba hasta que el texto quede completo.
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="display text-3xl">Últimas impresiones</h2>
          <Button variant="secondary" size="sm" className="shrink-0" onClick={() => void refreshRecent()}>
            <RefreshCw className="size-4" aria-hidden /> Actualizar
          </Button>
        </div>
        {recent.length === 0 ? (
          <p className="rounded-panel bg-surface p-5 text-fg-muted ring-1 ring-line">Todavía no hay comandas. Aparecen cuando apruebas el pago de un pedido.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line rounded-panel bg-surface ring-1 ring-line">
            {recent.map((j) => (
              // Dos niveles: tipo y pedido + estado / hora + reimprimir
              <li key={j.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 p-4">
                <span className="min-w-0 font-bold">
                  {TYPE_LABEL[j.type]} · <span className="whitespace-nowrap">{j.orderNumber}</span>
                  {j.isReprint && <span className="font-normal text-fg-muted"> (reimpresión)</span>}
                </span>
                <span className="justify-self-end">
                  <Badge tone={STATUS[j.status].tone}>{STATUS[j.status].label}</Badge>
                </span>
                <span className="min-w-0 text-sm text-fg-subtle">
                  {time.format(new Date(j.createdAt))}
                  {j.lastError && ` · ${j.lastError}`}
                </span>
                {(j.status === "completed" || j.status === "failed") && (
                  <Button size="sm" variant="secondary" className="justify-self-end" onClick={() => void print({ ...j.payload, reprint: j.status === "completed" || j.payload.reprint })}>
                    {j.status === "completed" ? "Reimprimir" : "Imprimir aquí"}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <PrintPortal>{current && <Ticket payload={current} width={width} businessName={businessName} offsetMm={offset} />}</PrintPortal>
    </div>
  );
}
