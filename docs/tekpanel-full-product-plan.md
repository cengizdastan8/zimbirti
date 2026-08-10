# TekPanel Full Urun Plani

TekPanel'in farki: API veya sosyal medya hesabi baglamadan, Android bildirimlerini local-first bir isletme inbox'ina cevirmek.

## Internetten cikan ortak mantik

- Shared inbox urunleri tek kuyruk, sahiplik/atama, ic not, etiket, arama/filtre, otomasyon, SLA ve rapor uzerine kuruluyor.
- Notification center urunleri okunmamis state, kalici gecmis, tercih/filtre ve digest mantigini standart kabul ediyor.
- App store ekranlari ilk 1-3 karede ana vaadi gosteriyor; sonraki kareler tek tek ozellik hikayesi anlatiyor.
- Dark UI tarafinda neon sadece durum sinyali olunca iyi calisiyor; arka plani cizgili/pattern yapmak okunabilirligi bozuyor.

## TekPanel V1

- Android notification access ile yakalanan mesaj bildirimlerini tek inbox'ta listele.
- Kanal filtresi: WhatsApp, Instagram, Facebook, SMS ve cihazda bulunan destek kanallari.
- Konusma gruplama: ayni kisi/kaynak tek conversation gibi gorunur.
- Atama: `Atanmamis`, `Ben`, ekip uyeleri.
- Durum: `Acik`, `Takip`, `Cevaplandi`, `Kapandi`.
- Oncelik: `Dusuk`, `Normal`, `Acil`.
- Local auto-tag: acil, odeme, siparis, destek gibi etiket onerileri.
- SLA hissi: mesaj yasi ve aciliyetine gore `SLA 15 dk`, risk/uyari rozetleri.
- Ic not ve takip tarihi.
- Hazir cevap kopyalama, otomatik gonderim yok.
- Islem gecmisi: cihaz icinde son atama/durum/etiket/not kayitlari.

## TekPanel V2

- Otomatik routing: kaynaga, etikete, saate veya ekibe gore atama.
- Collision detection: ayni konusmada iki kisi calisiyorsa uyari.
- Digest/gruplama: ayni kisi veya siparis bildirimlerini ozetle.
- AI ozet ve cevap taslagi.
- Mini CRM karti: kisi gecmisi, son durum, son notlar.
- Raporlar: yanit suresi, kapanma suresi, ekip yuku, kacirilan bildirim.
- Bildirim tercihleri: kaynak, etiket, saat bazli sessize alma.

## Marka ve UI karari

- Marka: `TekPanel`
- Ana vaat: `Tüm mesajların tek panelde`
- Stil: koyu operasyon paneli, net listeler, az ama anlamli neon vurgu.
- Renk rolleri: koyu zemin, kart yuzeyi, metin, border, basari, uyari, acil, aksiyon.
- Arka plan: cizgisiz koyu zemin + pembe/yesil/mavi/camgobegi isik yaylari.

## Kaynaklar

- Front omnichannel/shared inbox: https://front.com/product/omnichannel-support-inbox
- Trengo omnichannel inbox: https://trengo.com/products/omnichannel-inbox
- Respond.io WhatsApp team inbox: https://respond.io/blog/whatsapp-team-inbox
- Zendesk omnichannel routing: https://support.zendesk.com/hc/en-us/articles/4409149119514-About-omnichannel-routing
- Help Scout collision detection: https://docs.helpscout.com/article/99-prevent-duplicate-replies-with-collision-detection
- Sprout Smart Inbox tagging: https://support.sproutsocial.com/hc/en-us/articles/46904280308749-How-to-Tag-Incoming-Messages-in-Sprout-Social-Smart-Inbox-Sprout-Bites
- Hootsuite automatic actions: https://help.hootsuite.com/s/article/automatic-actions
- Courier notification center guide: https://www.courier.com/guides/how-to-build-a-notification-center/chapter-1-introduction-to-notification-centers
- Novu Inbox docs: https://docs.novu.co/platform/inbox
- Apple product page screenshots: https://developer.apple.com/app-store/product-page/
- Apple screenshot upload guidance: https://developer.apple.com/help/app-store-connect/manage-app-information/upload-app-previews-and-screenshots/
- AppsFlyer app store screenshots: https://www.appsflyer.com/blog/tips-strategy/app-store-screenshots/
- AppFollow ASO screenshots: https://appfollow.io/blog/aso-screenshots-best-practices
- Material dark theme: https://m2.material.io/design/color/dark-theme.html
- Carbon themes: https://carbondesignsystem.com/elements/themes/overview/
- Atlassian color foundations: https://atlassian.design/foundations/color

