"""Başlatıcı:  python -m avci  [--tunnel] [--port 8787]

1. config.json yüklenir (yoksa oluşturulur: giriş şifresi + gizli ntfy konusu),
2. data/words/*.json kelime listeleri veritabanına aktarılır (değiştiyse),
3. motor + web paneli + (ayarlıysa) Telegram botu başlar,
4. --tunnel verilirse Cloudflare hızlı tüneli açılır ve telefona panel linki bildirilir.
"""
from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import logging
import re
import secrets
import shutil
import sys
from pathlib import Path
from urllib.parse import quote

import uvicorn

from . import config as config_mod
from .checker import build_checker
from .db import DB
from .engine import Engine
from .netutil import lan_ip
from .notify import MultiNotifier, Notification, NtfyNotifier, TelegramNotifier
from .ratelimit import AdaptiveLimiter
from .server import create_app
from .telegram_bot import TelegramBot

ROOT = Path(__file__).resolve().parent.parent
WORDS_DIR = ROOT / "data" / "words"
log = logging.getLogger("avci")


def import_wordlists(db: DB, words_dir: Path = WORDS_DIR) -> int:
    files = sorted(words_dir.glob("*.json"))
    h = hashlib.sha1()
    for f in files:
        h.update(f.name.encode())
        h.update(f.read_bytes())
    digest = h.hexdigest()
    if db.get_setting("words_digest") == digest:
        return 0
    total = 0
    for f in files:
        items = json.loads(f.read_text(encoding="utf-8"))
        total += db.import_words(f.stem, items)
    db.set_setting("words_digest", digest)
    return total


def build_notifier(cfg) -> MultiNotifier:
    ns = []
    if cfg.ntfy.topic:
        ns.append(NtfyNotifier(cfg.ntfy.topic, cfg.ntfy.server, cfg.ntfy.token or None))
    if cfg.telegram.token and cfg.telegram.chat_id:
        ns.append(TelegramNotifier(cfg.telegram.token, cfg.telegram.chat_id))
    return MultiNotifier(ns)


CLOUDFLARED_WIN = ("https://github.com/cloudflare/cloudflared/releases/latest/download/"
                   "cloudflared-windows-amd64.exe")


async def find_or_get_cloudflared() -> str | None:
    local = ROOT / "bin" / ("cloudflared.exe" if sys.platform == "win32" else "cloudflared")
    exe = shutil.which("cloudflared") or (str(local) if local.exists() else None)
    if exe or sys.platform != "win32":
        return exe
    # Windows: resmi sürümü bir kez indir (Cloudflare'in GitHub sürüm sayfasından)
    import httpx

    log.info("cloudflared indiriliyor (bir kerelik, ~60 MB)...")
    local.parent.mkdir(exist_ok=True)
    try:
        async with httpx.AsyncClient(follow_redirects=True, timeout=300) as c:
            r = await c.get(CLOUDFLARED_WIN)
            r.raise_for_status()
            local.write_bytes(r.content)
        return str(local)
    except Exception as e:
        log.warning("cloudflared indirilemedi: %s", e)
        return None


