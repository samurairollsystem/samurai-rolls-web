import { describePublicEnvProblems } from "@/lib/env";

/**
 * Guía para conectar Supabase. El panel no se abre sin autenticación:
 * mientras Supabase no esté configurado, solo se muestra esta guía.
 */
export function SetupNotice({ compact = false }: { compact?: boolean }) {
  const problems = describePublicEnvProblems();
  return (
    <div className="flex flex-col gap-4 rounded-panel border border-warning/40 bg-warning-soft p-6 text-sm leading-relaxed">
      <h2 className="display text-3xl text-warning">Conecta Supabase para abrir el panel</h2>
      <p className="text-fg">
        El panel y la biblioteca multimedia necesitan la base de datos. Mientras tanto, la tienda muestra contenido de
        demostración.
      </p>
      {problems.length > 0 && (
        <div className="rounded-control bg-bg/60 p-3">
          <p className="font-bold text-fg">Lo que falta en este entorno:</p>
          <ul className="mt-1 list-disc pl-5 font-mono text-xs text-fg-muted">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-fg-subtle">
            En Vercel: Settings → Environment Variables (marca Production) y luego Deployments → Redeploy.
          </p>
        </div>
      )}
      {!compact && (
        <ol className="flex list-decimal flex-col gap-2 pl-5 text-fg-muted">
          <li>Crea un proyecto gratuito en supabase.com.</li>
          <li>
            En <strong className="text-fg">SQL Editor</strong>, ejecuta en orden los archivos de{" "}
            <code className="text-fg">supabase/migrations</code> (y, si quieres datos de ejemplo,{" "}
            <code className="text-fg">supabase/seed.sql</code>).
          </li>
          <li>
            Agrega <code className="text-fg">NEXT_PUBLIC_SUPABASE_URL</code> y{" "}
            <code className="text-fg">NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> en <code>.env.local</code> y en Vercel →
            Settings → Environment Variables. Luego vuelve a desplegar.
          </li>
          <li>
            Crea tu usuario en Authentication → Users y dale rol de administrador (instrucciones en{" "}
            <code className="text-fg">docs/SUPABASE.md</code>).
          </li>
        </ol>
      )}
    </div>
  );
}
