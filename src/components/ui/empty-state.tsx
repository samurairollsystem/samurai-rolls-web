import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";

/** Estado vacío con salida clara hacia el menú. */
export function EmptyState({ title, text, icon }: { title: string; text: string; icon: ReactNode }) {
  return (
    <div className="relative isolate flex flex-col items-start gap-5 overflow-hidden rounded-panel bg-surface p-8 ring-1 ring-line sm:p-12">
      <div aria-hidden className="pointer-events-none absolute -right-20 -top-20 -z-10 size-64 rounded-full bg-primary/15 blur-2xl" />
      <span className="inline-flex size-14 items-center justify-center rounded-full bg-bg ring-1 ring-gold/40">{icon}</span>
      <div className="flex flex-col gap-2">
        <p className="display text-4xl">{title}</p>
        <p className="max-w-[52ch] text-fg-muted">{text}</p>
      </div>
      <ButtonLink href="/menu" size="lg" className="uppercase tracking-wide">
        Explorar menú
      </ButtonLink>
    </div>
  );
}
