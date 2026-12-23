@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js tapilmadi. https://nodejs.org saytindan qurun. & pause & exit /b)
start "" cmd /c "timeout /t 2 >nul & start http://localhost:3000"
node server.mjs
pause
