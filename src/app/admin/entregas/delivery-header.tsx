import type { ReactNode } from "react";
import { SectionTabs } from "@/components/admin/section-tabs";
import { EngineNotice } from "@/components/admin/delivery/delivery-ui";
import type { StaffRole } from "@/types/auth";

/** Cabecera común de las páginas de Entregas: título, pestañas y estado del motor. */
export function DeliveryHeader({ title, description, roles, engineEnabled, actions }: { title: string; description: string; roles: StaffRole[]; engineEnabled: boolean | null; actions?: ReactNode }) {
  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="display page-title xl:text-5xl">{title}</h1>
          <p className="max-w-[70ch] text-fg-muted">{description}</p>
        </div>
        {actions}
      </header>
      <SectionTabs section="entregas" roles={roles} />
      {engineEnabled !== null && <EngineNotice enabled={engineEnabled} />}
    </>
  );
}

export const PAGE = "mx-auto flex max-w-5xl flex-col gap-6 xl:max-w-7xl xl:gap-5";
