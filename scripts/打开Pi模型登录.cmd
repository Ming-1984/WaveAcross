@echo off
setlocal
if not defined PATH set "PATH=%ProgramFiles%\nodejs;%SystemRoot%\System32"
if not exist "%LOCALAPPDATA%\WaveAcross\PiWeb" mkdir "%LOCALAPPDATA%\WaveAcross\PiWeb"
pushd "%LOCALAPPDATA%\WaveAcross\PiWeb" || exit /b 1
call npm exec --yes --package=@agegr/pi-web@0.26.0 -- pi-web --hostname 127.0.0.1 --port 30141
if errorlevel 1 goto failed
popd
exit /b 0
:failed
if not "%~1"=="web" pause
popd
exit /b 1
