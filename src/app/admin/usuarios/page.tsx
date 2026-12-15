import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { getServerEnv } from "@/lib/env";
import { listStaffUsers } from "@/services/admin/users.admin";
import { UsersEditor } from "./users-editor";

export const metadata: Metadata = { title: "Usuarios" };

export default async function UsersPage() {
  const staff = await requireStaff(["admin"]);
  if (!getServerEnv()?.SUPABASE_SECRET_KEY) {
    return <p className="mx-auto max-w-3xl rounded-panel bg-warning-soft p-6 text-warning">Falta SUPABASE_SECRET_KEY en las variables del servidor: sin ella no se pueden administrar usuarios.</p>;
  }
  const users = await listStaffUsers();
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="display text-6xl">Usuarios</h1>
        <p className="max-w-[64ch] text-fg-muted">
          Crea las cuentas del personal y elige su rol: cada persona solo ve las funciones de su rol. Desactivar una cuenta le quita el acceso sin borrar su historial.
        </p>
      </header>
      <UsersEditor users={users} myId={staff.userId} />
    </div>
  );
}
