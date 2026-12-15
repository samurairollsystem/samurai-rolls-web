import type { CurrencyCode } from "@/config/currency";
import { formatCents } from "@/lib/money";

/**
 * Datos de un ticket. Coincide con public.order_print_payload(): es una
 * instantánea del pedido, así que reimprimir mañana da el mismo papel.
 */
export type TicketPayload = {
  type: "kitchen_ticket" | "sale_receipt";
  order_number: string;
  created_at: string;
  customer_name: string;
  customer_phone: string;
  fulfillment: "delivery" | "pickup";
  delivery_address?: string;
  delivery_reference?: string;
  delivery_zone?: string;
  customer_notes?: string;
  currency: CurrencyCode;
  subtotal_cents: number;
  discount_cents: number;
  delivery_fee_cents: number;
  total_cents: number;
  items: { name: string; quantity: number; options?: { group?: string; name?: string }[]; notes?: string; unit_price_cents?: number; line_total_cents?: number }[];
  reprint?: boolean;
};

export type PaperWidth = "58" | "80";

const when = new Intl.DateTimeFormat("es-VE", { timeZone: "America/Caracas", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

function Rule() {
  return <div style={{ borderTop: "1px dashed #000", margin: "2mm 0" }} />;
}

/** Ticket para impresora térmica. Comanda: grande y sin precios. Recibo: con importes. */
export function Ticket({ payload, width, businessName, offsetMm = 0 }: { payload: TicketPayload; width: PaperWidth; businessName: string; offsetMm?: number }) {
  const kitchen = payload.type === "kitchen_ticket";
  const money = (c: number) => formatCents(c, payload.currency);
  const big = { fontSize: width === "58" ? "15px" : "18px", fontWeight: 800 } as const;

  return (
    <div className={width === "58" ? "ticket ticket-58" : "ticket"} style={{ marginLeft: `${offsetMm}mm` }}>
      <div style={{ textAlign: "center" }}>
        <div style={{ fontWeight: 800, fontSize: "14px" }}>{businessName.toUpperCase()}</div>
        <div>{kitchen ? "COMANDA DE COCINA" : "COMPROBANTE DE PEDIDO"}</div>
        {payload.reprint && <div style={{ fontWeight: 800 }}>*** REIMPRESIÓN ***</div>}
      </div>
      <Rule />
      <div style={big}>{payload.order_number}</div>
      <div style={{ fontWeight: 800 }}>{payload.fulfillment === "delivery" ? "DELIVERY" : "RETIRO EN LOCAL"}</div>
      <div>{when.format(new Date(payload.created_at))}</div>
      <div>{payload.customer_name}</div>
      {!kitchen && <div>Tel: {payload.customer_phone}</div>}
      {payload.fulfillment === "delivery" && (
        <>
          {payload.delivery_zone && <div>Zona: {payload.delivery_zone}</div>}
          {!kitchen && payload.delivery_address && <div>Dir: {payload.delivery_address}</div>}
          {!kitchen && payload.delivery_reference && <div>Ref: {payload.delivery_reference}</div>}
        </>
      )}
      <Rule />
      {payload.items.map((i, idx) => (
        <div key={idx} style={{ marginBottom: "1.5mm" }}>
          {/* En 58 mm el precio va en su propia línea: no cabe junto al nombre */}
          <div style={{ display: "flex", flexWrap: width === "58" ? "wrap" : "nowrap", justifyContent: "space-between", columnGap: "2mm", ...(kitchen ? big : { fontWeight: 700 }) }}>
            <span style={{ flex: width === "58" ? "1 1 100%" : "1 1 auto" }}>
              {i.quantity} x {i.name}
            </span>
            {!kitchen && i.line_total_cents !== undefined && (
              <span style={{ whiteSpace: "nowrap", marginLeft: "auto" }}>{money(i.line_total_cents)}</span>
            )}
          </div>
          {i.options && i.options.length > 0 && <div style={{ paddingLeft: "3mm" }}>+ {i.options.map((o) => o.name).join(", ")}</div>}
          {i.notes && <div style={{ paddingLeft: "3mm", fontWeight: 800 }}>» {i.notes}</div>}
        </div>
      ))}
      {payload.customer_notes && (
        <>
          <Rule />
          <div style={{ fontWeight: 800 }}>NOTA: {payload.customer_notes}</div>
        </>
      )}
      {!kitchen && (
        <>
          <Rule />
          <Line label="Subtotal" value={money(payload.subtotal_cents)} />
          {payload.discount_cents > 0 && <Line label="Descuento" value={`-${money(payload.discount_cents)}`} />}
          {payload.fulfillment === "delivery" && <Line label="Delivery" value={money(payload.delivery_fee_cents)} />}
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", columnGap: "2mm", fontWeight: 800, fontSize: width === "58" ? "13px" : "14px" }}>
            <span>TOTAL</span>
            <span>{money(payload.total_cents)}</span>
          </div>
          <Rule />
          <div style={{ textAlign: "center" }}>¡Gracias por tu pedido!</div>
        </>
      )}
    </div>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between" }}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}
