import os

import pytest

from avci.checker import (
    CheckResult,
    HttpSignup,
    LayeredChecker,
    PlaywrightSignup,
    ProfileProbe,
    SlidingBudget,
    classify_profile,
    classify_validation,
    parse_graphql_text,
)

TAKEN_HTML = ('<html><head><title>Sport (@sport) • Instagram</title></head><script type="application/json">'
              '{"__bbox":{"result":{"data":{"xig_user_by_username":{"username":"sport","pk":"42"}}}}}'
              '</script></html>')
OTHER_USER_HTML = TAKEN_HTML.replace("sport", "nike")
SHELL = "<html><head><title>Instagram</title></head><body></body></html>"


# ---------------- L1 sınıflandırma ----------------
def test_classify_profile_taken():
    assert classify_profile(200, TAKEN_HTML, "", "sport").status == "taken"


def test_classify_profile_requires_same_username():
    # Sayfada BAŞKA bir hesabın verisi var -> bu ad için 'taken' sayılmamalı
    assert classify_profile(200, OTHER_USER_HTML, "", "sport").status != "taken"


def test_classify_profile_not_found_and_blocked():
    assert classify_profile(404, "", "", "x").status == "no_profile"
    assert classify_profile(200, "<h2>Sorry, this page isn't available.</h2>", "", "x").status == "no_profile"
    assert classify_profile(302, "", "https://www.instagram.com/accounts/login/?next=/x/", "x").status == "rate_limited"
    assert classify_profile(429, "", "", "x").status == "rate_limited"
    assert classify_profile(401, "", "", "x").status == "rate_limited"
    # İşaretsiz genel kabuk asla 'boş' sayılmaz
    assert classify_profile(200, SHELL, "", "x").status == "rate_limited"
    assert classify_profile(500, "", "", "x").status == "error"


# ---------------- L2 sınıflandırma ----------------
def test_parse_and_classify_validation():
    ok = '{"data":{"xfb_caa_registration_field_validation":{"status":"SUCCESS","error":null}}}'
    assert classify_validation(parse_graphql_text(ok), "x")[0] == "success"
    na = ('for (;;);{"data":{"xfb_caa_registration_field_validation":{"status":"VALIDATION_ERROR",'
          '"error":{"message":"The username x is not available."}}}}')
    assert classify_validation(parse_graphql_text(na), "x")[0] == "not_available"
    other = ('{"data":{"xfb_caa_registration_field_validation":{"status":"VALIDATION_ERROR",'
             '"error":{"message":"Usernames can only use letters"}}}}')
    assert classify_validation(parse_graphql_text(other), "x")[0] == "other"
    assert classify_validation(parse_graphql_text("garbage"), "x")[0] == "unknown"


# ---------------- Katmanlı mantık (sahte parçalarla) ----------------
class FakeProbe:
    def __init__(self, status="no_profile"):
        self.status = status
        self.blind = False

    async def check(self, u):
        return CheckResult(self.status, "fake", layer="L1")


class FakeSignup:
    def __init__(self, answers):
        self.answers = answers  # ad -> verdict
        self.calls = []

    async def validate(self, u):
        self.calls.append(u)
        if len(u) >= 18:  # kontrol adı
            return self.answers.get("__control__", "success"), "ctrl"
        return self.answers.get(u, "success"), "msg"


class Clock:
    def __init__(self):
        self.t = 1000.0

    def __call__(self):
        return self.t


async def test_taken_never_uses_l2():
    s = FakeSignup({})
    c = LayeredChecker(FakeProbe("taken"), s)
    assert (await c.check("sport")).status == "taken"
    assert s.calls == []


async def test_double_confirmation_flow():
    clk = Clock()
    s = FakeSignup({"oasis": "success"})
    c = LayeredChecker(FakeProbe(), s, SlidingBudget(10, 1800, clock=clk), clock=clk)
    r1 = await c.check("oasis", "taken")
    assert r1.status == "confirming" and r1.recheck_at == clk.t + 180
    r2 = await c.check("oasis", "confirming")
    assert r2.status == "available"


async def test_refused_with_control_ok_is_held():
    s = FakeSignup({"banned": "not_available", "__control__": "success"})
    c = LayeredChecker(FakeProbe(), s)
    r = await c.check("banned")
    assert r.status == "held"
    assert len(s.calls) == 2  # ad + kontrol adı


async def test_refused_with_control_refused_is_throttle():
    clk = Clock()
    s = FakeSignup({"banned": "not_available", "__control__": "not_available"})
    b = SlidingBudget(10, 1800, clock=clk)
    c = LayeredChecker(FakeProbe(), s, b, l2_cooldown=1500, clock=clk)
    r = await c.check("banned")
    assert r.status == "no_profile"  # karar verilmedi, 'held' YAZILMADI
    assert not b.available() and b.next_free_at() >= clk.t + 1500
    assert r.recheck_at >= clk.t + 1500


