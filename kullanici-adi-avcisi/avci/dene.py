"""Elle deneme: birkaç adı tek tek kontrol edip sonucu ve kanıtını ekrana yazar.

    python -m avci.dene sport oasis xqzvbkwplm        (yalnız profil sayfası = 1. yöntem)
    python -m avci.dene oasis --form                  (profil yoksa kayıt formuna da sor = 2. yöntem)

Önce kendini sınar: var olan 'instagram' hesabını ALINMIŞ, rastgele uydurma adı PROFİL YOK
görmesi gerekir. İkisi de doğruysa yöntem senin bilgisayarında çalışıyor demektir.
"""
from __future__ import annotations

import argparse
import asyncio
import time

from .checker import ProfileProbe, build_checker, random_control_name
from .config import load

TR = {"taken": "ALINMIŞ", "no_profile": "PROFİL YOK", "available": "BOŞ", "held": "ASKIDA",
      "invalid": "GEÇERSİZ", "rate_limited": "INSTAGRAM ENGELLEDİ / LİMİT", "error": "HATA",
      "confirming": "DOĞRULANIYOR", "unknown": "BELİRSİZ"}


def _line(name: str, status: str, detail: str, ms: float) -> str:
    return f"  @{name:<24} {TR.get(status, status):<28} ({ms:.0f} ms) {detail or ''}"


async def run(names: list[str], form: bool = False, base_url: str | None = None, out=print) -> bool:
    cfg = load(create=False)
    if base_url:
        cfg.checker.base_url = base_url
    probe = ProfileProbe(cfg.checker.base_url, cfg.checker.timeout, cfg.checker.proxy)
    out(f"Hedef: {cfg.checker.base_url}")
    out("1) Kendini sınama (kalibrasyon):")
    ok = True
    for name, want in (("instagram", "taken"), (random_control_name(20), "no_profile")):
        t = time.perf_counter()
        r = await probe._fetch(name)
        ms = (time.perf_counter() - t) * 1000
        good = r.status == want
        ok &= good
        out(_line(name, r.status, ("✓ beklenen" if good else f"✗ beklenen: {TR[want]}"), ms))
    out("   → Yöntem ÇALIŞIYOR." if ok else
        "   → Yöntem şu an GÜVENİLMEZ (Instagram engelliyor ya da sayfa yapısı değişmiş). Sonuçlara güvenme.")
    out("2) Adlar:")
    checker = None
    if form:
        checker = build_checker(cfg)
        await checker.probe.aclose()
        checker.probe = probe
        checker.double_confirm = False
        if checker.signup is None:
            out("   (kayıt formu kapalı: config.json -> checker.signup_mode)")
    for name in names:
        t = time.perf_counter()
        try:
            r = await (checker.check(name) if checker else probe._fetch(name))
            out(_line(name, r.status, r.detail, (time.perf_counter() - t) * 1000))
        except Exception as e:  # ağ hatası vb.
            out(_line(name, "error", f"{type(e).__name__}: {e}"[:120], (time.perf_counter() - t) * 1000))
    await (checker.aclose() if checker else probe.aclose())
    return ok


def main() -> None:
    ap = argparse.ArgumentParser(description="Adları elle dene (kanıtıyla)")
    ap.add_argument("names", nargs="+")
    ap.add_argument("--form", action="store_true", help="profil yoksa kayıt formuna da sor")
    a = ap.parse_args()
    asyncio.run(run([n.lower().lstrip("@") for n in a.names], a.form))


if __name__ == "__main__":
    main()
