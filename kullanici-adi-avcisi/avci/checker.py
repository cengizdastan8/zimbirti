"""Instagram kullanıcı adı denetleyicisi (katmanlı) — Aralık 2026 durumuna göre.

ARAŞTIRMA ÖZETİ (docs/ARASTIRMA.md):
- `web_profile_info` Kasım 2026'dan beri girişsiz isteklere HER hesap için 404 döner -> işe yaramaz.
- Eski `web_create_ajax/attempt` ve `check_username` girişsiz isteklerde anında 429 -> ölü.
- Çalışan yol: (L1) profil SAYFASI + (L2) kayıt formunun GraphQL doğrulaması
  `useCAARegistrationFieldValidationQuery` -> `xfb_caa_registration_field_validation`.

L1 — Profil sayfası (ucuz, her aday için)
    GET https://www.instagram.com/<ad>/  (tarayıcı gezinme başlıkları, yönlendirme izlenmez)
    sayfada O ADA ait hesap verisi (xig_user_by_username+pk / "(@ad)" başlık) -> 'taken'
    404 veya "Sorry, this page isn't available" -> 'no_profile' (henüz "boş" DEĞİL!)
    girişe/challenge'a yönlendirme, 429, 401, işaretsiz genel sayfa -> 'rate_limited'
    Kalibrasyon: her ~250 kontrolde bilinen bir hesap (instagram) 'taken', rastgele 20 harf
    'no_profile' çıkmalı; çıkmazsa sonuçlara güvenilmez -> 'rate_limited'.

L2 — Kayıt formu doğrulaması (pahalı: IP başına ~20-40 / 25 dk)
    Yalnızca L1 'no_profile' dediğinde çalışır.
    SUCCESS                                   -> 'available'  (gerçekten alınabilir)
    "The username X is not available."        -> 'held' (banlı / devre dışı / 14 gün bekleme / rezerve)
    başka hata                                -> 'invalid'
    Reddedince rastgele 22 harflik "kontrol adı" denenir; o da reddedilirse Instagram
    her şeyi reddediyordur (kısıtlama) -> 'rate_limited' (sonuç kaydedilmez).
    Uygulama: Playwright (gerçek formu doldurur, doc_id değişse de çalışır) veya
    ham HTTP GraphQL (yedek; doc_id ayarlanabilir).

Hesap OLUŞTURULMAZ, giriş yapılmaz, şifre gönderilmez.
"""
from __future__ import annotations

import asyncio
import json
import logging
import random
import re
import string
import time
from collections import deque
from dataclasses import dataclass
from urllib.parse import urlencode

log = logging.getLogger("avci.checker")

APP_ID = "936619743392459"
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
NAV_HEADERS = {
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
    "Sec-Fetch-Dest": "document",
    "Sec-Fetch-Mode": "navigate",
    "Sec-Fetch-Site": "none",
    "Sec-Fetch-User": "?1",
    "Upgrade-Insecure-Requests": "1",
}
NO_PROFILE_MARKERS = (
    "sorry, this page isn't available",
    "sorry, this page isn&#039;t available",
    "profile isn't available",
    "profile isn&#039;t available",
    "the link you followed may be broken",
)
WAIT_MARKERS = ("please wait a few minutes", "wait a few minutes", "try again later")
CAA_QUERY = "useCAARegistrationFieldValidationQuery"
DEFAULT_DOC_ID = "26387190147557007"  # Ekim 2026; değişebilir -> Playwright modu bundan etkilenmez


@dataclass
class CheckResult:
    # taken | no_profile | confirming | available | held | invalid | rate_limited | error
    status: str
    detail: str | None = None
    retry_after: float | None = None   # göreli saniye (hız sınırı için)
    layer: str = ""                    # "L1" | "L2"
    recheck_at: float | None = None    # mutlak zaman: L2 bütçesi ne zaman boşalır


def random_control_name(n: int = 22) -> str:
    return "".join(random.choices(string.ascii_lowercase, k=n))


