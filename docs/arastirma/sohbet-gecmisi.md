# Sohbet Geçmişi

*Her yeni mesajla birlikte bu dosya güncellenir.*

---

## 1. Kullanıcı

> Kanka senden şunu istiyorum şimdi araştırma olarak. Bu yapay zeka ile şey hazırlıyorlar ya, sunum hazırlıyorlar ya. Onda araştırma yapmanı istiyorum. Açık kaynaklı GitHub reposu olabilir, araç olabilir, tarayıcı üzerinde çalışan ya da başka bir yöntem olabilir, eklenti olabilir, MCP olabilir, bir sistem olabilir yani. Fark etmez. Tamamen senden sörf etmeni istiyorum, araştırmanı istiyorum. YouTube videosu olabilir bu araştırma sonucu yani. Bir YouTube videosu olabilir, x.com olabilir, Reddit olabilir, Instagram olabilir. Direkt hiç bu, ya nasıl diyeyim, sadece bunlar değil de direkt Google arama motorunda sörf edip karşına çıkan içeriklere bakıp işte dediğim gibi sunum hazırlama, hani bir sunum yapacağız diyelim mesela bir konuyla alakalı. Hem yapay zekanın araştırıp o konuyla alakalı bir sunum hazırlaması, yani yazacağı şeyler sunum mantıklı olacak, güzel olacak, araştırma yapılacak, veriler çekilecek, okunacak, yani öyle bir sistem olacak. Bir de görsel olarak yani sunum güzel olacak. Öyle bir şey yapmak istiyorum. Araştır bakalım.

## 2. Claude

Web'de (Google/Exa), GitHub'da, arXiv'de, YouTube'da, X/LinkedIn'de ve Reddit özetlerinde araştırma yaptım. Bulguların tamamı `docs/arastirma/ai-sunum-araclari.md` dosyasında. Özet:

**Hazır araçlar (araştırma ve tasarım tek yerde):**
- **Gamma 5**: ajan gibi çalışıyor. Soru soruyor, plan gösteriyor, Research modunda webden kaynak topluyor ve her verinin yanına kaynak ikonu koyuyor. Claude için konnektörü var.
- **Genspark**: webden araştırıp hızlı ve şık deste çıkarıyor. Düzenleme sınırlı.
- **NotebookLM Slide Deck**: kendi kaynaklarından (PDF, YouTube, link) Nano Banana Pro ile çok güzel slaytlar üretiyor ama slaytlar tam düzenlenemiyor.
- **Kimi Slides, Manus**: derin araştırma modları var.
- **Claude**: PowerPoint eklentisi, Claude Design/Slides ve .pptx üretimi var. Bir benchmark'ta en az olgusal hata Claude'daydı.

**Açık kaynak (GitHub):**
- **Presenton**: Gamma alternatifi. Apache-2.0, API ve masaüstü sürümü var, Ollama ile yerelde çalışabiliyor.
- **PPTAgent / DeepPresenter**: akademik. Derin araştırma entegrasyonu ve 20'den fazla araçlı sandbox içeren bir ajan (ACL 2026).
- **banana-slides**: Nano Banana Pro ile slayt üretiyor, ~12k yıldız.
- Ayrıca **ALLWEONE presentation-ai, SlideDeck AI, LandPPT, Open Gamma, Paper2PPT, Paper2Video**.

**Claude Code skill'leri (en esnek yol):**
- **frontend-slides**: animasyonlu, tek dosyalık HTML sunum üretiyor. Önce 3 stil önizlemesi gösteriyor.
- **Slidev resmî skill'i** ve **Marp skill'leri**.
- **Peter Yang'ın /slides skill'i**: soru sorma → web araştırması → HTML → ekran görüntüsüyle QA.

**MCP:** Plus AI MCP (native PPTX ve Google Slides), pptx-mcp, ppt-mcp, Gamma konnektörü. GongRzhe'nin sunucusu arşivlendi, yeni projede kullanılmamalı.

**Eklentiler:** Claude for PowerPoint, Copilot, AI Slides (Google Slides), SlidesAI.io.

**Topluluğun kullandığı akışlar:** Claude'da taslak çıkarıp NotebookLM'de tasarlatmak (Joel Kleber), biri tasarımı biri anlatıyı denetleyen iki alt ajan (Tyler Denk), araştırma → Claude → Gamma boru hattı (Jenna Potter).

**Önerim:** Kendi sistemini kuracaksak çekirdek olarak Claude Code + frontend-slides (veya Slidev) kullanalım. Önüne bir araştırma ajanı, arkasına bir görsel QA ajanı (Playwright ekran görüntüleri) ve bir doğruluk kontrol ajanı ekleyelim. Web uygulaması olacaksa Presenton veya DeepPresenter üzerine kurabiliriz.
