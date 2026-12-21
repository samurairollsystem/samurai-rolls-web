import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { listMediaAssets } from "@/services/admin/media.admin";
import { getSiteSettings } from "@/services/site.service";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Marca y contacto" };

export default async function SettingsPage() {
  await requireStaff(["admin"]);
  const [settings, assets] = await Promise.all([getSiteSettings(), listMediaAssets()]);

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8 xl:max-w-6xl">
      <header className="flex flex-col gap-2">
        <h1 className="display page-title xl:text-5xl">Marca y contacto</h1>
        <p className="max-w-[64ch] text-fg-muted">
          Logotipo, favicon, portada y datos de contacto. Los cambios se publican en la tienda al guardar.
        </p>
      </header>
      <SettingsForm settings={settings} assets={assets} />
    </div>
  );
}