async def run_tunnel(cfg, engine: Engine) -> None:
    """cloudflared ile ücretsiz, hesapsız HTTPS tüneli açar (trycloudflare.com).

    Not: Adres her başlatmada değişir; yeni adres telefona bildirim olarak gönderilir.
    Hızlı tüneller canlı akışı (SSE) resmi olarak desteklemez; panel otomatik yoklamaya geçer.
    """
    exe = await find_or_get_cloudflared()
    if not exe:
        log.warning("cloudflared bulunamadı — README'deki 'Evden uzakta izleme' bölümüne bak.")
        return
    proc = await asyncio.create_subprocess_exec(
        exe, "tunnel", "--no-autoupdate", "--url", f"http://127.0.0.1:{cfg.port}",
        stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.STDOUT)
    pat = re.compile(rb"https://[a-z0-9-]+\.trycloudflare\.com")
    try:
        while True:
            line = await proc.stdout.readline()
            if not line:
                break
            m = pat.search(line)
            if m and not cfg.public_url.endswith("trycloudflare.com"):
                url = m.group(0).decode()
                cfg.public_url = url
                engine.public_url = url
                log.info("Tünel hazır: %s", url)
                print(f"\n  Telefondan (her yerden): {url}/login?t={quote(cfg.access_token, safe='')}\n",
                      flush=True)
                # Şifre bildirime KONMAZ (ntfy konusu herkese açık bir kanaldır); panel şifre sorar
                await engine.notifier.send(Notification(
                    title="Panel adresi hazır",
                    message=f"Yeni panel adresi: {url}\nGiriş şifresi bilgisayardaki config.json'da.",
                    priority=3, tags=["link"], click=url, key=f"tunnel:{url}"))
    finally:
        if proc.returncode is None:
            proc.terminate()


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(description="Kullanıcı Adı Avcısı")
    ap.add_argument("--port", type=int)
    ap.add_argument("--tunnel", action="store_true", help="Cloudflare hızlı tüneli aç")
    ap.add_argument("--config")
    args = ap.parse_args(argv)

    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s",
                        datefmt="%H:%M:%S")
    for noisy in ("httpx", "httpcore"):
        logging.getLogger(noisy).setLevel(logging.WARNING)
    cfg = config_mod.load(args.config)
    if args.port:
        cfg.port = args.port

    db = DB(cfg.db_file)
    n = import_wordlists(db)
    if n:
        log.info("%d yeni aday kelime eklendi", n)
    if not db.stats()["total"]:
        log.error("Kelime listesi yok. Önce: python -m avci.wordgen")
        sys.exit(1)

    notifier = build_notifier(cfg)
    engine = Engine(db, build_checker(cfg), notifier, AdaptiveLimiter(base_delay=cfg.base_delay),
                    langs=cfg.langs, public_url=cfg.public_url,
                    notify_min_score=cfg.notify_min_score,
                    notify_initial_available=cfg.notify_initial_available)
    extra = []
    code = None
    if cfg.telegram.token:
        def claim(chat_id: str) -> None:
            cfg.telegram.chat_id = chat_id
            config_mod.update_file(args.config, lambda c: setattr(c.telegram, "chat_id", chat_id))
            notifier.notifiers.append(TelegramNotifier(cfg.telegram.token, chat_id))
            log.info("Telegram sohbeti kaydedildi: %s", chat_id)

        code = None if cfg.telegram.chat_id else f"{secrets.randbelow(10**6):06d}"
        bot = TelegramBot(engine, cfg.telegram.token, cfg.telegram.chat_id, on_claim=claim,
                          claim_code=code)
        extra.append(bot.run)
    if args.tunnel:
        extra.append(lambda: run_tunnel(cfg, engine))

    app = create_app(engine, cfg, extra_tasks=extra)
    app.state.telegram_code = code if cfg.telegram.token else None
    ip = lan_ip()
    t = quote(cfg.access_token, safe="")
    print("\n" + "=" * 62)
    print("  KULLANICI ADI AVCISI çalışıyor")
    print(f"  Bilgisayarda:      http://localhost:{cfg.port}/login?t={t}")
    print(f"  Aynı Wi-Fi telefon: http://{ip}:{cfg.port}/login?t={t}")
    print(f"  ntfy konusu:       {cfg.ntfy.topic}  (telefonda ntfy uygulamasında abone ol)")
    print(f"  Aday sayısı:       {db.stats()['total']}")
    if cfg.telegram.token and not cfg.telegram.chat_id:
        print(f"  Telegram kurulumu: botuna şunu yaz ->  /start {code}")
    print("=" * 62 + "\n", flush=True)
    uvicorn.run(app, host=cfg.host, port=cfg.port, log_level="warning",
                timeout_graceful_shutdown=3)  # açık canlı akışlar kapanmayı geciktirmesin


if __name__ == "__main__":
    main()
