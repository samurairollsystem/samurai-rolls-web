"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { setupFirstAdmin, type SetupState } from "./actions";

export function SetupForm() {
  const [state, action, pending] = useActionState<SetupState, FormData>(setupFirstAdmin, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Token de configuración
        <input className="field font-mono" name="token" type="password" autoComplete="off" required />
        <span className="text-xs font-normal text-fg-subtle">El valor de SETUP_TOKEN configurado en el servidor.</span>
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Tu nombre
        <input className="field" name="fullName" autoComplete="name" required maxLength={120} />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Correo
        <input className="field" name="email" type="email" autoComplete="email" required />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Contraseña
        <input className="field" name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={72} />
        <span className="text-xs font-normal text-fg-subtle">Mínimo 12 caracteres.</span>
      </label>
      {state.error && (
        <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">
          {state.error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Creando administrador…" : "Crear administrador"}
      </Button>
    </form>
  );
}
