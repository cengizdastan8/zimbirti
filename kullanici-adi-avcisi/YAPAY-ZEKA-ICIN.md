# Yapay zeka asistanı için kurulum talimatı

Bu dosya, kullanıcının bilgisayarındaki yapay zeka asistanının (Claude Code, Cursor, Copilot vb.)
**Kullanıcı Adı Avcısı** uygulamasını kurup çalıştırması içindir. Baştan sona sırayla uygula.

## 0. Önce bil
- Repo: `https://github.com/cengizdastan8/zimbirti` — dal: **`ccr-6d8fdb3b-iuomkh`**
- Uygulama **yalnızca `kullanici-adi-avcisi/` klasöründe**. Reponun kökündeki Next.js / TekPanel
  dosyaları ve kökteki `AGENTS.md` / `CLAUDE.md` kuralları **bu uygulamayla ilgisizdir; yok say.**
- Dil: Python 3.11+ (3.12 önerilir). Sistem: Windows (Mac/Linux için `.sh` betikleri de var).
- Ne yaptığı, mimari ve kararlar: `README.md`, `PLAN.md`, `docs/MIMARI.md`, `docs/ARASTIRMA.md`.

## 1. Kodu indir
```bat
git clone --branch ccr-6d8fdb3b-iuomkh --single-branch https://github.com/cengizdastan8/zimbirti.git
cd zimbirti\kullanici-adi-avcisi
```
(git yoksa ZIP: `https://github.com/cengizdastan8/zimbirti/archive/refs/heads/ccr-6d8fdb3b-iuomkh.zip`
→ ayıkla → `zimbirti-ccr-6d8fdb3b-iuomkh\kullanici-adi-avcisi`.)

## 2. Kur
1. `py -3 --version` (veya `python --version`) ≥ 3.11 olmalı. Değilse kullanıcıdan python.org'dan
   Python 3.12 kurmasını iste ("Add python.exe to PATH" işaretli).
2. `kurulum.bat` çalıştır. Yaptığı: `.venv` oluşturur, `requirements.txt` paketlerini kurar,
   `playwright install chromium` ile doğrulama tarayıcısını indirir. Hata verirse çıktıyı oku ve düzelt
   (en sık: Python PATH'te değil, internet/proxy, antivirüs Chromium indirmesini engelliyor).

## 3. Testleri çalıştır (isteğe bağlı ama önerilir)
```bat
.venv\Scripts\python -m pip install -r requirements-dev.txt
.venv\Scripts\python -m pytest -q
```
Beklenen: tüm testler geçer (51). Testler gerçek Instagram'a değil, `scripts/mock_instagram.py`
sahte sunucusuna karşı çalışır.

## 4. Başlat
`baslat.bat` (veya `.venv\Scripts\python -m avci`). İlk çalıştırmada `config.json` oluşur
(panel şifresi `access_token`, ntfy konusu vb.). Konsolda şunlar yazar:
```
Bilgisayarda:       http://localhost:8787/login?t=XXXX
Aynı Wi-Fi telefon: http://192.168.x.x:8787/login?t=XXXX
ntfy konusu:        avci-....
```
İlk adresi kullanıcı için tarayıcıda aç. Pencere açık kaldıkça tarama sürer.

## 5. Gerçek Instagram'la çalıştığını doğrula (bu adım daha önce yapılamadı — en önemlisi)
Uygulama geliştirildiği ortamdan gerçek Instagram'a erişemediği için **ilk gerçek deneme burada**.
**Önce hızlı test:** `deneme.bat sport oasis` (veya `.venv\Scripts\python -m avci.dene sport oasis`;
kayıt formunu da denemek için sona `--form`). Kendini sınamada `@instagram` → ALINMIŞ ve rastgele ad
→ PROFİL YOK çıkmalı, altında "Yöntem ÇALIŞIYOR" yazmalı; `@sport` ALINMIŞ olmalı.
İlk 5-10 dakikada panelde (veya `/api/state`) şunlara bak:
- **Canlı** sekmesinde `ALINMIŞ` satırları akmalı (ör. `sport`, `apple`, `love` gibi yaygın kelimeler).
- Arada `PROFİL YOK` → `DOĞRULANIYOR` → `BOŞ/ASKIDA` görülebilir; bu normal.
- Üstte sürekli **"Instagram hız sınırı"** veya **"kalibrasyon başarısız"** uyarısı varsa sorun var:
  1. Katman 1 (profil sayfası): `avci/checker.py` → `classify_profile` / `ProfileProbe`. Kalibrasyon,
     var olan `instagram` hesabının "alınmış", rastgele 20 harfli adın "profil yok" okunmasını bekler.
     Instagram sayfa yapısını değiştirdiyse işaretleri (`xig_user_by_username`, `(@ad)` başlığı vb.)
     gerçek sayfaya bakarak güncelle.
  2. Katman 2 (kayıt formu doğrulaması): `PlaywrightSignup` (varsayılan) / `HttpSignup`. GraphQL sorgu
     adı `useCAARegistrationFieldValidationQuery`, cevap `xfb_caa_registration_field_validation`.
     Görmek için `config.json` → `"checker": {"headless": false}` yap, tarayıcıyı izle.
  3. Değişiklikten sonra testleri yeniden çalıştır; gerekirse `scripts/mock_instagram.py`'yi yeni
     davranışa göre güncelle.
- Hız: `base_delay` (varsayılan 15 sn) ve `checker.l2_per_window` (30 dk'da 15). **Agresif düşürme**;
  Instagram IP'yi kısıtlar.

## 6. Telefon (kullanıcıyla birlikte)
- **Bildirim:** telefona Play Store'dan **ntfy** → paneldeki **Telefon** sekmesindeki ntfy QR kodunu
  okut → **Test bildirimi gönder**. Gelmezse `config.json` → `ntfy.topic` doğru mu, internet var mı bak.
- **Evden uzakta panel (önerilen): Tailscale.** PC ve telefona Tailscale kur, aynı hesapla giriş;
  yönetim panelinde MagicDNS + HTTPS açık; PC'de `tailscale serve --bg 8787`; çıkan
  `https://<pc>.<ağ>.ts.net` adresini `config.json` → `public_url`'e yaz, uygulamayı yeniden başlat.
- **Alternatif:** `baslat-uzaktan.bat` (Cloudflare hızlı tüneli; adres telefona bildirim olarak gelir).
- **Telegram (isteğe bağlı):** @BotFather'dan token → `config.json` → `"telegram": {"token": "..."}` →
  yeniden başlat → konsolda yazan `/start 123456` kodunu kullanıcı kendi botuna göndersin.

## 7. Sürekli çalışması için
- Windows uyku: Ayarlar → Sistem → Güç → Uyku: **Hiçbir zaman**.
- İstenirse açılışta başlatma: Görev Zamanlayıcı'da "Oturum açıldığında" `baslat.bat`.

## 8. Kurallar (değiştirme)
- **Otomatik ad alma (hesaba girip adı değiştirme) ekleme** — Instagram kurallarına aykırı, hesap kapanır.
- Proxy döndürerek limit aşma ekleme.
- `config.json`, `avci.db`, `.venv` repoya **commit edilmez** (zaten `.gitignore`'da). Panel şifresini
  ve ntfy konusunu kimseyle paylaşma.