# ---------------------------------------------------------------- L1: profil sayfası
def classify_profile(status: int, body: str, location: str, username: str) -> CheckResult:
    u = username.lower()
    if status in (301, 302, 303, 307, 308):
        loc = (location or "").lower()
        if "/accounts/login" in loc or "/challenge" in loc or "login" in loc:
            return CheckResult("rate_limited", "girişe yönlendirildi", layer="L1")
        return CheckResult("error", f"yönlendirme: {loc[:80]}", layer="L1")
    if status == 404:
        return CheckResult("no_profile", "profil sayfası 404", layer="L1")
    if status == 429:
        return CheckResult("rate_limited", "429", layer="L1")
    if status in (401, 403):
        return CheckResult("rate_limited", f"HTTP {status}", layer="L1")
    if status != 200:
        return CheckResult("error", f"HTTP {status}", layer="L1")
    low = body.lower()
    esc = re.escape(u)
    taken_patterns = (
        rf'"xig_user_by_username"\s*:\s*\{{[^{{}}]{{0,4000}}?"username"\s*:\s*"{esc}"',
        rf'"username"\s*:\s*"{esc}"[^{{}}]{{0,400}}?"pk"\s*:\s*"?\d+',
        rf'"pk"\s*:\s*"?\d+"?[^{{}}]{{0,400}}?"username"\s*:\s*"{esc}"',
        rf"\(@{esc}\)",
        rf"instagram://user\?username={esc}\b",
    )
    for p in taken_patterns:
        if re.search(p, low):
            return CheckResult("taken", "profil var", layer="L1")
    if any(m in low for m in NO_PROFILE_MARKERS):
        return CheckResult("no_profile", "profil yok işareti", layer="L1")
    if any(m in low for m in WAIT_MARKERS):
        return CheckResult("rate_limited", "bekle mesajı", layer="L1")
    # İşaretsiz genel "Instagram" kabuğu: engellenmiş olabiliriz, karar verme
    return CheckResult("rate_limited", "genel sayfa (işaret yok)", layer="L1")


class _Http:
    """curl_cffi (Chrome TLS parmak izi) varsa onu, yoksa httpx kullanır."""

    def __init__(self, timeout: float, proxy: str = "", base_url: str = "https://"):
        self.timeout = timeout
        self.kind = "httpx"
        try:
            if not base_url.startswith("https://"):
                # TLS parmak izi yalnızca HTTPS'te anlamlı; yerel test sunucusu (http) için httpx
                raise ImportError("plain http")
            from curl_cffi.requests import AsyncSession  # type: ignore

            self.session = AsyncSession(impersonate="chrome", timeout=timeout,
                                        proxies={"https": proxy, "http": proxy} if proxy else None)
            self.kind = "curl_cffi"
        except Exception:  # curl_cffi kurulu değil
            import httpx

            try:
                self.session = httpx.AsyncClient(timeout=timeout, http2=True, proxy=proxy or None,
                                                 headers={"User-Agent": UA})
            except ImportError:  # h2 paketi yok
                self.session = httpx.AsyncClient(timeout=timeout, proxy=proxy or None,
                                                 headers={"User-Agent": UA})

    async def get(self, url: str, headers: dict) -> tuple[int, str, str, dict]:
        if self.kind == "curl_cffi":
            r = await self.session.get(url, headers=headers, allow_redirects=False)
        else:
            r = await self.session.get(url, headers=headers, follow_redirects=False)
        return r.status_code, r.text, r.headers.get("location", ""), dict(r.cookies)

    async def post(self, url: str, data: str, headers: dict) -> tuple[int, str]:
        if self.kind == "curl_cffi":
            r = await self.session.post(url, data=data, headers=headers, allow_redirects=False)
        else:
            r = await self.session.post(url, content=data, headers=headers, follow_redirects=False)
        return r.status_code, r.text

    def cookie(self, name: str) -> str | None:
        try:
            return self.session.cookies.get(name)
        except Exception:
            return None

    async def aclose(self) -> None:
        try:
            await self.session.close() if self.kind == "curl_cffi" else await self.session.aclose()
        except Exception:
            pass


