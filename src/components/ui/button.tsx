import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "gold" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 rounded-control font-bold select-none transition-[background-color,color,box-shadow,transform] duration-[var(--duration-fast)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100";

const variants: Record<Variant, string> = {
  primary: "bg-primary text-on-primary hover:bg-primary-hover",
  secondary: "bg-transparent text-fg ring-1 ring-inset ring-line-strong hover:ring-fg-muted",
  gold: "bg-gold text-on-gold hover:bg-gold-hover",
  ghost: "text-fg-muted hover:bg-surface-2 hover:text-fg",
  danger: "bg-transparent text-danger ring-1 ring-inset ring-danger/50 hover:bg-danger-soft",
};

// Alturas mínimas táctiles: 40 / 44 / 52 px
const sizes: Record<Size, string> = {
  sm: "h-10 px-3 text-sm",
  md: "h-11 px-4 text-sm",
  lg: "h-13 px-6 text-base",
};

type StyleProps = { variant?: Variant; size?: Size };

export function buttonClasses({ variant = "primary", size = "md" }: StyleProps = {}, className?: string) {
  return cn(base, variants[variant], sizes[size], className);
}

/** Botón de acción. Siempre con handler o type="submit": no hay botones decorativos. */
export function Button({ variant, size, className, type = "button", ...props }: ComponentProps<"button"> & StyleProps) {
  return <button type={type} className={buttonClasses({ variant, size }, className)} {...props} />;
}

/** Enlace con apariencia de botón. */
export function ButtonLink({ variant, size, className, ...props }: ComponentProps<typeof Link> & StyleProps) {
  return <Link className={buttonClasses({ variant, size }, className)} {...props} />;
}

/** Enlace externo (WhatsApp, Instagram) con apariencia de botón. */
export function ExternalButtonLink({ variant, size, className, ...props }: ComponentProps<"a"> & StyleProps) {
  return <a target="_blank" rel="noopener noreferrer" className={buttonClasses({ variant, size }, className)} {...props} />;
}
