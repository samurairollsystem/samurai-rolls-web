import { getAppEnvironment } from "@/config/environment";

/**
 * Franja visible en el entorno de pruebas, en la tienda y en el panel,
 * para que nadie confunda staging con la tienda real. En producción y en
 * local no se muestra nada.
 */
export function EnvironmentBanner() {
  if (getAppEnvironment() !== "staging") return null;
  return (
    <div
      role="status"
      className="bg-gold px-4 py-1.5 text-center text-xs font-bold tracking-wide text-on-gold uppercase print:hidden"
    >
      Entorno de pruebas · los pedidos aquí no son reales
    </div>
  );
}
