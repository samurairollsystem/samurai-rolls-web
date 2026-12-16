"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/cn";

const KEY = (path: string) => `admin:lista:${path}`;

/**
 * Recuerda la URL completa de una lista (con sus filtros, p. ej.
 * ?categoria=…) para que «Volver» desde un formulario regrese a ella tal
 * como estaba. Se monta en las páginas de lista.
 */
export function RememberListUrl() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  useEffect(() => {
    try {
      sessionStorage.setItem(KEY(pathname), search ? `${pathname}?${search}` : pathname);
    } catch {
      // Sin almacenamiento (modo privado): «Volver» usa la lista sin filtros.
    }
  }, [pathname, search]);
  return null;
}

/** URL a la que debe volver un formulario: la lista recordada o `href`. */
export function useBackHref(href: string): string {
  const [target, setTarget] = useState(href);
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(KEY(href.split("?")[0]));
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage solo existe en el navegador
      if (saved) setTarget(saved);
    } catch {
      // ignorar
    }
  }, [href]);
  return target;
}

/** «‹ Productos»: vuelve a la lista conservando sus filtros. Protegido por el aviso de cambios sin guardar. */
export function BackLink({ href, label, className }: { href: string; label: string; className?: string }) {
  const target = useBackHref(href);
  return (
    <Link
      href={target}
      className={cn("inline-flex h-10 items-center gap-1 self-start text-sm font-bold text-fg-muted hover:text-fg", className)}
    >
      <ChevronLeft className="size-4" aria-hidden />
      <span>
        <span className="sr-only">Volver a </span>
        {label}
      </span>
    </Link>
  );
}
