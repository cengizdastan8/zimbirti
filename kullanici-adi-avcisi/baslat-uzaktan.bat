@echo off
chcp 65001 >nul
cd /d "%~dp0"
rem Cloudflare hizli tuneli ile evden uzaktan erisim (adres her baslatmada degisir, telefona bildirilir)
.venv\Scripts\python -m avci --tunnel %*
pause
