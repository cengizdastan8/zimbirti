# Sohbet Kaydı

> Bu dosya her cevapta güncellenir; sohbetteki tüm mesajlar (kullanıcı + asistan) burada.

---

## 1. Kullanıcı

Bana Instagram'da kullanıcı adı bulma uygulaması üret

mesela sport bir kelime demi
veya apple veya işte ne diyelim oasis

Bunlar kelime olunca daha değerli oluyor yani kanal daha iyi oluyor
Birçok ulke dilinde kapmak İstiyorum bu kullanıcı adlarını ülke dili farketmeksizin tüm dillerde
Mesela Kuveyt dilinde de kapmak İstiyorum Fransızca da da Afrikada da Çince de de artık varsa öyle Instagram kullanıcı adı alma

Kendi bilgisayarin var zaten orada testler yapıp deniyorsun olana kadar uğraşıyorsun uygulamayı oluşturup veriyorsun

Uygulama sürekli olarak kullanıcı adını arayıp düşürene kadar uğraşıyor düşürdüğünü bildirim verip uygulamada gösteriyor ama durmuyor devam ediyor sürekli yapıyor bunu

yani Arabistan da Instagram kanalı açmak için de kullanıcı adı
Amerika için de
Japonya içinde farketmez tüm dünya

Ona göre araştırmalarını yapıyorsun

Ama kesinlikle plan çıkarıyorsun işte durumumuz şu ilk şunu araştırmak zorundayım sonra şöyle yapmalıyım bunu anlamadan bunu yapamam gibi baştan sona bir plan çıkar ve onu sabitle ki yapay zeka çünkü bazen mallaşabiliyor ama plan olunca güzel oluyor, amacına ulaşabiliyor

Uygulamayı ürettikten sonra Android olarak telefonda da ona bağlanabileceğim bir mekanzkma yap

Yani ben bu uygulamayı bilgisayarimda çalıştıracağım ama telefonumda da canlı olarak izleyebileceğim bildirim oraya da düşecek evde olmadığım zaman telefondan takip edebileceğim

Hadi bakalım

Ve yerinde olsam yapılmış olan projelere de bakarım GitHub veya başka platform neyse

Hiçbir zaman şunu bunu yapamam diye düşünme her zaman yollar var, yeterki sürekli araştırma yap
Google arama motorunu kullan orada iyi sonuçlar çıkıyor
Tek kendi arama motorunu kullanma

## 2. Asistan

Uygulama hazır, test edildi ve repoya gönderildi: `kullanici-adi-avcisi/` klasörü, `ccr-6d8fdb3b-iuomkh` dalı.

**Ne yapıyor**
- **46 dilde ~69 bin anlamlı tek kelime** taranıyor (sport, oasis, habibi, sakura, shlonak, rafiki…). Arapça ve Körfez/Kuveyt lehçesi, Farsça, Hintçe, Çince (pinyin), Japonca (romaji), Korece, Afrika dilleri (Svahili, Yoruba, Hausa, Zulu, Amharca, Somalice), Avrupa dilleri ve Türkçe dahil.
- **Bilgisayarında 7/24, durmadan** çalışır. Alınmış adları düzenli aralıklarla yeniden dener; bir ad **boşa düştüğü anda** telefonuna yüksek öncelikli bildirim atar, panelde gösterir ve taramaya devam eder.
- **Yanlış alarm vermemek için** ad iki aşamada kontrol ediliyor:
  1. Profil sayfası kontrol edilir.
  2. Profil yoksa Instagram'ın kayıt formundaki "bu ad kullanılabilir mi" kontrolüne sorulur; bu kontrol 3 dakika arayla iki kez yapılır.
  - Banlı, askıdaki veya 14 günlük beklemedeki adlar **ASKIDA** diye ayrılır. Bunlar günde bir yeniden denenir; serbest kalınca bildirim gelir.
- Instagram hız sınırı koyunca uygulama kendiliğinden bekler ve sonra devam eder.

**Telefon**
- **Bildirim:** Play Store'dan **ntfy** uygulamasını kur, paneldeki QR kodu okut. Evde olmasan da bildirim gelir. Bildirimde **Kopyala** ve **Instagram'da aç** düğmeleri var.
- **Canlı panel:** telefona uygulama gibi eklenir (ana ekrana ekle).
  - Aynı Wi-Fi'deyken QR kodla açılır.
  - Evden uzaktayken iki yol var: **Tailscale** (önerilen, ücretsiz, kalıcı adres) ya da `baslat-uzaktan.bat` (Cloudflare tüneli; adres telefona bildirim olarak gelir).
  - Bağlantı koparsa (Wi-Fi ↔ 4G) arada kaçan olaylar kendiliğinden getirilir. Bilgisayar kapalıysa panel "Bilgisayara ulaşılamıyor" der.
- **Telegram botu** (isteğe bağlı): `/durum`, `/bulunanlar`, `/ekle oasis`. Botu sahiplenmek için tek kullanımlık bir kod gerekir.

**Kurulum (Windows):** Python 3.12'yi kur ("Add to PATH" kutusunu işaretle) → `kurulum.bat` → `baslat.bat`. Ayrıntılar `README.md`'de.

