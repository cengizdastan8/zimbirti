@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo === Kullanici Adi Avcisi kurulumu ===
where py >nul 2>nul && (set PY=py -3) || (set PY=python)
%PY% -c "import sys; assert sys.version_info >= (3, 11), 'Python 3.11 veya ustu gerekli'" || (
  echo Python 3.11+ bulunamadi. python.org'dan kur ve "Add python.exe to PATH" kutusunu isaretle.
  pause & exit /b 1
)
%PY% -m venv .venv || (pause & exit /b 1)
.venv\Scripts\python -m pip install --upgrade pip
.venv\Scripts\python -m pip install -r requirements.txt || (pause & exit /b 1)
.venv\Scripts\python -m playwright install chromium || (pause & exit /b 1)
echo.
echo Kurulum tamam. Simdi baslat.bat dosyasina cift tikla.
pause
