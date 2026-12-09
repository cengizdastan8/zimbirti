"""Ana motor: durmadan sıradaki adı seçer, kontrol eder, durumu günceller, bildirir.

Bulduğunda DURMAZ; bildirimi atar, panelde gösterir ve taramaya devam eder.
"""
from __future__ import annotations

import asyncio
import logging
import random
import time
from collections import deque
from typing import Any

from .checker import CheckResult
from .db import DB
from .languages import name_of
from .notify import MultiNotifier, Notification
from .policy import Intervals, classify_transition, next_interval
from .ratelimit import AdaptiveLimiter

log = logging.getLogger("avci.engine")

DEFINITIVE = {"taken", "available", "held", "invalid", "no_profile", "confirming"}


class Broker:
    """Panel için canlı yayın (SSE) aboneleri."""

    def __init__(self):
        self._subs: set[asyncio.Queue] = set()

    def subscribe(self) -> asyncio.Queue:
        q: asyncio.Queue = asyncio.Queue(maxsize=200)
        self._subs.add(q)
        return q

    def unsubscribe(self, q: asyncio.Queue) -> None:
        self._subs.discard(q)

    def publish(self, kind: str, data: Any) -> None:
        for q in list(self._subs):
            try:
                q.put_nowait({"kind": kind, "data": data})
            except asyncio.QueueFull:
                pass  # yavaş istemci; eski mesajları kaçırır, sorun değil


