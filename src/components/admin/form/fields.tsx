"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

/** Estado común que devuelven las Server Actions de los formularios del panel. */
export type FormState = { ok?: boolean; error?: string; fieldErrors?: Record<string, string>; id?: string };

type BaseProps = { label: string; name: string; error?: string; hint?: ReactNode; className?: string };

function Wrap({ label, error, hint, className, children }: Omit<BaseProps, "name"> & { children: ReactNode }) {
  return (
    <label className={cn("flex flex-col gap-1.5 text-sm font-semibold", className)}>
      {label}
      {children}
      {hint && !error && <span className="text-xs font-normal text-fg-subtle">{hint}</span>}
      {error && <span className="text-xs font-normal text-danger">{error}</span>}
    </label>
  );
}

export function TextField({ label, name, error, hint, className, ...rest }: BaseProps & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <Wrap label={label} error={error} hint={hint} className={className}>
      <input className="field font-normal" name={name} aria-invalid={!!error} {...rest} />
    </Wrap>
  );
}

export function TextAreaField({ label, name, error, hint, className, ...rest }: BaseProps & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <Wrap label={label} error={error} hint={hint} className={className}>
      <textarea className="field min-h-24 font-normal" name={name} aria-invalid={!!error} {...rest} />
    </Wrap>
  );
}

export function SelectField({
  label,
  name,
  error,
  hint,
  className,
  options,
  ...rest
}: BaseProps & React.SelectHTMLAttributes<HTMLSelectElement> & { options: { value: string; label: string }[] }) {
  return (
    <Wrap label={label} error={error} hint={hint} className={className}>
      <select className="field font-normal" name={name} aria-invalid={!!error} {...rest}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Wrap>
  );
}

/** Casilla con texto de ayuda. Envía "on" cuando está marcada. */
export function CheckboxField({ label, name, hint, defaultChecked }: { label: string; name: string; hint?: string; defaultChecked?: boolean }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-card bg-bg p-3 ring-1 ring-line">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="mt-0.5 size-5 accent-gold" />
      <span className="flex flex-col gap-0.5">
        <span className="text-sm font-semibold">{label}</span>
        {hint && <span className="text-xs text-fg-subtle">{hint}</span>}
      </span>
    </label>
  );
}

export function FormSection({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-5 rounded-panel bg-surface p-5 ring-1 ring-line sm:p-6">
      <div className="flex flex-col gap-1">
        <h2 className="display text-3xl">{title}</h2>
        {description && <p className="text-sm text-fg-muted">{description}</p>}
      </div>
      {children}
    </section>
  );
}

/** Barra fija inferior con el botón de guardar y el resultado. */
export function FormFooter({ pending, state, label, savedText }: { pending: boolean; state: FormState; label: string; savedText: string }) {
  return (
    <div className="sticky bottom-0 -mx-5 flex flex-wrap items-center gap-4 border-t border-line bg-bg/95 px-5 py-4 backdrop-blur sm:-mx-8 sm:px-8">
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Guardando…" : label}
      </Button>
      {state.ok && !pending && (
        <p role="status" className="text-sm text-success">
          {savedText}
        </p>
      )}
      {state.error && !pending && (
        <p role="alert" className="text-sm text-danger">
          {state.error}
        </p>
      )}
    </div>
  );
}
