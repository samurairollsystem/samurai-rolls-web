import type { Metadata } from "next";
import { MediaLibrary } from "@/components/admin/media/media-library";
import { requireStaff } from "@/lib/auth";
import { SectionTabs } from "@/components/admin/section-tabs";
import { listMediaAssets } from "@/services/admin/media.admin";

export const metadata: Metadata = { title: "Biblioteca multimedia" };

export default async function MediaLibraryPage() {
  const staff = await requireStaff(["admin"]);
  const assets = await listMediaAssets();

  return (
    <div className="mx-auto flex max-w-6xl xl:max-w-7xl flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="display page-title xl:text-5xl">Biblioteca multimedia</h1>
        <p className="max-w-[64ch] text-fg-muted">
          Todas las imágenes de la tienda salen de aquí. Al sustituir una imagen, cambia a la vez en todos los lugares donde se usa,
          sin publicar de nuevo la web. Las imágenes en uso no se pueden eliminar.
        </p>
      </header>
      <SectionTabs section="biblioteca" roles={staff.roles} />
      <MediaLibrary initialAssets={assets} />
    </div>
  );
}
