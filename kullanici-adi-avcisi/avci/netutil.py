"""Ağ yardımcıları."""
from __future__ import annotations

import socket


def lan_ip() -> str:
    """Bilgisayarın yerel ağ (Wi-Fi) IP adresi; telefon aynı ağdaysa buna bağlanır."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))  # paket gönderilmez, yalnızca çıkış arayüzü seçilir
        return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        s.close()
