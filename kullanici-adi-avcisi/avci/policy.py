"""Yeniden kontrol politikası: bir ad ne zaman tekrar denenecek?

Düşüş (drop) yakalamanın tek yolu alınmış adları periyodik olarak yeniden kontrol etmektir.
Değerli adlar daha sık, değersizler daha seyrek denenir. İzleme listesindekiler (yıldızlı)
en sık denenir.
"""
from __future__ import annotations

from dataclasses import dataclass

MIN = 60
HOUR = 3600
DAY = 86400


@dataclass
class Intervals:
    watch: float = 10 * MIN          # yıldızlı adlar
    # Tek ev IP'si günde ~4-6 bin profil kontrolü yapabilir; aralıklar buna göre seçildi
    taken_top: float = 2 * DAY       # puan >= 75
    taken_high: float = 5 * DAY      # puan >= 60
    taken_mid: float = 14 * DAY      # puan >= 45
    taken_low: float = 45 * DAY
    available: float = 30 * MIN      # boş görünen: hâlâ boş mu? (biri kaptı mı)
    held: float = 1 * DAY            # banlı/askıda/14 gün bekleme: serbest kalabilir
    no_profile: float = 20 * MIN     # profil yok, L2 doğrulaması bekleniyor
    confirming: float = 3 * MIN      # 1. doğrulama geçti, 2. bekleniyor
    error: float = 15 * MIN
    invalid: float = 365 * DAY


def next_interval(status: str, score: int, watch: bool, iv: Intervals | None = None) -> float:
    iv = iv or Intervals()
    if status == "invalid":
        return iv.invalid
    if status == "confirming":
        return iv.confirming
    if watch:
        return iv.watch
    if status == "available":
        return iv.available
    if status == "held":
        # Her 'held' kontrolü pahalı L2 bütçesi harcar; değersizleri seyrek dene
        return iv.held * (1 if score >= 75 else 3 if score >= 60 else 7)
    if status == "no_profile":
        return iv.no_profile
    if status == "error":
        return iv.error
    # taken
    if score >= 75:
        return iv.taken_top
    if score >= 60:
        return iv.taken_high
    if score >= 45:
        return iv.taken_mid
    return iv.taken_low


def classify_transition(old: str | None, new: str, ever_taken: bool = False) -> str | None:
    """Durum değişiminden olay türü çıkarır (bildirim gerekip gerekmediğine karar verir).

    - 'dropped'   : önceden alınmış/askıdaydı, şimdi BOŞ (kayıt doğrulaması geçti) -> acil bildirim
    - 'available' : hiç alınmış görülmedi ve boş                                -> bildirim
    - 'released'  : alınmıştı, artık profil yok (doğrulama bekliyor / askıda)
    - 'retaken'   : boştu, artık alınamıyor (biri kaptı ya da askıya alındı / rezerve edildi)
    """
    if new == old:
        return None
    if new == "available":
        return "dropped" if (ever_taken or old in ("taken", "held")) else "available"
    if new in ("held", "no_profile", "confirming") and old == "taken":
        return "released"
    if new in ("taken", "held") and old == "available":
        return "retaken"
    return None
