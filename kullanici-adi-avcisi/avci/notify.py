"""Telefona bildirim: ntfy (önerilen) ve Telegram.

ntfy: ücretsiz, hesapsız. Telefona 'ntfy' Android uygulaması kurulur, gizli bir konu (topic)
adına abone olunur. Bilgisayar https://ntfy.sh/ adresine JSON gönderir; Türkçe karakterler
JSON gövdesinde sorunsuz gider (başlıkta header kullanılmaz).

Telegram: @BotFather ile bot açılır, token + chat_id ayarlanır. Bot ayrıca komutlarla
uzaktan kontrol sağlar (bkz. telegram_bot.py).
"""
from __future__ import annotations

import asyncio
import logging
import time
from collections import deque
from dataclasses import dataclass, field

import httpx

log = logging.getLogger("avci.notify")


@dataclass
class Notification:
    title: str
    message: str
    priority: int = 3            # 1..5 (5 = acil, telefon sessizde bile öter)
    tags: list[str] = field(default_factory=list)
    click: str | None = None     # bildirime dokununca açılacak adres
    actions: list[dict] = field(default_factory=list)  # [{"label":..,"url":..}]
    copy: str | None = None      # "Kopyala" butonu ile panoya alınacak metin (kullanıcı adı)
    key: str | None = None       # aynı konuda tekrar bildirimi engellemek için anahtar


class NtfyNotifier:
    def __init__(self, topic: str, server: str = "https://ntfy.sh", token: str | None = None,
                 client: httpx.AsyncClient | None = None):
        self.topic = topic
        self.server = server.rstrip("/")
        self.token = token
        self._client = client
        self.last_error: str | None = None

    async def send(self, n: Notification) -> bool:
        body = {
            "topic": self.topic,
            "title": n.title,
            "message": n.message,
            "priority": max(1, min(5, n.priority)),
            "tags": n.tags,
        }
        if n.click:
            body["click"] = n.click
        acts = []
        if n.copy:
            # ntfy Android 1.23+ : panoya kopyala butonu
            acts.append({"action": "copy", "label": "Kopyala", "value": n.copy, "clear": False})
        acts += [{"action": "view", "label": a["label"], "url": a["url"], "clear": False}
                 for a in n.actions]
        if acts:
            body["actions"] = acts[:3]
        headers = {"Authorization": f"Bearer {self.token}"} if self.token else {}
        client = self._client or httpx.AsyncClient(timeout=15)
        try:
            r = await client.post(self.server + "/", json=body, headers=headers)
            if r.status_code == 400 and "actions" in body:
                # Eski ntfy sunucusu 'copy' eylemini tanımıyorsa butonsuz yeniden gönder
                body.pop("actions")
                r = await client.post(self.server + "/", json=body, headers=headers)
            if r.status_code >= 300:
                self.last_error = f"ntfy {r.status_code}: {r.text[:120]}"
                log.warning("%s", self.last_error)
                return False
            self.last_error = None
            return True
        except httpx.HTTPError as e:
            self.last_error = f"ntfy bağlantı hatası: {type(e).__name__}"
            log.warning("ntfy hata: %s", e)
            return False
        finally:
            if self._client is None:
                await client.aclose()


def _tg_escape(text: str) -> str:
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


class TelegramNotifier:
    def __init__(self, token: str, chat_id: str, api: str = "https://api.telegram.org",
                 client: httpx.AsyncClient | None = None):
        self.token = token
        self.chat_id = str(chat_id)
        self.api = api.rstrip("/")
        self._client = client
        self.last_error: str | None = None

    async def send(self, n: Notification) -> bool:
        text = f"<b>{_tg_escape(n.title)}</b>\n{_tg_escape(n.message)}"
        body: dict = {"chat_id": self.chat_id, "text": text, "parse_mode": "HTML",
                      "disable_web_page_preview": True,
                      "disable_notification": n.priority <= 2}
        rows = []
        if n.copy:
            rows.append([{"text": f"📋 {n.copy} kopyala", "copy_text": {"text": n.copy}}])
        buttons = list(n.actions)
        if n.click and not buttons:
            buttons = [{"label": "Aç", "url": n.click}]
        rows += [[{"text": b["label"], "url": b["url"]}] for b in buttons[:3]
                 if b["url"].startswith("https://")]  # Telegram yerel/http adresleri reddeder
        if rows:
            body["reply_markup"] = {"inline_keyboard": rows}
        client = self._client or httpx.AsyncClient(timeout=15)
        try:
            r = await client.post(f"{self.api}/bot{self.token}/sendMessage", json=body)
            if r.status_code >= 300:
                self.last_error = f"telegram {r.status_code}: {r.text[:120]}"
                log.warning("%s", self.last_error)
                return False
            self.last_error = None
            return True
        except httpx.HTTPError as e:
            # hata metni URL'yi (bot token'ı) içerebilir -> yalnızca türünü yaz
            self.last_error = f"telegram bağlantı hatası: {type(e).__name__}"
            log.warning("%s", self.last_error)
            return False
        finally:
            if self._client is None:
                await client.aclose()


class MultiNotifier:
    """Tüm kanallara gönderir; ntfy.sh günlük ~250 mesaj sınırı için kısıtlayıcı içerir:
    aynı ad için `per_key_cooldown` içinde tekrar bildirim yok, günde en fazla `daily_cap`."""

    def __init__(self, notifiers: list | None = None, daily_cap: int = 200,
                 per_key_cooldown: float = 6 * 3600, clock=time.time):
        self.notifiers = notifiers or []
        self.daily_cap = daily_cap
        self.per_key_cooldown = per_key_cooldown
        self.clock = clock
        self._sent: deque[float] = deque()
        self._last_key: dict[str, float] = {}
        self.suppressed = 0

    @property
    def enabled(self) -> bool:
        return bool(self.notifiers)

    def _allow(self, n: Notification) -> bool:
        now = self.clock()
        while self._sent and now - self._sent[0] > 86400:
            self._sent.popleft()
        if len(self._sent) >= self.daily_cap:
            return False
        if n.key:
            last = self._last_key.get(n.key)
            if last is not None and now - last < self.per_key_cooldown:
                return False
        return True

    def forget(self, key: str) -> None:
        self._last_key.pop(key, None)

    async def send(self, n: Notification) -> list[bool]:
        if not self.notifiers:
            return []
        if not self._allow(n):
            self.suppressed += 1
            log.info("Bildirim kısıtlandı (günlük sınır / tekrar): %s", n.title)
            return []
        res = list(await asyncio.gather(*(x.send(n) for x in self.notifiers)))
        if any(res):  # yalnızca gerçekten ulaştıysa say; hepsi başarısızsa sonra tekrar denenebilir
            now = self.clock()
            self._sent.append(now)
            if n.key:
                self._last_key[n.key] = now
        return res
