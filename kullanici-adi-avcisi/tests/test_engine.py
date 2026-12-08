import asyncio
import json

import httpx

from avci.checker import CheckResult, MockChecker
from avci.db import DB
from avci.engine import Engine
from avci.notify import MultiNotifier, Notification, NtfyNotifier, TelegramNotifier
from avci.ratelimit import AdaptiveLimiter


class Clock:
    def __init__(self):
        self.t = 1_000_000.0

    def __call__(self):
        return self.t


class CaptureNotifier:
    def __init__(self):
        self.sent: list[Notification] = []

    async def send(self, n):
        self.sent.append(n)
        return True


async def _nosleep(_):
    return None


def make_engine(tmp_path, checker, clock=None):
    db = DB(tmp_path / "t.db")
    db.import_words("en", [{"u": "sport", "w": "sport", "z": 5.0},
                           {"u": "oasis", "w": "oasis", "z": 3.5},
                           {"u": "zebra", "w": "zebra", "z": 3.9}])
    cap = CaptureNotifier()
    eng = Engine(db, checker, MultiNotifier([cap]),
                 AdaptiveLimiter(base_delay=0, jitter=0, sleep=_nosleep),
                 public_url="https://pc.example.ts.net", clock=clock or Clock())
    return eng, db, cap


async def test_drop_is_detected_notified_and_engine_continues(tmp_path):
    clk = Clock()
    chk = MockChecker(default="taken")
    eng, db, cap = make_engine(tmp_path, chk, clk)
    for row in db.next_due(clk(), None, limit=10):
        await eng.check_one(row)
    assert db.get("oasis")["status"] == "taken" and db.get("oasis")["ever_taken"] == 1
    assert cap.sent == []

    # oasis düştü: önce 'confirming', sonra 'available'
    chk.states["oasis"] = "confirming"
    await eng.check_one(db.get("oasis"))
    assert db.get("oasis")["status"] == "confirming"
    chk.states["oasis"] = "available"
    await eng.check_one(db.get("oasis"))
    row = db.get("oasis")
    assert row["status"] == "available"
    kinds = [e["kind"] for e in db.events()]
    assert "dropped" in kinds and "released" in kinds
    assert len(cap.sent) == 1
    n = cap.sent[0]
    assert "DÜŞTÜ" in n.title and n.priority == 5 and n.copy == "oasis"
    assert any("pc.example.ts.net" in a["url"] for a in n.actions)
    assert db.found()[0]["username"] == "oasis"

    # Motor durmaz: sıradaki adayları denemeye devam eder
    clk.t += 60 * 86400  # en seyrek aralık (45 gün) bile geçti
    due = db.next_due(clk(), None, limit=10)
    assert {r["username"] for r in due} >= {"sport", "zebra"}


async def test_rate_limit_postpones_without_changing_status(tmp_path):
    clk = Clock()

    class RL:
        async def check(self, u, prev=None):
            return CheckResult("rate_limited", "429")

    eng, db, _ = make_engine(tmp_path, RL(), clk)
    row = db.next_due(clk(), None)[0]
    await eng.check_one(row)
    after = db.get(row["username"])
    assert after["status"] == "unknown"
    assert after["next_check"] >= clk() + 299
    assert eng.limiter.cooling_down


async def test_error_does_not_overwrite_status(tmp_path):
    clk = Clock()
    chk = MockChecker(default="taken")
    eng, db, _ = make_engine(tmp_path, chk, clk)
    await eng.check_one(db.get("sport"))
    chk.default = "error"
    await eng.check_one(db.get("sport"))
    assert db.get("sport")["status"] == "taken"


async def test_watchlist_and_langs_priority(tmp_path):
    clk = Clock()
    eng, db, _ = make_engine(tmp_path, MockChecker(), clk)
    db.import_words("fr", [{"u": "soleil", "w": "soleil", "z": 4.5}])
    assert db.add_custom("My Brand") == "mybrand"
    due = db.next_due(clk(), None, limit=1)
    assert due[0]["username"] == "mybrand"  # izleme listesi önce
    only_fr = db.next_due(clk(), ["fr"], limit=10)
    assert {r["username"] for r in only_fr} == {"soleil", "mybrand"}


async def test_engine_loop_runs_and_pauses(tmp_path):
    eng, db, _ = make_engine(tmp_path, MockChecker(default="taken"))
    eng.clock = __import__("time").time
    eng.start()
    for _ in range(50):
        await asyncio.sleep(0.02)
        if eng.session_checks >= 3:
            break
    assert eng.session_checks >= 3
    eng.set_paused(True)
    await asyncio.sleep(0.1)
    n = eng.session_checks
    await asyncio.sleep(0.2)
    assert eng.session_checks == n
    await eng.stop()


async def test_multi_notifier_throttle():
    clk = Clock()
    cap = CaptureNotifier()
    m = MultiNotifier([cap], daily_cap=3, per_key_cooldown=3600, clock=clk)
    await m.send(Notification("a", "b", key="found:x"))
    await m.send(Notification("a", "b", key="found:x"))  # tekrar -> engellenir
    await m.send(Notification("a", "b", key="found:y"))
    await m.send(Notification("a", "b", key="found:z"))
    await m.send(Notification("a", "b", key="found:w"))  # günlük sınır
    assert len(cap.sent) == 3 and m.suppressed == 2
    clk.t += 86401
    await m.send(Notification("a", "b", key="found:x"))
    assert len(cap.sent) == 4


