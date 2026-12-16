// Pruebas de la detección de entorno, URLs de seguimiento y política de WhatsApp.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { getStrictAppEnvironment, getAppEnvironment, environmentTitlePrefix, shouldIndex } from "@/config/environment";
import { siteUrl } from "@/config/site-url";
import { getWhatsAppSendPolicy } from "@/integrations/whatsapp/send-policy";

const KEYS = ["APP_ENV", "VERCEL_ENV", "NODE_ENV", "NEXT_PUBLIC_SITE_URL", "VERCEL_PROJECT_PRODUCTION_URL", "VERCEL_BRANCH_URL", "VERCEL_URL", "PORT", "WHATSAPP_ALLOW_NON_PRODUCTION", "WHATSAPP_TEST_RECIPIENTS"];
function setEnv(vars) {
  for (const k of KEYS) delete process.env[k];
  Object.assign(process.env, vars);
}
beforeEach(() => setEnv({}));

test("entorno: Vercel production → production", () => {
  setEnv({ VERCEL_ENV: "production" });
  assert.equal(getStrictAppEnvironment(), "production");
  assert.equal(environmentTitlePrefix(), "");
  assert.equal(shouldIndex(), true);
});

test("entorno: Vercel preview → staging, con [PRUEBAS] y sin indexar", () => {
  setEnv({ VERCEL_ENV: "preview" });
  assert.equal(getStrictAppEnvironment(), "staging");
  assert.equal(environmentTitlePrefix(), "[PRUEBAS] ");
  assert.equal(shouldIndex(), false);
});

test("entorno: next dev local → development", () => {
  setEnv({ NODE_ENV: "development" });
  assert.equal(getStrictAppEnvironment(), "development");
  assert.equal(environmentTitlePrefix(), "[DEV] ");
});

test("entorno: APP_ENV desconocido → ambiguo (null) y se muestra como pruebas", () => {
  setEnv({ APP_ENV: "prod", VERCEL_ENV: "production" });
  assert.equal(getStrictAppEnvironment(), null);
  assert.equal(getAppEnvironment(), "staging");
  assert.equal(shouldIndex(), false);
});

test("entorno: forzar production dentro de un Preview → ambiguo", () => {
  setEnv({ APP_ENV: "production", VERCEL_ENV: "preview" });
  assert.equal(getStrictAppEnvironment(), null);
});

test("entorno: APP_ENV=staging local fuerza pruebas", () => {
  setEnv({ APP_ENV: "staging", NODE_ENV: "development" });
  assert.equal(getStrictAppEnvironment(), "staging");
});

test("siteUrl: producción usa NEXT_PUBLIC_SITE_URL o el dominio productivo", () => {
  setEnv({ VERCEL_ENV: "production", VERCEL_PROJECT_PRODUCTION_URL: "samurai-rolls-web.vercel.app" });
  assert.equal(siteUrl(), "https://samurai-rolls-web.vercel.app");
  setEnv({ VERCEL_ENV: "production", NEXT_PUBLIC_SITE_URL: "https://samurairolls.com/", VERCEL_PROJECT_PRODUCTION_URL: "samurai-rolls-web.vercel.app" });
  assert.equal(siteUrl(), "https://samurairolls.com");
});

test("siteUrl: Preview usa la URL de la rama y NUNCA el dominio de producción", () => {
  setEnv({ VERCEL_ENV: "preview", VERCEL_PROJECT_PRODUCTION_URL: "samurai-rolls-web.vercel.app", VERCEL_BRANCH_URL: "samurai-rolls-web-git-staging.vercel.app", VERCEL_URL: "samurai-rolls-web-abc123.vercel.app" });
  assert.equal(siteUrl(), "https://samurai-rolls-web-git-staging.vercel.app");
  // Aunque NEXT_PUBLIC_SITE_URL apunte por error a producción
  setEnv({ VERCEL_ENV: "preview", NEXT_PUBLIC_SITE_URL: "https://samurai-rolls-web.vercel.app", VERCEL_PROJECT_PRODUCTION_URL: "samurai-rolls-web.vercel.app", VERCEL_URL: "samurai-rolls-web-abc123.vercel.app" });
  assert.equal(siteUrl(), "https://samurai-rolls-web-abc123.vercel.app");
  // Un dominio propio de pruebas sí se respeta
  setEnv({ VERCEL_ENV: "preview", NEXT_PUBLIC_SITE_URL: "https://samurai-rolls-pruebas.vercel.app", VERCEL_PROJECT_PRODUCTION_URL: "samurai-rolls-web.vercel.app" });
  assert.equal(siteUrl(), "https://samurai-rolls-pruebas.vercel.app");
});

test("siteUrl: desarrollo usa localhost (con PORT) o la URL local configurada", () => {
  setEnv({ NODE_ENV: "development" });
  assert.equal(siteUrl(), "http://localhost:3000");
  setEnv({ NODE_ENV: "development", PORT: "4000" });
  assert.equal(siteUrl(), "http://localhost:4000");
});

test("WhatsApp: producción envía", () => {
  setEnv({ VERCEL_ENV: "production" });
  assert.equal(getWhatsAppSendPolicy().mode, "live");
});

test("WhatsApp: pruebas y desarrollo bloqueados por defecto", () => {
  setEnv({ VERCEL_ENV: "preview" });
  assert.equal(getWhatsAppSendPolicy().mode, "blocked");
  setEnv({ NODE_ENV: "development" });
  assert.equal(getWhatsAppSendPolicy().mode, "blocked");
});

test("WhatsApp: el permiso sin destinatarios autorizados sigue bloqueado", () => {
  setEnv({ VERCEL_ENV: "preview", WHATSAPP_ALLOW_NON_PRODUCTION: "1" });
  assert.equal(getWhatsAppSendPolicy().mode, "blocked");
  setEnv({ VERCEL_ENV: "preview", WHATSAPP_ALLOW_NON_PRODUCTION: "true", WHATSAPP_TEST_RECIPIENTS: "584140000000" });
  assert.equal(getWhatsAppSendPolicy().mode, "blocked", "solo «1» exacto lo habilita");
});

test("WhatsApp: modo prueba solo con permiso explícito + lista", () => {
  setEnv({ VERCEL_ENV: "preview", WHATSAPP_ALLOW_NON_PRODUCTION: "1", WHATSAPP_TEST_RECIPIENTS: "+58 414-000-0000, 584121111111" });
  const p = getWhatsAppSendPolicy();
  assert.equal(p.mode, "test");
  assert.ok(p.recipients.has("584140000000"));
  assert.ok(p.recipients.has("584121111111"));
});

test("WhatsApp: configuración ambigua → bloqueado", () => {
  setEnv({ APP_ENV: "production", VERCEL_ENV: "preview" });
  assert.equal(getWhatsAppSendPolicy().mode, "blocked");
});
