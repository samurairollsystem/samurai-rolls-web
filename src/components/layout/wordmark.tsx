import Link from "next/link";
import { brand } from "@/config/brand";
import { cn } from "@/lib/cn";

/**
 * Logotipo provisional (tipográfico). Para usar un logo real,
 * reemplaza el contenido del <Link> por <Image src="/brand/logo.svg" … />.
 */
export function Wordmark({ href = "/", inverted = false, className }: { href?: string; inverted?: boolean; className?: string }) {
  return (
    <Link
      href={href}
      className={cn("inline-flex items-center gap-2", inverted ? "text-paper" : "text-ink", className)}
      aria-label={`${brand.name}, inicio`}
    >
      <span aria-hidden className={cn("grid size-8 place-items-center rounded-full", inverted ? "bg-paper" : "bg-ink")}>
        <span className={cn("size-3.5 rounded-full border-[3px] bg-accent", inverted ? "border-ink" : "border-paper")} />
      </span>
      <span className="font-display text-xl font-semibold tracking-tight">{brand.name}</span>
    </Link>
  );
}
