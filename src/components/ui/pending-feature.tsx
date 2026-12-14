import type { ReactNode } from "react";

/**
 * Aviso para lo que llega en una etapa posterior. Explica qué pasará
 * aquí y ofrece una acción real, nunca un botón sin efecto.
 */
export function PendingFeature({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-4 rounded-panel border border-dashed border-line-strong bg-surface p-6 sm:p-8">
      <h2 className="display text-3xl">{title}</h2>
      <div className="max-w-[60ch] text-sm leading-relaxed text-fg-muted">{children}</div>
      {action}
    </div>
  );
}
