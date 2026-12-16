@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>&1 || goto missing
if not exist node_modules\vite\bin\vite.js (
  call npx.cmd --yes pnpm@10.12.4 install --frozen-lockfile || goto failed
)
if not exist server\node_modules\@embedded-postgres\windows-x64\native\bin\postgres.exe (
  call npm.cmd ci --prefix server --include=optional --no-audit --no-fund || goto failed
)
node scripts/local.cjs
if errorlevel 1 goto failed
exit /b 0
:missing
echo Install Node.js 22 x64 for Windows first.
:failed
pause
exit /b 1
