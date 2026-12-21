"use client";

import type { ReactNode } from "react";
import { useActionState, useState, useTransition } from "react";
import { PasswordField, TextField, type FormState } from "@/components/admin/form/fields";
import { GuardedCancelButton, GuardedForm } from "@/components/admin/form/form-guard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { StaffUser } from "@/services/admin/users.admin";
import { ROLE_LABELS, type StaffRole } from "@/types/auth";
import { createStaffUser, resetStaffPassword, setStaffActive, updateStaffRoles } from "./actions";

const ROLE_OPTIONS: { role: StaffRole; label: string; detail: string }[] = [
  { role: "cashier", label: "Vendedor / Caja", detail: "Pedidos, verificar pagos e impresión." },
  { role: "kitchen", label: "Cocina", detail: "Pedidos en cocina e impresión de comandas." },
  { role: "admin", label: "Administrador", detail: "Todo el panel, incluidos usuarios y ajustes." },
];
const when = new Intl.DateTimeFormat("es-VE", { timeZone: "America/Caracas", day: "2-digit", month: "short", hour: "numeric", minute: "2-digit" });

function RoleChecks({ selected, error }: { selected: StaffRole[]; error?: string }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="pb-1.5 text-sm font-semibold">Rol</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {ROLE_OPTIONS.map((o) => (
          <label key={o.role} className="flex cursor-pointer items-start gap-2 rounded-card bg-bg p-3 ring-1 ring-line has-[:checked]:ring-gold">
            <input type="checkbox" name="roles" value={o.role} defaultChecked={selected.includes(o.role)} className="mt-0.5 size-4 accent-gold" />
            <span className="flex flex-col">
              <span className="text-sm font-bold">{o.label}</span>
              <span className="text-xs text-fg-subtle">{o.detail}</span>
            </span>
          </label>
        ))}
      </div>
      {error && <span className="text-xs text-danger">{error}</span>}
    </fieldset>
  );
}

function Msg({ state, pending, ok }: { state: FormState; pending: boolean; ok: string }) {
  if (pending) return null;
  if (state.ok) return <p role="status" className="text-sm text-success">{ok}</p>;
  if (state.error) return <p role="alert" className="text-sm text-danger">{state.error}</p>;
  return null;
}

function CreateUserForm({ onDone }: { onDone: () => void }) {
  const [state, action, pending] = useActionState<FormState, FormData>(createStaffUser, {});
  const e = state.fieldErrors ?? {};
  return (
    <GuardedForm action={action} state={state} className="flex flex-col gap-4">
      <h2 className="text-lg font-bold">Nuevo usuario</h2>
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField label="Nombre" name="fullName" required maxLength={120} placeholder="Cajero 1" error={e.fullName} />
        <TextField label="Correo (usuario para entrar)" name="email" type="email" required autoComplete="off" error={e.email} />
        <PasswordField label="Contraseña inicial" name="password" required minLength={12} maxLength={72} autoComplete="new-password" error={e.password} hint="Mínimo 12 caracteres. Entrégasela en persona; podrá cambiarla." />
      </div>
      <RoleChecks selected={["cashier"]} error={e.roles} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending} aria-busy={pending}>
          {pending ? "Creando…" : "Crear usuario"}
        </Button>
        <GuardedCancelButton onDone={onDone}>{state.ok ? "Cerrar" : "Cancelar"}</GuardedCancelButton>
        <Msg state={state} pending={pending} ok="Usuario creado. Ya puede entrar con su correo y la contraseña inicial." />
      </div>
    </GuardedForm>
  );
}

function EditUser({ user, onDone }: { user: StaffUser; onDone: () => void }) {
  const [roles, rolesAction, rolesPending] = useActionState<FormState, FormData>(updateStaffRoles, {});
  const [pwCount, setPwCount] = useState(0);
  const [pw, pwAction, pwPending] = useActionState<FormState, FormData>(async (prev: FormState, fd: FormData) => {
    const result = await resetStaffPassword(prev, fd);
    if (result.ok) setPwCount((n) => n + 1);
    return result;
  }, {});
  return (
    <div className="flex flex-col gap-5">
      <GuardedForm action={rolesAction} state={roles} className="flex flex-col gap-4">
        <input type="hidden" name="userId" value={user.id} />
        <TextField label="Nombre" name="fullName" defaultValue={user.fullName} maxLength={120} className="max-w-sm" />
        <RoleChecks selected={user.roles} />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={rolesPending} aria-busy={rolesPending}>
            {rolesPending ? "Guardando…" : "Guardar"}
          </Button>
          <GuardedCancelButton onDone={onDone}>Cerrar</GuardedCancelButton>
          <Msg state={roles} pending={rolesPending} ok="Guardado. Verá su nuevo menú al recargar el panel." />
        </div>
      </GuardedForm>
      {/* key: tras cambiarla con éxito, el campo se vacía (la clave no queda en pantalla) */}
      <GuardedForm key={pw.ok ? `ok-${pwCount}` : "pw"} action={pwAction} state={pw} className="flex flex-wrap items-end gap-3 border-t border-line pt-4">
        <input type="hidden" name="userId" value={user.id} />
        <PasswordField label="Nueva contraseña" name="password" minLength={12} maxLength={72} autoComplete="new-password" className="w-full sm:w-72" hint="Mínimo 12 caracteres." />
        <Button type="submit" variant="secondary" disabled={pwPending} aria-busy={pwPending}>
          {pwPending ? "Cambiando…" : "Cambiar contraseña"}
        </Button>
        <Msg state={pw} pending={pwPending} ok="Contraseña cambiada." />
      </GuardedForm>
    </div>
  );
}