async def test_budget_exhausted_defers():
    clk = Clock()
    s = FakeSignup({})
    b = SlidingBudget(1, 1800, clock=clk)
    c = LayeredChecker(FakeProbe(), s, b, clock=clk)
    await c.check("aaa")
    r = await c.check("bbb")
    assert r.status == "no_profile" and r.recheck_at == clk.t + 1800
    assert s.calls == ["aaa"]
    # 'confirming' durumu bütçe yokken kaybolmamalı
    r = await c.check("ccc", "confirming")
    assert r.status == "confirming"


async def test_known_available_skips_l2():
    s = FakeSignup({})
    c = LayeredChecker(FakeProbe(), s)
    assert (await c.check("oasis", "available")).status == "available"
    assert s.calls == []


# ---------------- Sahte Instagram sunucusu ile uçtan uca ----------------
async def _run(checker, names):
    out = {}
    for n in names:
        out[n] = (await checker.check(n)).status
    return out


async def test_e2e_http_signup(ig):
    base, mod = ig
    mod.STATE.update({"oasis": "free", "banned": "held", "weird": "invalid"})
    c = LayeredChecker(ProfileProbe(base), HttpSignup(base), double_confirm=False)
    res = await _run(c, ["sport", "oasis", "banned", "weird"])
    await c.aclose()
    assert res == {"sport": "taken", "oasis": "available", "banned": "held", "weird": "invalid"}


async def test_e2e_blind_l1_is_rate_limited(ig):
    base, mod = ig
    mod.CFG["blind"] = True
    probe = ProfileProbe(base)
    c = LayeredChecker(probe, HttpSignup(base))
    r = await c.check("oasis")
    await c.aclose()
    assert r.status == "rate_limited" and probe.blind
    assert mod.CNT["l2"] == 0  # kör L1 iken L2 bütçesi harcanmamalı


async def test_e2e_l2_throttle_detected(ig):
    base, mod = ig
    mod.STATE.update({"oasis": "free"})
    mod.CFG["l2_after"] = 0
    c = LayeredChecker(ProfileProbe(base), HttpSignup(base), double_confirm=False)
    mod.CFG["l2_after"] = 1  # ilk L2'den sonra Instagram her şeyi reddetsin
    mod.CNT["l2"] = 0
    first = await c.check("oasis")
    second = await c.check("banana")  # mock'ta 'taken' -> L1'de biter
    mod.STATE["mango"] = "free"
    third = await c.check("mango")  # reddedilir + kontrol adı da reddedilir -> kısıtlama
    await c.aclose()
    assert first.status == "available"
    assert second.status == "taken"
    assert third.status == "no_profile"
    assert not c.budget.available()


@pytest.mark.skipif(not os.path.exists("/opt/pw-browsers/chromium") and not os.environ.get("AVCI_BROWSER"),
                    reason="Chromium yok")
async def test_e2e_playwright_signup(ig):
    base, mod = ig
    mod.STATE.update({"oasis": "free", "banned": "held"})
    exe = os.environ.get("AVCI_BROWSER", "/opt/pw-browsers/chromium")
    c = LayeredChecker(ProfileProbe(base), PlaywrightSignup(base, executable_path=exe), double_confirm=False)
    res = await _run(c, ["sport", "oasis", "banned"])
    await c.aclose()
    assert res == {"sport": "taken", "oasis": "available", "banned": "held"}


# ---------------- İnceleme düzeltmeleri ----------------
async def test_defer_until_when_budget_full():
    clk = Clock()
    b = SlidingBudget(1, 1800, clock=clk)
    c = LayeredChecker(FakeProbe(), FakeSignup({}), b, clock=clk)
    assert c.defer_until("no_profile") is None
    b.take()
    assert c.defer_until("no_profile") == clk.t + 1800
    assert c.defer_until("confirming") == clk.t + 1800
    assert c.defer_until("held") == clk.t + 1800
    # yeni/alınmış adlar L1 ile kontrol edilmeye devam eder (düşüş yakalama)
    assert c.defer_until("unknown") is None and c.defer_until("taken") is None


async def test_held_kept_when_l2_undecided():
    clk = Clock()
    b = SlidingBudget(1, 1800, clock=clk)
    c = LayeredChecker(FakeProbe(), FakeSignup({}), b, clock=clk)
    b.take()
    assert (await c.check("banned", "held")).status == "held"


