"use client";

import type { ComponentProps } from "react";

/** Select de un formulario de filtros que lo envía al cambiar (sin pulsar «Filtrar»). */
export function AutoSubmitSelect(props: ComponentProps<"select">) {
  return <select {...props} onChange={(e) => e.currentTarget.form?.requestSubmit()} />;
}
