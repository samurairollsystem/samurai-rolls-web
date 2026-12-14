import { z } from "zod";

/**
 * Variables de entorno públicas (seguras para el navegador).
 * Solo la URL del proyecto y la clave *publicable* de Supabase.
 * La clave secreta / service_role NUNCA lleva prefijo NEXT_PUBLIC_.
 */
const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(20),
});

export type PublicEnv = z.infer<typeof publicSchema>;

/**
 * Devuelve el entorno validado o `null` si Supabase aún no está configurado.
 * Durante la Fase 1 la app funciona con datos de demostración sin Supabase.
 */
export function getPublicEnv(): PublicEnv | null {
  const parsed = publicSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
  return parsed.success ? parsed.data : null;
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
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY || undefined,
    SETUP_TOKEN: process.env.SETUP_TOKEN || undefined,
  });
  return parsed.success ? parsed.data : null;
}
