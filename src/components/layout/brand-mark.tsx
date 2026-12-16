import Image from "next/image";
import Link from "next/link";
import { brandAssets } from "@/config/brand";
import { cn } from "@/lib/cn";
import type { SiteSettings } from "@/types/site";

/**
 * Marca para el header: emblema oficial (círculo rojo con el samurái)
 * + nombre. A 40 px el logotipo vertical completo es ilegible, así que
 * aquí se usa siempre el emblema, que es la versión de la marca para
 * espacios pequeños. Nunca se dibuja una imitación del logotipo.
 */
export function BrandMark({
  settings,
  href = "/",
  className,
}: {
  settings: Pick<SiteSettings, "businessName" | "tagline">;
  href?: string;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn("group inline-flex items-center gap-3 text-fg", className)}
      aria-label={`${settings.businessName}, inicio`}
    >
      <Image
        src={brandAssets.emblem.src}
        alt=""
        width={44}
        height={44}
        priority
        className="size-10 shrink-0 transition-transform duration-[var(--duration-base)] ease-[var(--ease-out)] group-hover:rotate-[-6deg] sm:size-11"
      />
      <span className="flex flex-col leading-none">
        <span className="display whitespace-nowrap text-[1.6rem] tracking-wide">{settings.businessName}</span>
        <span className="mt-1 hidden text-[0.6rem] font-bold uppercase tracking-[0.3em] text-gold sm:block">
          {settings.tagline || "Cocina japonesa"}
        </span>
      </span>
    </Link>
  );
}

/**
 * Logotipo completo para fondos oscuros (footer). Si el restaurante cargó
 * uno en Panel → Configuración, se respeta ese; si no, el oficial.
 * Siempre object-contain: sin recortes ni deformaciones.
 */
export function BrandLogo({
  settings,
  className,
  sizes = "160px",
}: {
  settings: Pick<SiteSettings, "businessName" | "logo">;
  className?: string;
  sizes?: string;
}) {
  const src = settings.logo?.url ?? brandAssets.logo.src;
  return (
    <span className={cn("relative block", className)}>
      <Image src={src} alt={settings.businessName} fill sizes={sizes} className="object-contain object-left" />
    </span>
  );
}
