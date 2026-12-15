import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { getPublicEnv } from "@/lib/env";

/**
 * Proxy (antes "middleware"): refresca la sesión de Supabase y protege
 * /admin. Es solo la primera barrera: cada página y cada acción del panel
 * vuelve a verificar el rol en servidor, y RLS lo aplica en la base de datos.
 */
export async function proxy(request: NextRequest) {
  const env = getPublicEnv();
  // Sin Supabase configurado, el panel muestra la guía de conexión.
  if (!env) return NextResponse.next();
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // getUser() valida el token contra Supabase Auth (no confía en la cookie a ciegas).
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname, search } = request.nextUrl;
  if (pathname.startsWith("/admin") && !user) {
    const login = request.nextUrl.clone();
    login.pathname = "/login";
    login.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(login);
  }

  // Con sesión abierta, /login lleva directo al panel: no se vuelve a pedir
  // correo y clave al regresar de la tienda. (Si viene con ?error=, es que
  // el panel la rechazó por rol o permisos: se muestra el mensaje.)
  if (pathname === "/login" && user && !request.nextUrl.searchParams.has("error")) {
    const next = request.nextUrl.searchParams.get("next");
    const safe = next && next.startsWith("/admin") && !next.startsWith("//") ? next : "/admin";
    const target = new URL(safe, request.nextUrl.origin);
    const redirect = NextResponse.redirect(target);
    // Conserva las cookies de sesión que Supabase haya renovado en este paso
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  }

  return response;
}

export const config = {
  matcher: ["/admin/:path*", "/login", "/cambiar-contrasena", "/auth/:path*"],
};
