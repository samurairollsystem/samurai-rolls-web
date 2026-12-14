"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { getPublicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ResetRequestState = { sent?: boolean; error?: string };

/** Origen del sitio que hace la solicitud (localhost en desarrollo, el dominio en producción). */
async function siteOrigin(): Promise<string | null> {
  const h = await headers();
  const origin = h.get("origin");
  if (origin && /^https?:\/\/[^/]+$/.test(origin)) return origin;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) return null;
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/**
 * Envía el correo de recuperación. La respuesta es SIEMPRE la misma,
 * exista o no la cuenta: así nadie puede averiguar qué correos están registrados.
 */
export async function requestPasswordReset(_prev: ResetRequestState, formData: FormData): Promise<ResetRequestState> {
  if (!getPublicEnv()) return { error: "Supabase aún no está conectado." };

  const parsed = z.email().safeParse(String(formData.get("email") ?? "").trim());
  if (!parsed.success) return { error: "Escribe un correo válido." };

  const origin = await siteOrigin();
  if (!origin) return { error: "No se pudo determinar la dirección del sitio." };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, {
    redirectTo: `${origin}/auth/confirm?next=/cambiar-contrasena`,
  });

  // Supabase limita los envíos por hora: ese es el único error que se muestra
  if (error && error.status === 429) {
    return { error: "Se enviaron demasiados correos. Espera unos minutos e inténtalo de nuevo." };
  }
  return { sent: true };
}
