@echo off
setlocal
cd /d "%~dp0"
chcp 65001 >nul
echo LEYENDA 7 / MARK
echo Coloca antes los archivos autorizados en logos y en audio.
node exportar.mjs
if errorlevel 1 goto error
echo Abriendo la version actualizada...
start "" "%~dp0dist\Leyenda7.html"
exit /b 0
:error
echo No se pudo actualizar. Revisa que los archivos tengan el formato indicado.
pause
exit /b 1
