import Image from "next/image";
import Link from "next/link";
import { brandAssets } from "@/config/brand";
import { cn } from "@/lib/cn";
import type { SiteSettings } from "@/types/site";

/**
 * ¿El logotipo del panel sirve a 44 px? Solo si es casi cuadrado (un
 * emblema o un isotipo). Un logotipo vertical u horizontal con texto se
 * vuelve ilegible a ese tamaño: ahí se usa el emblema oficial.
 */
export function isCompactLogo(logo: SiteSettings["logo"]): logo is NonNullable<SiteSettings["logo"]> {
  if (!logo || !logo.width || !logo.height) return false;
  const ratio = logo.width / logo.height;
  return ratio >= 0.8 && ratio <= 1.25;
}

/**
 * Marca para el header (tienda, panel, login): emblema + nombre.
 * Emblema = el logotipo de Panel → Configuración si es compacto; si no,
 * el emblema oficial de la marca. Nunca se dibuja una imitación.
 */
export function BrandMark({
  settings,
  href = "/",
  className,
}: {
  settings: Pick<SiteSettings, "businessName" | "tagline" | "logo">;
  href?: string;
  className?: string;
}) {
  const custom = isCompactLogo(settings.logo) ? settings.logo : null;
  return (
    <Link
      href={href}
      className={cn("group inline-flex min-w-0 items-center gap-2.5 text-fg sm:gap-3", className)}
      aria-label={`${settings.businessName}, inicio`}
    >
      <Image
        src={custom?.url ?? brandAssets.emblem.src}
        alt=""
        width={44}
        height={44}
        priority
        className="size-9 shrink-0 object-contain transition-transform duration-[var(--duration-base)] ease-[var(--ease-out)] group-hover:rotate-[-6deg] sm:size-11"
      />
      <span className="flex min-w-0 flex-col leading-none">
        <span className="display truncate text-[1.35rem] tracking-wide sm:text-[1.6rem]">{settings.businessName}</span>
        <span className="mt-1 hidden truncate text-[0.6rem] font-bold uppercase tracking-[0.3em] text-gold sm:block">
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
