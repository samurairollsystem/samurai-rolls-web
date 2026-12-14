"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { updatePassword, type PasswordState } from "./actions";

export function PasswordForm() {
  const [state, action, pending] = useActionState<PasswordState, FormData>(updatePassword, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Contraseña nueva
        <input className="field" type="password" name="password" autoComplete="new-password" required minLength={12} maxLength={72} />
        <span className="text-xs font-normal text-fg-subtle">Mínimo 12 caracteres.</span>
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Repite la contraseña
        <input className="field" type="password" name="confirm" autoComplete="new-password" required minLength={12} maxLength={72} />
      </label>
      {state.error && (
        <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">
          {state.error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Guardando…" : "Guardar contraseña"}
      </Button>
    </form>
  );
}
