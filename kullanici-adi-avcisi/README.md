# Kullanıcı Adı Avcısı

Bilgisayarında 7/24 çalışır; dünyanın **46 dilinde ~69 bin değerli tek kelimelik** Instagram
kullanıcı adını (sport, oasis, habibi, sakura, shlonak, rafiki…) sırayla tarar. Alınmış bir ad
**boşa düştüğünde** telefonuna anında bildirim atar, panelde gösterir ve **durmadan taramaya devam eder.**
Panel telefondan canlı izlenir; evde değilken de çalışır.

> Bilgisayarındaki yapay zekaya kurdurmak için: [`YAPAY-ZEKA-ICIN.md`](YAPAY-ZEKA-ICIN.md)
>
> Plan: [`PLAN.md`](PLAN.md) · Araştırma: [`docs/ARASTIRMA.md`](docs/ARASTIRMA.md) · Mimari: [`docs/MIMARI.md`](docs/MIMARI.md)

## Nasıl çalışır (kısaca)
1. **Profil sayfası** kontrolü (ucuz): hesap varsa "alınmış".
2. Profil yoksa **kayıt formu doğrulaması** (Instagram'ın kendi "bu ad kullanılabilir mi" kontrolü).
   Hesap açılmaz, giriş yapılmaz. Banlı/askıdaki adlar burada ayrılır (**ASKIDA**).
3. İki doğrulama da "kullanılabilir" derse → **BOŞ / DÜŞTÜ** bildirimi.
4. Instagram'ın hız sınırına uyar; kısıtlanınca kendiliğinden bekler ve devam eder.

Diller: İngilizce, Fransızca, İspanyolca, Portekizce, Almanca, İtalyanca, Türkçe, **Arapça + Körfez/Kuveyt
lehçesi**, Farsça, Hintçe, Çince (pinyin), Japonca (romaji), Korece, Rusça, Endonezce, Vietnamca,
**Svahili, Yoruba, Hausa, Zulu, Amharca, Somalice** (Afrika), Tayca ve 20+ Avrupa dili.

---

## 1. Kurulum (Windows)
1. [python.org](https://www.python.org/downloads/)'dan **Python 3.12** kur — kurulumda
   **"Add python.exe to PATH"** kutusunu işaretle.
2. Bu klasörde **`kurulum.bat`**'a çift tıkla (paketleri ve tarayıcı bileşenini indirir, birkaç dakika).
3. **`baslat.bat`**'a çift tıkla. Siyah pencerede şunlar yazar:
   ```
   Bilgisayarda:       http://localhost:8787/login?t=XXXX
   Aynı Wi-Fi telefon: http://192.168.1.20:8787/login?t=XXXX
   ntfy konusu:        avci-1a2b3c...
   ```
4. Tarayıcıda ilk adresi aç → panel. Pencereyi kapatma (kapatırsan tarama durur).
   Bilgisayarın uykuya geçmemesi için: Ayarlar → Sistem → Güç → Uyku: **Hiçbir zaman**.

Mac/Linux: `./kurulum.sh` sonra `./baslat.sh`.

**Çalıştığını kendin gör:** `deneme.bat sport oasis` → önce kendini sınar (`@instagram` ALINMIŞ,
rastgele uydurma ad PROFİL YOK çıkmalı → "Yöntem ÇALIŞIYOR"), sonra yazdığın adların sonucunu gösterir.
Kayıt formuna da sormak için: `deneme.bat oasis --form`.

## 2. Telefona bildirim (2 dakika) — evde olmasan da gelir
1. Play Store'dan **ntfy** uygulamasını kur.
2. Paneldeki **Telefon** sekmesindeki ikinci QR kodu telefon kamerasıyla okut → tek dokunuşla abone olur.
   (Ya da ntfy'de **+** → konu adını yaz → Abone ol.)
3. ntfy'de konuya dokun → ayarlar → **Anında teslim (Instant delivery)** aç; telefon ayarlarından
   ntfy'yi **pil optimizasyonundan çıkar**. İstersen "Maks. öncelik" bildirim kanalına yüksek ses +
   "Rahatsız Etmeyin'i geçersiz kıl" ver.
4. Paneldeki **Test bildirimi gönder** ile dene.

Bildirimde **Kopyala** butonu adı panoya alır; **Instagram'da aç** düzenleme sayfasını açar →
Kullanıcı adı kutusuna yapıştır → Kaydet. Hızlı ol: başkaları da avlıyor.

## 3. Paneli telefondan canlı izleme
**Aynı Wi-Fi'de:** Telefon sekmesindeki ilk QR kodu okut. (Windows güvenlik duvarı sorarsa "İzin ver".)

**Evden uzakta — Seçenek A: Tailscale (önerilen, ücretsiz, kalıcı adres, en güvenli)**
1. Bilgisayara [tailscale.com/download](https://tailscale.com/download), telefona Play Store'dan
   **Tailscale** kur; ikisinde de **aynı Google hesabıyla** giriş yap.
2. [Tailscale yönetim paneli](https://login.tailscale.com/admin/dns) → DNS → **MagicDNS** açık olsun →
   **Enable HTTPS**. (Not: bilgisayar adı sertifika kayıtlarında görünür; özel bir ad koyma.)
3. Bilgisayarda bir kez Komut İstemi'ne yaz: `tailscale serve --bg 8787`
   → `https://<bilgisayar>.<ağın>.ts.net` adresini verir.
4. Bu adresi `config.json` içinde `"public_url"`'e yaz, uygulamayı yeniden başlat.
5. Telefonda (Tailscale açıkken) adresi aç, şifreyi gir → Chrome menüsü → **Ana ekrana ekle /
   Uygulamayı yükle**. Artık uygulama gibi açılır.

**Evden uzakta — Seçenek B: Cloudflare hızlı tüneli (hesapsız, tek tık)**
`baslat-uzaktan.bat`'a çift tıkla. `cloudflared` bir kez kendiliğinden iner; açılan
`https://…trycloudflare.com` adresi **telefona bildirim olarak gelir**. Adres her başlatmada değişir
(ana ekrana ekleme yerine bildirimdeki linki kullan). Bu tünel canlı akışı desteklemediği için panel
5 saniyede bir yenilenir.

## 4. Telegram botu (isteğe bağlı: ikinci bildirim kanalı + uzaktan komut)
1. Telegram'da **@BotFather** → `/newbot` → bir ad ver → token'ı al.
2. `config.json` → `"telegram": {"token": "123:ABC..."}` yaz, uygulamayı yeniden başlat.
3. Siyah pencerede (ve panelin **Telefon** sekmesinde) `/start 123456` gibi bir kod yazar.
   Kendi botuna bu kodu gönder → sohbet kaydedilir. (Kodu bilmeyen biri botunu sahiplenemez.)
Komutlar: `/durum`, `/bulunanlar`, `/ekle oasis sport`, `/ara kelime`, `/durdur`, `/devam`.

## 5. Panel
- **Bulunan:** boş/düşen adlar (Kopyala · Instagram'da al · ★ izle).
- **Canlı:** olaylar (DÜŞTÜ / BOŞ / SERBEST? / GİTTİ) ve son kontroller. Bağlantı kopup gelirse
  (Wi-Fi ↔ 4G) arada kaçan olaylar kendiliğinden getirilir; bilgisayar kapalıysa panel
  "Bilgisayara ulaşılamıyor" der ve açılınca kendiliğinden bağlanır.
- **İzleme:** kendi istediğin adları ekle (`oasis, apple, habibi`) — 10 dakikada bir denenir.
- **Diller:** hangi dillerin taranacağını seç (ör. sadece Arapça + Körfez + İngilizce).
- **Telefon:** QR kodlar, ntfy kurulumu, test bildirimi.

Durumlar: **ALINMIŞ** · **PROFİL YOK** (doğrulama sırada) · **DOĞRULANIYOR** · **BOŞ** ·
**ASKIDA** (hesap görünmüyor ama Instagram adı vermiyor: banlı, devre dışı, 14 günlük bekleme veya
rezerve — günlük yeniden denenir, serbest kalınca bildirim gelir). **BOŞ** adlar 30 dakikada bir
kontrol edilir (biri kaptıysa **GİTTİ** olur) ve yaklaşık 6 saatte bir kayıt formuyla yeniden doğrulanır.

## 6. Ayarlar (`config.json`, ilk çalıştırmada oluşur)
| Alan | Varsayılan | Açıklama |
|---|---|---|
| `access_token` | rastgele | panel şifresi |
| `port` | 8787 | |
| `base_delay` | 15 | iki profil kontrolü arası saniye. Düşürürsen daha hızlı ama daha sık kısıtlanırsın |
| `langs` | `[]` (hepsi) | ör. `["ar", "ar_gulf", "en"]` (panelden de seçilir) |
| `notify_min_score` | 0 | bu değerin altındaki adlar için bildirim atma |
| `checker.signup_mode` | `playwright` | `http` (yedek, tarayıcısız) / `off` |
| `checker.l2_per_window` | 15 | 30 dk'da en fazla kayıt formu doğrulaması |
| `checker.double_confirm` | true | "boş" demeden iki kez doğrula |
| `checker.headless` | true | `false` yaparsan doğrulama tarayıcısını görürsün |
| `ntfy.topic` | rastgele | gizli tut: bilen herkes bildirimlerini okuyabilir |
| `public_url` | boş | Tailscale/tünel adresi (bildirimdeki "Paneli aç" linki) |

## 7. Gerçekçi beklenti
- Tek ev internetiyle günde **~4-6 bin** profil kontrolü, **~700** kayıt formu doğrulaması yapılır.
  İlk tam tur ~2 hafta sürer; en değerli adlar önce ve daha sık denenir.
- Çok yaygın kelimelerin neredeyse hepsi alınmış; düşüş seyrek ve rekabetlidir. Uygulamanın gücü:
  hiç yorulmadan aynı adları tekrar tekrar denemesi ve düştüğü anda haber vermesi.
- Instagram yöntemlerini sık değiştirir. Panelde sürekli "hız sınırı" / "kalibrasyon başarısız"
  görürsen yöntem değişmiş olabilir; `docs/ARASTIRMA.md`'deki kaynaklara bak.

## 8. Bilinçli olarak YAPMADIKLARI
- **Hesabına giriş yapıp adı otomatik almaz.** Instagram kurallarına aykırıdır, hesabın kapanabilir
  ve test edilemez. Bunun yerine: anında yüksek öncelikli bildirim + Kopyala + tek dokunuşla düzenleme sayfası.
- Proxy döndürerek engel aşmaz; Instagram'ın hız sınırına uyar.
- Ad satmaz/satın almaz (Instagram kuralları ad satışını yasaklar).

## Geliştirici
```bash
pip install -r requirements-dev.txt
python -m avci.wordgen --per-lang 2500     # kelime listelerini yeniden üret
python -m pytest -q                        # testler (sahte Instagram sunucusuyla uçtan uca)
python scripts/mock_instagram.py --port 8790   # elle deneme için sahte Instagram
```
Sahte Instagram ile tam uygulama: `config.json` içinde `"checker": {"base_url": "http://127.0.0.1:8790"}`.

Veri lisansları: wordfreq (CC BY-SA 4.0), stopwords-iso (MIT), Vikisözlük/kaikki (CC BY-SA).
