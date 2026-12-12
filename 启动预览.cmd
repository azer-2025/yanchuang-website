@echo off
cd /d "%~dp0"
node scripts/local.cjs
if errorlevel 1 pause
