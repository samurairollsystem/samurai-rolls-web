import { BottomNav } from "@/components/layout/bottom-nav";
import { StoreFooter } from "@/components/layout/store-footer";
import { StoreHeader } from "@/components/layout/store-header";

/** Layout de la tienda pública. El grupo (store) no afecta las URLs. */
export default function StoreLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <StoreHeader />
      <main className="flex-1">{children}</main>
      <StoreFooter />
      <BottomNav />
    </>
  );
}
