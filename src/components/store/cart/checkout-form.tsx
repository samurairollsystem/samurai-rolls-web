"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Crosshair, MapPin, X } from "lucide-react";
import { detectZone, submitOrder, type DetectZoneResult } from "@/app/(store)/checkout/actions";
import { Button, ButtonLink } from "@/components/ui/button";
import { cart } from "@/lib/cart/store";
import { formatCents } from "@/lib/money";
import { mapsLink } from "@/lib/orders/maps-link";
import { cn } from "@/lib/cn";
import type { Product } from "@/types/catalog";
import type { OrderingConfig } from "@/types/ordering";
import { CurrencySwitch } from "./cart-view";
import { useCartDetails } from "./use-cart-details";

const RID_KEY = "samurai-checkout-rid";

/** Id del intento de compra: se reutiliza en reintentos para no duplicar pedidos. */
function requestId(): string {
  try {
    const existing = window.sessionStorage.getItem(RID_KEY);
    if (existing) return existing;
    const id = crypto.randomUUID();
    window.sessionStorage.setItem(RID_KEY, id);
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

function Choice({ name, value, checked, onChange, title, detail }: { name: string; value: string; checked: boolean; onChange: () => void; title: string; detail?: string }) {
  return (
    <label className={cn("flex cursor-pointer items-start gap-3 rounded-card p-4 ring-1", checked ? "bg-gold-soft ring-gold" : "bg-bg ring-line hover:ring-line-strong")}>
      <input type="radio" name={name} value={value} checked={checked} onChange={onChange} className="mt-1 size-4 accent-gold" />
      <span className="flex flex-col gap-0.5">
        <span className="font-bold">{title}</span>
        {detail && <span className="text-sm text-fg-muted">{detail}</span>}
      </span>
    </label>
  );
}

export function CheckoutForm({ products, config }: { products: Product[]; config: OrderingConfig }) {
  const router = useRouter();
  const { lines, currency, subtotalCents, hasProblems } = useCartDetails(products, config.currencies, config.defaultCurrency);
  const [fulfillment, setFulfillment] = useState<"delivery" | "pickup">(config.deliveryEnabled ? "delivery" : "pickup");
  const [zoneId, setZoneId] = useState(config.zones[0]?.id ?? "");
  // Ubicación GPS: si cae en un polígono, la zona se elige sola; si no, queda la lista
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [geo, setGeo] = useState<"idle" | "locating" | "denied" | "error" | "unsupported">("idle");
  const [detected, setDetected] = useState<DetectZoneResult | null>(null);
  const methods = config.paymentMethods.filter((m) => m.currencies.includes(currency));
  const [methodId, setMethodId] = useState("");
  const selectedMethod = methods.find((m) => m.id === methodId) ?? methods[0];
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (lines.length === 0) {
    return (
      <div className="flex flex-col items-start gap-4 rounded-panel bg-surface p-6 ring-1 ring-line">
        <p className="text-fg-muted">Tu carrito está vacío.</p>
        <ButtonLink href="/menu">Ver el menú</ButtonLink>
      </div>
    );
  }
  if (hasProblems) {
    return (
      <div className="flex flex-col items-start gap-4 rounded-panel bg-surface p-6 ring-1 ring-line">
        <p className="text-danger">Hay platos en tu carrito que necesitan atención.</p>
        <ButtonLink href="/carrito">Revisar el carrito</ButtonLink>
      </div>
    );
  }

  const autoZone = detected?.status === "matched" ? config.zones.find((z) => z.id === detected.zoneId) : undefined;
  const zone = autoZone ?? config.zones.find((z) => z.id === zoneId);

  function locate() {
    if (!("geolocation" in navigator)) return setGeo("unsupported");
    setGeo("locating");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const point = { lat: Number(pos.coords.latitude.toFixed(6)), lng: Number(pos.coords.longitude.toFixed(6)) };
        setCoords(point);
        setGeo("idle");
        setDetected(await detectZone(point.lat, point.lng).catch(() => ({ status: "unavailable" as const })));
      },
      (err) => setGeo(err.code === err.PERMISSION_DENIED ? "denied" : "error"),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  }

  function clearLocation() {
    setCoords(null);
    setDetected(null);
    setGeo("idle");
  }
  const zoneFee = zone ? (currency === "USD" ? zone.feeUsdCents : zone.feeVesCents) : null;
  const feeKnown = fulfillment === "pickup" || zoneFee !== null;
  const totalCents = subtotalCents + (fulfillment === "delivery" ? zoneFee ?? 0 : 0);

  function onSubmit(form: HTMLFormElement) {
    const data = new FormData(form);
    const text = (k: string) => String(data.get(k) ?? "").trim();
    if (!selectedMethod) return setError("Elige un método de pago.");
    setError(null);
    startTransition(async () => {
      const result = await submitOrder({
        clientRequestId: requestId(),
        currency,
        fulfillment,
        customer: { name: text("name"), phone: text("phone"), email: text("email") },
        address:
          fulfillment === "delivery"
            ? { line: text("address"), reference: text("reference"), zoneId: (zone?.id ?? zoneId) || undefined, ...(coords ?? {}) }
            : undefined,
        paymentMethodId: selectedMethod.id,
        notes: text("notes"),
        items: lines.map((l) => ({ productId: l.productId, quantity: l.quantity, optionIds: [], notes: l.notes })),
        website: text("website"),
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      try {
        window.sessionStorage.removeItem(RID_KEY);
      } catch {}
      cart.clear();
      router.push(`/pedido/${result.orderNumber}?t=${result.token}`);
    });
  }

  return (
    <form
      className="grid gap-8 lg:grid-cols-[1fr_22rem] lg:items-start"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(e.currentTarget);
      }}
    >
      <div className="flex flex-col gap-6">
        <section className="flex flex-col gap-4 rounded-panel bg-surface p-5 ring-1 ring-line sm:p-6">
          <h2 className="display text-3xl">Tus datos</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              Nombre y apellido
              <input className="field font-normal" name="name" required minLength={2} maxLength={120} autoComplete="name" />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              Teléfono (WhatsApp)
              <input className="field font-normal" name="phone" required inputMode="tel" autoComplete="tel" placeholder="0414 1234567" pattern="[0-9+()\s\-]{10,20}" />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-semibold sm:col-span-2">
              Correo (opcional)
              <input className="field font-normal" name="email" type="email" autoComplete="email" maxLength={120} />
            </label>
          </div>
          {/* Campo trampa para bots: oculto a personas y lectores de pantalla */}
          <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
        </section>

        <section className="flex flex-col gap-4 rounded-panel bg-surface p-5 ring-1 ring-line sm:p-6">
          <h2 className="display text-3xl">Entrega</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {config.deliveryEnabled && (
              <Choice name="fulfillment" value="delivery" checked={fulfillment === "delivery"} onChange={() => setFulfillment("delivery")} title="Delivery" detail="Te lo llevamos" />
            )}
            {config.pickupEnabled && (
              <Choice name="fulfillment" value="pickup" checked={fulfillment === "pickup"} onChange={() => setFulfillment("pickup")} title="Retiro en el local" detail="Pasas a buscarlo" />
            )}
          </div>

          {fulfillment === "delivery" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {/* Ubicación exacta: el repartidor recibe el enlace del mapa (OpenStreetMap) */}
              <div className="flex flex-col gap-3 rounded-card bg-bg p-4 ring-1 ring-line sm:col-span-2">
                {coords ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="flex min-w-0 items-center gap-2 text-sm">
                      <MapPin className="size-5 shrink-0 text-success" aria-hidden />
                      <span className="min-w-0">
                        <strong>Ubicación guardada.</strong>{" "}
                        <a href={mapsLink(coords.lat, coords.lng) ?? undefined} target="_blank" rel="noopener noreferrer" className="font-bold text-gold underline">
                          Ver en el mapa
                        </a>
                      </span>
                    </span>
                    <button type="button" onClick={clearLocation} className="inline-flex h-10 items-center gap-1.5 rounded-control px-3 text-sm font-bold text-fg-muted ring-1 ring-inset ring-line-strong hover:text-fg">
                      <X className="size-4" aria-hidden /> Quitar
                    </button>
                  </div>
                ) : (
                  <Button type="button" variant="secondary" className="w-full sm:w-auto sm:self-start" onClick={locate} disabled={geo === "locating"}>
                    <Crosshair className="size-4" aria-hidden />
                    {geo === "locating" ? "Buscando tu ubicación…" : "Detectar mi ubicación (GPS)"}
                  </Button>
                )}
                <p className="text-xs text-fg-muted" aria-live="polite">
                  {geo === "denied"
                    ? "No diste permiso de ubicación. Puedes elegir tu zona abajo y, al confirmar, enviarnos tu ubicación por WhatsApp."
                    : geo === "error"
                      ? "No pudimos obtener tu ubicación. Inténtalo de nuevo o elige tu zona abajo."
                      : geo === "unsupported"
                        ? "Tu navegador no permite detectar la ubicación. Elige tu zona abajo."
                        : coords && !detected
                          ? "Buscando tu zona…"
                          : autoZone
                          ? `Zona detectada: ${autoZone.name}.`
                          : coords && detected
                            ? "No pudimos ubicar tu zona automáticamente: elígela abajo."
                            : "Opcional. ¿Prefieres no usar el GPS? Al confirmar podrás enviarnos tu ubicación por WhatsApp."}
                </p>
              </div>
              {config.zones.length > 0 && !autoZone && (
                <label className="flex flex-col gap-1.5 text-sm font-semibold sm:col-span-2">
                  Zona
                  <select className="field font-normal" value={zoneId} onChange={(e) => setZoneId(e.target.value)}>
                    {config.zones.map((z) => {
                      const fee = currency === "USD" ? z.feeUsdCents : z.feeVesCents;
                      return (
                        <option key={z.id} value={z.id}>
                          {z.name} — {fee !== null ? formatCents(fee, currency) : "costo por confirmar"}
                        </option>
                      );
                    })}
                  </select>
                </label>
              )}
              <label className="flex flex-col gap-1.5 text-sm font-semibold sm:col-span-2">
                Dirección
                <input className="field font-normal" name="address" required minLength={3} maxLength={300} autoComplete="street-address" placeholder="Calle, edificio, piso, apartamento" />
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-semibold sm:col-span-2">
                Punto de referencia (opcional)
                <input className="field font-normal" name="reference" maxLength={300} placeholder="Frente a…, al lado de…" />
              </label>
            </div>
          ) : (
            <div className="rounded-card bg-bg p-4 text-sm text-fg-muted ring-1 ring-line">
              <p className="font-bold text-fg">{config.pickupAddress || "Dirección del local por confirmar"}</p>
              {config.pickupInstructions && <p className="mt-1">{config.pickupInstructions}</p>}
            </div>
          )}
        </section>

        <section className="flex flex-col gap-4 rounded-panel bg-surface p-5 ring-1 ring-line sm:p-6">
          <h2 className="display text-3xl">Pago</h2>
          <CurrencySwitch currencies={config.currencies} value={currency} />
          {methods.length === 0 ? (
            <p className="text-sm text-danger">No hay métodos de pago para esta moneda. Cambia la moneda.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {methods.map((m) => (
                <Choice key={m.id} name="method" value={m.id} checked={selectedMethod?.id === m.id} onChange={() => setMethodId(m.id)} title={m.name} />
              ))}
            </div>
          )}
          <p className="text-sm text-fg-muted">Al confirmar verás los datos para pagar. Tu pedido pasa a cocina cuando verifiquemos el pago.</p>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Nota para el pedido (opcional)
            <textarea className="field min-h-20 font-normal" name="notes" maxLength={500} />
          </label>
        </section>
      </div>

      <aside className="flex flex-col gap-4 rounded-panel bg-surface p-5 ring-1 ring-line lg:sticky lg:top-24">
        <h2 className="display text-3xl">Tu pedido</h2>
        <ul className="flex flex-col gap-2 text-sm">
          {lines.map((l) => (
            <li key={l.productId} className="flex justify-between gap-3">
              <span>
                {l.quantity} × {l.product?.name}
              </span>
              <span className="tabular-nums">{l.lineCents !== null && formatCents(l.lineCents, currency)}</span>
            </li>
          ))}
        </ul>
        <dl className="flex flex-col gap-2 border-t border-line pt-3 text-sm">
          <div className="flex justify-between">
            <dt className="text-fg-muted">Subtotal</dt>
            <dd className="tabular-nums">{formatCents(subtotalCents, currency)}</dd>
          </div>
          {fulfillment === "delivery" && (
            <div className="flex justify-between">
              <dt className="text-fg-muted">Delivery</dt>
              <dd className="tabular-nums">{zoneFee !== null ? formatCents(zoneFee, currency) : "Por confirmar"}</dd>
            </div>
          )}
          <div className="flex items-baseline justify-between border-t border-line pt-2">
            <dt className="font-bold">Total</dt>
            <dd className="text-2xl font-extrabold tabular-nums">
              {formatCents(totalCents, currency)}
              {!feeKnown && <span className="text-xs font-normal text-fg-muted"> + delivery</span>}
            </dd>
          </div>
        </dl>
        {error && (
          <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" disabled={pending || methods.length === 0}>
          {pending ? "Registrando…" : "Confirmar pedido"}
        </Button>
        <Link href="/carrito" className="text-center text-sm font-bold text-fg-muted hover:text-fg">
          Volver al carrito
        </Link>
      </aside>
    </form>
  );
}
