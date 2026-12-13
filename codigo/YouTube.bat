@echo off
cd /d "%~dp0"
where python >nul 2>nul || (echo Instala Python 3 para la opcion YouTube. & pause & exit /b 1)
python abrir_estudio.py
if errorlevel 1 pause
