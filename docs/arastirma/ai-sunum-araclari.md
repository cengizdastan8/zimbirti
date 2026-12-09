# Yapay Zekâ ile Sunum Hazırlama: Araştırma Raporu

*Tarih: 9 Aralık 2026. Kaynaklar: Google/Exa web aramaları, GitHub, arXiv, YouTube, X/LinkedIn, Reddit özetleri.*

> **Not:** Yıldız sayıları ve sürüm bilgileri arama sonuçlarındaki anlık görüntülerden alındı ve doğrulanmadı. İnceleme sitelerinin çoğu bir aracı satan şirkete ait, sıralamaları buna göre değerlendir.

---

## 0. Kısa sonuç

İstenen şey iki işin birleşimi: **(1)** konuyu araştırıp veriyi çekmek ve mantıklı bir anlatı kurmak, **(2)** bunu görsel olarak güzel slaytlara dökmek. 2026 sonunda bu iki işi birlikte yapan üç yol var:

| Yol | En iyi seçenek | Ne zaman |
|---|---|---|
| **Hazır araç (hiç kod yok)** | **Gamma 5** (Plan + Research modu), **Genspark AI Slides**, **NotebookLM Slide Deck** | Hızlı sonuç lazım, abonelik sorun değil |
| **Kendi ajan akışın (Claude Code + skill)** | **frontend-slides** skill + web araştırması + görsel QA (ekran görüntüsüyle kontrol) | Tam kontrol, ücretsize yakın, HTML/PDF çıktısı |
| **Açık kaynak, kendi sunucunda** | **Presenton** (Gamma alternatifi), **PPTAgent / DeepPresenter** (derin araştırmalı ajan), **banana-slides** (Nano Banana görselli) | Kendi sistemini/ürününü kurmak, API ile otomasyon |