class Engine:
    def __init__(self, db: DB, checker, notifier: MultiNotifier, limiter: AdaptiveLimiter,
                 *, langs: list[str] | None = None, public_url: str = "",
                 notify_min_score: int = 0, notify_initial_available: bool = True,
                 intervals: Intervals | None = None, clock=time.time):
        self.db = db
        self.checker = checker
        self.notifier = notifier
        self.limiter = limiter
        self.public_url = public_url.rstrip("/")
        self.notify_min_score = notify_min_score
        self.notify_initial_available = notify_initial_available
        self.intervals = intervals or Intervals()
        self.clock = clock
        self.broker = Broker()
        self.recent: deque[dict] = deque(maxlen=60)
        self.started_at = clock()
        self.session_checks = 0
        self.last_error: str | None = None
        self._task: asyncio.Task | None = None
        self._stop = asyncio.Event()
        self._wake = asyncio.Event()
        if langs is not None and db.get_setting("langs") is None:
            db.set_setting("langs", langs)

    # ---------- durum ----------
    @property
    def paused(self) -> bool:
        return bool(self.db.get_setting("paused", False))

    def set_paused(self, value: bool) -> None:
        self.db.set_setting("paused", bool(value))
        self._wake.set()
        self.broker.publish("state", self.state())

    @property
    def langs(self) -> list[str]:
        return list(self.db.get_setting("langs", []) or [])

    def set_langs(self, langs: list[str]) -> None:
        self.db.set_setting("langs", langs)
        self._wake.set()

    def state(self) -> dict:
        elapsed = max(1.0, self.clock() - self.started_at)
        return {
            "paused": self.paused,
            "running": self._task is not None and not self._task.done(),
            "session_checks": self.session_checks,
            "rate_per_min": round(self.session_checks / elapsed * 60, 1),
            "limiter": self.limiter.snapshot(),
            "checker": self.checker.snapshot() if hasattr(self.checker, "snapshot") else {},
            "last_error": self.last_error,
            "langs": self.langs,
            "uptime": int(elapsed),
        }

    # ---------- döngü ----------
    def start(self) -> asyncio.Task:
        self._stop.clear()
        self._task = asyncio.create_task(self.run(), name="avci-engine")
        return self._task

    async def stop(self) -> None:
        self._stop.set()
        self._wake.set()
        if self._task:
            self._task.cancel()
            try:
                await self._task
            except (asyncio.CancelledError, Exception):
                pass

    async def _idle(self, seconds: float) -> None:
        self._wake.clear()
        try:
            await asyncio.wait_for(self._wake.wait(), timeout=seconds)
        except asyncio.TimeoutError:
            pass

    async def run(self) -> None:
        log.info("Motor başladı")
        while not self._stop.is_set():
            try:
                if self.paused:
                    await self._idle(2)
                    continue
                due = self.db.next_due(self.clock(), self.langs or None, limit=1)
                if not due:
                    await self._idle(5)
                    continue
                defer = getattr(self.checker, "defer_until", None)
                t = defer(due[0]["status"]) if defer else None
                if t is not None:
                    # L2 bütçesi dolu: istek atmadan ertele (hepsi aynı anda uyanmasın diye dağıt)
                    # 2. doğrulamayı bekleyen ad bütçe açılınca ilk sırada olsun
                    spread = (1, 20) if due[0]["status"] == "confirming" else (30, 600)
                    self.db.postpone(due[0]["username"], t + random.uniform(*spread))
                    continue
                await self.limiter.wait()
                if self.paused or self._stop.is_set():
                    continue
                await self.check_one(due[0])
            except asyncio.CancelledError:
                raise
            except Exception as e:  # motor asla ölmemeli
                log.exception("Döngü hatası")
                self.last_error = f"{type(e).__name__}: {e}"
                await self._idle(5)
        log.info("Motor durdu")

    async def check_one(self, row: dict) -> CheckResult:
        username = row["username"]
        now = self.clock()
        try:
            res: CheckResult = await self.checker.check(username, row["status"])
        except Exception as e:
            res = CheckResult("error", f"{type(e).__name__}: {e}")
        self.session_checks += 1
        now = self.clock()

        if res.status == "rate_limited":
            cool = self.limiter.rate_limited(res.retry_after)
            self.last_error = f"Instagram hız sınırı — {int(cool)} sn bekleniyor"
            self.db.postpone(username, now + cool + 1)
            self._publish_check(row, res)
            self.broker.publish("state", self.state())
            return res

        if res.status not in DEFINITIVE:  # error / unknown: durumu bozma, sonra tekrar dene
            self.limiter.error()
            self.last_error = res.detail
            self.db.postpone(username, now + self.intervals.error, res.detail)
            self._publish_check(row, res)
            return res

        self.limiter.success()
        self.last_error = None
        if (res.status == "confirming" and row["status"] == "confirming"
                and now - (row.get("status_since") or now) > 2 * 3600):
            # 2 saattir ikinci doğrulama yapılamadı: normal 'profil yok' sırasına dön
            res = CheckResult("no_profile", "ikinci doğrulama yapılamadı", layer=res.layer)
        nxt = now + next_interval(res.status, row["score"], bool(row["watch"]), self.intervals)
        if res.recheck_at:  # L2 bütçesi boşalınca / 2. doğrulama zamanı gelince
            nxt = max(now + 30, res.recheck_at + 5)
        old = self.db.record_check(username, res.status, nxt, now, res.detail)
        self._publish_check(row, res)

        kind = classify_transition(old if old != "unknown" else None, res.status,
                                   bool(row.get("ever_taken")))
        if kind:
            ev = self.db.add_event(username, kind, old, res.status, res.detail, ts=now)
            fresh = dict(self.db.get(username) or row)
            fresh["lang_names"] = [name_of(x) for x in fresh["langs"].split(",") if x]
            ev["row"] = fresh
            self.broker.publish("event", ev)
            await self._maybe_notify(kind, fresh)
        return res

    def _publish_check(self, row: dict, res: CheckResult) -> None:
        item = {"username": row["username"], "status": res.status, "score": row["score"],
                "langs": row["langs"], "ts": self.clock()}
        self.recent.appendleft(item)
        self.broker.publish("check", item)

    async def _maybe_notify(self, kind: str, row: dict) -> None:
        if kind == "retaken" and hasattr(self.notifier, "forget"):
            self.notifier.forget(f"found:{row['username']}")  # tekrar düşerse yine haber ver
        if kind not in ("dropped", "available"):
            return
        if kind == "available" and not self.notify_initial_available:
            return
        if row["score"] < self.notify_min_score and not row["watch"]:
            return
        u = row["username"]
        langs = ", ".join(name_of(x) for x in row["langs"].split(",") if x)
        title = (f"DÜŞTÜ: @{u}" if kind == "dropped" else f"BOŞ: @{u}")
        meaning = f" — {row['meaning']}" if row.get("meaning") else ""
        msg = (f"@{u} şu an alınabilir görünüyor (kayıt formu doğruladı){meaning}\n"
               f"Dil: {langs} · Değer: {row['score']}/100\n"
               f"Hemen dene: Instagram > Profili düzenle > Kullanıcı adı. Instagram son kararı "
               f"kaydederken verir.")
        actions = [{"label": "Instagram'da aç", "url": "https://www.instagram.com/accounts/edit/"}]
        if self.public_url:
            actions.append({"label": "Paneli aç", "url": f"{self.public_url}/#found"})
        await self.notifier.send(Notification(
            title=title, message=msg, priority=5 if kind == "dropped" or row["watch"] else 4,
            tags=["rotating_light" if kind == "dropped" else "tada"],
            click="https://www.instagram.com/accounts/edit/", actions=actions,
            copy=u, key=f"found:{u}",
        ))
