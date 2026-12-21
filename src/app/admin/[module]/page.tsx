import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ButtonLink } from "@/components/ui/button";
import { PendingFeature } from "@/components/ui/pending-feature";
import { adminModules, getAdminModule } from "@/config/navigation";
import { requireStaff } from "@/lib/auth";
import { ROLE_LABELS } from "@/types/auth";

/**
 * Ruta comodín para módulos aún no construidos. Los módulos listos
 * tienen su propia carpeta (p. ej. admin/biblioteca), que tiene prioridad.
 */
export async function generateStaticParams() {
  return adminModules.filter((m) => m.status === "planned").map((m) => ({ module: m.slug }));
}

export const metadata: Metadata = { title: "Módulo en construcción" };

export default async function AdminModulePage({ params }: PageProps<"/admin/[module]">) {
  const { module: slug } = await params;
  const mod = getAdminModule(slug);
  if (!mod || mod.status === "ready") notFound();
  await requireStaff(mod.roles);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <h1 className="display page-title xl:text-5xl">{mod.label}</h1>
      <PendingFeature title={`Llega en la etapa ${mod.stage}`} action={<ButtonLink href="/admin" variant="secondary">Volver al dashboard</ButtonLink>}>
        <p>{mod.description}</p>
        <p className="mt-3">
          Acceso previsto: <strong className="text-fg">{mod.roles.map((r) => ROLE_LABELS[r]).join(", ")}</strong>.
        </p>
      </PendingFeature>
    </div>
  );
}