async def test_control_name_needs_budget():
    clk = Clock()
    s = FakeSignup({"banned": "not_available"})
    b = SlidingBudget(1, 1800, clock=clk)
    c = LayeredChecker(FakeProbe(), s, b, clock=clk)
    r = await c.check("banned")
    assert r.status == "no_profile" and s.calls == ["banned"]  # bütçe aşılmadı


async def test_not_sent_refunds_budget_and_cools_down():
    from avci.checker import L2NotSent

    class Broken:
        async def validate(self, u):
            raise L2NotSent("sayfa yok")

    clk = Clock()
    b = SlidingBudget(15, 1800, clock=clk)
    c = LayeredChecker(FakeProbe(), Broken(), b, clock=clk)
    await c.check("aaa")
    assert len(b.used) == 0  # iade edildi
    await c.check("bbb")
    await c.check("ccc")
    assert not b.available()  # 3 ardışık hata -> kısa dinlenme


async def test_calibration_error_does_not_skip_next_calibration():
    p = ProfileProbe("http://127.0.0.1:9", calibrate_every=1)
    p._since_cal = 5

    async def boom():
        raise RuntimeError("ağ")
    p.calibrate = boom
    with pytest.raises(RuntimeError):
        await p.check("x")
    assert p._since_cal >= p.calibrate_every  # bir sonraki kontrolde yine kalibre et


async def test_available_is_reverified_with_l2_periodically():
    clk = Clock()
    s = FakeSignup({"oasis": "not_available", "__control__": "success"})
    c = LayeredChecker(FakeProbe(), s, SlidingBudget(15, 1800, clock=clk), clock=clk)
    assert (await c.check("oasis", "available")).status == "available"
    c._avail_l2_at["oasis"] = clk.t  # az önce doğrulandı
    clk.t += 3600
    assert (await c.check("oasis", "available")).status == "available"
    assert s.calls == []
    clk.t += 6 * 3600
    assert (await c.check("oasis", "available")).status == "held"  # L2: artık askıda
    assert "oasis" not in c._avail_l2_at


async def test_available_reverify_waits_for_spare_budget():
    clk = Clock()
    s = FakeSignup({"oasis": "success"})
    b = SlidingBudget(4, 1800, clock=clk)
    c = LayeredChecker(FakeProbe(), s, b, clock=clk)
    c._avail_l2_at["oasis"] = clk.t - 7 * 3600  # vadesi geçmiş
    b.take(); b.take(); b.take()  # bütçenin çoğu yeni adlara gitmiş
    for _ in range(3):
        r = await c.check("oasis", "available")
        assert r.status == "available" and r.recheck_at is None
    assert s.calls == []
    clk.t += 1801  # bütçe boşaldı: hemen yeniden doğrulanır
    await c.check("oasis", "available")
    assert s.calls == ["oasis"]


async def test_available_reverify_unexpected_answer_keeps_available():
    clk = Clock()
    s = FakeSignup({"oasis": "other", "__control__": "success"})
    c = LayeredChecker(FakeProbe(), s, SlidingBudget(15, 1800, clock=clk), clock=clk)
    c._avail_l2_at["oasis"] = clk.t - 7 * 3600
    r = await c.check("oasis", "available")
    assert r.status == "available"  # 'invalid' ile 1 yıllığına park edilmez


async def test_avail_schedule_survives_transient_errors_and_stamps_l2():
    clk = Clock()
    s = FakeSignup({"oasis": "success"})
    probe = FakeProbe()
    c = LayeredChecker(probe, s, SlidingBudget(15, 1800, clock=clk), double_confirm=False, clock=clk)
    assert (await c.check("oasis", "no_profile")).status == "available"
    assert c._avail_l2_at["oasis"] == clk.t  # L2 ile doğrulanınca damgalanır
    probe.status = "rate_limited"
    await c.check("oasis", "available")
    assert c._avail_l2_at["oasis"] == clk.t  # geçici limit takvimi silmez


async def test_manual_dene_tool_against_mock(ig, tmp_path, monkeypatch):
    from avci import dene
    base, mod = ig
    mod.STATE.update({"oasis": "free"})
    monkeypatch.setenv("AVCI_CONFIG", str(tmp_path / "yok.json"))
    monkeypatch.setenv("AVCI_SIGNUP_MODE", "http")  # testte Playwright tarayıcısı yok
    lines = []
    ok = await dene.run(["sport", "oasis"], form=True, base_url=base, out=lines.append)
    text = "\n".join(lines)
    assert ok and "ÇALIŞIYOR" in text
    assert "@sport" in text and "ALINMIŞ" in text
    assert "BOŞ" in text  # oasis: profil yok + form 'kullanılabilir'
