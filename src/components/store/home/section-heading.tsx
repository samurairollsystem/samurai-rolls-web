import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";

/** Encabezado de sección: descriptor de marca + titular + enlace opcional. */
export function SectionHeading({
  id,
  title,
  eyebrow,
  action,
}: {
  id: string;
  title: ReactNode;
  eyebrow?: string;
  action?: { href: string; label: string };
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
      <div className="flex min-w-0 flex-col gap-3">
        {eyebrow && <p className="eyebrow eyebrow-start">{eyebrow}</p>}
        <h2 id={id} className="display text-5xl sm:text-6xl">
          {title}
        </h2>
      </div>
      {action && (
        <Link
          href={action.href}
          className="group inline-flex h-10 shrink-0 items-center gap-1.5 text-sm font-bold text-gold hover:text-gold-hover"
        >
          {action.label}
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
        </Link>
      )}
    </div>
  );
}
