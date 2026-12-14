"use client";

import Image from "next/image";
import { useState } from "react";
import { RollIllustration } from "@/components/store/roll-illustration";
import { cn } from "@/lib/cn";
import type { MediaRef } from "@/types/catalog";

/** Galería de la ficha: foto principal + miniaturas (si hay más de una). */
export function ProductGallery({ images, name, seed }: { images: MediaRef[]; name: string; seed: string }) {
  const [active, setActive] = useState(0);
  const current = images[active];

  return (
    <div className="flex flex-col gap-3">
      <div className="relative aspect-square overflow-hidden rounded-panel bg-surface">
        {current ? (
          <Image
            key={current.id}
            src={current.url}
            alt={current.alt || name}
            fill
            priority
            sizes="(min-width: 768px) 50vw, 100vw"
            className="object-cover"
          />
        ) : (
          <div className="flex h-full items-center justify-center p-[18%]">
            <RollIllustration seed={seed} title={`Ilustración de ${name}`} />
          </div>
        )}
      </div>
      {images.length > 1 && (
        <ul className="flex gap-2 overflow-x-auto pb-1" aria-label="Fotos del plato">
          {images.map((img, i) => (
            <li key={img.id}>
              <button
                type="button"
                onClick={() => setActive(i)}
                aria-current={i === active}
                className={cn(
                  "relative block size-18 overflow-hidden rounded-control ring-2 ring-offset-2 ring-offset-bg",
                  i === active ? "ring-gold" : "ring-transparent opacity-70 hover:opacity-100",
                )}
              >
                <Image src={img.url} alt={img.alt || `${name}, foto ${i + 1}`} fill sizes="72px" className="object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
