"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { requestPasswordReset, type ResetRequestState } from "./actions";

export function ResetRequestForm() {
  const [state, action, pending] = useActionState<ResetRequestState, FormData>(requestPasswordReset, {});

  if (state.sent) {
    return (
      <div role="status" className="flex flex-col gap-3 rounded-card bg-success-soft p-5 text-sm text-fg">
        <p className="font-bold text-success">Revisa tu correo</p>
        <p>
          Si ese correo pertenece a una cuenta del personal, te llegará un enlace para crear una contraseña nueva. Puede tardar
          unos minutos; revisa también la carpeta de spam.
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Correo
        <input className="field" type="email" name="email" autoComplete="email" required />
      </label>
      {state.error && (
        <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">
          {state.error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Enviando…" : "Enviar enlace"}
      </Button>
    </form>
  );
}
