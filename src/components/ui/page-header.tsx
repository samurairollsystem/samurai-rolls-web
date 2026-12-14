import type { ReactNode } from "react";

export function PageHeader({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  return (
    <header className="flex flex-col gap-4 pb-8 pt-10 sm:pt-14">
      <h1 className="display text-6xl sm:text-7xl">{title}</h1>
      {description && <p className="max-w-[60ch] text-base leading-relaxed text-fg-muted">{description}</p>}
      {children}
    </header>
  );
}
