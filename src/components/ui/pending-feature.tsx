import type { ReactNode } from "react";

/**
 * Aviso para secciones cuya lógica llega en una fase posterior.
 * Deja claro al usuario qué ocurrirá aquí, sin botones sin acción.
 */
export function PendingFeature({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-4 rounded-panel border border-dashed border-line bg-surface p-6 sm:p-8">
      <h2 className="font-display text-2xl text-ink">{title}</h2>
      <div className="max-w-[60ch] text-sm leading-relaxed text-ink-soft">{children}</div>
      {action}
    </div>
  );
}