class ProfileProbe:
    def __init__(self, base_url: str, timeout: float = 20.0, proxy: str = "",
                 calibrate_every: int = 150, known_taken: str = "instagram"):
        self.base_url = base_url.rstrip("/")
        self.http = _Http(timeout, proxy, base_url)
        self.calibrate_every = calibrate_every
        self.known_taken = known_taken
        self._since_cal = calibrate_every  # ilk istekte kalibre et
        self.blind = False

    async def _fetch(self, username: str) -> CheckResult:
        st, body, loc, _ = await self.http.get(f"{self.base_url}/{username}/", NAV_HEADERS)
        return classify_profile(st, body, loc, username)

    async def calibrate(self) -> bool:
        a = await self._fetch(self.known_taken)
        b = await self._fetch(random_control_name(20))
        ok = a.status == "taken" and b.status == "no_profile"
        self.blind = not ok
        if not ok:
            log.warning("L1 kalibrasyon başarısız: bilinen=%s rastgele=%s", a.status, b.status)
        return ok

    async def check(self, username: str) -> CheckResult:
        if self._since_cal >= self.calibrate_every or self.blind:
            try:
                ok = await self.calibrate()
            except Exception:
                self.recalibrate_soon()  # ağ hatası: bir sonraki kontrolde yeniden sına
                raise
            self._since_cal = 0
            if not ok:
                return CheckResult("rate_limited", "kalibrasyon başarısız (Instagram sonuçları güvenilmez)",
                                   layer="L1")
        self._since_cal += 1
        res = await self._fetch(username)
        if res.status == "rate_limited":
            self.recalibrate_soon()  # soğumadan sonra önce kendini sına
        return res

    def recalibrate_soon(self) -> None:
        self._since_cal = self.calibrate_every

    async def aclose(self) -> None:
        await self.http.aclose()


# ---------------------------------------------------------------- L2: kayıt doğrulaması
def find_validation(obj) -> dict | None:
    """JSON içinde xfb_caa_registration_field_validation düğümünü bulur."""
    if isinstance(obj, dict):
        if "xfb_caa_registration_field_validation" in obj:
            v = obj["xfb_caa_registration_field_validation"]
            return v if isinstance(v, dict) else None
        for v in obj.values():
            r = find_validation(v)
            if r is not None:
                return r
    elif isinstance(obj, list):
        for v in obj:
            r = find_validation(v)
            if r is not None:
                return r
    return None


def parse_graphql_text(text: str) -> dict | None:
    text = text.strip()
    if text.startswith("for (;;);"):
        text = text[len("for (;;);"):]
    # Bazen birden çok JSON satırı (akış) gelir
    for line in [text, *text.splitlines()]:
        try:
            v = find_validation(json.loads(line))
            if v is not None:
                return v
        except (json.JSONDecodeError, ValueError):
            continue
    return None


def classify_validation(v: dict | None, username: str) -> tuple[str, str]:
    """-> (verdict, message): verdict ∈ success | not_available | other | unknown"""
    if not v:
        return "unknown", "doğrulama yanıtı yok"
    status = str(v.get("status", "")).upper()
    err = v.get("error") or {}
    msg = str(err.get("message", "") if isinstance(err, dict) else err)
    if status == "SUCCESS":
        return "success", "kayıt doğrulaması: kullanılabilir"
    low = msg.lower()
    if "not available" in low or "isn't available" in low or "is taken" in low:
        return "not_available", msg[:120]
    if status == "VALIDATION_ERROR":
        return "other", msg[:120] or "VALIDATION_ERROR"
    return "unknown", (msg or status)[:120]


class L2NotSent(Exception):
    """Doğrulama isteği Instagram'a hiç gitmedi (sayfa açılmadı / kutu yok) -> bütçe iade."""


class _SignupBase:
    async def validate(self, username: str) -> tuple[str, str]:
        raise NotImplementedError

    async def aclose(self) -> None:
        pass


