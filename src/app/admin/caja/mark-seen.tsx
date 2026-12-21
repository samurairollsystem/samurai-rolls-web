"use client";

import { useEffect } from "react";
import { markOrderSeen } from "@/lib/alerts/state";

/** Al abrir un pedido en Caja, deja de contar como «nuevo» en las alertas. */
export function MarkSeen({ id }: { id: string }) {
  useEffect(() => markOrderSeen(id), [id]);
  return null;
}
