"""Çok dilli kelime listesi üretici.

Çalıştırma:  python -m avci.wordgen [--per-lang 6000]

1. wordfreq'in desteklediği her dil için en sık N kelime alınır,
2. gerekirse romanize edilir (pinyin, romaji, Korece RR, anyascii),
3. yalnızca harften oluşan, 3-12 karakterli geçerli Instagram adları tutulur,
4. data/curated/*.txt içindeki el ile hazırlanmış listeler (Körfez Arapçası, Svahili,
   Yoruba, Japonca popüler kelimeler ...) eklenir,
5. sonuç data/words/<dil>.json olarak yazılır.
"""
from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

from .romanize import UNROMANIZABLE, romanize
from .usernames import to_word_username

ROOT = Path(__file__).resolve().parent.parent
WORDS_DIR = ROOT / "data" / "words"
CURATED_DIR = ROOT / "data" / "curated"

MIN_LEN, MAX_LEN = 3, 12
_HAS_DIGIT = re.compile(r"\d")
STOPWORDS_FILE = ROOT / "data" / "kaynak" / "stopwords-iso.json"  # MIT, github.com/stopwords-iso
NON_LATIN = {"ar", "bg", "bn", "el", "fa", "he", "hi", "ja", "ko", "mk", "ru", "ta", "uk", "ur", "zh"}
_STOP: dict[str, set[str]] = {}


def stopwords(lang: str) -> set[str]:
    """Bağlaç/edat gibi işlev kelimeleri ('the', 'and', 've') — değerli ad değiller."""
    if not _STOP and STOPWORDS_FILE.exists():
        data = json.loads(STOPWORDS_FILE.read_text(encoding="utf-8"))
        _STOP.update({k: set(v) for k, v in data.items()})
    code = {"nb": "no", "fil": "tl", "sh": "hr"}.get(lang, lang)
    return _STOP.get(code, set())


def _wordfreq_lang(lang: str, per_lang: int) -> list[dict]:
    import math

    import wordfreq

    # get_frequency_dict tokenizer (MeCab/jieba) gerektirmez; sıklığa göre sıralı gezeriz
    freqs = wordfreq.get_frequency_dict(lang)
    ranked = sorted(freqs.items(), key=lambda kv: kv[1], reverse=True)[: per_lang * 6]
    seen: dict[str, dict] = {}
    stop = stopwords(lang)
    for word, freq in ranked:
        if _HAS_DIGIT.search(word) or len(word) > 20 or "'" in word or "’" in word:
            continue
        if word in stop:
            continue
        if lang in NON_LATIN and word.isascii():
            continue  # Çince/Korece listelerdeki 'the', 'com' gibi Latin artıklar
        if lang == "ja" and all("\u3040" <= ch <= "\u309f" for ch in word):
            continue  # tamamen hiragana = çoğunlukla dilbilgisi eki, değerli değil
        zipf = math.log10(freq * 1e9) if freq > 0 else 0.0
        for latin in romanize(word, lang):
            u = to_word_username(latin)
            if not u or not (MIN_LEN <= len(u) <= MAX_LEN):
                continue
            if u not in seen:
                seen[u] = {"u": u, "w": word, "z": round(zipf, 2)}
        if len(seen) >= per_lang:
            break
    return list(seen.values())


def parse_curated(path: Path) -> list[dict]:
    """Satır biçimi:  kelime            # anlamı (isteğe bağlı)
    veya            kelime|4.5        # Zipf benzeri önem (varsayılan 4.0)
    """
    out: dict[str, dict] = {}
    for raw in path.read_text(encoding="utf-8").splitlines():
        line, _, meaning = raw.partition("#")
        line = line.strip()
        if not line:
            continue
        word, _, z = line.partition("|")
        try:
            zipf = float(z) if z.strip() else 4.0
        except ValueError:
            zipf = 4.0
        u = to_word_username(word)
        if not u or not (MIN_LEN <= len(u) <= MAX_LEN) or u in out:
            continue
        item = {"u": u, "w": word.strip(), "z": zipf}
        if meaning.strip():
            item["m"] = meaning.strip()
        out[u] = item
    return list(out.values())


def build(per_lang: int = 6000, langs: list[str] | None = None) -> dict[str, int]:
    import wordfreq

    WORDS_DIR.mkdir(parents=True, exist_ok=True)
    counts: dict[str, int] = {}
    available = sorted(wordfreq.available_languages())
    for lang in langs or available:
        if lang in UNROMANIZABLE or lang not in available:
            continue
        items = _wordfreq_lang(lang, per_lang)
        curated = CURATED_DIR / f"{lang}.txt"
        if curated.exists():
            have = {i["u"] for i in items}
            items += [c for c in parse_curated(curated) if c["u"] not in have]
        _write(lang, items)
        counts[lang] = len(items)
    # wordfreq'te olmayan / otomatik çevrilemeyen diller: yalnızca küratörlü liste
    for path in sorted(CURATED_DIR.glob("*.txt")):
        lang = path.stem
        if lang in counts or (langs and lang not in langs):
            continue
        items = parse_curated(path)
        if items:
            _write(lang, items)
            counts[lang] = len(items)
    return counts


def _write(lang: str, items: list[dict]) -> None:
    (WORDS_DIR / f"{lang}.json").write_text(
        json.dumps(items, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )


def main() -> None:
    ap = argparse.ArgumentParser(description="Çok dilli kelime listesi üret")
    ap.add_argument("--per-lang", type=int, default=6000)
    ap.add_argument("--langs", nargs="*")
    args = ap.parse_args()
    counts = build(args.per_lang, args.langs)
    total = sum(counts.values())
    for k, v in sorted(counts.items()):
        print(f"{k:8s} {v:6d}")
    print(f"TOPLAM  {total} kelime, {len(counts)} dil")


if __name__ == "__main__":
    main()
