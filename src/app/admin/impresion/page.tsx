import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { getSiteSettings } from "@/services/site.service";
import { PrintStation } from "./print-station";

export const metadata: Metadata = { title: "Impresión" };

export default async function PrintPage() {
  await requireStaff(["admin", "cashier", "kitchen"]);
  const settings = await getSiteSettings();

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-8 xl:max-w-6xl">
      <header className="flex flex-col gap-2">
        <h1 className="display text-6xl xl:text-5xl">Impresión</h1>
        <p className="max-w-[64ch] text-fg-muted">Comandas de cocina y comprobantes en tu impresora térmica, desde el navegador.</p>
      </header>

      <PrintStation businessName={settings.businessName} />

      <details className="rounded-panel bg-surface p-5 ring-1 ring-line sm:p-6">
        <summary className="cursor-pointer font-bold">Cómo dejarla imprimiendo sola, sin ventana de confirmación</summary>
        <ol className="mt-4 flex list-decimal flex-col gap-2 pl-5 text-sm text-fg-muted">
          <li>Instala la impresora térmica en Windows y márcala como <strong className="text-fg">impresora predeterminada</strong>.</li>
          <li>
            En sus <em>Preferencias de impresión</em>, elige el papel de 58 u 80 mm y pon márgenes en cero. Elige el mismo ancho arriba en esta página.
          </li>
          <li>
            Crea un acceso directo de Google Chrome y, en <em>Propiedades → Destino</em>, agrega al final: <code className="text-gold">--kiosk-printing</code>
          </li>
          <li>Abre el panel con ese acceso directo, entra aquí y pulsa «Activar impresión automática». Cada comanda sale directo, sin diálogo.</li>
          <li>Sin ese paso también funciona, pero Chrome mostrará el diálogo de impresión y tendrás que pulsar «Imprimir» cada vez.</li>
        </ol>
      </details>
    </div>
  );
}
