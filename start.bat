@echo off
setlocal enabledelayedexpansion

title ValQ Studio - Photo to PDF (Offline App)

echo ===================================================
echo   ValQ Studio Photo to PDF - Offline Application
echo ===================================================
echo.
echo Starting local application server...
echo.

:: Check for Node.js
where node >nul 2>nul
if %ERRORLEVEL% equ 0 (
    echo [OK] Node.js detected. Launching local static server...
    start "" http://localhost:8080
    node -e "const http = require('http'); const fs = require('fs'); const path = require('path'); const mime = {'.html':'text/html','.css':'text/css','.js':'application/javascript','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.json':'application/json'}; http.createServer((req,res)=>{ let reqPath = req.url.split('?')[0]; if(reqPath === '/') reqPath = '/index.html'; const filePath = path.join(__dirname, reqPath); fs.readFile(filePath, (err, data)=>{ if(err){ res.writeHead(404); res.end('Not found'); } else { const ext = path.extname(filePath); res.writeHead(200, {'Content-Type': mime[ext] || 'application/octet-stream'}); res.end(data); } }); }).listen(8080, ()=>console.log('ValQ Studio is running at http://localhost:8080 (Press Ctrl+C to stop)'));"
    goto end
)

:: Check for Python
where python >nul 2>nul
if %ERRORLEVEL% equ 0 (
    echo [OK] Python detected. Launching local static server...
    start "" http://localhost:8080
    python -m http.server 8080
    goto end
)

:: Fallback: Open index.html directly in default browser
echo [INFO] No Node or Python found. Opening index.html directly in browser...
start "" "%~dp0index.html"

:end
pause
