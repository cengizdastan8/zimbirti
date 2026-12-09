# Kullanıcı Adı Avcısı — SABİT PLAN

> Bu plan sabittir. Her adım bir öncekinin çıktısına dayanır. Bir adımın "bitti" şartı
> sağlanmadan sonraki adıma geçilmez. Plan değişirse en alttaki **Değişiklik Günlüğü**ne yazılır.

## Amaç (tek cümle)

Bilgisayarda 7/24 çalışan, dünyanın birçok dilindeki **değerli tek kelimelik** Instagram
kullanıcı adlarını sürekli tarayan, boşa düşen / boşta olanları yakalayınca **telefona anlık
bildirim** atan ve **telefondan canlı izlenebilen** bir uygulama.

## Durum tespiti (başlangıçta bildiklerimiz / bilmediklerimiz)

| Konu | Durum | Sonuç |
|---|---|---|
| Instagram'ın resmi "kullanıcı adı müsait mi" API'si | Yok | Topluluk projelerinin kullandığı web uç noktalarını araştırmak zorundayız |
| Profil 404 = alınabilir mi? | **Hayır** — banlı/askıdaki hesapların adları da 404 verir | "Bulunamadı" ile "gerçekten alınabilir" ayrı durumlar olmalı |
| Arapça/Çince/Japonca karakterler | Instagram adı yalnızca `a-z 0-9 . _` kabul eder | Latin olmayan diller **romanize** edilmeli (pinyin, romaji, Arapça Latin yazım) |
| Hız sınırı (rate limit) | Instagram 429 / giriş duvarı ile sınırlar | Sabit + uyarlamalı hız sınırlayıcı, geri çekilme (backoff) şart |
| Bu bulut makineden Instagram'a istek | Güvenlik denetimi engelledi | Gerçek Instagram denetimi **kullanıcının bilgisayarında** çalışır; burada **sahte (mock) Instagram sunucusu** ile uçtan uca test edilir |
| Telefona bildirim | ntfy (ücretsiz, hesapsız Android uygulaması) + isteğe bağlı Telegram botu | Evde değilken de çalışır, port açmaya gerek yok |
| Telefondan canlı panel | PWA (ana ekrana eklenen web uygulaması) + Tailscale / Cloudflare tüneli | Şifreli erişim (token) zorunlu |

## Adımlar

### Adım 0 — Sabitleme
- Bu dosya + `SOHBET.md` (tüm mesajların kaydı) oluşturulur.
- **Bitti şartı:** iki dosya da repoda.

### Adım 1 — Araştırma (bunu anlamadan kod yazılamaz)
1. **Mevcut projeler** (GitHub vb.): Instagram kullanıcı adı denetleyicileri/izleyicileri hangi
   uç noktaları kullanıyor, cevaplar ne anlama geliyor (alınmış / boş / geçersiz / banlı), hız
   sınırları ne, 2025-2026'da hâlâ çalışan yöntem hangisi.
2. **Kullanıcı adı kuralları:** uzunluk, izinli karakterler, nokta kuralları.
3. **Çok dilli kelime kaynakları:** hangi dillerde sıklık listesi var (ör. `wordfreq`,
   FrequencyWords), Latin olmayan diller nasıl romanize edilir (pinyin, romaji, Arapça/Körfez
   lehçesi, Korece, Rusça, Hintçe).
4. **Telefon mekanizması:** ntfy (öncelik, tıklama eylemi, token), Telegram bot komutları,
   PWA kurulumu, uzaktan erişim (Tailscale / cloudflared) ve güvenliği.
- **Çıktı:** `docs/ARASTIRMA.md`.
- **Bitti şartı:** her başlık için kaynaklı bulgu + seçilen yöntem yazılı.

### Adım 2 — Mimari kararı
- Araştırmaya göre: dil (Python), bileşenler (kelime üretici, zamanlayıcı, denetleyici,
  veritabanı, bildirici, web paneli, Telegram botu), durum makinesi
  (`bilinmiyor → alınmış → DÜŞTÜ/BOŞ`).
- **Bitti şartı:** `docs/MIMARI.md` yazılı.

