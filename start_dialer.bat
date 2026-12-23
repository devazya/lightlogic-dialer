@echo off
rem Starts the Sales Dialer on this PC so the Fix Leads finder can run.
cd /d "%~dp0"
findstr /r /c:"^APP_ACCESS_CODE=." api\.env >nul 2>&1
if errorlevel 1 (
  echo Your access code is missing. Notepad will open the settings file.
  echo Add this on a new line at the bottom, then save and close Notepad:
  echo.
  echo     APP_ACCESS_CODE=your-code
  echo.
  notepad api\.env
)
findstr /r /c:"^APP_ACCESS_CODE=." api\.env >nul 2>&1
if errorlevel 1 (
  echo The access code is still missing. Start this again after adding it.
  pause
  exit /b 1
)
python -m pip install -q -r api\requirements.txt
python -m pip install -q -r "%USERPROFILE%\lightlogic_lead_engine\requirements.txt"
if errorlevel 1 (
  echo Could not install the Python packages. Copy the message above to Claude.
  pause
  exit /b 1
)
start "Dialer API" /d "%~dp0api" cmd /k python -m uvicorn main:app --port 8000
start "Dialer website" /d "%~dp0frontend" cmd /k npm run dev
timeout /t 8 >nul
start "" http://localhost:5173
