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
    <header className="flex flex-col gap-3 pb-6 pt-8 sm:gap-4 sm:pb-8 sm:pt-12">
      {eyebrow && <p className="eyebrow eyebrow-start animate-fade-up">{eyebrow}</p>}
      <h1 className="display animate-fade-up text-5xl [animation-delay:60ms] sm:text-6xl lg:text-7xl">{title}</h1>
      {description && (
        <p className="max-w-[60ch] animate-fade-up text-sm leading-relaxed text-fg-muted [animation-delay:120ms] sm:text-base">{description}</p>
      )}
      {children}
    </header>
  );
}
