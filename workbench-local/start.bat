@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required to start the workbench.
  pause
  exit /b 1
)
set "WORKBENCH_PORT=3015"
set "WORKBENCH_LOCAL_SIGNUP=1"
netstat -ano -p tcp | findstr /C:"127.0.0.1:3015" | findstr /C:"LISTENING" >nul
if not errorlevel 1 goto open
if not defined GEMINI_API_KEY if not exist ".env" echo [Notice] AI key is not configured on this server. Ask the workbench administrator.
if not exist ".video-private\youtube-web-client.json" if not exist ".video-private\youtube-desktop-client.json" echo [Notice] YouTube connect needs a local desktop or Web OAuth client config.
start "Local Workbench" /min node server.js
timeout /t 2 /nobreak >nul
:open
start "" "http://127.0.0.1:3015/"