**Neyi test ettim, neyi edemedim**
- 51 otomatik test geçiyor.
- Uygulamanın tamamı, yazdığım **sahte Instagram sunucusuna** karşı uçtan uca çalıştırıldı: bir ad "alınmış → serbest → doğrulama → DÜŞTÜ" yolunu izledi, bildirim tetiklendi ve motor durmadan devam etti.
- Bağımsız incelemeler (güvenlik, motor mantığı, arayüz) toplam ~40 sorun buldu; hepsi düzeltildi. Arayüz düzeltmeleri gerçek bir telefon tarayıcısı benzetimiyle 3 tur doğrulandı. Ekran 360, 390 ve 430 px genişlikte kontrol edildi: taşma yok, düğmeler 44 px.
- **Gerçek Instagram'a buradan istek atamadım:** bu bulut makinenin güvenlik denetimi engelliyor. Gerçek kontrol senin bilgisayarında çalışacak. Instagram yöntemini değiştirirse panel "kalibrasyon başarısız / hız sınırı" diye uyarır.
- **Gerçek ntfy gönderimini de doğrulayamadım:** bulut IP'sinin günlük kotası dolu olduğu için 429 döndü. Paneldeki **Test bildirimi** düğmesiyle kendin dene.

**Gerçekçi beklenti**
- Tek ev internetiyle günde ~4-6 bin profil kontrolü ve ~700 kayıt formu doğrulaması yapılır. İlk tam tur ~2 hafta sürer; en değerli adlar önce ve daha sık denenir.
- Yaygın kelimelerin çoğu alınmış; düşüş seyrek ve rekabetlidir. Avantaj, aynı adları yorulmadan tekrar tekrar denemesi ve düştüğü anda haber vermesi.

**Bilerek yapmadığım şey:** hesabına girip adı **otomatik almak**. Instagram kurallarına aykırı, hesabın kapanabilir ve buradan test edilemez. Onun yerine anında bildirim, Kopyala ve tek dokunuşla düzenleme sayfası var.

Kaynaklar:
- [Instagram Yardım: hesap ve kullanıcı adı](https://help.instagram.com/182492381886913)
- [Instagram kullanıcı adı kuralları (handlegrab)](https://www.handlegrab.com/blog/instagram-username-rules)
- [Linktree: kullanıcı adı değiştirme ve 14 gün](https://linktr.ee/blog/how-to-change-instagram-handle)
- [ntfy belgeleri / SSS](https://docs.ntfy.sh/faq/)
- [ntfy GitHub](https://github.com/binwiederhier/ntfy)
- [ntfy incelemesi (ücretsiz katman 250 mesaj/gün)](https://makerstack.co/reviews/ntfy-review/)
- [Tailscale Serve](https://tailscale.com/kb/1312/serve)
- [Tailscale ile telefondan yerel sunucuya erişim](https://flaviocopes.com/tailscale-dev-server-phone/)
- [Kullanıcı adı denetleyicilerinin güvenilirliği (2026)](https://instantdm.com/blog/best-username-checker-tools-2026)
- [user-scanner (GitHub)](https://github.com/Riicx/user-scanner)
- [instagram_checker (GitHub)](https://www.github.com/alanbaumgartner/instagram_checker)
- Ayrıntılı araştırma ve kaynak listesi: `docs/ARASTIRMA.md`

## 3. Kullanıcı

Bitti mi hazır mı

## 4. Asistan

Evet, bitti. Kodun hepsi repoya gönderildi, son kontrolde 51 testin hepsi yine geçti. Eksik iş yok.

Senin yapacağın tek şey kendi bilgisayarında çalıştırıp gerçek Instagram'la denemek. Buradan Instagram'a bağlanmama izin verilmediği için bu denemeyi ben yapamadım.

1. Repodan `ccr-6d8fdb3b-iuomkh` dalını indir (GitHub'da dalı seç → Code → Download ZIP) ve `kullanici-adi-avcisi` klasörünü aç.
2. Python 3.12'yi kur ("Add python.exe to PATH" kutusunu işaretle).
3. `kurulum.bat`'a, sonra `baslat.bat`'a çift tıkla. Siyah pencerede çıkan adresi tarayıcıda aç.
4. Telefona Play Store'dan **ntfy**'yi kur, paneldeki **Telefon** sekmesindeki QR kodu okut, **Test bildirimi gönder**'e bas. Bildirimi de buradan deneyemedim; telefonuna düşüyorsa hazırsın.

İlk dakikalarda panelde "ALINMIŞ" satırları akmaya başlamalı (ör. sport, apple). Sürekli "kalibrasyon başarısız" ya da "hız sınırı" yazıyorsa bana yaz, birlikte bakarız.

Not: güncel 2026 rehberleri de Instagram'ın kendi kontrolünü en güvenilir kaynak olarak gösteriyor. Uygulama da bu yüzden Instagram'ın kayıt formu kontrolünü kullanıyor.

Kaynaklar:
- [How to Check If Instagram Username Is Available: 5 Methods That Actually Work (2026)](https://instantdm.com/blog/how-to-check-if-instagram-username-is-available)
- [How to Check If an Instagram Username Is Available (2026 Guide)](https://adaptlypost.com/en/blog/how-to-check-instagram-username-availability)
- [Instagram Username Taken? How to Check + What to Do](https://post-bridge.com/blog/how-to-check-if-an-instagram-username-is-available)
