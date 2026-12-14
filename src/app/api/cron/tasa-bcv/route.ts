import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { refreshOfficialRate } from "@/services/exchange-rate.service";

/**
 * Servicio programado de Vercel (vercel.json → crons): registra la tasa
 * oficial del BCV una vez al día. Vercel envía «Authorization: Bearer
 * <CRON_SECRET>»; sin esa variable configurada, la ruta no hace nada.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  const given = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const authorized =
    !!secret && secret.length >= 16 && given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
  if (!authorized) return Response.json({ ok: false }, { status: 401 });

  const result = await refreshOfficialRate();
  return Response.json({ ok: result.status !== "error", ...result }, { status: result.status === "error" ? 502 : 200 });
}
