@echo off
chcp 65001 >nul
cd /d "%~dp0"
rem Kullanim: deneme.bat sport oasis   (kayit formuna da sormak icin sona --form ekle)
if "%~1"=="" (
  .venv\Scripts\python -m avci.dene instagram sport oasis xqzvbkwplmtr
) else (
  .venv\Scripts\python -m avci.dene %*
)
pause
