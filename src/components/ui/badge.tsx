import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type Tone = "neutral" | "primary" | "gold" | "success" | "warning" | "danger";

const tones: Record<Tone, string> = {
  neutral: "bg-surface-2 text-fg-muted",
  primary: "bg-primary text-on-primary",
  gold: "bg-gold-soft text-gold ring-1 ring-inset ring-gold/40",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
};

export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold", tones[tone], className)}>
      {children}
    </span>
  );
}

/** Tono según la etiqueta de un producto: promociones en rojo, popularidad en dorado. */
export function tagTone(tag: string): Tone {
  const t = tag.toLowerCase();
  if (t.includes("promo") || t.includes("oferta")) return "primary";
  if (t.includes("popular") || t.includes("nuevo") || t.includes("chef")) return "gold";
  return "neutral";
}
