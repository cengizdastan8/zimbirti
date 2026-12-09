"""Uygulama simgelerini üretir (yalnızca geliştirme için; Pillow gerekir)."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parent.parent / "web" / "icons"


def make(size: int) -> None:
    img = Image.new("RGB", (size, size), "#0f1115")
    d = ImageDraw.Draw(img)
    pad = size * 0.16
    # yeşil "@" halkası: kullanıcı adı yakalandı
    d.ellipse([pad, pad, size - pad, size - pad], outline="#22c55e", width=max(4, size // 14))
    try:
        font = ImageFont.truetype("DejaVuSans-Bold.ttf", int(size * 0.42))
    except OSError:
        font = ImageFont.load_default()
    d.text((size / 2, size / 2), "@", fill="#eceef1", font=font, anchor="mm")
    img.save(OUT / f"icon-{size}.png")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for s in (192, 512):
        make(s)
    print("ok")
