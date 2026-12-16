import type { ReactNode } from "react";

/** Encabezado de página interna: descriptor de marca + título + descripción. */
export function PageHeader({
  title,
  description,
  eyebrow,
  children,
}: {
  title: string;
  description?: string;
  eyebrow?: string;
  children?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-4 pb-8 pt-10 sm:pt-14">
      {eyebrow && <p className="eyebrow eyebrow-start animate-fade-up">{eyebrow}</p>}
      <h1 className="display animate-fade-up text-6xl [animation-delay:60ms] sm:text-7xl">{title}</h1>
      {description && (
        <p className="max-w-[60ch] animate-fade-up text-base leading-relaxed text-fg-muted [animation-delay:120ms]">{description}</p>
      )}
      {children}
    </header>
  );
}
