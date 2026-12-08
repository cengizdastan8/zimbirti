"""Bir kullanıcı adının 'değer' puanı (0-100).

Kullanıcı adı pazarındaki genel kabul: kısa + gerçek kelime + yaygın + telaffuzu kolay =
değerli. Puan bu dört sinyali birleştirir:
- uzunluk (3-4 harf çok değerli, 10+ harf az)
- kelime sıklığı (wordfreq Zipf ölçeği: 7 = çok yaygın, 3 = nadir)
- kaç dilde kelime olduğu (ör. 'radio', 'amor' -> evrensel)
- telaffuz kolaylığı (ünlü/ünsüz dengesi, 3+ ünsüz yığını cezası)
"""
from __future__ import annotations

import re

_VOWELS = set("aeiouy")
_CLUSTER = re.compile(r"[^aeiouy]{4,}")

_LEN_POINTS = {3: 40, 4: 36, 5: 31, 6: 26, 7: 20, 8: 15, 9: 10, 10: 7, 11: 4, 12: 2}


def pronounceability(name: str) -> float:
    """0..1 arası; ünlü oranı ve ünsüz yığınlarına bakar."""
    letters = [c for c in name if c.isalpha()]
    if not letters:
        return 0.0
    vowel_ratio = sum(c in _VOWELS for c in letters) / len(letters)
    score = 1.0 - min(abs(vowel_ratio - 0.42) * 1.6, 0.7)
    if _CLUSTER.search(name):
        score -= 0.35
    return max(0.0, min(1.0, score))


def value_score(name: str, zipf: float, n_langs: int = 1) -> int:
    length_pts = _LEN_POINTS.get(len(name), 0)
    freq_pts = max(0.0, min(zipf, 7.0) - 1.5) * 7  # en fazla ~38
    lang_pts = min(max(n_langs - 1, 0) * 3, 12)
    pron_pts = pronounceability(name) * 10
    return int(round(max(0.0, min(100.0, length_pts + freq_pts + lang_pts + pron_pts))))
