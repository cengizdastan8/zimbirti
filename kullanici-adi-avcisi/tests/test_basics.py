import json
from pathlib import Path

from avci.policy import Intervals, classify_transition, next_interval
from avci.romanize import romanize, romanize_korean
from avci.scoring import value_score
from avci.usernames import is_valid, normalize, to_word_username

ROOT = Path(__file__).resolve().parent.parent


def test_username_rules():
    assert is_valid("sport") and is_valid("a.b") and is_valid("_x_") and is_valid("x1")
    for bad in ("", ".sport", "sport.", "a..b", "Sport", "spört", "a" * 31, "12345", "a-b"):
        assert not is_valid(bad), bad


def test_normalize_and_word():
    assert normalize(" Café ") == "cafe"
    assert normalize("Straße") == "strasse"
    assert normalize("sport!!") == "sport"
    assert to_word_username("Oasis") == "oasis"
    assert to_word_username("güneş") == "gunes"
    assert to_word_username("abc123") is None
    assert to_word_username("noch'") == "noch"


def test_romanize():
    assert romanize_korean("사랑") == "sarang"
    assert romanize_korean("사람") == "saram"
    assert romanize("幸福", "zh") == ["xingfu"]
    assert romanize("Москва", "ru") == ["Moskva"]
    assert romanize("حبيبي", "ar") == []  # Arapça otomatik çevrilmez (küratörlü liste)
    assert "sakura" in romanize("桜", "ja")


def test_score_prefers_short_frequent_words():
    assert value_score("sun", 5.5) > value_score("sunshine", 5.5)
    assert value_score("love", 6.0) > value_score("lovf", 1.0)
    assert value_score("amor", 5.0, 4) > value_score("amor", 5.0, 1)
    assert 0 <= value_score("xxxxxxxxxxxx", 0) <= 100


def test_policy_intervals_and_transitions():
    iv = Intervals()
    assert next_interval("taken", 90, False) < next_interval("taken", 40, False)
    assert next_interval("taken", 40, True) == iv.watch
    assert next_interval("confirming", 10, True) == iv.confirming
    assert next_interval("held", 90, False) < next_interval("held", 30, False)
    assert classify_transition(None, "available") == "available"
    assert classify_transition("taken", "available") == "dropped"
    assert classify_transition("confirming", "available", ever_taken=True) == "dropped"
    assert classify_transition("confirming", "available", ever_taken=False) == "available"
    assert classify_transition("taken", "no_profile") == "released"
    assert classify_transition("available", "taken") == "retaken"
    assert classify_transition("available", "held") == "retaken"
    assert classify_transition("taken", "taken") is None
    assert classify_transition(None, "taken") is None


def test_generated_wordlists_valid():
    files = sorted((ROOT / "data" / "words").glob("*.json"))
    assert len(files) >= 25, "en az 25 dil olmalı"
    total = 0
    for f in files:
        items = json.loads(f.read_text(encoding="utf-8"))
        names = [i["u"] for i in items]
        assert names, f.name
        assert len(names) == len(set(names)), f"tekrar var: {f.name}"
        for n in names:
            assert is_valid(n) and n.isalpha() and 3 <= len(n) <= 12, (f.name, n)
        total += len(names)
    assert total > 50000
    # İstenen bölgeler gerçekten var mı?
    for code in ("en", "fr", "ar", "ar_gulf", "zh", "ja", "sw", "tr", "es", "ko"):
        assert (ROOT / "data" / "words" / f"{code}.json").exists(), code
    gulf = {i["u"] for i in json.loads((ROOT / "data/words/ar_gulf.json").read_text())}
    assert {"shlonak", "bachir", "galb"} <= gulf


def test_config_saved_private(tmp_path):
    import os
    import stat

    from avci import config

    p = tmp_path / "c.json"
    cfg = config.load(p)
    assert cfg.access_token and cfg.ntfy.topic.startswith("avci-")
    mode = stat.S_IMODE(os.stat(p).st_mode)
    if os.name != "nt":
        assert mode == 0o600
    again = config.load(p)
    assert again.access_token == cfg.access_token  # ikinci açılışta değişmez
