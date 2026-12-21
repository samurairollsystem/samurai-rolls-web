import type { Metadata } from "next";
import { SectionTabs } from "@/components/admin/section-tabs";
import { requireStaff } from "@/lib/auth";
import { listAdminBanners } from "@/services/admin/catalog.admin";
import { listMediaAssets } from "@/services/admin/media.admin";
import { BannersEditor } from "./banners-editor";

export const metadata: Metadata = { title: "Banners" };

export default async function BannersPage() {
  const staff = await requireStaff(["admin"]);
  const [banners, assets] = await Promise.all([listAdminBanners(), listMediaAssets()]);
  return (
    <div className="mx-auto flex max-w-5xl xl:max-w-6xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="display page-title xl:text-5xl">Biblioteca multimedia</h1>
        <p className="max-w-[60ch] text-fg-muted">Banners de la página de inicio: imagen, texto y botón.</p>
      </header>
      <SectionTabs section="biblioteca" roles={staff.roles} />
      <BannersEditor banners={banners} assets={assets} />
    </div>
  );
}
