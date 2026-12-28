@echo off
setlocal
if not defined PATH set "PATH=%SystemRoot%\System32;%SystemRoot%;%ProgramFiles%\nodejs"
pushd "%~dp0..\apps\workbench" || exit /b 1
"%SystemRoot%\System32\where.exe" /q python.exe
if errorlevel 1 goto launcher
python -B pi_runtime.py
goto done
:launcher
"%SystemRoot%\py.exe" -3 -B pi_runtime.py
:done
if errorlevel 1 pause
popd