async def test_ntfy_payload_json_utf8_and_actions():
    seen = {}

    def handler(req: httpx.Request):
        seen["url"] = str(req.url)
        seen["body"] = json.loads(req.content)
        seen["auth"] = req.headers.get("authorization")
        return httpx.Response(200, json={"id": "x"})

    client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    n = NtfyNotifier("avci-secret", "https://ntfy.sh", token="tk_1", client=client)
    ok = await n.send(Notification("DÜŞTÜ: @oasis", "ğüşiöç", priority=5, tags=["tada"],
                                   click="https://www.instagram.com/accounts/edit/",
                                   actions=[{"label": "Panel", "url": "https://x.ts.net/"}], copy="oasis"))
    assert ok
    assert seen["url"] == "https://ntfy.sh/"  # JSON yayın kök adrese yapılır
    b = seen["body"]
    assert b["topic"] == "avci-secret" and b["title"] == "DÜŞTÜ: @oasis" and b["message"] == "ğüşiöç"
    assert b["actions"][0] == {"action": "copy", "label": "Kopyala", "value": "oasis", "clear": False}
    assert b["actions"][1]["action"] == "view"
    assert seen["auth"] == "Bearer tk_1"


async def test_telegram_payload():
    seen = {}

    def handler(req):
        seen["url"] = str(req.url)
        seen["body"] = json.loads(req.content)
        return httpx.Response(200, json={"ok": True})

    t = TelegramNotifier("123:abc", "42", client=httpx.AsyncClient(transport=httpx.MockTransport(handler)))
    await t.send(Notification("BOŞ: @a<b>", "x & y", copy="oasis",
                              actions=[{"label": "Panel", "url": "http://192.168.1.2:8787"},
                                       {"label": "IG", "url": "https://www.instagram.com/"}]))
    assert seen["url"].endswith("/bot123:abc/sendMessage")
    body = seen["body"]
    assert "&lt;b&gt;" in body["text"] and "&amp;" in body["text"]
    kb = body["reply_markup"]["inline_keyboard"]
    assert kb[0][0]["copy_text"] == {"text": "oasis"}
    assert all(not b[0].get("url", "https://").startswith("http://") for b in kb)  # http adres atlanır


async def test_ntfy_retries_without_actions_on_400():
    calls = []

    def handler(req):
        body = json.loads(req.content)
        calls.append(body)
        if "actions" in body:
            return httpx.Response(400, json={"code": 40018, "error": "invalid action"})
        return httpx.Response(200, json={"id": "x"})

    n = NtfyNotifier("t", client=httpx.AsyncClient(transport=httpx.MockTransport(handler)))
    assert await n.send(Notification("a", "b", copy="oasis"))
    assert len(calls) == 2 and "actions" not in calls[1]


async def test_due_order_prefers_time_critical(tmp_path):
    clk = Clock()
    eng, db, _ = make_engine(tmp_path, MockChecker(), clk)
    db.record_check("zebra", "confirming", clk() - 1, clk() - 10, None)
    db.record_check("oasis", "taken", clk() - 1, clk() - 10, None)
    order = [r["username"] for r in db.next_due(clk(), None, limit=3)]
    assert order == ["zebra", "oasis", "sport"]  # 2. doğrulama > yeniden kontrol > yeni aday


async def test_held_then_free_is_dropped(tmp_path):
    clk = Clock()
    eng, db, cap = make_engine(tmp_path, MockChecker(), clk)
    db.record_check("oasis", "held", clk(), clk(), None)
    assert db.get("oasis")["ever_taken"] == 1


async def test_engine_defers_without_request_when_budget_full(tmp_path):
    clk = Clock()

    class Deferring(MockChecker):
        calls = 0

        def defer_until(self, prev):
            return clk() + 1000 if prev == "no_profile" else None

        async def check(self, u, prev=None):
            Deferring.calls += 1
            return await super().check(u, prev)

    eng, db, _ = make_engine(tmp_path, Deferring(), clk)
    db.record_check("oasis", "no_profile", clk() - 1, clk() - 10, None)
    db.record_check("sport", "taken", clk() + 99999, clk() - 10, None)
    db.record_check("zebra", "taken", clk() + 99999, clk() - 10, None)
    eng.start()
    for _ in range(50):
        await asyncio.sleep(0.01)
        if db.get("oasis")["next_check"] > clk():
            break
    await eng.stop()
    assert db.get("oasis")["next_check"] >= clk() + 1000
    assert Deferring.calls == 0


async def test_notifier_counts_only_successful_sends():
    clk = Clock()

    class Failing:
        async def send(self, n):
            return False
    m = MultiNotifier([Failing()], daily_cap=1, per_key_cooldown=3600, clock=clk)
    await m.send(Notification("a", "b", key="found:x"))
    await m.send(Notification("a", "b", key="found:x"))
    assert m.suppressed == 0  # başarısız gönderim sayılmaz, tekrar denenebilir
    cap = CaptureNotifier()
    m = MultiNotifier([cap], per_key_cooldown=3600, clock=clk)
    await m.send(Notification("a", "b", key="found:x"))
    m.forget("found:x")
    await m.send(Notification("a", "b", key="found:x"))
    assert len(cap.sent) == 2
