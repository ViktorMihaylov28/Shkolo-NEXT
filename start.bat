@echo off
cd /d "%~dp0"
echo Stopping old processes...
taskkill /f /im node.exe >nul 2>&1
timeout /t 2 /nobreak >nul
echo Starting School Hub Connect...
echo.
echo 1. Backend (port 3001)...
start "SchoolHub-Server" /MIN node server/index.js
timeout /t 3 /nobreak >nul
echo 2. Frontend (port 5173)...
start "SchoolHub-Client" /MIN npm.cmd run dev
timeout /t 5 /nobreak >nul
cls
echo ============================================
echo    School Hub Connect
echo ============================================
echo.
echo    Frontend: http://localhost:5173
echo    Backend:  http://localhost:3001/health
echo.
echo    Login: mitev@gmail.com / admin123
echo.
echo ============================================
echo.
pause
