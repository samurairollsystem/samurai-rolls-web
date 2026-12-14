import { ButtonLink } from "@/components/ui/button";
import { PendingFeature } from "@/components/ui/pending-feature";

export const metadata = { title: "Sin acceso" };

export default function NoAccessPage() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <PendingFeature title="Tu rol no tiene acceso a esta sección" action={<ButtonLink href="/admin">Volver al dashboard</ButtonLink>}>
        <p>Si necesitas entrar aquí, pide a un administrador que cambie tu rol.</p>
      </PendingFeature>
    </div>
  );
}
