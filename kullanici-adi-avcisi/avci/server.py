"""Web paneli (FastAPI): API + canlı akış (SSE) + PWA dosyaları.

Telefonda: tarayıcıdan aç -> "Ana ekrana ekle" -> uygulama gibi çalışır.
Giriş: config.json'daki access_token. Bilgisayar ekranındaki QR kod
`<adres>/login?t=<token>` açar ve telefona çerez olarak kaydeder.
"""
from __future__ import annotations

import asyncio
import hashlib
import hmac
import json
import secrets
import time
from contextlib import asynccontextmanager
from pathlib import Path
from urllib.parse import quote

import segno
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse, RedirectResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles

from .engine import Engine
from .languages import LANGUAGES, name_of
from .notify import Notification
from .netutil import lan_ip

WEB_DIR = Path(__file__).resolve().parent.parent / "web"
COOKIE = "avci_t"
ORDER = {code: i for i, code in enumerate(LANGUAGES)}  # languages.py'deki sıra (önemli diller önce)


def create_app(engine: Engine, cfg, *, start_engine: bool = True, extra_tasks=()) -> FastAPI:
    token = cfg.access_token

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        tasks = []
        if start_engine:
            engine.start()
        for factory in extra_tasks:
            tasks.append(asyncio.create_task(factory()))
        try:
            yield
        finally:
            for t in tasks:
                t.cancel()
            await engine.stop()

    app = FastAPI(title="Kullanıcı Adı Avcısı", lifespan=lifespan, docs_url=None, redoc_url=None)

    failed: dict[str, list[float]] = {}
    token_b = token.encode("utf-8")
    # Çereze şifrenin kendisi değil, ondan türetilen ASCII oturum anahtarı yazılır
    # (Türkçe karakterli şifre çerez başlığına sığmaz; şifre tarayıcıda saklanmamış olur).
    session_value = hmac.new(token_b, b"avci-session-v1", hashlib.sha256).hexdigest()
    MAX_FAILS, WINDOW = 8, 900

    def client_ip(request: Request) -> str:
        peer = request.client.host if request.client else "?"
        # cf-connecting-ip yalnızca bağlantı yerel cloudflared'dan geliyorsa güvenilir;
        # aksi halde herkes bu başlığı uydurup sınırı aşabilir / sahibini kilitleyebilir.
        if peer in ("127.0.0.1", "::1") and request.headers.get("cf-connecting-ip"):
            return request.headers["cf-connecting-ip"]
        return peer

    def token_ok(given: str) -> bool:
        # bytes karşılaştırma: Türkçe karakterli şifrede compare_digest(str) TypeError verir
        return bool(given) and secrets.compare_digest(given.encode("utf-8"), token_b)

    def verify(request: Request, given: str) -> bool:
        """Şifreyi doğrular; hatalı denemeleri IP başına sayar (giriş + tüm API)."""
        if token_ok(given):
            return True  # doğru şifre kilitlenmez
        ip, now = client_ip(request), time.time()
        recent = [t for t in failed.get(ip, []) if now - t < WINDOW]
        if len(recent) >= MAX_FAILS:
            raise HTTPException(429, "Çok fazla hatalı deneme. 15 dakika sonra tekrar dene.")
        recent.append(now)
        failed[ip] = recent
        if len(failed) > 1000:  # bellek sınırı: eski kayıtları at
            for k in [k for k, v in failed.items() if now - v[-1] > WINDOW]:
                failed.pop(k, None)
        return False

    def check_login(request: Request, given: str) -> bool:
        return verify(request, given)

    def auth(request: Request) -> None:
        h = request.headers.get("authorization", "")
        if h.lower().startswith("bearer "):
            if not verify(request, h[7:].strip()):
                raise HTTPException(401, "Giriş gerekli")
            return
        cookie = request.cookies.get(COOKIE) or ""
        if not cookie:
            raise HTTPException(401, "Giriş gerekli")  # çerezsiz açılış: deneme sayılmaz
        if secrets.compare_digest(cookie.encode("utf-8", "replace"), session_value.encode()):
            return
        verify(request, "")  # geçersiz çerez de hatalı deneme sayılır
        raise HTTPException(401, "Giriş gerekli")

    def row_out(r: dict) -> dict:
        langs = [x for x in (r.get("langs") or "").split(",") if x]
        return {
            "username": r["username"], "word": r.get("word"), "meaning": r.get("meaning"),
            "langs": langs, "lang_names": [name_of(x) for x in langs], "score": r["score"],
            "status": r["status"], "watch": bool(r.get("watch")),
            "last_checked": r.get("last_checked"), "status_since": r.get("status_since"),
            "checks": r.get("checks", 0), "detail": r.get("detail"),
        }

    # ---------- giriş ----------
    @app.get("/login")
    async def login(request: Request, t: str = ""):
        if not check_login(request, t):
            return RedirectResponse("/?giris=hata", status_code=303)
        resp = RedirectResponse("/", status_code=303)
        resp.set_cookie(COOKIE, session_value, max_age=365 * 86400, httponly=True, samesite="lax")
        return resp

    @app.post("/api/login")
    async def api_login(request: Request, body: dict):
        t = str(body.get("token", ""))
        if not check_login(request, t):
            raise HTTPException(401, "Şifre yanlış")
        resp = JSONResponse({"ok": True})
        resp.set_cookie(COOKIE, session_value, max_age=365 * 86400, httponly=True, samesite="lax")
        return resp

    @app.get("/api/health")
    async def health():
        return {"ok": True}

    # ---------- okuma ----------
    @app.get("/api/state", dependencies=[Depends(auth)])
    async def state():
        s = engine.db.stats()
        return {"engine": engine.state(), "stats": s, "recent": list(engine.recent)[:30],
                "now": time.time(),  # panel: "açılıştan önceki olaylar için uyarı verme" sınırı
                "notify": {"ntfy": bool(cfg.ntfy.topic), "telegram": bool(cfg.telegram.token)}}

    @app.get("/api/found", dependencies=[Depends(auth)])
    async def found(limit: int = 200):
        return [row_out(r) for r in engine.db.found(min(limit, 1000))]

    @app.get("/api/watch", dependencies=[Depends(auth)])
    async def watched():
        return [row_out(r) for r in engine.db.watched()]

    @app.get("/api/search", dependencies=[Depends(auth)])
    async def search(q: str = ""):
        if not q.strip():
            return []
        return [row_out(r) for r in engine.db.search(q)]

    @app.get("/api/events", dependencies=[Depends(auth)])
    async def events(limit: int = 100, kinds: str = ""):
        ks = [k for k in kinds.split(",") if k] or None
        out = []
        for e in engine.db.events(min(limit, 500), ks):
            r = engine.db.get(e["username"])
            e["row"] = row_out(r) if r else None
            out.append(e)
        return out

    lang_cache: dict = {"at": 0.0, "data": None}

    @app.get("/api/langs", dependencies=[Depends(auth)])
    async def langs():
        if lang_cache["data"] is None or time.time() - lang_cache["at"] > 600:
            lang_cache["data"] = engine.db.per_lang()
            lang_cache["at"] = time.time()
        per = lang_cache["data"]
        active = set(engine.langs)
        return [{"code": c, "name": LANGUAGES.get(c, (c, ""))[0],
                 "regions": LANGUAGES.get(c, ("", ""))[1], "count": n,
                 "active": (not active) or c in active}
                for c, n in sorted(per.items(), key=lambda kv: (ORDER.get(kv[0], 999), kv[0]))]

    @app.get("/api/connect", dependencies=[Depends(auth)])
    async def connect(request: Request):
        base = cfg.public_url.rstrip("/") or str(request.base_url).rstrip("/")
        if not cfg.public_url and request.url.hostname in ("localhost", "127.0.0.1", "::1"):
            # Bilgisayarda açıldıysa QR'a localhost değil, telefonun ulaşabileceği yerel IP yaz
            base = f"http://{lan_ip()}:{request.url.port or cfg.port}"
        login_url = f"{base}/login?t={quote(token, safe='')}"
        ntfy_url = f"{cfg.ntfy.server.rstrip('/')}/{cfg.ntfy.topic}"
        # ntfy://sunucu/konu -> telefonda QR okutunca ntfy uygulaması tek dokunuşla abone olur
        ntfy_host = cfg.ntfy.server.split("://", 1)[-1].rstrip("/")
        ntfy_deeplink = f"ntfy://{ntfy_host}/{cfg.ntfy.topic}"
        return {
            "login_url": login_url,
            "login_qr": segno.make(login_url, error="m").svg_inline(scale=5, border=2, omitsize=True),
            "ntfy_topic": cfg.ntfy.topic, "ntfy_url": ntfy_url,
            "ntfy_deeplink": ntfy_deeplink,
            "ntfy_qr": segno.make(ntfy_deeplink, error="m").svg_inline(scale=5, border=2, omitsize=True),
            "public_url": cfg.public_url,
            "telegram": bool(cfg.telegram.token),
            "telegram_claimed": bool(cfg.telegram.chat_id),
            "telegram_code": getattr(app.state, "telegram_code", None),
        }

    # ---------- yazma ----------
    @app.post("/api/watch", dependencies=[Depends(auth)])
    async def set_watch(body: dict):
        ok = engine.db.set_watch(str(body.get("username", "")), bool(body.get("watch", True)))
        engine._wake.set()
        return {"ok": ok}

    @app.post("/api/add", dependencies=[Depends(auth)])
    async def add(body: dict):
        raw = str(body.get("words", ""))
        parts = [p for p in raw.replace(",", " ").replace("\n", " ").split(" ") if p.strip()]
        added, rejected = [], []
        for p in parts[:500]:
            u = engine.db.add_custom(p, watch=bool(body.get("watch", True)))
            (added if u else rejected).append(u or p)
        lang_cache["data"] = None
        engine._wake.set()
        return {"added": added, "rejected": rejected}

    @app.post("/api/pause", dependencies=[Depends(auth)])
    async def pause(body: dict):
        engine.set_paused(bool(body.get("paused", True)))
        return engine.state()

    @app.post("/api/langs", dependencies=[Depends(auth)])
    async def set_langs(body: dict):
        langs = [str(x) for x in body.get("langs", []) if str(x)]
        engine.set_langs(langs)
        return {"langs": engine.langs}

    @app.post("/api/test-notify", dependencies=[Depends(auth)])
    async def test_notify():
        res = await engine.notifier.send(Notification(
            title="Test: Kullanıcı Adı Avcısı", message="Bildirimler çalışıyor ✅ (ğüşiöç)",
            priority=4, tags=["white_check_mark"]))
        errors = [e for e in (getattr(n, "last_error", None) for n in engine.notifier.notifiers) if e]
        return {"sent": res, "configured": engine.notifier.enabled, "errors": errors}

    # ---------- canlı akış ----------
    @app.get("/api/stream", dependencies=[Depends(auth)])
    async def stream(request: Request):
        q = engine.broker.subscribe()

        async def gen():
            try:
                yield "retry: 3000\n\n"
                yield _sse("state", engine.state())
                while True:
                    if await request.is_disconnected():
                        break
                    try:
                        msg = await asyncio.wait_for(q.get(), timeout=15)
                        yield _sse(msg["kind"], msg["data"])
                    except asyncio.TimeoutError:
                        # tüneller (Cloudflare) boşta bağlantıyı kapatmasın diye kalp atışı
                        yield _sse("state", engine.state())
            finally:
                engine.broker.unsubscribe(q)

        return StreamingResponse(gen(), media_type="text/event-stream", headers={
            "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no",
            "Connection": "keep-alive"})

    @app.middleware("http")
    async def no_cache_html(request: Request, call_next):
        resp = await call_next(request)
        # Kabuk dosyaları her zaman yeniden doğrulansın (eski app.js + yeni index.html karışmasın)
        if not request.url.path.startswith("/api/") and "Cache-Control" not in resp.headers:
            resp.headers["Cache-Control"] = "no-cache"
        return resp

    app.mount("/", StaticFiles(directory=WEB_DIR, html=True), name="web")
    return app


def _sse(event: str, data) -> str:
    payload = json.dumps(data, ensure_ascii=False, default=str)
    return f"event: {event}\ndata: {payload}\n\n"
