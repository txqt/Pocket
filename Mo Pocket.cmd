@echo off
setlocal
cd /d "%~dp0"
if not exist "node_modules\qrcode-generator" (
 echo Run npm ci --ignore-scripts in this folder first.
 pause
 exit /b 1
)
node -e "fetch('http://127.0.0.1:3791/',{signal:AbortSignal.timeout(1500)}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
if not errorlevel 1 goto open
start "Codex Pocket" /min node.exe "%~dp0src\server.cjs"
timeout /t 2 /nobreak >nul
node -e "fetch('http://127.0.0.1:3791/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
if errorlevel 1 (
 echo Khong mo duoc Pocket. Hay kiem tra ket noi Wi-Fi, Node.js va Git.
 pause
 exit /b 1
)
:open
start "" "http://127.0.0.1:3791/"
