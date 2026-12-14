import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/cn";
import type { SiteSettings } from "@/types/site";

/**
 * Logotipo de la marca.
 * - Si hay logotipo cargado (Panel → Configuración), se muestra tal cual,
 *   sin recortes ni deformaciones (object-contain, proporción original).
 * - Si no, se muestra solo el nombre en tipografía de marca. Nunca se
 *   dibuja una imitación del logotipo.
 */
export function BrandMark({
  settings,
  href = "/",
  size = "md",
  showName = true,
  className,
}: {
  settings: Pick<SiteSettings, "businessName" | "logo">;
  href?: string;
  size?: "md" | "lg";
  showName?: boolean;
  className?: string;
}) {
  const logoBox = size === "lg" ? "size-20" : "size-10";
  return (
    <Link href={href} className={cn("inline-flex items-center gap-3 text-fg", className)} aria-label={`${settings.businessName}, inicio`}>
      {settings.logo && (
        <span className={cn("relative shrink-0", logoBox)}>
          <Image src={settings.logo.url} alt="" fill sizes={size === "lg" ? "80px" : "40px"} className="object-contain" priority />
        </span>
      )}
      {(showName || !settings.logo) && (
        <span className={cn("display whitespace-nowrap", size === "lg" ? "text-4xl" : "text-2xl")}>{settings.businessName}</span>
      )}
    </Link>
  );
}
