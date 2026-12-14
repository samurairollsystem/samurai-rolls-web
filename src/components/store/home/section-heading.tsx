import Link from "next/link";
import type { ReactNode } from "react";

export function SectionHeading({ id, title, action }: { id: string; title: ReactNode; action?: { href: string; label: string } }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 border-b border-line pb-4">
      <h2 id={id} className="display min-w-0 text-5xl sm:text-6xl">
        {title}
      </h2>
      {action && (
        <Link href={action.href} className="shrink-0 pb-1 text-sm font-bold text-gold hover:underline">
          {action.label}
        </Link>
      )}
    </div>
  );
}