class PlaywrightSignup(_SignupBase):
    """Gerçek kayıt sayfasını açık tutar, kullanıcı adı kutusuna yazar, GraphQL cevabını yakalar."""

    SELECTORS = ("input[aria-label='Username']", "input[name='username']",
                 "input[autocomplete='username']")

    def __init__(self, base_url: str, headless: bool = True, executable_path: str = "",
                 reload_every: int = 30):
        self.base_url = base_url.rstrip("/")
        self.headless = headless
        self.executable_path = executable_path or None
        self.reload_every = reload_every
        self._pw = self._browser = self._page = None
        self._uses = 0
        self._lock = asyncio.Lock()

    async def _ensure(self):
        if self._page is not None and self._uses < self.reload_every:
            return self._page
        from playwright.async_api import async_playwright

        if self._browser is not None and not self._browser.is_connected():
            # Chromium çöktü/kapandı: baştan başlat
            self._browser = self._page = None
        if self._pw is None:
            self._pw = await async_playwright().start()
        if self._browser is None:
            self._browser = await self._pw.chromium.launch(
                headless=self.headless, executable_path=self.executable_path)
        if self._page is not None:
            try:
                await self._page.context.close()
            except Exception:
                pass
            self._page = None
        ctx = await self._browser.new_context(locale="en-US", user_agent=UA,
                                              extra_http_headers={"Accept-Language": "en-US,en;q=0.9"})
        try:
            page = await ctx.new_page()
            await page.goto(f"{self.base_url}/accounts/emailsignup/", wait_until="domcontentloaded",
                            timeout=45000)
        except Exception:
            await ctx.close()  # bağlam sızıntısı olmasın
            raise
        self._page, self._uses = page, 0
        return page

    async def _field(self, page):
        for sel in self.SELECTORS:
            loc = page.locator(sel).first
            try:
                await loc.wait_for(state="visible", timeout=8000)
                return loc
            except Exception:
                continue
        raise RuntimeError("kayıt formunda kullanıcı adı kutusu bulunamadı")

    async def validate(self, username: str) -> tuple[str, str]:
        async with self._lock:
            try:
                page = await self._ensure()
                self._uses += 1
                field = await self._field(page)
            except Exception as e:
                self._page_broken()
                raise L2NotSent(f"kayıt sayfası hazır değil: {type(e).__name__}") from e

            def match(resp) -> bool:
                req = resp.request
                if req.method != "POST" or "/graphql" not in resp.url:
                    return False
                pd = req.post_data or ""
                return CAA_QUERY in pd and username in pd

            try:
                async with page.expect_response(match, timeout=15000) as info:
                    await field.fill("")
                    await field.type(username, delay=35)
                    await field.press("Tab")
                resp = await info.value
                text = await resp.text()
            except Exception as e:
                self._page_broken()
                return "unknown", f"form yanıtı alınamadı: {type(e).__name__}"
            return classify_validation(parse_graphql_text(text), username)

    def _page_broken(self) -> None:
        self._uses = self.reload_every  # bir sonraki çağrıda sayfayı yenile

    async def aclose(self) -> None:
        try:
            if self._browser:
                await self._browser.close()
            if self._pw:
                await self._pw.stop()
        except Exception:
            pass


