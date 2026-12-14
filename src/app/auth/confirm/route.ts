import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Destino del enlace del correo de recuperación.
 * Acepta las dos formas en que Supabase puede enviarlo:
 *   · ?token_hash=…&type=recovery  (plantilla recomendada: funciona en cualquier dispositivo)
 *   · ?code=…                      (plantilla por defecto: solo en el mismo navegador)
 * Verifica el enlace, abre una sesión temporal y lleva a /cambiar-contrasena.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin, host } = new URL(request.url);
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const code = searchParams.get("code");

  // "next" solo puede apuntar a este mismo sitio (evita redirecciones abiertas)
  const target = URL.parse(searchParams.get("next") ?? "/cambiar-contrasena", origin);
  const next =
    target && ["http:", "https:"].includes(target.protocol) && target.host === host && !target.pathname.startsWith("//")
      ? `${target.pathname}${target.search}`
      : "/cambiar-contrasena";

  const supabase = await createSupabaseServerClient();
  let ok = false;
  if (tokenHash && type) {
    ok = !(await supabase.auth.verifyOtp({ type, token_hash: tokenHash })).error;
  } else if (code) {
    ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  }

  return NextResponse.redirect(new URL(ok ? next : "/recuperar?error=enlace", origin));
}
