import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ButtonLink } from "@/components/ui/button";
import { PendingFeature } from "@/components/ui/pending-feature";
import { adminModules, getAdminModule } from "@/config/navigation";
import { ROLE_LABELS } from "@/types/auth";

/**
 * Ruta comodín para módulos aún no construidos.
 * Cuando un módulo se implemente, se crea su carpeta propia
 * (p. ej. src/app/admin/pedidos/page.tsx), que tiene prioridad
 * sobre esta ruta dinámica, y se marca status: "ready" en la config.
 */
export async function generateStaticParams() {
  return adminModules.map((m) => ({ module: m.slug }));
}

export async function generateMetadata({ params }: PageProps<"/admin/[module]">): Promise<Metadata> {
  const { module: slug } = await params;
  return { title: getAdminModule(slug)?.label ?? "Módulo" };
}

export default async function AdminModulePage({ params }: PageProps<"/admin/[module]">) {
  const { module: slug } = await params;
  const mod = getAdminModule(slug);
  if (!mod) notFound();

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <h1 className="font-display text-4xl font-medium text-ink">{mod.label}</h1>
      <PendingFeature title="Módulo en construcción" action={<ButtonLink href="/admin" variant="secondary">Volver al dashboard</ButtonLink>}>
        <p>{mod.description}</p>
        <p className="mt-3">
          Acceso previsto: <strong className="text-ink">{mod.roles.map((r) => ROLE_LABELS[r]).join(", ")}</strong>.
        </p>
      </PendingFeature>
    </div>
  );
}