class HttpSignup(_SignupBase):
    """Yedek: kayıt sayfasından csrftoken + LSD alıp GraphQL'e doğrudan istek atar."""

    LSD_RE = re.compile(r'"LSD"\s*,\s*\[\]\s*,\s*\{"token"\s*:\s*"([^"]+)"')
    REV_RE = re.compile(r'"client_revision"\s*:\s*(\d+)')
    CSRF_RE = re.compile(r'"csrf_token"\s*:\s*"([^"]+)"')

    def __init__(self, base_url: str, timeout: float = 20.0, proxy: str = "",
                 doc_id: str = DEFAULT_DOC_ID):
        self.base_url = base_url.rstrip("/")
        self.http = _Http(timeout, proxy, base_url)
        self.doc_id = doc_id
        self._tok: dict | None = None
        self._tok_at = 0.0

    async def _tokens(self) -> dict | None:
        if self._tok and time.time() - self._tok_at < 1800:
            return self._tok
        st, body, _, cookies = await self.http.get(f"{self.base_url}/accounts/emailsignup/",
                                                   NAV_HEADERS)
        csrf = self.http.cookie("csrftoken") or cookies.get("csrftoken")
        if not csrf:
            m = self.CSRF_RE.search(body)
            csrf = m.group(1) if m else None
        lsd = self.LSD_RE.search(body)
        rev = self.REV_RE.search(body)
        if not csrf or not lsd:
            return None
        self._tok = {"csrf": csrf, "lsd": lsd.group(1), "rev": rev.group(1) if rev else ""}
        self._tok_at = time.time()
        return self._tok

    async def validate(self, username: str) -> tuple[str, str]:
        tok = await self._tokens()
        if not tok:
            return "unknown", "kayıt sayfası jetonları alınamadı"
        variables = {"input": {"fetch_username_suggestions": True, "field_name": "USERNAME",
                               "username": {"sensitive_string_value": username}}, "scale": 1}
        form = {"av": "0", "__d": "www", "__user": "0", "__a": "1", "lsd": tok["lsd"],
                "__rev": tok["rev"], "fb_api_caller_class": "RelayModern",
                "fb_api_req_friendly_name": CAA_QUERY,
                "variables": json.dumps(variables, separators=(",", ":")),
                "server_timestamps": "true", "doc_id": self.doc_id}
        headers = {
            "Content-Type": "application/x-www-form-urlencoded", "X-CSRFToken": tok["csrf"],
            "X-IG-App-ID": APP_ID, "X-FB-LSD": tok["lsd"], "X-FB-Friendly-Name": CAA_QUERY,
            "X-ASBD-ID": "359341", "Origin": self.base_url,
            "Referer": f"{self.base_url}/accounts/emailsignup/", "Accept": "*/*",
            "Accept-Language": "en-US,en;q=0.9", "Sec-Fetch-Site": "same-origin",
            "Sec-Fetch-Mode": "cors", "Sec-Fetch-Dest": "empty",
        }
        st, text = await self.http.post(f"{self.base_url}/api/graphql", urlencode(form), headers)
        if st == 429:
            return "throttled", "429"
        if st >= 400:
            self._tok = None
            return "unknown", f"GraphQL HTTP {st}"
        return classify_validation(parse_graphql_text(text), username)

    async def aclose(self) -> None:
        await self.http.aclose()


class SlidingBudget:
    """L2 bütçesi: `window` saniyede en fazla `limit` istek. Kısıtlamada soğuma."""

    def __init__(self, limit: int = 15, window: float = 1800, clock=time.time):
        self.limit, self.window, self.clock = limit, window, clock
        self.used: deque[float] = deque()
        self.cool_until = 0.0

    def _trim(self) -> None:
        now = self.clock()
        while self.used and now - self.used[0] > self.window:
            self.used.popleft()

    def available(self) -> bool:
        self._trim()
        return self.clock() >= self.cool_until and len(self.used) < self.limit

    def next_free_at(self) -> float:
        self._trim()
        t = self.cool_until
        if len(self.used) >= self.limit:
            t = max(t, self.used[0] + self.window)
        return max(t, self.clock())

    def take(self) -> None:
        self.used.append(self.clock())

    def refund(self) -> None:
        if self.used:
            self.used.pop()

    def cooldown(self, seconds: float = 1500) -> None:
        self.cool_until = self.clock() + seconds

    def snapshot(self) -> dict:
        self._trim()
        return {"used": len(self.used), "limit": self.limit,
                "cooldown_left": max(0, round(self.cool_until - self.clock()))}