### Adım 3 — Kelime listeleri
- Her dil için değerli (kısa, sık kullanılan, anlamlı) kelime adayları üretilir, romanize edilir,
  Instagram kurallarına göre filtrelenir, puanlanır (kısa + sık = değerli).
- **Bitti şartı:** `data/words/*.json` en az 25 dil; testle doğrulanmış (hepsi geçerli ad).

### Adım 4 — Çekirdek motor
- Denetleyici (birden çok strateji + mock), hız sınırlayıcı, zamanlayıcı (öncelik kuyruğu, alınmış
  adları periyodik yeniden deneme = "düşüş" yakalama), SQLite.
- **Bitti şartı:** birim testleri geçiyor.

### Adım 5 — Bildirim + panel + telefon
- ntfy + Telegram bildirici, FastAPI paneli (canlı akış SSE), PWA, token ile giriş.
- **Bitti şartı:** mock Instagram ile uçtan uca: bir ad "düşer" → bildirim gider → panelde görünür → motor durmadan devam eder.

### Adım 6 — Doğrulama
- Bağımsız kod incelemesi (hata avı), 360/390/430 px mobil ekran görüntüsü kontrolü, testler.
- **Bitti şartı:** tüm testler yeşil, görsel taşma yok.

### Adım 7 — Teslim
- Windows/Linux/Mac başlatma betikleri, Türkçe `README.md` (kurulum, telefon bağlama), commit + push.

## Bilinçli kapsam dışı
- **Otomatik ad alma (hesaba giriş yapıp adı değiştirme):** buradan test edilemez, Instagram
  kurallarına aykırıdır ve hesabın kapanma riski yüksektir. Bunun yerine: bulunduğu anda telefona
  yüksek öncelikli bildirim + tek dokunuşla Instagram profil düzenleme sayfası + adı kopyalama.
- Proxy döndürme ile engel aşma yapılmaz; motor Instagram'ın hız sınırına uyar.

## Değişiklik Günlüğü
- 2026-12-08: Plan oluşturuldu.
- 2026-12-08 (Adım 1 sonrası): Araştırma, eski uç noktaların (`web_profile_info`,
  `web_create_ajax/attempt`, `check_username`) 2026'da artık çalışmadığını gösterdi. Denetleyici
  **iki katmanlı** olarak yeniden tasarlandı: L1 = profil sayfası (curl_cffi Chrome taklidi +
  periyodik kalibrasyon), L2 = kayıt formunun canlı doğrulaması (`useCAARegistrationFieldValidationQuery`,
  varsayılan Playwright). "Boş" demeden önce 3 dk arayla **çift doğrulama**; reddedilen adlar için
  **kontrol adı** ile kısıtlama tespiti; L2 bütçesi 30 dk'da 15.
- 2026-12-08 (Adım 6): Bağımsız inceleme (güvenlik + motor mantığı + arayüz) bulguları düzeltildi:
  API geneli kaba kuvvet sayacı, sahte `cf-connecting-ip` yok sayılır, Telegram token'ı loglarda
  gizlenir + bot sahiplenme kodu, config.json 0600; L2 bütçesi doluyken L1 isteği atılmadan
  erteleme, zaman kritik adlar (2. doğrulama) kuyruğun önüne, "bekletilen" ad boşalınca "düştü"
  sayılır, Playwright sayfa/tarayıcı çökmesine dayanıklılık + bütçe iadesi, bildirimin yalnızca
  başarılı gönderimde sayılması.
- 2026-12-08 (Adım 6, panel): Arayüz incelemesi + 3 tur gerçek tarayıcıyla (sahte Instagram'a karşı)
  doğrulama: kopukluk sonrası kaçan olayların getirilmesi, tünel 502'sinde çevrimdışı ekran ve
  kendiliğinden yeniden bağlanma, bulunan listesinin senkronu, Android'de servis çalışanı bildirimi,
  44px dokunma hedefleri, 429'da giriş ekranı, toplu düşüşte tek bildirim. Boş adlar ~6 saatte bir
  (yalnızca L2 bütçesi boşken) kayıt formuyla yeniden doğrulanır; boş → askıda olayı "GİTTİ".
