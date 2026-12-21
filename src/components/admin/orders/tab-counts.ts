/** Contadores de las pestañas de Pedidos: en curso y pagos por verificar. */
export function tabCounts(active: { status: string }[]): Record<string, number> {
  return {
    "/admin/pedidos": active.length,
    "/admin/pagos": active.filter((o) => o.status === "pending_payment").length,
  };
}
