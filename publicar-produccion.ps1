# =====================================================================
# Pasa a la TIENDA REAL lo que ya probaste en el entorno de pruebas.
#   1. Comprueba que no haya cambios sin subir y que estés en "staging".
#   2. Ejecuta las verificaciones (lint, tipos, pruebas de BD y build).
#   3. Muestra qué commits saldrán y pide confirmación.
#   4. Une "staging" en "main" y lo sube: Vercel publica producción.
#   5. Te devuelve a "staging", al día con "main".
# Uso: doble clic en "publicar-produccion.cmd".
# =====================================================================
$ErrorActionPreference = 'Continue'
Set-Location -LiteralPath $PSScriptRoot

function Fallo($texto) {
  Write-Host ""
  Write-Host $texto -ForegroundColor Red
  exit 1
}

if (-not (Test-Path .git)) { Fallo "Esta carpeta no es un repositorio de Git." }

$rama = (git rev-parse --abbrev-ref HEAD).Trim()
if ($rama -ne 'staging') {
  Fallo "Debes estar en la rama 'staging' (ahora estás en '$rama'). Ejecuta: git switch staging"
}
if (git status --porcelain) {
  git status --short
  Fallo "Tienes cambios sin subir. Súbelos primero con 'subir-cambios.cmd' y pruébalos en staging."
}

Write-Host "Trayendo lo último de GitHub..." -ForegroundColor Cyan
git fetch origin
if ($LASTEXITCODE -ne 0) { Fallo "No se pudo conectar con GitHub." }

git pull --ff-only origin staging
if ($LASTEXITCODE -ne 0) { Fallo "Tu 'staging' no coincide con GitHub. Copia el error de arriba." }

$pendientes = git log --oneline origin/main..staging
if (-not $pendientes) {
  Write-Host "No hay nada nuevo: producción ya tiene todo lo de staging." -ForegroundColor Yellow
  exit 0
}

Write-Host ""
Write-Host "== Verificando el código (tarda 1-2 minutos) ==" -ForegroundColor Cyan
npm run check
if ($LASTEXITCODE -ne 0) { Fallo "DETENIDO: las verificaciones fallaron. Nada se publicó en producción." }

Write-Host ""
Write-Host "== Esto saldrá a la TIENDA REAL ==" -ForegroundColor Cyan
$pendientes | ForEach-Object { Write-Host "  $_" }
Write-Host ""
Write-Host "Antes de seguir, confirma que:" -ForegroundColor Yellow
Write-Host "  - Lo probaste en el entorno de pruebas y funciona." -ForegroundColor Yellow
Write-Host "  - Si hay SQL nuevo en supabase\deploy, ya lo ejecutaste en la base de PRODUCCIÓN." -ForegroundColor Yellow
$ok = Read-Host "Escribe SI para publicar (Enter cancela)"
if ($ok -cne 'SI') {
  Write-Host "Cancelado. Nada se publicó." -ForegroundColor Yellow
  exit 0
}

git switch main
if ($LASTEXITCODE -ne 0) { Fallo "No se pudo cambiar a 'main'." }

git pull --ff-only origin main
if ($LASTEXITCODE -ne 0) { git switch staging; Fallo "No se pudo actualizar 'main'. Copia el error de arriba." }

git merge --no-edit staging
if ($LASTEXITCODE -ne 0) {
  git merge --abort
  git switch staging
  Fallo "Hubo un conflicto al unir staging con main. No se publicó nada. Pégale el error a Claude."
}

git push origin main
if ($LASTEXITCODE -ne 0) { git switch staging; Fallo "No se pudo subir 'main' a GitHub. Copia el error de arriba." }

# Deja staging igual que main para empezar el siguiente cambio desde ahí.
git switch staging
git merge --ff-only main
git push origin staging

Write-Host ""
Write-Host "Publicado: Vercel actualizará la tienda real en 1-2 minutos." -ForegroundColor Green
Write-Host "Revisa en Vercel > Deployments que el de 'main' quede en Ready." -ForegroundColor Green
Write-Host "Si algo sale mal: Deployments > el anterior > ... > Promote to Production (vuelve atrás al instante)."
