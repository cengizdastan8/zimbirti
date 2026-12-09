"""Instagram kullanıcı adı kuralları ve normalleştirme.

Kurallar (Instagram yardım merkezi + topluluk kaynakları):
- En fazla 30 karakter
- Yalnızca a-z, 0-9, nokta (.) ve alt çizgi (_)
- Nokta ile başlayamaz / bitemez, art arda iki nokta olamaz
- Büyük/küçük harf ayrımı yoktur (hepsi küçük harfe çevrilir)
"""
from __future__ import annotations

import re
import unicodedata

from anyascii import anyascii

MAX_LEN = 30
_VALID = re.compile(r"^[a-z0-9._]{1,30}$")


def is_valid(name: str) -> bool:
    if not name or not _VALID.match(name):
        return False
    if name.startswith(".") or name.endswith("."):
        return False
    if ".." in name:
        return False
    if name.isdigit():
        # Yalnızca rakamdan oluşan adlar Instagram'da kabul edilmez
        return False
    return True


def normalize(text: str) -> str:
    """Serbest metni olası bir kullanıcı adına çevirir (boşluk/işaret atılır).

    'Café' -> 'cafe', 'Straße' -> 'strasse', ' Oasis ' -> 'oasis'
    """
    text = unicodedata.normalize("NFKC", text.strip())
    text = anyascii(text).lower()
    text = re.sub(r"[^a-z0-9._]", "", text)
    text = re.sub(r"\.{2,}", ".", text).strip(".")
    return text[:MAX_LEN]


def to_word_username(text: str) -> str | None:
    """Tek kelimelik 'değerli' ad üretir: yalnızca harfler, işaret yok.

    Geçerli değilse None döner.
    """
    text = unicodedata.normalize("NFKC", text.strip())
    ascii_text = anyascii(text).lower()
    letters = re.sub(r"[^a-z]", "", ascii_text)
    if not letters or letters != re.sub(r"[\s'`\-]", "", ascii_text):
        # Rakam, nokta vb. içeren kelimeleri istemiyoruz; romanizasyon artığı
        # kesme işareti (') ve boşluk sessizce atılır.
        return None
    return letters if is_valid(letters) else None
