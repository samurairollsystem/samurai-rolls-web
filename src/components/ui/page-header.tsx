import type { ReactNode } from "react";

export function PageHeader({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  return (
    <header className="flex flex-col gap-3 pb-6 pt-8 sm:pt-12">
      <h1 className="font-display text-4xl font-medium tracking-tight text-ink sm:text-5xl">{title}</h1>
      {description && <p className="max-w-[60ch] text-base leading-relaxed text-ink-soft">{description}</p>}
      {children}
    </header>
  );
}
