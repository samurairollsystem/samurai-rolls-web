# =====================================================================
# Se ejecuta UNA SOLA VEZ: crea la rama "staging" (entorno de pruebas)
# a partir de "main", la sube a GitHub y te deja trabajando en ella.
# Uso: doble clic en "preparar-entorno-pruebas.cmd".
# =====================================================================
$ErrorActionPreference = 'Continue'
Set-Location -LiteralPath $PSScriptRoot

if (-not (Test-Path .git)) {
  Write-Host "Esta carpeta no es un repositorio de Git." -ForegroundColor Red
  exit 1
}

# Cambios sin subir: primero hay que subirlos (o guardarlos) para no mezclarlos.
if (git status --porcelain) {
  Write-Host "Tienes cambios sin subir:" -ForegroundColor Yellow
  git status --short
  Write-Host ""
  Write-Host "Súbelos antes con 'subir-cambios.cmd' (estando en main) y vuelve a ejecutar esto." -ForegroundColor Yellow
  exit 1
}

Write-Host "Trayendo lo último de GitHub..." -ForegroundColor Cyan
git fetch origin
if ($LASTEXITCODE -ne 0) { Write-Host "No se pudo conectar con GitHub." -ForegroundColor Red; exit 1 }

git show-ref --verify --quiet refs/heads/staging
$existeLocal = ($LASTEXITCODE -eq 0)
git show-ref --verify --quiet refs/remotes/origin/staging
$existeRemota = ($LASTEXITCODE -eq 0)

if ($existeLocal) {
  git switch staging
} elseif ($existeRemota) {
  git switch -c staging --track origin/staging
} else {
  # Nueva: parte exactamente de lo que hay hoy en producción.
  git switch main
  git pull --ff-only origin main
  if ($LASTEXITCODE -ne 0) { Write-Host "No se pudo actualizar main. Copia el error de arriba." -ForegroundColor Red; exit 1 }
  git switch -c staging
}
if ($LASTEXITCODE -ne 0) { Write-Host "No se pudo cambiar a la rama staging." -ForegroundColor Red; exit 1 }

git push -u origin staging
if ($LASTEXITCODE -ne 0) { Write-Host "No se pudo subir la rama a GitHub. Copia el error de arriba." -ForegroundColor Red; exit 1 }

Write-Host ""
Write-Host "Listo: estás en la rama 'staging' y ya existe en GitHub." -ForegroundColor Green
Write-Host "Desde ahora 'subir-cambios.cmd' publica en el entorno de pruebas."
Write-Host "Sigue con docs\ENTORNOS.md, paso 2 (Supabase de pruebas) y paso 3 (Vercel)."
