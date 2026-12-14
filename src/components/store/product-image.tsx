import Image from "next/image";
import { RollIllustration } from "@/components/store/roll-illustration";
import { cn } from "@/lib/cn";
import type { MediaRef } from "@/types/catalog";

/**
 * Imagen administrada (de Supabase Storage) que llena su contenedor.
 * Si no hay imagen cargada, muestra el placeholder ilustrado.
 * El contenedor define la proporción → sin saltos de contenido (CLS).
 */
export function ManagedImage({
  image,
  fallbackSeed,
  alt,
  sizes,
  priority = false,
  className,
}: {
  image?: MediaRef;
  fallbackSeed: string;
  alt: string;
  sizes: string;
  priority?: boolean;
  className?: string;
}) {
  if (image) {
    return (
      <Image
        src={image.url}
        alt={image.alt || alt}
        fill
        sizes={sizes}
        priority={priority}
        className={cn("object-cover", className)}
      />
    );
  }
  return (
    <div className="flex h-full w-full items-center justify-center bg-surface-2 p-[16%]">
      <RollIllustration seed={fallbackSeed} />
    </div>
  );
}
