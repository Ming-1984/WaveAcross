@echo off
setlocal
if not defined PATH set "PATH=%SystemRoot%\System32;%SystemRoot%;%ProgramFiles%\nodejs"
set "WA_ENTRY_MODE=--open"
if /i "%~1"=="--link" set "WA_ENTRY_MODE=--link"
pushd "%~dp0.." || exit /b 1
if exist "%SystemRoot%\py.exe" (
  "%SystemRoot%\System32\where.exe" /q python.exe
  if errorlevel 1 goto launcher
)
python apps/workbench/server.py %WA_ENTRY_MODE%
goto done
:launcher
"%SystemRoot%\py.exe" -3 apps/workbench/server.py %WA_ENTRY_MODE%
:done
if errorlevel 1 pause
popd

