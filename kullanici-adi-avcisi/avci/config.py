"""Ayarlar: config.json (ilk çalıştırmada otomatik oluşur) + ortam değişkenleri."""
from __future__ import annotations

import json
import os
import secrets
from dataclasses import asdict, dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


@dataclass
class NtfyConfig:
    topic: str = ""                 # boşsa ilk çalıştırmada rastgele gizli konu üretilir
    server: str = "https://ntfy.sh"
    token: str = ""


@dataclass
class TelegramConfig:
    token: str = ""
    chat_id: str = ""


@dataclass
class CheckerConfig:
    base_url: str = "https://www.instagram.com"
    # L2 (kayıt formu doğrulaması): "playwright" (önerilen) | "http" (yedek) | "off"
    signup_mode: str = "playwright"
    headless: bool = True            # False yaparsan tarayıcı penceresini görürsün
    browser_path: str = ""           # boş = Playwright'ın kendi Chromium'u
    caa_doc_id: str = "26387190147557007"  # yalnızca "http" modunda; Instagram değiştirebilir
    calibrate_every: int = 150       # L1 kaç kontrolde bir kendini sınasın (bilinen + rastgele ad)
    double_confirm: bool = True      # "boş" demeden önce iki başarılı doğrulama iste
    confirm_delay: float = 180       # iki doğrulama arası (sn)
    l2_per_window: int = 15          # L2: pencere başına en fazla doğrulama
    l2_window: float = 1800          # L2 penceresi (sn) — araştırma: IP başına ~20-40 / 25 dk
    l2_cooldown: float = 1500        # L2 kısıtlanınca bekleme (sn)
    timeout: float = 20.0
    proxy: str = ""                  # isteğe bağlı TEK proxy (ör. http://127.0.0.1:8080)


@dataclass
class Config:
    host: str = "0.0.0.0"
    port: int = 8787
    access_token: str = ""           # panele giriş şifresi; boşsa üretilir
    public_url: str = ""             # telefondan erişilen adres (tünel/Tailscale); bildirim linki için
    db_path: str = "avci.db"
    base_delay: float = 15.0         # iki profil isteği arası saniye (araştırma: 15-30 sn güvenli)
    langs: list[str] = field(default_factory=list)  # boş = tüm diller
    notify_min_score: int = 0        # bu puanın altındaki bulunanlar için bildirim atma
    notify_initial_available: bool = True  # ilk kontrolde zaten boş çıkanları da bildir
    checker: CheckerConfig = field(default_factory=CheckerConfig)
    ntfy: NtfyConfig = field(default_factory=NtfyConfig)
    telegram: TelegramConfig = field(default_factory=TelegramConfig)

    @property
    def db_file(self) -> Path:
        p = Path(self.db_path)
        return p if p.is_absolute() else ROOT / p


def _merge(dc, data: dict):
    for k, v in data.items():
        if not hasattr(dc, k):
            continue
        cur = getattr(dc, k)
        if hasattr(cur, "__dataclass_fields__") and isinstance(v, dict):
            _merge(cur, v)
        else:
            setattr(dc, k, v)


def load(path: str | Path | None = None, create: bool = True, apply_env: bool = True) -> Config:
    path = Path(path or os.environ.get("AVCI_CONFIG", ROOT / "config.json"))
    cfg = Config()
    if path.exists():
        _merge(cfg, json.loads(path.read_text(encoding="utf-8")))
    changed = False
    if not cfg.access_token:
        cfg.access_token = secrets.token_urlsafe(12)
        changed = True
    if not cfg.ntfy.topic:
        cfg.ntfy.topic = "avci-" + secrets.token_hex(8)
        changed = True
    if create and (changed or not path.exists()):
        save(cfg, path)
    if not apply_env:
        return cfg
    # ortam değişkenleri (geçici deneme için; dosyaya yazılmaz)
    env = os.environ
    if env.get("AVCI_PORT"):
        cfg.port = int(env["AVCI_PORT"])
    if env.get("AVCI_SIGNUP_MODE"):
        cfg.checker.signup_mode = env["AVCI_SIGNUP_MODE"]
    if env.get("AVCI_BROWSER"):
        cfg.checker.browser_path = env["AVCI_BROWSER"]
    if env.get("AVCI_BASE_URL"):
        cfg.checker.base_url = env["AVCI_BASE_URL"]
    if env.get("AVCI_DB"):
        cfg.db_path = env["AVCI_DB"]
    if env.get("AVCI_DELAY"):
        cfg.base_delay = float(env["AVCI_DELAY"])
    return cfg


def update_file(path: str | Path | None, mutate) -> None:
    """Dosyadaki ayarı (ortam değişkenleri olmadan) okuyup değiştirir ve kaydeder."""
    cfg = load(path, create=False, apply_env=False)
    mutate(cfg)
    save(cfg, path)


def save(cfg: Config, path: str | Path | None = None) -> None:
    """Atomik ve yalnızca sahibin okuyabileceği (0600) biçimde yazar: şifre/token içerir."""
    path = Path(path or os.environ.get("AVCI_CONFIG", ROOT / "config.json"))
    data = json.dumps(asdict(cfg), ensure_ascii=False, indent=2).encode("utf-8")
    tmp = path.with_name(path.name + ".tmp")
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    try:
        os.write(fd, data)
    finally:
        os.close(fd)
    os.replace(tmp, path)
    try:
        os.chmod(path, 0o600)
    except OSError:
        pass
