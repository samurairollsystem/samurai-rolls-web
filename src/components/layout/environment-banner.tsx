import { getAppEnvironment } from "@/config/environment";

/**
 * Franja que identifica el entorno, en la tienda y en el panel (va en el
 * layout raíz). En producción no se muestra nada.
 *  - pruebas: dorada, para que nadie confunda staging con la tienda real;
 *  - desarrollo: discreta, para saber que es tu PC.
 */
export function EnvironmentBanner() {
  const env = getAppEnvironment();
  if (env === "production") return null;
  const staging = env === "staging";
  return (
    <div
      role="note"
      aria-label={staging ? "Entorno de pruebas" : "Entorno de desarrollo"}
      className={
        staging
          ? "bg-gold px-4 py-1.5 text-center text-xs font-bold uppercase tracking-wide text-on-gold print:hidden"
          : "border-b border-line bg-surface-2 px-4 py-1 text-center text-[11px] font-bold uppercase tracking-wide text-fg-muted print:hidden"
      }
    >
      {staging ? "Entorno de pruebas · los pedidos aquí no son reales" : "Desarrollo local · WhatsApp real bloqueado"}
    </div>
  );
}
