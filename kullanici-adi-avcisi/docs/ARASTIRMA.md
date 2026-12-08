# Araştırma Özeti (Aralık 2026)

Ham raporlar (İngilizce, kaynak linkleriyle): `docs/arastirma-ham/`.
4 araştırma ajanı, 30+ GitHub/Codeberg projesinin kaynak kodunu okudu. **Instagram'a hiçbir istek
gönderilmedi**; bulgular belgelerden, makalelerden ve açık kaynak koddan.

## 1. Instagram'da bir ad "boş" mu nasıl anlaşılır?

| Yöntem | 2026 sonu durumu | Karar |
|---|---|---|
| `api/v1/users/web_profile_info` | Kasım 2026'dan beri girişsiz isteklere **her hesap için 404** (instagram_monitor sorun giderme sayfası) | ❌ Kullanılmaz — çoğu basit denetleyici bu yüzden yanlış "boş" diyor |
| `web_create_ajax/attempt`, `users/check_username` | Girişsiz istekte anında boş 429 (igcheck, Eyl 2026) | ❌ Ölü |
| **Profil sayfası** `instagram.com/<ad>/` | Çalışıyor ama bazen her ada aynı boş "kabuk" sayfayı veriyor | ✅ **L1** — kalibrasyonla |
| **Kayıt formu GraphQL doğrulaması** `useCAARegistrationFieldValidationQuery` → `xfb_caa_registration_field_validation` | Ekim 2026'da çalıştığı raporlanan tek yöntem (itsregza, InternetNamesMCP) | ✅ **L2** — gerçekten alınabilir mi |

Önemli gerçekler:
- **Profil yok ≠ alınabilir.** Banlı/devre dışı hesaplar, ad değişikliğinden sonraki ~14 günlük
  bekleme ve Instagram'ın rezerve adları profil göstermez ama kayıt formu reddeder → uygulamada
  **ASKIDA (held)** durumu.
- **L2 bütçesi küçük:** IP başına ~20-40 doğrulama, sonra ~25 dk kısıtlama. Kısıtlamada Instagram
  **her adı** reddeder → rastgele 22 harflik "kontrol adı" denenir; o da reddedilirse sonuç kaydedilmez.
- **L1 hızı:** tek ev IP'si için ~15-30 sn'de bir istek güvenli (~200/saat sınırı raporlandı) →
  günde ~4-6 bin profil kontrolü.
- **Kalibrasyon şart:** her ~150 kontrolde bilinen bir hesap (`instagram`) "alınmış", rastgele 20 harf
  "yok" çıkmalı. Çıkmazsa L1 kör demektir; L2 bütçesi harcanmaz, beklenir.
- Tek seferlik SUCCESS yanıltabilir (silinme sürecindeki adlar) → **iki doğrulama**, 3 dk arayla.
- `curl_cffi<0.17` + Chrome taklidi: Python `requests/httpx` TLS parmak izinden tanınıyor.
- doc_id değişiyor (`25391252800555418` → `26387190147557007`) → L2 varsayılanı **Playwright**:
  gerçek formu doldurup cevabı yakalar, doc_id'den etkilenmez.

## 2. Kullanıcı adı kuralları
En fazla 30 karakter; yalnızca `a-z 0-9 . _`; nokta ile başlayıp bitemez, `..` olamaz; yalnızca
rakam olamaz. **Arapça/Çince/Japonca harf kullanılamaz** → kelimeler Latin harfe çevrilir.

## 3. Çok dilli kelime kaynakları
- **wordfreq 3.1.1**: 42 dilde sıklık listesi (veri 2021'de donduruldu, sözlük kelimeleri için sorun
  değil). Svahili/Hausa/Yoruba/Zulu/Amharca/Somalice/Tayca **yok**; desteklenmeyen kodda sessizce
  İngilizceye düşüyor → yalnızca desteklenen kodlar kullanılır.
- Liste tepeleri bağlaçlarla dolu (`the`, `and`, `ve`) → **stopwords-iso** filtresi.
- Çevirme: Çince `pypinyin`, Japonca `cutlet` (可愛い→kawaii, 東京→tokyo), Korece
  `korean-romanizer`, Kiril/Yunan `anyascii`.
- **Arapça, Farsça, İbranice, Urduca, Hintçe:** yazıda kısa ünlü olmadığı için otomatik çeviri
  anlamsız (حبيبي→hbyby). Bunun yerine **el ile hazırlanmış listeler** (Vikisözlük/kaikki ile
  doğrulandı): Arapça 188, **Körfez/Kuveyt lehçesi 55** (shlonak, bachir, galb, gamar, diwaniya…),
  Svahili 105, Yoruba 72, Hausa 60, Zulu 57, Amharca 57, Hintçe 88, Japonca 132, Çince 116, Korece 83.
- **Değer puanı** (handles.gg 2026 fiyat endeksi: "uzunluk en güçlü fiyat belirleyicisi"):
  uzunluk + kelime sıklığı + kaç dilde kelime olduğu + telaffuz kolaylığı.
- Not: Instagram kuralları ad **satmayı** yasaklar; kendi kullanımın için almak serbest.

## 4. Telefona bildirim ve uzaktan izleme
- **ntfy.sh (birincil):** hesapsız, port açmadan, mobil veride çalışır. JSON ile `POST https://ntfy.sh/`
  (Türkçe karakterler başlıkta bozulmasın diye başlık header'da değil JSON'da). "Kopyala" butonu
  (Android 1.23+). Öncelik 5 = sessizde bile öter. **Günde 250 mesaj sınırı** → aynı ad için 6 saatte
  bir, günde en fazla 200 bildirim. QR: `ntfy://ntfy.sh/<konu>` tek dokunuşla abone yapar.
- **Telegram botu (isteğe bağlı):** `getUpdates` uzun yoklama, açık port gerekmez; komutlarla uzaktan
  kontrol; yalnızca sahibin chat_id'si. (Türkiye'de protesto dönemlerinde web.telegram.org engellendi →
  ntfy birincil.)
- **Canlı panel:** PWA. Android'de yüklenebilir uygulama için **HTTPS** gerekir:
  - **Tailscale + `tailscale serve`** (önerilen): ücretsiz, özel `https://<pc>.<ağ>.ts.net`, SSE çalışır.
  - **Cloudflare hızlı tüneli** (hesapsız yedek): adres her açılışta değişir, **SSE'yi resmi olarak
    desteklemez** → panel otomatik yoklamaya geçer; yeni adres telefona bildirilir.
  - Aynı Wi-Fi'de `http://<pc-ip>:8787` çalışır ama uygulama gibi yüklenemez.
- Güvenlik: rastgele giriş şifresi, HttpOnly çerez (EventSource başlık gönderemez), hatalı giriş
  sınırı, şifre asla ntfy mesajına konmaz.
