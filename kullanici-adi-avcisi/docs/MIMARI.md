# Mimari

```
                 ┌──────────────── Bilgisayar (7/24) ────────────────┐
 data/words/*.json ─► SQLite (avci.db) ◄──► Motor (engine.py) ──► Denetleyici (checker.py)
  (46 dil, ~69 bin aday)   ▲                 │        │              L1 profil sayfası (curl_cffi)
                           │                 │        │              L2 kayıt formu (Playwright)
                 FastAPI paneli (server.py) ◄┘        └─► Bildirim (notify.py)
                   │  SSE canlı akış + yoklama yedeği        ntfy.sh  +  Telegram
                   │                                          │
 └─────────────────┼──────────────────────────────────────────┼──────────┘
                   ▼                                          ▼
   Telefon: PWA panel (Tailscale / Cloudflare tüneli / Wi-Fi)   Telefon: ntfy bildirimi
```

## Bileşenler
| Dosya | Görev |
|---|---|
| `avci/wordgen.py` | wordfreq + romanizasyon + stopword filtresi + küratörlü listeler → `data/words/<dil>.json` (geliştirme zamanı) |
| `avci/romanize.py` | pinyin / romaji (cutlet) / Korece RR / anyascii |
| `avci/scoring.py` | değer puanı 0-100 |
| `avci/db.py` | adaylar, olaylar, ayarlar (SQLite WAL) |
| `avci/checker.py` | L1 + kalibrasyon, L2 (Playwright veya HTTP), kontrol adı, L2 bütçesi, çift doğrulama |
| `avci/ratelimit.py` | uyarlamalı gecikme + 429 soğuması (5 dk → 1 saate kadar katlanır) |
| `avci/policy.py` | yeniden deneme aralıkları, durum geçişi → olay türü |
| `avci/engine.py` | sonsuz döngü: sıradaki → kontrol → kaydet → olay → bildirim; asla durmaz |
| `avci/notify.py` | ntfy (JSON, Kopyala butonu), Telegram, günlük sınır/tekrar engeli |
| `avci/telegram_bot.py` | /durum /bulunanlar /ekle /ara /durdur /devam |
| `avci/server.py` | API, giriş, SSE, QR, PWA dosyaları |
| `web/` | mobil öncelikli panel (PWA) |
| `scripts/mock_instagram.py` | testler için sahte Instagram (profil sayfası + kayıt formu + GraphQL) |

## Durum makinesi
```
unknown ──L1──► taken ─────────────(periyodik L1)──────────────┐
   │                                                            ▼
   └──L1 profil yok──► no_profile ──L2 SUCCESS──► confirming ──L2 SUCCESS (3 dk sonra)──► available ★ bildirim
                          │  ▲                       │
                          │  └─ L2 bütçe yok / kısıtlama (karar verilmez, sonra tekrar)
                          └──L2 "not available" + kontrol adı kabul──► held (askıda: banlı/14 gün/rezerve)
available ──L1 profil var──► taken  ("retaken": biri kaptı)
```
Olaylar: `dropped` (alınmıştı → boş, öncelik 5), `available` (ilk taramada boş), `released`
(alınmıştı → profil kalktı, doğrulanıyor), `retaken`.

## Zamanlama
Sıra: izleme listesi (yıldızlı) → zaman kritik olanlar (2. doğrulama, boş adın yeniden kontrolü) →
vadesi gelmiş yeniden kontroller (düşüş yakalama) → yeni adaylar; her grup içinde değer puanı.
L2 bütçesi doluyken L2 bekleyen adlar (profil yok / doğrulanıyor / askıda) için hiç istek
atılmaz, bütçe boşalana kadar dağıtılarak ertelenir. Yeniden deneme:
| Durum | Aralık |
|---|---|
| izleme listesi | 10 dk |
| alınmış, puan ≥75 / ≥60 / ≥45 / diğer | 2 g / 5 g / 14 g / 45 g |
| askıda (held) | 1 g × (1 / 3 / 7) puana göre |
| profil yok (L2 bekliyor) | L2 bütçesi boşalınca |
| doğrulanıyor | 3 dk |
| boş (available) | 30 dk (biri kaptı mı?) |

Kapasite: L1 ~4-6 bin/gün (15 sn gecikme), L2 ~720/gün (15 / 30 dk).
