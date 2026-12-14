# =====================================================================
# Sube los cambios del proyecto a GitHub. Vercel publica la nueva versión.
# Uso: doble clic en "subir-cambios.cmd" (o ejecutar este archivo).
# =====================================================================
$ErrorActionPreference = 'Continue'
Set-Location -LiteralPath $PSScriptRoot

if (-not (Test-Path .git)) {
  Write-Host "Esta carpeta no es un repositorio de Git." -ForegroundColor Red
  exit 1
}

Write-Host ""
Write-Host "== Cambios pendientes ==" -ForegroundColor Cyan
git status --short
if (-not (git status --porcelain)) {
  Write-Host "No hay cambios para subir." -ForegroundColor Yellow
  exit 0
}

git add -A

# Seguro: nunca subir archivos de entorno con claves (.env, .env.local...)
$secretos = git diff --cached --name-only | Where-Object { $_ -match '(^|/)\.env' -and $_ -notmatch '\.env\.example$' }
if ($secretos) {
  git reset -q
  Write-Host ""
  Write-Host "DETENIDO: se iba a subir un archivo con claves:" -ForegroundColor Red
  $secretos | ForEach-Object { Write-Host "  $_" -ForegroundColor Red }
  Write-Host "No se subió nada. Revisa el archivo .gitignore."
  exit 1
}

Write-Host ""
$mensaje = Read-Host "Describe el cambio (Enter para usar uno automático)"
if ([string]::IsNullOrWhiteSpace($mensaje)) {
  $mensaje = "Actualización " + (Get-Date -Format 'yyyy-MM-dd HH:mm')
}

git commit -m $mensaje
if ($LASTEXITCODE -ne 0) {
  Write-Host "No se pudo crear el commit. Copia el mensaje de arriba." -ForegroundColor Red
  exit 1
}

git push
if ($LASTEXITCODE -ne 0) {
  Write-Host ""
  Write-Host "No se pudo subir a GitHub. Copia el mensaje de error de arriba." -ForegroundColor Red
  exit 1
}

Write-Host ""
Write-Host "Listo: cambios subidos a GitHub. Vercel publicará la nueva versión en 1-2 minutos." -ForegroundColor Green
