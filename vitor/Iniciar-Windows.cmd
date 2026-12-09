@echo off
cd /d "%~dp0"
where node >nul 2>&1 || (echo Instale o Node.js 24 LTS e abra este arquivo novamente. & pause & exit /b 1)
start "" http://localhost:8787
node server.mjs
pause