# ---------------------------------------------------------------- birleşik
class LayeredChecker:
    def __init__(self, probe, signup: _SignupBase | None, budget: SlidingBudget | None = None,
                 l2_cooldown: float = 1500, double_confirm: bool = True,
                 confirm_delay: float = 180, clock=time.time):
        self.probe = probe
        self.signup = signup
        self.budget = budget or SlidingBudget()
        self.l2_cooldown = l2_cooldown
        # Araştırma: 14 gün bekleme/silinme sürecindeki adlar tek seferlik SUCCESS verebilir;
        # birkaç dakika arayla İKİ başarılı doğrulama olmadan "boş" deme.
        self.double_confirm = double_confirm
        self.confirm_delay = confirm_delay
        self.clock = clock
        self._not_sent = 0
        self._avail_l2_at: dict[str, float] = {}  # boş adın son L2 doğrulama zamanı (yaklaşık)
        self.reverify_after = 6 * 3600

    # L2 bekleyen durumlar: bütçe doluyken bunlar için L1 isteği bile atmaya gerek yok
    L2_WAITING = ("no_profile", "confirming", "held")

    async def _recheck_available(self, username: str) -> CheckResult:
        """Boş bulunmuş ad hâlâ profilsiz: normalde bütçe harcamadan boş say. Yaklaşık 6 saatte bir
        L2 ile yeniden doğrula (bu arada askıya alınmış/rezerve edilmiş olabilir). Yeni adların
        doğrulaması öncelikli: yalnızca bütçenin yarısından fazlası boşken yapılır."""
        now = self.clock()
        if username not in self._avail_l2_at:
            # Bu oturumda ilk kez görülüyor: sık yeniden başlatılan bilgisayarda da sıra gelsin diye dağıt
            self._avail_l2_at[username] = now - random.uniform(0, self.reverify_after)
        due = now - self._avail_l2_at[username] >= self.reverify_after
        if self.signup is None or not due or not self._spare_budget():
            return CheckResult("available", "hâlâ profil yok", layer="L1")
        self._avail_l2_at[username] = now
        res = await self._confirm(username)
        if res.status in ("available", "held"):
            return res
        # Kararsız/beklenmeyen L2 cevabı tek başına boş adı düşürmez; yarı sürede tekrar dene
        self._avail_l2_at[username] = now - self.reverify_after / 2
        return CheckResult("available", f"hâlâ profil yok (L2: {res.status})", layer="L1")

    def _spare_budget(self) -> bool:
        return self.budget.available() and len(self.budget.used) <= self.budget.limit // 2

    def defer_until(self, prev_status: str | None) -> float | None:
        """Bu ad için şimdi istek atmak boşuna mı? Öyleyse ne zaman denenmeli (mutlak zaman)."""
        if self.signup is None or prev_status not in self.L2_WAITING:
            return None
        if self.budget.available():
            return None
        return self.budget.next_free_at()

    def snapshot(self) -> dict:
        return {"l2": self.budget.snapshot(), "l2_enabled": self.signup is not None,
                "l1_blind": getattr(self.probe, "blind", False)}

    async def check(self, username: str, prev_status: str | None = None) -> CheckResult:
        res = await self._check(username, prev_status)
        if res.status == "available":
            if res.layer == "L2":  # az önce kayıt formuyla doğrulandı: yeniden doğrulama saati buradan
                self._avail_l2_at[username] = self.clock()
        elif res.status in ("taken", "held", "invalid", "no_profile", "confirming"):
            self._avail_l2_at.pop(username, None)  # geçici hata/limit takvimi bozmaz
        return res

    async def _check(self, username: str, prev_status: str | None) -> CheckResult:
        try:
            first = await self.probe.check(username)
        except Exception as e:
            return CheckResult("error", f"L1 ağ: {type(e).__name__}", layer="L1")
        if first.status != "no_profile":
            return first
        if prev_status == "available":
            return await self._recheck_available(username)
        if self.signup is None:
            return first
        if not self.budget.available():
            first.recheck_at = self.budget.next_free_at()
            first.detail = "profil yok — L2 doğrulama sırada"
            return self._keep_prev(first, prev_status)
        res = await self._confirm(username)
        if res.status == "available" and self.double_confirm and prev_status != "confirming":
            return CheckResult("confirming", "1. doğrulama geçti — birkaç dakika sonra tekrar",
                               layer="L2", recheck_at=self.clock() + self.confirm_delay)
        return self._keep_prev(res, prev_status)

    @staticmethod
    def _keep_prev(res: CheckResult, prev_status: str | None) -> CheckResult:
        """L2 karar veremediyse ('no_profile'), önceki bilgiyi (confirming/held) kaybetme."""
        if res.status == "no_profile" and prev_status in ("confirming", "held"):
            res.status = prev_status
        return res

    async def _validate(self, username: str) -> tuple[str, str]:
        self.budget.take()
        try:
            verdict = await self.signup.validate(username)
            self._not_sent = 0
            return verdict
        except L2NotSent as e:
            self.budget.refund()  # Instagram'a istek gitmedi: bütçeden düşme
            self._not_sent += 1
            if self._not_sent >= 3:  # sayfa sürekli bozuk: L2'yi bir süre dinlendir
                self.budget.cooldown(600)
                self._not_sent = 0
            return "unknown", str(e)[:120]
        except Exception as e:
            return "unknown", f"L2 hata: {type(e).__name__}: {e}"[:120]

    async def _confirm(self, username: str) -> CheckResult:
        res = await self._confirm_inner(username)
        if res.status == "no_profile":
            res.recheck_at = self.budget.next_free_at()
        return res

    async def _confirm_inner(self, username: str) -> CheckResult:
        verdict, msg = await self._validate(username)
        if verdict == "success":
            return CheckResult("available", msg, layer="L2")
        if verdict == "throttled":
            self.budget.cooldown(self.l2_cooldown)
            return CheckResult("no_profile", "L2 kısıtlandı — sonra doğrulanacak", layer="L2")
        if verdict == "unknown":
            return CheckResult("no_profile", f"L2 belirsiz: {msg}", layer="L2")
        # Reddedildi: Instagram şu an her şeyi mi reddediyor? Kontrol adıyla dene
        if not self.budget.available():
            return CheckResult("no_profile", "reddedildi; kontrol adı için bütçe bekleniyor", layer="L2")
        cverdict, _ = await self._validate(random_control_name())
        if cverdict != "success":
            self.budget.cooldown(self.l2_cooldown)
            return CheckResult("no_profile", "L2 kısıtlamada (kontrol adı da reddedildi)", layer="L2")
        if verdict == "not_available":
            return CheckResult("held", f"profil yok ama ad tutuluyor: {msg}", layer="L2")
        return CheckResult("invalid", msg, layer="L2")

    async def aclose(self) -> None:
        for x in (self.probe, self.signup):
            if x is not None and hasattr(x, "aclose"):
                await x.aclose()


