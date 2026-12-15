"use client";

import { useActionState, useState, useTransition } from "react";
import { TextField, type FormState } from "@/components/admin/form/fields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { StaffUser } from "@/services/admin/users.admin";
import type { StaffRole } from "@/types/auth";
import { createStaffUser, resetStaffPassword, setStaffActive, updateStaffRoles } from "./actions";

const ROLE_OPTIONS: { role: StaffRole; label: string; detail: string }[] = [
  { role: "cashier", label: "Vendedor / Caja", detail: "Pedidos, verificar pagos e impresión." },
  { role: "kitchen", label: "Cocina", detail: "Pedidos en cocina e impresión de comandas." },
  { role: "admin", label: "Administrador", detail: "Todo el panel, incluidos usuarios y ajustes." },
];
const LABEL: Record<StaffRole, string> = { admin: "Administrador", cashier: "Vendedor / Caja", kitchen: "Cocina", driver: "Repartidor" };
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
    <form action={action} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField label="Nombre" name="fullName" required maxLength={120} placeholder="Cajero 1" error={e.fullName} />
        <TextField label="Correo (usuario para entrar)" name="email" type="email" required autoComplete="off" error={e.email} />
        <TextField label="Contraseña inicial" name="password" type="text" required minLength={12} autoComplete="new-password" error={e.password} hint="Mínimo 12 caracteres. Entrégasela en persona; podrá cambiarla." />
      </div>
      <RoleChecks selected={["cashier"]} error={e.roles} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Creando…" : "Crear usuario"}
        </Button>
        <Button variant="ghost" onClick={onDone}>
          Cerrar
        </Button>
        <Msg state={state} pending={pending} ok="Usuario creado. Ya puede entrar con su correo y la contraseña inicial." />
      </div>
    </form>
  );
}

function EditUser({ user, onDone }: { user: StaffUser; onDone: () => void }) {
  const [roles, rolesAction, rolesPending] = useActionState<FormState, FormData>(updateStaffRoles, {});
  const [pw, pwAction, pwPending] = useActionState<FormState, FormData>(resetStaffPassword, {});
  return (
    <div className="flex flex-col gap-5">
      <form action={rolesAction} className="flex flex-col gap-4">
        <input type="hidden" name="userId" value={user.id} />
        <TextField label="Nombre" name="fullName" defaultValue={user.fullName} maxLength={120} className="max-w-sm" />
        <RoleChecks selected={user.roles} />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={rolesPending}>
            {rolesPending ? "Guardando…" : "Guardar"}
          </Button>
          <Button variant="ghost" onClick={onDone}>
            Cerrar
          </Button>
          <Msg state={roles} pending={rolesPending} ok="Guardado. Verá su nuevo menú al recargar el panel." />
        </div>
      </form>
      <form action={pwAction} className="flex flex-wrap items-end gap-3 border-t border-line pt-4">
        <input type="hidden" name="userId" value={user.id} />
        <TextField label="Nueva contraseña" name="password" type="text" minLength={12} autoComplete="new-password" className="w-64" />
        <Button type="submit" variant="secondary" disabled={pwPending}>
          {pwPending ? "Cambiando…" : "Cambiar contraseña"}
        </Button>
        <Msg state={pw} pending={pwPending} ok="Contraseña cambiada." />
      </form>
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
    <span className="flex flex-wrap items-center gap-2">
      {user.active && <span className="text-xs text-fg-muted">No podrá entrar y perderá sus roles.</span>}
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

export function UsersEditor({ users, myId }: { users: StaffUser[]; myId: string }) {
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-4">
      {editing === "new" ? (
        <section className="rounded-panel bg-surface p-5 ring-1 ring-gold">
          <CreateUserForm onDone={() => setEditing(null)} />
        </section>
      ) : (
        <Button className="self-start" onClick={() => setEditing("new")}>
          Nuevo usuario
        </Button>
      )}
      <ul className="flex flex-col gap-3">
        {users.map((u) => (
          <li key={u.id} className={editing === u.id ? "rounded-panel bg-surface p-5 ring-1 ring-gold" : "rounded-panel bg-surface p-4 ring-1 ring-line"}>
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-bold">
                  {u.fullName || u.email}
                  {u.id === myId && <span className="text-sm font-normal text-fg-subtle"> (tú)</span>}
                </span>
                <span className="text-sm text-fg-subtle">
                  {u.email} · {u.lastSignInAt ? `último acceso ${when.format(new Date(u.lastSignInAt))}` : "nunca ha entrado"}
                </span>
              </span>
              <span className="flex flex-wrap gap-1">
                {!u.active ? <Badge tone="danger">Desactivado</Badge> : u.roles.length === 0 ? <Badge tone="warning">Sin rol</Badge> : u.roles.map((r) => <Badge key={r} tone={r === "admin" ? "gold" : "neutral"}>{LABEL[r]}</Badge>)}
              </span>
              {u.id !== myId && (
                <span className="flex flex-wrap gap-2">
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
