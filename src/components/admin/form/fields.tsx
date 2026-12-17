"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ArrowLeft, Eye, EyeOff, Loader2 } from "lucide-react";
import { useBackHref } from "@/components/admin/back-link";
import { Button, buttonClasses } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { useFormGuard } from "./form-guard";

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

/**
 * Contraseña: oculta por defecto, con botón para mostrarla. El valor solo
 * viaja en el envío del formulario: no se guarda en el navegador ni se registra.
 */
export function PasswordField({ label, name, error, hint, className, ...rest }: BaseProps & Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [visible, setVisible] = useState(false);
  return (
    <Wrap label={label} error={error} hint={hint} className={className}>
      <span className="relative flex">
        <input
          className="field pr-12 font-normal"
          name={name}
          type={visible ? "text" : "password"}
          aria-invalid={!!error}
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          {...rest}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center rounded-r-control text-fg-subtle hover:text-fg"
        >
          {visible ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
          <span className="sr-only">{visible ? "Ocultar contraseña" : "Mostrar contraseña"}</span>
        </button>
      </span>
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

/**
 * Barra fija inferior del formulario, con tres acciones distintas:
 *  - Guardar: envía (deshabilitado mientras guarda: sin envíos duplicados).
 *  - Cancelar: descarta los cambios y vuelve a lo guardado (solo si hay cambios).
 *  - Volver: regresa a la lista con sus filtros (pregunta si hay cambios).
 * Cancelar y Volver necesitan estar dentro de un <GuardedForm>.
 */
export function FormFooter({ pending, state, label, savedText, className }: { pending: boolean; state: FormState; label: string; savedText: string; className?: string }) {
  const guard = useFormGuard();
  const dirty = guard?.dirty ?? false;
  return (
    <div className={cn("sticky bottom-0 z-10 -mx-5 flex flex-wrap items-center gap-3 border-t border-line bg-bg/95 px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] backdrop-blur sm:-mx-8 sm:px-8", className)}>
      <Button type="submit" size="lg" disabled={pending} aria-busy={pending}>
        {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
        {pending ? "Guardando…" : label}
      </Button>
      {guard && (
        <Button size="lg" variant="secondary" disabled={!dirty || pending} onClick={() => guard.discard()}>
          Cancelar
        </Button>
      )}
      {guard?.backHref && <FooterBack href={guard.backHref} label={guard.backLabel ?? "Volver"} />}
      <span className="min-w-0 basis-full text-sm sm:basis-auto" aria-live="polite">
        {pending ? null : state.error ? (
          <span role="alert" className="text-danger">
            {state.error}
          </span>
        ) : state.ok && !dirty ? (
          <span className="text-success">{savedText}</span>
        ) : dirty ? (
          <span className="text-warning">Cambios sin guardar</span>
        ) : null}
      </span>
    </div>
  );
}

function FooterBack({ href, label }: { href: string; label: string }) {
  const target = useBackHref(href);
  return (
    <Link href={target} className={buttonClasses({ variant: "ghost", size: "lg" })}>
      <ArrowLeft className="size-4" aria-hidden />
      {label}
    </Link>
  );
}
