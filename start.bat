@echo off
setlocal enabledelayedexpansion
title ValQ Studio - Photo to PDF

echo ============================================================
echo   ValQ Studio - Photo to PDF
echo   Starting local offline server...
echo ============================================================
echo.

cd /d "%~dp0"

set PORT=8420

REM --- Try Python 3 first (most common) ---
where python >nul 2>nul
if %ERRORLEVEL%==0 (
    echo Using Python to start a local server on port %PORT%...
    start "" http://localhost:%PORT%/index.html
    python -m http.server %PORT%
    goto :eof
)

REM --- Try the "py" launcher (some Windows installs use this instead) ---
where py >nul 2>nul
if %ERRORLEVEL%==0 (
    echo Using Python launcher to start a local server on port %PORT%...
    start "" http://localhost:%PORT%/index.html
    py -3 -m http.server %PORT%
    goto :eof
)

REM --- No local server tool found: fall back to opening the file directly ---
echo Python was not found on this computer.
echo Opening index.html directly in your default browser instead.
echo (This app works fine without a local server in most modern browsers.)
echo.
start "" "index.html"

echo.
echo If images or PDF generation don't work when opened this way,
echo please install Python (https://python.org) and run start.bat again,
echo or open this folder's index.html in Google Chrome or Microsoft Edge.
echo.
pause