function ActiveToggle({ user }: { user: StaffUser }) {
  const [pending, start] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [state, setState] = useState<FormState>({});
  if (user.active && !confirming)
    return (
      <Button size="sm" variant="ghost" className="text-danger" onClick={() => setConfirming(true)}>
        Desactivar
      </Button>
    );
  return (
    <span className="flex flex-wrap items-center gap-2 [&>button]:flex-1 xl:[&>button]:flex-none">
      {user.active && <span className="w-full text-xs text-fg-muted xl:w-auto">No podrá entrar y perderá sus roles.</span>}
      <Button
        size="sm"
        variant={user.active ? "danger" : "secondary"}
        disabled={pending}
        onClick={() => start(async () => setState(await setStaffActive(user.id, !user.active)))}
      >
        {pending ? "…" : user.active ? "Sí, desactivar" : "Reactivar"}
      </Button>
      {confirming && (
        <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>
          No
        </Button>
      )}
      {state.error && <span className="text-xs text-danger">{state.error}</span>}
    </span>
  );
}

export function UsersEditor({ users, myId, emptyText, summary }: { users: StaffUser[]; myId: string; emptyText: string; summary?: ReactNode }) {
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-4">
      {editing === "new" ? (
        <section className="rounded-panel bg-surface p-5 ring-1 ring-gold">
          <CreateUserForm onDone={() => setEditing(null)} />
        </section>
      ) : (
        <div className="flex items-center justify-between gap-3">
          {summary ?? <span />}
          <Button className="shrink-0" onClick={() => setEditing("new")}>
            + Nuevo usuario
          </Button>
        </div>
      )}
      {editing === "new" && summary}
      {users.length === 0 && <p className="rounded-panel bg-surface p-6 text-fg-muted ring-1 ring-line">{emptyText}</p>}
      <ul className="flex flex-col gap-3 xl:gap-2">
        {users.map((u) => (
          <li key={u.id} className={editing === u.id ? "rounded-panel bg-surface p-5 ring-1 ring-gold" : "rounded-panel bg-surface p-4 ring-1 ring-line xl:py-2.5"}>
            {/*
              Teléfono: nombre + rol / correo / último acceso / acciones a lo ancho.
              Escritorio ancho: una fila (datos · roles · acciones).
            */}
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 xl:grid-cols-[minmax(0,1fr)_auto_auto] xl:items-center">
              <span className="min-w-0 font-bold">
                {u.fullName || u.email}
                {u.id === myId && <span className="text-sm font-normal text-fg-subtle"> (tú)</span>}
              </span>
              <span className="flex flex-wrap justify-end gap-1 xl:col-start-2 xl:row-start-1 xl:row-span-2">
                {!u.active ? <Badge tone="danger">Desactivado</Badge> : u.roles.length === 0 ? <Badge tone="warning">Sin rol</Badge> : u.roles.map((r) => <Badge key={r} tone={r === "admin" ? "gold" : "neutral"}>{ROLE_LABELS[r]}</Badge>)}
              </span>
              <span className="col-span-2 flex min-w-0 flex-col text-sm text-fg-subtle xl:col-span-1 xl:flex-row xl:gap-x-2">
                <span className="break-all">{u.email}</span>
                <span className="hidden xl:inline" aria-hidden>
                  ·
                </span>
                <span>{u.lastSignInAt ? `Último acceso ${when.format(new Date(u.lastSignInAt))}` : "Nunca ha entrado"}</span>
              </span>
              {u.id !== myId && (
                <span className="col-span-2 mt-2 flex gap-2 xl:col-span-1 xl:col-start-3 xl:row-span-2 xl:row-start-1 xl:mt-0 [&>*]:flex-1 xl:[&>*]:flex-none">
                  {u.active && editing !== u.id && (
                    <Button size="sm" variant="secondary" onClick={() => setEditing(u.id)}>
                      Editar
                    </Button>
                  )}
                  <ActiveToggle user={u} />
                </span>
              )}
            </div>
            {editing === u.id && (
              <div className="mt-5 border-t border-line pt-5">
                <EditUser user={u} onDone={() => setEditing(null)} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
