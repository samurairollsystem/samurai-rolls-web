"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState, useTransition, type FormEvent } from "react";
import type { FormState } from "@/components/admin/form/fields";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { Change, RuleErrors } from "@/services/delivery/admin-rules";

type Check = { errors: RuleErrors; changes: Change[]; summary?: string } | { errors: RuleErrors; changes?: undefined; summary?: undefined };

/**
 * Envío con dos pasos: valida en el navegador con las mismas reglas del
 * servidor y, si hay cambios sensibles (tarifas, prioridad, origen,
 * desactivaciones), pide confirmación mostrando "antes → después".
 * El servidor vuelve a validar y exige `confirmed=1` para esos cambios.
 */
export function useConfirmedForm(action: (prev: FormState, fd: FormData) => Promise<FormState>, check: (fd: FormData) => Check, onSaved?: () => void) {
  const router = useRouter();
  const [state, dispatch, pending] = useActionState<FormState, FormData>(action, {});
  const [, startTransition] = useTransition();
  const [clientErrors, setClientErrors] = useState<RuleErrors>({});
  const [ask, setAsk] = useState<{ fd: FormData; changes: Change[]; summary?: string } | null>(null);

  useEffect(() => {
    if (state.ok) {
      router.refresh();
      onSaved?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const send = (fd: FormData, confirmed: boolean) => {
    if (confirmed) fd.set("confirmed", "1");
    startTransition(() => dispatch(fd));
  };

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const result = check(fd);
    setClientErrors(result.errors);
    if (Object.keys(result.errors).length) return;
    if (result.changes?.length) setAsk({ fd, changes: result.changes, summary: result.summary });
    else send(fd, false);
  };

  const errors = { ...(state.fieldErrors ?? {}), ...clientErrors };
  const dialog = (
    <ConfirmDialog
      open={!!ask}
      tone="primary"
      title="¿Guardar estos cambios?"
      message={ask?.summary ?? "Se aplicarán a las próximas cotizaciones. Quedan registrados en la auditoría con tu usuario."}
      details={
        ask && (
          <ul className="flex max-h-64 flex-col gap-1.5 overflow-y-auto rounded-card bg-bg p-3 text-sm ring-1 ring-line">
            {ask.changes.map((c) => (
              <li key={c.field} className="flex flex-wrap gap-x-2">
                <span className="font-semibold">{c.label}:</span>
                <span className="text-fg-muted line-through decoration-fg-subtle">{c.before}</span>
                <span aria-hidden>→</span>
                <span className="font-semibold text-gold">{c.after}</span>
              </li>
            ))}
          </ul>
        )
      }
      confirmLabel="Sí, guardar"
      cancelLabel="Revisar"
      onCancel={() => setAsk(null)}
      onConfirm={() => {
        const pendingAsk = ask;
        setAsk(null);
        if (pendingAsk) send(pendingAsk.fd, true);
      }}
    />
  );
  return { state, pending, errors, onSubmit, dialog };
}

export function SaveResult({ state, pending, errors, savedText = "Guardado." }: { state: FormState; pending: boolean; errors: RuleErrors; savedText?: string }) {
  if (pending) return null;
  if (errors.form) return <p role="alert" className="text-sm text-danger">{errors.form}</p>;
  if (Object.keys(errors).length && !state.error) return <p role="alert" className="text-sm text-danger">Revisa los campos marcados.</p>;
  if (state.error) return <p role="alert" className="text-sm text-danger">{state.error}</p>;
  if (state.ok) return <p role="status" className="text-sm text-success">{savedText}</p>;
  return null;
}
