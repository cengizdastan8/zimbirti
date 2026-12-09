from types import SimpleNamespace

from fastapi.testclient import TestClient

from avci.checker import MockChecker
from avci.config import Config
from avci.db import DB
from avci.engine import Engine
from avci.notify import MultiNotifier
from avci.ratelimit import AdaptiveLimiter
from avci.server import create_app
from avci.telegram_bot import TelegramBot


def make(tmp_path):
    cfg = Config(access_token="secret-token", public_url="")
    cfg.ntfy.topic = "avci-test"
    db = DB(tmp_path / "s.db")
    db.import_words("en", [{"u": "sport", "w": "sport", "z": 5.0}])
    db.import_words("ar_gulf", [{"u": "galb", "w": "galb", "z": 4.0}])
    eng = Engine(db, MockChecker(), MultiNotifier([]), AdaptiveLimiter(base_delay=0))
    app = create_app(eng, cfg, start_engine=False)
    return TestClient(app), eng, db


def test_auth_required_and_login(tmp_path):
    c, _, _ = make(tmp_path)
    assert c.get("/api/state").status_code == 401
    assert c.get("/").status_code == 200  # uygulama kabuğu açık
    r = c.get("/login?t=wrong", follow_redirects=False)
    assert r.status_code == 303 and "giris=hata" in r.headers["location"]
    r = c.get("/login?t=secret-token", follow_redirects=False)
    assert r.status_code == 303 and "avci_t" in r.headers.get("set-cookie", "")
    assert c.get("/api/state").status_code == 200
    s = c.get("/api/state").json()
    assert s["stats"]["total"] == 2


def test_bearer_header_works(tmp_path):
    c, _, _ = make(tmp_path)
    assert c.get("/api/found", headers={"Authorization": "Bearer secret-token"}).status_code == 200


def test_login_bruteforce_limited(tmp_path):
    c, _, _ = make(tmp_path)
    codes = [c.post("/api/login", json={"token": f"x{i}"}).status_code for i in range(10)]
    assert codes[:8] == [401] * 8 and codes[-1] == 429


def test_api_bruteforce_limited_and_spoofed_header_ignored(tmp_path):
    c, _, _ = make(tmp_path)
    codes = [c.get("/api/state", headers={"Authorization": f"Bearer g{i}",
                                          "cf-connecting-ip": f"10.0.0.{i}"}).status_code
             for i in range(10)]
    # Sahte cf-connecting-ip ile her istek "farklı IP" gibi görünmemeli
    assert codes[-1] == 429
    # Doğru şifre kilitlenmez
    assert c.get("/api/state", headers={"Authorization": "Bearer secret-token"}).status_code == 200


def test_non_ascii_token(tmp_path):
    cfg = Config(access_token="güçlüşifre")
    db = DB(tmp_path / "n.db")
    eng = Engine(db, MockChecker(), MultiNotifier([]), AdaptiveLimiter(base_delay=0))
    c = TestClient(create_app(eng, cfg, start_engine=False))
    assert c.post("/api/login", json={"token": "yanlış"}).status_code == 401
    assert c.post("/api/login", json={"token": "güçlüşifre"}).status_code == 200


def test_actions(tmp_path):
    c, eng, db = make(tmp_path)
    c.post("/api/login", json={"token": "secret-token"})
    r = c.post("/api/add", json={"words": "Oasis, habibi\n !!!", "watch": True}).json()
    assert r["added"] == ["oasis", "habibi"] and r["rejected"] == ["!!!"]
    w = c.get("/api/watch").json()
    assert {x["username"] for x in w} == {"oasis", "habibi"}
    assert c.post("/api/pause", json={"paused": True}).json()["paused"] is True
    assert eng.paused
    langs = c.get("/api/langs").json()
    codes = {l["code"] for l in langs}
    assert {"en", "ar_gulf", "custom"} <= codes
    assert any("Kuveyt" in l["regions"] for l in langs if l["code"] == "ar_gulf")
    assert c.post("/api/langs", json={"langs": ["ar_gulf"]}).json()["langs"] == ["ar_gulf"]
    conn = c.get("/api/connect").json()
    assert conn["ntfy_deeplink"] == "ntfy://ntfy.sh/avci-test"
    assert "<svg" in conn["login_qr"] and "secret-token" in conn["login_url"]
    assert "localhost" not in conn["login_url"] and "testserver" in conn["login_url"]
    srch = c.get("/api/search?q=spo").json()
    assert srch[0]["username"] == "sport"
    assert c.get("/manifest.webmanifest").status_code == 200
    assert c.get("/sw.js").status_code == 200


def test_stream_requires_auth(tmp_path):
    c, _, _ = make(tmp_path)
    assert c.get("/api/stream").status_code == 401


# ---------------- Telegram komutları ----------------
async def test_telegram_commands(tmp_path):
    db = DB(tmp_path / "tg.db")
    db.import_words("en", [{"u": "sport", "w": "sport", "z": 5.0}])
    eng = Engine(db, MockChecker(), MultiNotifier([]), AdaptiveLimiter(base_delay=0))
    claimed = []
    bot = TelegramBot(eng, "1:x", "", on_claim=claimed.append, claim_code="123456")
    replies = []

    async def fake_reply(chat, text):
        replies.append((chat, text))

    bot.reply = fake_reply
    # Kodsuz veya yanlış kodlu /start sahiplenemez (botu bulan yabancıya karşı)
    await bot.handle("666", "/start")
    await bot.handle("666", "/start 000000")
    assert claimed == [] and bot.chat_id == ""
    # Paneldeki kodla /start sahibi kaydeder
    await bot.handle("777", "/start 123456")
    assert claimed == ["777"] and bot.chat_id == "777"
    await bot.handle("666", "/start 123456")  # kod tek kullanımlık
    assert claimed == ["777"]
    # Yabancı sohbet komut çalıştıramaz
    assert await bot.handle("999", "/durdur") is None
    assert not eng.paused
    out = await bot.handle("777", "/ekle oasis, sport")
    assert "@oasis" in out
    await bot.handle("777", "/durdur")
    assert eng.paused
    await bot.handle("777", "/devam")
    assert not eng.paused
    out = await bot.handle("777", "/durum")
    assert "Toplam aday" in out
    out = await bot.handle("777", "/bulunanlar")
    assert "Henüz" in out
