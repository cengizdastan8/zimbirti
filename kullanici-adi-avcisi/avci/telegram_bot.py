"""Telegram botu ile uzaktan kontrol (port açmadan, tünelsiz).

getUpdates "uzun yoklama" kullanır: bilgisayar Telegram'a bağlanır, dışarıdan bağlantı gerekmez.
Komutlar:
  /durum        motor durumu ve sayılar
  /bulunanlar   son bulunan boş adlar
  /ekle a b c   izleme listesine ad ekle (10 dakikada bir denenir)
  /ara kelime   veritabanında ara
  /durdur       taramayı duraklat
  /devam        taramayı sürdür
  /id           bu sohbetin chat_id'si (kurulum için)
Güvenlik: yalnızca config.json'daki chat_id'den gelen komutlar uygulanır.
"""
from __future__ import annotations

import asyncio
import html
import logging
import secrets

import httpx

from .engine import Engine
from .languages import name_of

log = logging.getLogger("avci.telegram")

HELP = ("<b>Kullanıcı Adı Avcısı</b>\n"
        "/durum — durum\n/bulunanlar — bulunan boş adlar\n/ekle ad1 ad2 — izlemeye ekle\n"
        "/ara kelime — ara\n/durdur — duraklat\n/devam — sürdür\n/id — chat id")


class TelegramError(Exception):
    pass


def redact(text: str, token: str) -> str:
    return text.replace(token, "<token>") if token else text


class TelegramBot:
    def __init__(self, engine: Engine, token: str, chat_id: str,
                 api: str = "https://api.telegram.org", client: httpx.AsyncClient | None = None,
                 on_claim=None, claim_code: str | None = None):
        self.engine = engine
        self.on_claim = on_claim
        # chat_id boşsa sahiplik için panelde/konsolda gösterilen tek kullanımlık kod gerekir:
        # "/start 123456". Botu bulan yabancı biri kodu bilmediği için sahiplenemez.
        self.claim_code = claim_code
        self.token = token
        self.chat_id = str(chat_id or "")
        self.api = api.rstrip("/")
        self.client = client or httpx.AsyncClient(timeout=40)
        self.offset = 0

    async def _call(self, method: str, **params):
        r = await self.client.post(f"{self.api}/bot{self.token}/{method}", json=params)
        if r.status_code >= 300:
            # Hata metnine URL (ve içindeki bot token'ı) KOYMA
            try:
                desc = r.json().get("description", "")
            except ValueError:
                desc = ""
            raise TelegramError(f"Telegram {method} HTTP {r.status_code} {desc}"[:200])
        return r.json().get("result")

    async def reply(self, chat_id, text: str) -> None:
        await self._call("sendMessage", chat_id=chat_id, text=text, parse_mode="HTML",
                         disable_web_page_preview=True)

    async def run(self) -> None:
        log.info("Telegram botu başladı")
        while True:
            try:
                updates = await self._call("getUpdates", offset=self.offset, timeout=30,
                                           allowed_updates=["message"])
                self.errors = 0
                for u in updates or []:
                    self.offset = u["update_id"] + 1
                    msg = u.get("message") or {}
                    text = (msg.get("text") or "").strip()
                    chat = str((msg.get("chat") or {}).get("id", ""))
                    if text and chat:
                        await self.handle(chat, text)
            except asyncio.CancelledError:
                raise
            except Exception as e:
                self.errors = getattr(self, "errors", 0) + 1
                log.warning("Telegram: %s", redact(str(e), self.token))
                await asyncio.sleep(min(300, 10 * self.errors))

    async def handle(self, chat: str, text: str) -> str | None:
        cmd, _, arg = text.partition(" ")
        cmd = cmd.split("@")[0].lower()
        if cmd == "/start" and not self.chat_id and self.on_claim:
            if self.claim_code and secrets.compare_digest(arg.strip().encode(), self.claim_code.encode()):
                self.chat_id = chat
                self.claim_code = None
                self.on_claim(chat)
                out = ("✅ Bu sohbet kaydedildi. Artık bulunan adlar buraya da gelecek.\n\n" + HELP)
            else:
                out = ("Kurulum için bilgisayardaki panelin <b>Telefon</b> sekmesinde (veya siyah "
                       "pencerede) yazan kodu gönder:\n<code>/start KOD</code>")
            await self.reply(chat, out)
            return out
        if cmd in ("/id", "/start") and (not self.chat_id or chat != self.chat_id):
            out = (f"Bu sohbetin chat_id değeri: <code>{chat}</code>\n"
                   "config.json içinde telegram.chat_id alanına yazıp uygulamayı yeniden başlat.")
            await self.reply(chat, out)
            return out
        if chat != self.chat_id:
            return None  # yetkisiz
        db = self.engine.db
        if cmd in ("/start", "/yardim", "/help"):
            out = HELP
        elif cmd == "/durum":
            s, st = db.stats(), self.engine.state()
            bs = s["by_status"]
            out = (f"<b>{'⏸ Duraklatıldı' if st['paused'] else '▶️ Çalışıyor'}</b>\n"
                   f"Toplam aday: {s['total']}\nSon 24 saat kontrol: {s['checked_24h']}\n"
                   f"Alınmış: {bs.get('taken', 0)} · Askıda: {bs.get('held', 0)} · "
                   f"<b>Boş: {bs.get('available', 0)}</b> · Bekleyen: {bs.get('unknown', 0)}\n"
                   f"Hız: {st['rate_per_min']}/dk · Gecikme: {st['limiter']['delay']} sn")
            if st["last_error"]:
                out += f"\n⚠️ {html.escape(st['last_error'])}"
        elif cmd == "/bulunanlar":
            rows = db.found(15)
            if not rows:
                out = "Henüz boş ad bulunmadı. Tarama sürüyor."
            else:
                out = "<b>Bulunan boş adlar</b>\n" + "\n".join(
                    f"@{r['username']} — {r['score']}/100 · "
                    f"{', '.join(name_of(x) for x in r['langs'].split(',') if x)}" for r in rows)
        elif cmd == "/ekle":
            added = [u for u in (db.add_custom(p) for p in arg.replace(",", " ").split()) if u]
            self.engine._wake.set()
            out = ("İzlemeye eklendi: " + ", ".join("@" + a for a in added)) if added \
                else "Geçerli ad yok. Örnek: /ekle oasis sport"
        elif cmd == "/ara":
            rows = db.search(arg)[:15] if arg.strip() else []
            out = "\n".join(f"@{r['username']} — {r['status']} · {r['score']}/100"
                            for r in rows) or "Sonuç yok."
        elif cmd == "/durdur":
            self.engine.set_paused(True)
            out = "⏸ Tarama duraklatıldı. /devam ile sürdür."
        elif cmd == "/devam":
            self.engine.set_paused(False)
            out = "▶️ Tarama sürüyor."
        else:
            out = HELP
        await self.reply(chat, out)
        return out