class MockChecker:
    """Testler için bellek içi denetleyici: durumlar dışarıdan ayarlanır."""

    def __init__(self, states: dict[str, str] | None = None, default: str = "taken"):
        self.states = dict(states or {})
        self.default = default
        self.calls: list[str] = []

    async def check(self, username: str, prev_status: str | None = None) -> CheckResult:
        self.calls.append(username)
        return CheckResult(self.states.get(username, self.default), "mock")


def build_checker(cfg) -> LayeredChecker:
    c = cfg.checker
    probe = ProfileProbe(c.base_url, c.timeout, c.proxy, calibrate_every=c.calibrate_every)
    signup: _SignupBase | None = None
    if c.signup_mode == "playwright":
        try:
            import playwright  # noqa: F401

            signup = PlaywrightSignup(c.base_url, headless=c.headless,
                                      executable_path=c.browser_path)
        except ImportError:
            log.warning("playwright kurulu değil -> HTTP yedek doğrulama kullanılacak")
            signup = HttpSignup(c.base_url, c.timeout, c.proxy, c.caa_doc_id)
    elif c.signup_mode == "http":
        signup = HttpSignup(c.base_url, c.timeout, c.proxy, c.caa_doc_id)
    budget = SlidingBudget(limit=c.l2_per_window, window=c.l2_window)
    return LayeredChecker(probe, signup, budget, l2_cooldown=c.l2_cooldown,
                          double_confirm=c.double_confirm, confirm_delay=c.confirm_delay)
