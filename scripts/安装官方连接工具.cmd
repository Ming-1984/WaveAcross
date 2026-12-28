@echo off
setlocal
pushd "%~dp0.."
python -B apps/workbench/install_official_tools.py
if errorlevel 1 pause
popd