**Önerim:** Kendi sistemini kurmak istiyorsan çekirdek olarak **Claude Code + frontend-slides** (veya Slidev skill'i) kullan. Önüne bir araştırma ajanı, arkasına bir görsel QA ajanı ve bir doğruluk kontrol ajanı koy. Self-host bir web uygulaması ve PPTX çıktısı lazımsa **Presenton** veya **DeepPresenter** üzerine kur.

---

## 1. Hazır araçlar (SaaS): araştırma ve tasarım tek yerde

### Gamma 5
- 2026'da baştan yazıldı. Artık tek seferlik bir üretici değil, bir **ajan** gibi çalışıyor: önce soru soruyor, plan (taslak) gösteriyor, onaydan sonra slaytları üretiyor.
- **Research** modu, yazmaya başlamadan önce webden kaynak topluyor. Taslaktaki her verinin yanında kaynak ikonu var, tıklayınca verinin nereden geldiği görünüyor.
- **Express** modu soruları ve planı atlayıp direkt ilk taslağı üretiyor (kendi içeriğin hazırsa).
- Research ve Max efor seviyesi Pro'ya özel.
- Claude için konnektörü var: Claude Desktop veya Claude Code içindeki sohbetten "bunu sunuma çevir" diyebiliyorsun.
- Kaynak: [Teacher's Tech, "How to use Gamma 5"](https://www.youtube.com/watch?v=zdEpBcZXt_8), [Nicolai Nielsen, "Claude Can Now Build Your Slides"](https://www.youtube.com/watch?v=ZoYBrfHL54A)

### Genspark (AI Slides / Gen-1 Slides / Claw)
- Gerçek zamanlı web araştırmasından taslak üretmekte güçlü. Düzenleme araçları sınırlı.
- Bir karşılaştırmada "hız ve stil için Genspark" önerildi. Bir benchmark'ta kod tabanlı yerleşim motoru öne çıktı.
- Genspark Claw: "5 farklı deste yap" gibi tek bir komutla marka araştırması, yapı ve tasarımı kendisi yapıp Slack'e teslim ediyor (X'teki demoya göre).
- Kaynak: [Genspark blog](https://www.genspark.ai/blog/gen-1-slides), [Tool Nerd karşılaştırması](https://www.thetoolnerd.com/p/manus-slides-vs-genspark-vs-skywork), [WPS incelemesi](https://www.wps.com/blog/genspark-ai-review-features-and-pricing/), [Blockchain.News / God of Prompt](https://blockchain.news/ainews/genspark-claw-ai-agent-delivers-5-slide-decks-from-one-prompt-workflow-slack-integration-and-business-impact)

### Manus Slides (artık Meta'nın parçası)
- Metinden araştırma yapıp önemli noktaları çıkarıyor ve uygun yapıda slayt üretiyor. "Dengeli kapsam" için öneriliyor. Nano Banana Pro ile slayt aracı da var.
- Kaynak: [Hakky karşılaştırması](https://book.st-hakky.com/en/data-science/genspark-vs-manus-ai-slide-tools), [Manus Nano Banana Pro Slides](https://www.manus.im/tools/nano-banana-pro-slides)

### Kimi Slides (Moonshot AI)
- K2.6 modeliyle çalışıyor. Tek cümlelik bir konudan, yapıştırılan metinden veya yüklenen belgeden başlayabiliyor.
- **Adaptive** modu derin araştırma yapıyor, **Visual** modu Nano Banana Pro kullanıyor. Uzun bağlam ve iki dilli taslaklarda güçlü olduğu söyleniyor.
- Kaynak: [Kimi Slides yardım sayfası](https://www.kimi.com/help/slides/ppt-overview)

### Google NotebookLM: Slide Deck
- **Kendi kaynaklarından** (PDF, Word, web linki, YouTube) sunum üretiyor. Gemini ve Nano Banana Pro kullanıyor.
- İki tür var: "Detailed deck" (kapsamlı) ve "Presenter slides" (temiz, konuşma noktaları). Prompt ile özelleştirilebiliyor. PDF/PPTX indiriliyor.
- Eksileri: şablon desteği yok, slaytlar görsel tabanlı olduğu için tam düzenlenemiyor, görseller kurumsaldan çok "yaratıcı" görünebiliyor.
- Kaynak: [Google blog: 8 ways to use Slide Decks](https://blog.google/technology/google-labs/8-ways-to-make-the-most-out-of-slide-decks-in-notebooklm/), [Prof. Ryan Ahmed YouTube](https://www.youtube.com/watch?v=s6iY8dJmiCE), [Tom's Guide](https://www.tomsguide.com/ai/i-fed-my-messy-notes-into-notebooklm-and-it-turned-them-into-a-polished-presentation-in-minutes), [Plus AI incelemesi](https://plusai.com/de/blog/notebooklm-slides-review)

### Claude (Anthropic)
Üç yol var:
1. **Claude for PowerPoint** eklentisi: kurumsal şablon üzerinde slayt kuruyor, maddeleri diyagrama ve native PowerPoint grafiklerine çeviriyor.
2. **Claude Design / Slides** (Nisan 2026): kanvas üzerinde slayt tasarımı. PDF ve Word'den slayta çeviriyor.
3. Doğrudan **.pptx dosyası** üretimi.
- Bir benchmark'ta "belgeden slayta" işinde 92,6 puan aldı (Gamma'nın hemen arkasında) ve **en az olgusal hata** Claude'daydı (100 slaytta 1,2).
- Kaynak: [Claude in PowerPoint](https://claude.com/claude-in-powerpoint), [destek sayfası](https://support.claude.com/en/articles/13521390-use-claude-in-powerpoint), [Medium: Claude Design in action](https://medium.com/@thorsten.foltz/claude-design-in-action-turning-pdfs-and-word-files-into-slides-b984ebda26c0), [eesel.ai Claude Slides review](https://www.eesel.ai/blog/claude-slides-review), [MindStudio karşılaştırması](https://www.mindstudio.ai/blog/gamma-vs-chatgpt-vs-claude-vs-google-slides-gemini-best-ai-presentation-tool-2026)

### Diğerleri (kısa)
- **Beautiful.ai, Presentations.AI, Alai, Prezi AI, Canva, Microsoft Copilot (PowerPoint), Decktopus**: daha çok tasarım ve şablon odaklı. Presentations.AI kurumsal PPTX uyumluluğunda, Alai ise bir r/powerpoint testinde "tasarım ve hız" dalında öne çıkıyor.
- **Tome artık sunum aracı değil** (eski listelerde hâlâ geçiyor).
- Kaynak: [Venngage](https://venngage.com/blog/best-gamma-alternatives/), [Geekflare](https://geekflare.com/ai/best-ai-presentation-makers/), [24slides benchmark](https://24slides.com/presentbetter/best-ai-presentation-tools), [Slideegg Reddit derlemesi](https://www.slideegg.com/blog/industry-information/best-ai-presentation-makers-in-2026-honest-comparison/), [AiToolGo](https://www.aitoolgo.com/learning/detail/the-best-ai-presentation-tools-in-2026-i-tested-all-of-them-so-you)

---

## 2. Açık kaynak GitHub projeleri

| Proje | Ne yapıyor | Çıktı | Lisans / not |
|---|---|---|---|
| [**presenton/presenton**](https://github.com/presenton/presenton) | Gamma / Beautiful.ai alternatifi. Web uygulaması, API ve masaüstü (Electron) sürümü var. Ollama, OpenAI, Gemini, Anthropic ve diğer sağlayıcılarla çalışıyor | PPTX, PDF | Apache-2.0. Kendi anahtarını kullanıyorsun. Reddit'te kurulum hatası şikâyetleri var |
| [**icip-cas/PPTAgent**](https://github.com/icip-cas/pptagent) (**DeepPresenter**) | Akademik ajan. Aralık 2025 sürümünde **derin araştırma entegrasyonu** ve 20'den fazla araçlı bir sandbox var. Ortamdan yansıma (reflection) yapan iki ajan çalışıyor. İnce ayarlı DeepPresenter-9B modeli de var | PPTX | EMNLP 2025, ACL 2026 Findings. `pip install pptagent`, Docker. ~4,9k yıldız |
| [**Anionex/banana-slides**](https://github.com/Anionex/banana-slides) | Nano Banana Pro görsel modeliyle "AI-native" slayt üretimi. Fikir, taslak veya sayfa açıklamasından başlıyor, bölgeyi doğal dille düzenletiyor | PPTX (düzenlenebilir sürüm beta), PDF | ~12k yıldız. Docker. Demo: bananaslides.online |
| [**allweonedev/presentation-ai**](https://cdn.jsdelivr.net/gh/allweonedev/presentation-ai@main/README.md) | Gamma alternatifi, TypeScript ile yazılmış | Web, PPTX | MIT. Haziran 2026'da güncel |
| [**barun-saha/slide-deck-ai**](https://awesome.ecosyste.ms/projects/github.com%2Fbarun-saha%2Fslide-deck-ai) | Konudan veya **PDF'ten** sunum üretiyor | PPTX | MIT |
| [**LandPPT**](https://sourceforge.net/mirror/landppt/) | LLM ile profesyonel sunum platformu, araştırma raporu desteği var | PPTX, HTML | MIT / Apache (lisansı repodan kontrol et) |
| [**h9-tec/open_gamma**](https://github.com/h9-tec/open_gamma) | Self-host Next.js uygulaması, Ollama desteği var | Web | — |
| [**Oh My PPT**](https://sourceforge.net/mirror/oh-my-ppt/) | Önce yerelde çalışan (local-first), doğal dilden düzenlenebilir HTML slayt üretiyor | HTML | — |
| [**SlideAgent**](https://cnb.cool/MOMO.MO/SlideAgent) | Konu/belge → taslak → içerik → temalı deste, çevrim içi önizleme | Çok formatlı | — |
| [**gejifeng/Paper2PPT**](https://dev.to/reopio_ed7e345a1347c163b6/paper2ppt-let-ai-handle-your-academic-presentation-slides-say-goodbye-to-all-nighters-57ee) | Akademik makaleden sunum | PDF + LaTeX (Beamer) | — |
| [**showlab/Paper2Video**](https://arxiv.org/html/2510.05096v1), [**PresentAgent**](https://github.com/aigeeksgroup/PresentAgent) | Makale veya belgeden **seslendirilmiş sunum videosu** | Video | Araştırma kodu |
| [**grapeot/nbp_slides**](https://github.com/grapeot/nbp_slides) | Nano Banana Pro ile slayt | Görsel/PDF | — |

Daha fazlası: [GitHub topic: ppt-ai](https://github.com/topics/ppt-ai), [topic: ai-slides](https://github.com/topics/ai-slides?l=python)

---

## 3. Claude Code / ajan skill'leri: en esnek yol

Kod yazan bir ajan (Claude Code, Cursor, Codex) slaytı **HTML/Markdown** olarak üretiyor. Böylece tasarım tamamen kontrol altında oluyor, animasyon ve etkileşimli grafik eklenebiliyor ve PDF'e basılabiliyor.

- **[zarazhangrui/frontend-slides](https://github.com/zarazhangrui/frontend-slides)** (MIT, ~20-27k yıldız): bağımlılığı olmayan, animasyonlu, **tek dosyalık HTML sunum**. Önce 3 stil önizlemesi gösteriyor, sen birini seçince desteyi o stille tamamlıyor. Mevcut .pptx dosyasını da HTML'e çevirebiliyor (python-pptx ile).
  - Kurulum: `~/.claude/skills/frontend-slides` içine klonla, sonra `/frontend-slides` ile çağır.
  - YouTube: [Matt Penny, "Stop Using PowerPoint – Claude Code Does It 10x Better"](https://www.youtube.com/watch?v=UU6Qd_iiB9U). Önce konuyu araştırtıyor, sonra bu skill ile sunumu kuruyor, kaynakları da gösteriyor.
- **Slidev resmî skill'i**: `npx skills add https://github.com/slidevjs/slidev --skill slidev`. Canlı kod ve demo içeren teknik sunumlar için ideal. ([open-design.ai](https://open-design.ai/skills/slidev/))
- **Marp skill'leri** (marp-slides, md-slides): tek bir .md dosyası, git ile takip edilebiliyor, CSS ile tema veriliyor. md-slides PDF, PPTX ve HTML çıktısı veriyor, mcp-image ile diyagram ekleyebiliyor. ([zl190/md-slides](https://github.com/zl190/md-slides), [freeCodeCamp rehberi](https://www.freecodecamp.org/news/how-to-use-claude-code-and-marp-to-think-through-presentations/))
- **Peter Yang'ın /slides skill'i**: 12 hazır slayt formatı var (iki sütun, istatistik ızgarası, karşılaştırma, yol haritası, kod, alıntı, etkileşimli grafik). Akışı şöyle: **soru sorma → web araştırması → tek dosyalık HTML → her slaytın ekran görüntüsünü alıp ayrı bir QA ajanıyla kontrol etme → teslim.** ([YouTube](https://www.youtube.com/watch?v=vbChRIIlSPE))
- **slide-maker** (skillsmp): bir GitHub reposunu okuyup gerçek koda dayanan slaytlar üretiyor.

---

## 4. MCP sunucuları ve konnektörler

| MCP | Not |
|---|---|
| [**Plus AI MCP**](https://plusai.com/features/mcp) | Uzaktan çalışan (hosted) sunucu. Düzenlenebilir native PowerPoint ve Google Slides üretiyor, grafik, tablo, diyagram ve ikon ekliyor. [Claude marketplace'te konnektörü var](https://claude.com/marketplace/connectors/plus-ai-mcp) |
| [**pptx-mcp**](https://pypi.org/project/pptx-mcp/0.8.3/) | Açık kaynak. Gerçek .pptx dosyası oluşturuyor, düzenliyor ve inceliyor. Büyük destelerde önce plan, sonra render akışı öneriyor |
| **ppt-mcp** | `claude mcp add` ve uvx ile tek komutla kuruluyor |
| [**Office-PowerPoint-MCP-Server (GongRzhe)**](https://mcpservers.org/servers/github-com-gongrzhe-office-powerpoint-mcp-server) | **3 Mart 2026'da arşivlendi.** Yeni projede kullanma |
| **Gamma konnektörü** | Claude ve Claude Code içinden Gamma'ya deste ürettirme |
| **SlideSpeak Brand MCP** | Claude içinde markaya uygun slayt üretme |
| **Figma Slides** | Claude Code ile bağlanıp düzenleme (aşağıdaki Tyler Denk akışı) |

Derleme: [AhaSlides, "7 best MCP servers for PowerPoint and Google Slides (2026)"](https://ahaslides.com/blog/powerpoint-mcp-servers/)

---

## 5. Tarayıcı ve ofis eklentileri

- **Claude for PowerPoint** ve **Microsoft Copilot** (PowerPoint içinde)
- **AI Slides™** (Google Slides eklentisi): prompttan deste, Nano Banana ile görsel, çeviri. Veriyi dışarıda saklamadığını söylüyor. ([Marketplace](https://workspace.google.com/marketplace/app/ai_slides/543119560304))
- **SlidesAI.io** (Google Slides): metni slayta çeviriyor. Yorumlar karışık, takıldığını yazan kullanıcılar var. ([Marketplace](https://workspace.google.com/marketplace/app/slidesaiio_create_slides_with_ai/904276957168))

---

## 6. Topluluğun gerçekten kullandığı iş akışları (YouTube, X, LinkedIn)

1. **Claude'da taslak, NotebookLM'de tasarım** ([Joel Kleber, LinkedIn](https://www.linkedin.com/posts/joelkleber_everyone-told-me-gamma-was-the-best-ai-slide-activity-7444265917095501824-JWtd)): Claude ile 18 slaytlık taslağı ve konuşmacı metnini çıkar. Bunu "kaynak belge" formatına çevirip NotebookLM'e yükle. Slide Deck'e "başlıkları ve içeriği aynen kullan" de, 3 varyasyon üret, en iyisini seç. Yazarına göre Gamma, Genspark, Manus ve Claude→Canva'yı geçti.
2. **İki eleştirmen alt ajan** ([Tyler Denk, beehiiv CEO, X/LinkedIn](https://www.linkedin.com/posts/tyler-denk_im-begging-you-to-try-this-in-claude-the-activity-7515426719055527937-40Zp)): kaba taslak → dokümanlar ve Slack linkleri → Claude Code ile eski desteleri referans verip Figma Slides'a bağlan → **biri tasarımı, biri anlatıyı denetleyen iki alt ajan** çalıştır. Hazırlık süresi üçte bire indi. Yorumlardaki iyi bir öneri: **üçüncü bir ajan rakamları kaynağıyla tek tek karşılaştırsın.**
3. **Aynı promptu 6 araçta dene, en iyisini Claude'da cilala** ([@girlmeetscode_](https://www.rerev.io/lab/ai-in-the-wild/tt-7608759878391287071)): Claude, Genspark, NotebookLM, Beautiful.ai, Manus ve Gamma karşılaştırılıyor. NotebookLM görselde kazanıyor ama düzenlenemediği için iyi slaytlar Claude'a yükleniyor ve deste orada yeniden kuruluyor.
4. **Otomatik boru hattı** ([Jenna Potter, LinkedIn](https://www.linkedin.com/posts/videojenna_i-built-an-ai-agent-that-builds-actually-activity-7467639405743210497-yAlo)): konu → derin araştırma (Parallel Web) ve Google sonuçları → YouTube transkriptleri ile makale içeriklerini ayrı ayrı çekme → Claude ile taslak → "yapay zekâ kokan" ifadeleri temizleyen bir adım → Gamma'da marka temasıyla deste. Toplam süre yaklaşık 5 dakika.
5. **NotebookLM prompt paketleri** ([@AiWithAyesha thread](https://www.unrollnow.com/status/2106585034128064845)): "Sadece yüklediğim kaynakları kullan, desteklenmeyen bilgi ekleme, boşlukları belirt" kalıbıyla 7 hazır prompt.
6. **Claude Code + NotebookLM + Obsidian araştırma yığını** ([Artem Zhutov](https://www.youtube.com/watch?v=qiOu7Ptjxng), [Joon Ahn](https://www.youtube.com/watch?v=Ml1TwnCkK4w)): NotebookLM'i Claude Code'dan bir skill ile yönetip infografik ve rapor ürettirmek.
7. **Paper + Cursor** ([Stephen Haney, X](https://www.techtwitter.com/tweet/946a1764-ef23-4fda-ac2a-7be206e20b84)): stil referansı ve düz metin fikirler verip ajana birleştirtmek. Board destesi 5 dakikada hazır.

---

## 7. Kendi sistemimizi kurarsak önerilen mimari

Araştırmadaki en iyi örneklerin (DeepPresenter, Peter Yang skill'i, Tyler Denk akışı, Gamma 5 plan modu) ortak deseni:

```
[1] Brief toplama        → konu, hedef kitle, süre/slayt sayısı, izleyicinin çıkarması gereken sonuçlar, ton
[2] Araştırma ajanı      → web araması (Exa/Tavily/Google) + PDF/YouTube transkripti + kendi dosyaların
                            → her veri için kaynak URL'si saklanır
[3] Anlatı / taslak      → "her slayt = tek fikir", aksiyon başlığı, hikâye akışı
                            → KULLANICI ONAYI (Gamma 5'teki plan ekranı gibi)
[4] İçerik + konuşmacı notu → kaynaklı rakamlar, grafik verisi
[5] Tasarım/render       → HTML (frontend-slides / Slidev / reveal.js) veya PPTX (python-pptx / pptx-mcp)
                            → tasarım token'ları, marka renkleri, 8-12 hazır slayt düzeni
[6] Görsel QA ajanı      → Playwright ile her slaytın ekran görüntüsü → taşma, okunabilirlik, hizalama
[7] Doğruluk ajanı       → her rakamı kaynağıyla karşılaştırır, uyuşmayanı işaretler
[8] Çıktı                → HTML + PDF (+ PPTX), kaynakça slaytı
```

**Teknoloji önerisi:**
- **En hızlı başlangıç:** Claude Code + `frontend-slides` skill'i + kendi yazacağımız bir `sunum-arastir` skill'i (adım 1-4 ve 6-7 için).
- **Web uygulaması / ürün olacaksa:** Next.js + Claude API (araştırma için web search aracı) + Slidev veya reveal.js render + Playwright ile PDF. Alternatif olarak Presenton'ı fork'layıp önüne araştırma katmanı eklemek.
- **PPTX zorunluysa:** python-pptx tabanlı pptx-mcp veya PPTAgent (şablon slaytı seçip adım adım düzenleme yaklaşımı).

---

## 8. Dikkat edilmesi gerekenler

- Bütün araçlar en fazla **iyi bir başlangıç noktası** veriyor. Reddit'teki genel kanı, son düzenlemeyi yine insanın yaptığı yönünde.
- Araştırma modundaki rakamlar **yanlış veya tek kaynaklı** olabiliyor. Gamma 5 videosunda bile bir slayttaki 3 rakamın hepsi OpenAI'nin kendi duyurusundan geliyordu. Kaynak etiketi şart.
- Görsel modelle üretilen slaytlar (NotebookLM, banana-slides) çok güzel görünüyor ama **metin düzenlenemiyor** ve PPTX'e dönüşüm sınırlı kalıyor.
- PPTX dışa aktarımının kalitesi araçtan araca çok değişiyor.
- Ücretsiz kredi limitleri hızlı bitiyor (Gamma, Genspark, Manus).

---

## Kaynaklar (toplu)

- GitHub: [presenton](https://github.com/presenton/presenton) · [PPTAgent/DeepPresenter](https://github.com/icip-cas/pptagent) · [DeepPresenter makalesi](https://arxiv.org/html/2602.22839) · [banana-slides](https://ossinsight.io/analyze/Anionex/banana-slides) · [frontend-slides](https://github.com/zarazhangrui/frontend-slides) · [open_gamma](https://github.com/h9-tec/open_gamma) · [md-slides](https://github.com/zl190/md-slides) · [PresentAgent](https://github.com/aigeeksgroup/PresentAgent) · [topic ppt-ai](https://github.com/topics/ppt-ai)
- YouTube: [Peter Yang](https://www.youtube.com/watch?v=vbChRIIlSPE) · [Matt Penny](https://www.youtube.com/watch?v=UU6Qd_iiB9U) · [Teacher's Tech, Gamma 5](https://www.youtube.com/watch?v=zdEpBcZXt_8) · [Nicolai Nielsen](https://www.youtube.com/watch?v=ZoYBrfHL54A) · [Prof. Ryan Ahmed, NotebookLM](https://www.youtube.com/watch?v=s6iY8dJmiCE) · [Artem Zhutov](https://www.youtube.com/watch?v=qiOu7Ptjxng) · [Joon Ahn](https://www.youtube.com/watch?v=Ml1TwnCkK4w)
- X / LinkedIn: [Tyler Denk](https://www.techtwitter.com/tweet/2e027e11-e44e-4540-b182-75b6d2471d21) · [Joel Kleber](https://www.linkedin.com/posts/joelkleber_everyone-told-me-gamma-was-the-best-ai-slide-activity-7444265917095501824-JWtd) · [Jenna Potter](https://www.linkedin.com/posts/videojenna_i-built-an-ai-agent-that-builds-actually-activity-7467639405743210497-yAlo) · [@AiWithAyesha](https://www.unrollnow.com/status/2106585034128064845) · [Stephen Haney](https://www.techtwitter.com/tweet/946a1764-ef23-4fda-ac2a-7be206e20b84)
- Reddit özetleri: [r/selfhosted Presenton lansmanı](https://redlib.hbubli.cc/r/selfhosted/comments/1kn6btt/we_made_open_source_ai_presentation_generator) · [Slideegg](https://www.slideegg.com/blog/industry-information/best-ai-presentation-makers-in-2026-honest-comparison/) · [cognitivefuture](https://cognitivefuture.ai/ai-presentation-maker-reddit/)
- MCP: [AhaSlides MCP listesi](https://ahaslides.com/blog/powerpoint-mcp-servers/) · [Plus AI MCP](https://plusai.com/features/mcp) · [pptx-mcp](https://pypi.org/project/pptx-mcp/0.8.3/)
- Karşılaştırmalar: [24slides benchmark](https://24slides.com/presentbetter/best-ai-presentation-tools) · [MindStudio](https://www.mindstudio.ai/blog/gamma-vs-chatgpt-vs-claude-vs-google-slides-gemini-best-ai-presentation-tool-2026) · [aitoolsradar](https://aitoolsradar.org/blog/compare/best-ai-presentation-maker-2026/) · [Geekflare](https://geekflare.com/ai/best-ai-presentation-makers/) · [Venngage](https://venngage.com/blog/best-gamma-alternatives/)
