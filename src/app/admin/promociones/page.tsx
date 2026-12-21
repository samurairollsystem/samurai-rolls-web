import type { Metadata } from "next";
import { SectionTabs } from "@/components/admin/section-tabs";
import { requireStaff } from "@/lib/auth";
import { listAdminProducts, listAdminPromotions } from "@/services/admin/catalog.admin";
import { listMediaAssets } from "@/services/admin/media.admin";
import { PromotionsEditor } from "./promotions-editor";

export const metadata: Metadata = { title: "Promociones" };

export default async function PromotionsPage() {
  const staff = await requireStaff(["admin"]);
  const [promotions, products, assets] = await Promise.all([listAdminPromotions(), listAdminProducts(), listMediaAssets()]);
  return (
    <div className="mx-auto flex max-w-5xl xl:max-w-6xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="display page-title xl:text-5xl">Productos</h1>
        <p className="max-w-[60ch] text-fg-muted">Promociones con fechas de inicio y fin, imagen y los platos que incluyen.</p>
      </header>
      <SectionTabs section="productos" roles={staff.roles} />
      <PromotionsEditor promotions={promotions} products={products.filter((p) => p.isActive)} assets={assets} />
    </div>
  );
}
