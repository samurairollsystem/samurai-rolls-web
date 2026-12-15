"use client";

import { useState } from "react";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PrintPortal, printAfterPaint, usePaperWidth, usePrintOffset } from "./print-portal";
import { Ticket, type TicketPayload } from "./ticket";

/** Imprimir o reimprimir directamente desde el pedido, sin pasar por la cola. */
export function PrintButtons({ payload, businessName }: { payload: Omit<TicketPayload, "type">; businessName: string }) {
  const [width] = usePaperWidth();
  const [offset] = usePrintOffset(width);
  const [current, setCurrent] = useState<TicketPayload | null>(null);

  async function print(type: TicketPayload["type"]) {
    setCurrent({ ...payload, type, reprint: true });
    await printAfterPaint();
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant="secondary" onClick={() => void print("kitchen_ticket")}>
        <Printer className="size-4" aria-hidden /> Comanda
      </Button>
      <Button size="sm" variant="secondary" onClick={() => void print("sale_receipt")}>
        <Printer className="size-4" aria-hidden /> Comprobante
      </Button>
      <PrintPortal>{current && <Ticket payload={current} width={width} businessName={businessName} offsetMm={offset} />}</PrintPortal>
    </div>
  );
}
