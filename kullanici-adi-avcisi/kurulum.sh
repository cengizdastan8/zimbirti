#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
python3 -c "import sys; assert sys.version_info >= (3, 11), 'Python 3.11+ gerekli'"
python3 -m venv .venv
.venv/bin/python -m pip install --upgrade pip
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m playwright install chromium
echo "Kurulum tamam. Başlatmak için: ./baslat.sh   (uzaktan erişim: ./baslat.sh --tunnel)"
