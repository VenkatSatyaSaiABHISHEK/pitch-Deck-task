$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting PitchDeck AI (Backend :8000 + Frontend :3000)..." -ForegroundColor Cyan

$BackendPython = Join-Path $Root "backend\.venv\Scripts\python.exe"
if (-not (Test-Path $BackendPython)) {
    Write-Error "Backend virtual environment not found at $BackendPython. Run 'python -m venv backend/.venv' and install backend/requirements.txt first."
    exit 1
}

$backendProc = Start-Process -FilePath $BackendPython `
    -ArgumentList "-m", "uvicorn", "app.main:app", "--port", "8000" `
    -WorkingDirectory (Join-Path $Root "backend") `
    -NoNewWindow -PassThru

$frontendScript = if (Test-Path (Join-Path $Root "frontend\.next\BUILD_ID")) { "start" } else { "dev" }
$frontendProc = Start-Process -FilePath "npm.cmd" `
    -ArgumentList "run", $frontendScript `
    -WorkingDirectory (Join-Path $Root "frontend") `
    -NoNewWindow -PassThru

Write-Host "Backend PID: $($backendProc.Id) | Frontend PID: $($frontendProc.Id)" -ForegroundColor Green
Write-Host "Frontend URL: http://localhost:3000" -ForegroundColor Green
Write-Host "Backend API:  http://localhost:8000/docs" -ForegroundColor Green
Write-Host "Press Ctrl+C to stop both services." -ForegroundColor Yellow

try {
    while (-not $backendProc.HasExited -and -not $frontendProc.HasExited) {
        Start-Sleep -Seconds 1
    }
}
finally {
    if (-not $backendProc.HasExited) { Stop-Process -Id $backendProc.Id -Force -ErrorAction SilentlyContinue }
    if (-not $frontendProc.HasExited) { Stop-Process -Id $frontendProc.Id -Force -ErrorAction SilentlyContinue }
    Write-Host "PitchDeck AI stopped." -ForegroundColor Cyan
}
