"""Latin olmayan yazıları Instagram'a uygun Latin harflere çevirir.

- Çince  -> pinyin (tonsuz), pypinyin
- Japonca -> Hepburn romaji, pykakasi (uzun ünlüler kısaltılmış biçim de üretilir)
- Korece -> Revised Romanization (algoritmik, kütüphanesiz)
- Kiril, Yunan, Devanagari vb. -> anyascii
- Arapça / Farsça / İbranice / Urduca: yazıda kısa ünlüler olmadığından otomatik çeviri
  anlamsız olur ("lshbb"); bu diller için `data/curated/` altındaki el ile hazırlanmış
  Latin yazımlı listeler kullanılır.
"""
from __future__ import annotations

from functools import lru_cache

from anyascii import anyascii

# Otomatik romanizasyonu güvenilmez olan diller
UNROMANIZABLE = {"ar", "fa", "he", "ur", "bn", "ta", "hi"}  # hi: Devanagari ünlü kaybı (nmste)

# --- Korece (Revised Romanization of Korean) ---
_KO_INITIAL = ["g", "kk", "n", "d", "tt", "r", "m", "b", "pp", "s", "ss", "", "j", "jj",
               "ch", "k", "t", "p", "h"]
_KO_MEDIAL = ["a", "ae", "ya", "yae", "eo", "e", "yeo", "ye", "o", "wa", "wae", "oe", "yo",
              "u", "wo", "we", "wi", "yu", "eu", "ui", "i"]
_KO_FINAL = ["", "k", "k", "k", "n", "n", "n", "t", "l", "k", "m", "l", "l", "l", "p", "l",
             "m", "p", "p", "t", "t", "ng", "t", "t", "k", "t", "p", "t"]
# Son ses + sonraki ünlü ile başlayan hece: son ses bir sonraki heceye geçer (사람 -> saram)
_KO_FINAL_LINK = ["", "g", "kk", "ks", "n", "nj", "nh", "d", "r", "lg", "lm", "lb", "ls", "lt",
                  "lp", "lh", "m", "b", "bs", "s", "ss", "ng", "j", "ch", "k", "t", "p", "h"]


def _ko_syllables(text: str):
    for ch in text:
        code = ord(ch) - 0xAC00
        if 0 <= code < 11172:
            yield code // 588, (code % 588) // 28, code % 28
        else:
            yield None


def romanize_korean(text: str) -> str:
    sylls = list(_ko_syllables(text))
    out = []
    for i, s in enumerate(sylls):
        if s is None:
            out.append(anyascii(text[i]))
            continue
        ini, med, fin = s
        initial = _KO_INITIAL[ini]
        # ㄹ başta 'r' -> sözcük başında genelde 'r' yazılır (RR), korunur
        out.append(initial + _KO_MEDIAL[med])
        if fin:
            nxt = sylls[i + 1] if i + 1 < len(sylls) else None
            if nxt is not None and nxt[0] == 11 and fin != 21:  # sonraki hece ünlüyle başlıyor
                out.append(_KO_FINAL_LINK[fin])
            else:
                out.append(_KO_FINAL[fin])
    return "".join(out)


@lru_cache(maxsize=1)
def _ja_engine():
    """cutlet (daha doğru: 可愛い->kawaii, 東京->tokyo) varsa onu, yoksa pykakasi."""
    try:
        import cutlet

        k = cutlet.Cutlet()
        k.use_foreign_spelling = False
        return lambda t: k.slug(t).replace("-", "")
    except Exception:
        import pykakasi

        kk = pykakasi.kakasi()
        return lambda t: "".join(p["hepburn"] for p in kk.convert(t))


@lru_cache(maxsize=1)
def _ko_engine():
    try:
        from korean_romanizer.romanizer import Romanizer

        return lambda t: Romanizer(t).romanize()
    except Exception:
        return romanize_korean


def romanize_japanese(text: str) -> list[str]:
    """Hepburn romaji; uzun ünlülü (gakkou) ve kısaltılmış (gakko) iki biçim döner."""
    full = _ja_engine()(text)
    short = full.replace("ou", "o").replace("uu", "u") if full else full
    res = [full]
    if short and short != full:
        res.append(short)
    return res


def romanize_chinese(text: str) -> str:
    from pypinyin import lazy_pinyin

    return "".join(lazy_pinyin(text, errors="ignore"))


def romanize(text: str, lang: str) -> list[str]:
    """Bir kelimenin olası Latin yazımlarını döner (boş liste = çevrilemez)."""
    if lang in UNROMANIZABLE:
        return []
    if lang == "zh":
        return [romanize_chinese(text)]
    if lang == "ja":
        return romanize_japanese(text)
    if lang == "ko":
        return [_ko_engine()(text)]
    return [anyascii(text)]
