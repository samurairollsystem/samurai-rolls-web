import { z } from "zod";

/**
 * Limpia un valor copiado de .env: quita espacios, saltos de línea y
 * comillas alrededor ("valor" o 'valor'), un error frecuente al pegarlo en Vercel.
 */
export function cleanEnv(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  const v = value.trim().replace(/^(["'])(.*)\1$/, "$2").trim();
  return v === "" ? undefined : v;
}

/**
 * Variables de entorno públicas (seguras para el navegador).
 * Solo la URL del proyecto y la clave *publicable* de Supabase.
 * La clave secreta NUNCA lleva prefijo NEXT_PUBLIC_.
 */
const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z
    .url({ error: "no es una dirección válida" })
    .refine((v) => /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(v) || v.startsWith("http://"), {
      error: "debe tener la forma https://TU-PROYECTO.supabase.co (sin rutas al final)",
    })
    .transform((v) => v.replace(/\/$/, "")),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z
    .string({ error: "falta" })
    .min(20, { error: "es demasiado corta" })
    .refine((v) => !v.startsWith("sb_secret_"), { error: "es la clave SECRETA: aquí va la publicable (sb_publishable_…)" }),
});

export type PublicEnv = z.infer<typeof publicSchema>;

function readPublic() {
  // Next.js reemplaza process.env.NEXT_PUBLIC_* al compilar: se leen con su nombre literal.
  return publicSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_URL),
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
  });
}

/**
 * Devuelve el entorno validado o `null` si Supabase aún no está configurado.
 * Sin Supabase, la tienda funciona con datos de demostración.
 */
export function getPublicEnv(): PublicEnv | null {
  const parsed = readPublic();
  return parsed.success ? parsed.data : null;
}

/**
 * Diagnóstico para la pantalla de conexión: QUÉ variable falla y por qué.
 * Nunca incluye los valores.
 */
export function describePublicEnvProblems(): string[] {
  const parsed = readPublic();
  if (parsed.success) return [];
  return parsed.error.issues.map((i) => {
    const name = String(i.path[0]);
    const missing = i.code === "invalid_type" || i.message === "falta";
    return `${name}: ${missing ? "no está definida en este entorno" : i.message}`;
  });
}

export function requirePublicEnv(): PublicEnv {
  const env = getPublicEnv();
  if (!env) {
    throw new Error(
      "Supabase no está configurado. Copia .env.example a .env.local y completa NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
    );
  }
  return env;
}

/**
 * Variables SOLO de servidor. Nunca llevan prefijo NEXT_PUBLIC_, así
 * Next.js no las incluye en el código del navegador.
 */
const serverSchema = z.object({
  SUPABASE_SECRET_KEY: z
    .string()
    .refine((v) => v.startsWith("sb_secret_") || v.startsWith("eyJ"), "No parece una clave secreta de Supabase.")
    .optional(),
  /** Token de un solo uso para crear el primer administrador en /setup */
  SETUP_TOKEN: z.string().min(24, "SETUP_TOKEN debe tener al menos 24 caracteres.").optional(),
});

export type ServerEnv = z.infer<typeof serverSchema>;

export function getServerEnv(): ServerEnv | null {
  if (typeof window !== "undefined") throw new Error("getServerEnv() solo se usa en el servidor.");
  const parsed = serverSchema.safeParse({
    SUPABASE_SECRET_KEY: cleanEnv(process.env.SUPABASE_SECRET_KEY),
    SETUP_TOKEN: cleanEnv(process.env.SETUP_TOKEN),
  });
  return parsed.success ? parsed.data : null;
}
