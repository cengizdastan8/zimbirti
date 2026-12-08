"""Uyarlamalı hız sınırlayıcı.

Instagram'a dakikada belli bir istekten fazlası gidince 429 / "Please wait a few minutes"
döner. Bu sınıf:
- iki istek arasında en az `base_delay` saniye bekler (+ küçük rastgele sapma),
- 429 gelince bekleme süresini katlar ve bir "soğuma" (cooldown) başlatır,
- art arda başarılı isteklerde yavaşça normale döner.
Proxy döndürme / engel aşma YOKTUR; amaç kurallara uyarak kesintisiz çalışmaktır.
"""
from __future__ import annotations

import asyncio
import random
import time


class AdaptiveLimiter:
    def __init__(
        self,
        base_delay: float = 4.0,
        max_delay: float = 120.0,
        cooldown_start: float = 300.0,
        cooldown_max: float = 3600.0,
        jitter: float = 0.25,
        clock=time.monotonic,
        sleep=asyncio.sleep,
    ):
        self.base_delay = base_delay
        self.max_delay = max_delay
        self.cooldown_start = cooldown_start
        self.cooldown_max = cooldown_max
        self.jitter = jitter
        self.delay = base_delay
        self._clock = clock
        self._sleep = sleep
        self._next_at = 0.0
        self._cooldown_until = 0.0
        self._strikes = 0
        self._ok_streak = 0

    @property
    def cooling_down(self) -> bool:
        return self._clock() < self._cooldown_until

    def cooldown_left(self) -> float:
        return max(0.0, self._cooldown_until - self._clock())

    async def wait(self) -> None:
        now = self._clock()
        target = max(self._next_at, self._cooldown_until)
        if target > now:
            await self._sleep(target - now)
        spread = self.delay * self.jitter
        self._next_at = self._clock() + self.delay + random.uniform(-spread, spread)

    def success(self) -> None:
        self._ok_streak += 1
        if self._ok_streak >= 20:
            self._ok_streak = 0
            self._strikes = max(0, self._strikes - 1)
            self.delay = max(self.base_delay, self.delay * 0.85)

    def rate_limited(self, retry_after: float | None = None) -> float:
        """429 alındı: gecikmeyi artır, soğumaya gir. Soğuma süresini döner."""
        self._ok_streak = 0
        self._strikes += 1
        self.delay = min(self.max_delay, self.delay * 1.6)
        cool = retry_after or min(self.cooldown_max, self.cooldown_start * (2 ** (self._strikes - 1)))
        self._cooldown_until = self._clock() + cool
        return cool

    def error(self) -> None:
        """Ağ hatası vb.: kısa ek bekleme."""
        self._ok_streak = 0
        self._next_at = max(self._next_at, self._clock() + min(self.max_delay, self.delay * 2))

    def snapshot(self) -> dict:
        return {
            "delay": round(self.delay, 2),
            "cooldown_left": round(self.cooldown_left(), 1),
            "strikes": self._strikes,
        }
