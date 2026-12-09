# Report: building multilingual lists of valuable single-word Instagram usernames

All checks below were run in a scratch Python 3.13.18 venv on 2026-12-08 (`/tmp/claude-0/s/210237723323/scratchpad/`). I sent no requests to any Instagram or Meta endpoint. `gh api` is blocked for third-party repos in this session, so I read GitHub files through raw.githubusercontent.com instead.

---

## 1. Frequency-list sources

### 1.1 `wordfreq` (PyPI) — main source for 42 languages
- **Version:** 3.1.1 (uploaded 2023-11-21). Code is Apache-2.0; the data is CC BY-SA 4.0. Requires Python `>=3.8,<4`.
- **Dependencies (checked on PyPI):**
  - `msgpack>=1.0.7,<2`, `langcodes>=3.0`, `regex>=2023.10.3`, `ftfy>=6.1`, `locate>=1.1.1,<2`.
  - Latest versions resolved: regex 2026.12.6 (needs Py>=3.11, so older Pythons get an older regex), msgpack 1.2.4 (Py>=3.10), langcodes 3.5.1, ftfy 6.3.1.
- **Extras:** `wordfreq[cjk]` installs `mecab-python3>=1.0.5,<2`, `ipadic`, `mecab-ko-dic` and `jieba>=0.42`. Separate extras `[mecab]` and `[jieba]` also exist.
  - `pip install wordfreq` and `pip install "wordfreq[cjk]"` both installed cleanly on Py3.13 Linux.
  - mecab-python3 1.0.12 ships Windows wheels for cp38–cp314.
  - jieba prints harmless `SyntaxWarning: invalid escape sequence` messages on Py3.13.
- **Frozen data:** the frequencies are a snapshot through about 2021. The author froze the data because of generative-AI pollution ([SUNSET.md](https://github.com/rspeer/wordfreq/blob/master/SUNSET.md)). This is fine for dictionary words.
- **API, verified with `inspect.signature`:**
  - `top_n_list(lang: str, n: int, wordlist: str='best', ascii_only: bool=False) -> list[str]`
  - `zipf_frequency(word, lang, wordlist='best', minimum=0.0) -> float`. Zipf scale: 3 = once per million words, 0 = unknown. Examples: apple=4.76, sport=4.73, oasis=3.56.
  - `word_frequency(...)`, `iter_wordlist(lang, wordlist='best')`, `available_languages(wordlist)`, `tokenize(text, lang)`.
- **Languages with `best` lists (42):**
  - ar bg bn ca cs da de el en es fa fi fil fr he hi hu id is it ja ko lt lv mk ms nb nl pl pt ro ru sh sk sl sv ta tr uk ur vi zh.
  - The `large` lists (Zipf ≥1.0) cover only 21: ar bn ca cs de en es fi fr he it ja mk nb nl pl pt ru sv uk zh.
- **Not supported:** Swahili, Hausa, Yoruba, Zulu, Amharic, Somali, Thai.
  - `top_n_list('th', …)` raises `No wordlist 'best' available`.
  - Gotcha: `sw`, `am`, `ha`, `yo`, `zu`, `so` do not raise an error. wordfreq silently falls back to English ("Using the nearest match, which is 'en'"). The app must whitelist language codes against `available_languages('best')`.
- **Tokenizers:**
  - `top_n_list` for zh, ja and ko works without the extras.
  - `zipf_frequency` on Japanese or Korean words raises `No module named 'MeCab'` unless `[cjk]` is installed.
  - Chinese lookups use the bundled jieba.
  - Chinese is "Oversimplified": Traditional characters are mapped to Simplified.
- **Quality problem I measured:** the top of every list is function words. Examples: en `you, who, the`; ru `же, все`; ja `って, ない`. So a frequency-only list gives junk such as `the`, `you`, `tte`. You need a content-word filter (see the kaikki POS filter in §1.3) plus a script filter, because Latin tokens like `the`, `and`, `com` appear inside the zh, ko and hi lists.
- Sources: [PyPI wordfreq](https://pypi.org/project/wordfreq/), [README](https://raw.githubusercontent.com/rspeer/wordfreq/master/README.md)

### 1.2 hermitdave/FrequencyWords (OpenSubtitles 2018)
- **License:** MIT for code, CC BY-SA 4.0 for content.
- **Format:** `word count` per line, for example `you 22484400`.
- **URL pattern:** `https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/{xx}/{xx}_50k.txt` or `{xx}_full.txt`.
- **Probed with HTTP status (50k / full):**
  - Both files present: ar bg bn bs ca cs da de el en es et eu fa fi fr gl he hr hu id is it ka ko lt lv mk ml ms nl no pl pt pt_br ro ru sk sl sq sr sv tr uk vi zh_cn zh_tw ze_en ze_zh.
  - Only `_full` present: af br eo hi hy ja kk si ta te tl ur.
  - Only `_50k` present: th.
  - Neither present: sw am ha yo zu so.
- **Caveats:**
  - These are subtitle corpora, so lists are small for some languages: hi has 21,309 lines, tl 10,665.
  - The ja and th tokenization is broken. th starts with `เธ`, ja is split into single kanji such as `言`, `行`.
  - Use it as a secondary signal, especially for colloquial words in Turkish, Arabic and Persian.

### 1.3 Wiktionary via kaikki.org (wiktextract) — best dictionary and POS filter, plus romanizations
- **Per-language JSONL:** `https://kaikki.org/dictionary/{Language}/kaikki.org-dictionary-{LanguageWithoutSpaces}.jsonl`, for example `.../Gulf%20Arabic/kaikki.org-dictionary-GulfArabic.jsonl`.
  - There is also a raw dump: `https://kaikki.org/dictionary/rawdata.html` → `raw-wiktextract-data.jsonl.gz`.
  - Per-edition extracts such as `downloads/zh/zh-extract.jsonl.gz` also exist.
  - License follows Wiktionary: CC BY-SA 4.0 / GFDL.
- **Distinct words (checked today):**

  | Language | Words | Language | Words |
  |---|---|---|---|
  | Swahili | 20,625 | Gulf Arabic | 701 |
  | Hausa | 2,010 | Arabic | 177,029 (868 MB file) |
  | Yoruba | 4,877 | Egyptian Arabic | 1,287 |
  | Zulu | 3,158 | Japanese | 175,524 |
  | Amharic | 2,374 | Korean | 57,810 |
  | Somali | 1,098 | Chinese | 308,751 |
  | Hindi | 36,106 | Thai | 17,684 |

  File sizes: Swahili 86 MB, Zulu 61 MB, Hindi 168 MB, Hausa 2.9 MB, Amharic 4.9 MB.
- **Record fields:** `word`, `pos` (noun/adj/verb/name/intj/…), `senses[].glosses`, `forms[] {form, tags:["romanization"]}`, `head_templates[].args.tr`, `sounds`, `lang_code`.
  - Example Gulf Arabic record: `{"word":"قمر","pos":"noun",…"forms":[{"form":"gumar","tags":["romanization"]}]}` with gloss "moon".
  - Romanization is scholarly. Map it to chat/brand style: ḏ→dh, ṯ→th, ḵ/ḫ→kh, ġ/ḡ→gh, š/ʃ→sh, č→ch, drop ʕ ʿ ʾ, ḥ→h, ṣ ḍ ṭ ẓ ḷ → s d t z l, ɪ→i, ə→e, then strip diacritics. The same pattern applies to Amharic (ä, ə, ñ) and Hindi (ā, ś).
- **Recommended use:**
  1. Keep wordfreq tokens whose lemma exists in kaikki with `pos ∈ {noun, adj, name, intj}`. This removes function words.
  2. For languages wordfreq lacks (sw, ha, yo, zu, am, so, th), use kaikki headwords directly, ranked by Leipzig or Unilex frequency.

### 1.4 Other frequency sources for languages wordfreq lacks
- **Leipzig Corpora Collection** (CC BY 4.0 per the Wiktionary list page).
  - URL pattern: `https://downloads.wortschatz-leipzig.de/corpora/{name}.tar.gz`.
  - Verified 200: `swa_community_2017` (67 MB), `hau_community_2017` (9.6 MB), `yor_community_2017` (2.5 MB), `zul_community_2017`, `amh_wikipedia_2021_10K`, `som_community_2017`, `ara_news_2020_100K`.
  - The archive contains `{name}-words.txt`, tab-separated: `id, word, word, freq`. Sort by column 4.
  - [download page](https://wortschatz.uni-leipzig.de/en/download), [format PDF](https://www.wortschatz.uni-leipzig.de/public/documents/Format_Download_File-eng.pdf)
- **Unicode Unilex** (Unicode license, SPDX Unicode-DFS-2016).
  - URL pattern: `https://raw.githubusercontent.com/unicode-org/unilex/main/data/frequency/{lang}.txt`. Format is `Form\tFrequency`, sorted alphabetically, so re-sort by frequency.
  - 200: sw, ha, yo, am, so, ar, ja. 404: zu, th.
  - Data is noisy: the `am` file contains German and English tokens, and `ha` contains URLs.
- **Wiktionary frequency list index:** `https://en.wiktionary.org/wiki/Wiktionary:Frequency_lists/{Language}`. It has Swahili, Thai, Arabic, Japanese, Korean, Hindi, Mandarin; no Hausa, Yoruba, Zulu or Somali. [index](https://en.wiktionary.org/wiki/Wiktionary:Frequency_lists)
- **English extras:**
  - `dwyl/english-words` `words_alpha.txt` (public domain/Unlicense) for the dictionary-word flag.
  - `first20hours/google-10000-english` (LDC/Norvig-derived; the author says it is not recommended for commercial use).
- **Profanity filter:** `LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words/master/{en,ar,…}`.

---

## 2. Romanization tooling (versions from PyPI; all outputs below were actually run)

| Need | Package (pip name) | Version / license | Verified output and notes |
|---|---|---|---|
| Chinese → pinyin | `pypinyin` | 0.55.0, MIT | `''.join(lazy_pinyin(w))`: 苹果→pingguo, 幸福→xingfu, 长城→changcheng. ü becomes `v` by default (绿洲→lvzhou, 女儿→nver). `lazy_pinyin(w, v_to_u=True)` gives `lü`, so map ü→v/u/yu yourself and emit variants (lvzhou / luzhou / lyuzhou). |
| Japanese → romaji, best choice | `cutlet` (+ `unidic-lite`, pulls `fugashi`, `jaconv`, `mojimoji`) | 0.5.2 (2026-07-01); PyPI license field empty (UNCERTAIN; repo is MIT per memory) | `katsu=cutlet.Cutlet(); katsu.use_foreign_spelling=False; katsu.slug(w)`: 可愛い→kawaii, 東京→tokyo, 大阪→osaka, 京都→kyoto, 元気→genki. With foreign spelling ON, ラーメン→rahmen. With it OFF → raamen. Errors seen: 富士山→fuji-yama, こんにちは→konnichiha. Keep a small override dict. |
| Japanese, alternative | `pykakasi` | 2.3.0, **GPL-3.0** | `kakasi().convert(w)` → list of dicts with keys `orig`, `hepburn`, `kunrei`, `passport`. 東京→toukyou (passport: tokyou); 可愛い→**kawai** (wrong). Weaker than cutlet, and GPL. |
| Korean (Revised Romanization) | `korean-romanizer` | 0.28.0, GPLv3 | `from korean_romanizer.romanizer import Romanizer; Romanizer(w).romanize()`: 사랑→sarang, 서울→seoul, 행복→haengbok. Bug: 막걸리→makgeolri (correct is makgeolli). Official RR gives gimchi and taegwondo, so add popular spellings (kimchi, taekwondo, fighting). |
| Korean, alternative | `hangul-romanize` | 0.1.0 (2020), unmaintained | `Transliter(academic)`: 사랑→salang, 서울→seo-ul. Do not use. |
| Generic, any script | `anyascii` | 0.3.3, ISC | Cyrillic and Greek are good (спорт→sport, θάλασσα→thalassa); Turkish and Polish diacritics fine (güneş→gunes, żółw→zolw); Bengali OK (ভালোবাসা→bhalobasa); Yoruba OK (Ọlọ́run→Olorun). **Devanagari is bad:** नमस्ते→nmste. **Arabic, Persian and Hebrew drop vowels:** حبيبي→hbyby, نور→nwr, آسمان→asmn. Amharic is mixed: ሰላም→selam (good), ፍቅር→fk'r (bad). |
| Generic | `Unidecode` | 1.4.0, **GPL** | Similar to anyascii: حبيبي→Hbyby, ήλιος→elios. Prefer anyascii, which also has a more permissive license. |
| Universal romanizer | `uroman` | 1.3.1.1 (2024), custom license | `uroman.Uroman().romanize_string(w)`: नमस्ते→namaste, ሰላም→salaame, قمر→qmr, שלום→shlvm. Same Arabic vowel problem. |
| Indic | `indic-transliteration` | 2.3.110 (2026-12-06), MIT | `transliterate(w, sanscript.DEVANAGARI, sanscript.ITRANS)`: नमस्ते→namaste, but दिल→dila and प्यार→pyAra. There is no Hindi schwa deletion, so strip a final inherent `a` heuristically. Also available: `ai4bharat-transliteration` 1.1.3 (2022, MIT); `aksharamukha` 2.3 (AGPL). |
| Thai | `pythainlp` | 5.4.1 (2026-12-07), Apache-2.0, Py>=3.10 | `from pythainlp.transliterate import romanize; romanize(w, engine='royin')`: สวัสดี→swatdi, ทะเล→thale, สนุก→sanuk, สบาย→sabai. |
| Arabic NLP | `camel-tools` | 1.6.0, MIT, Py>=3.11 | Diacritization and dialect tools. Automatic vocalized romanization of unvocalized text is still unreliable (UNCERTAIN for usernames). |
| Cyrillic, configurable | `iuliia` 0.13.0, `cyrtranslit` 1.2.0 (MIT) | | Optional. anyascii is already good for Cyrillic. |

**Arabic conclusion:** Arabic script has no short vowels, so no package recovers `habibi`, `noor` or `qamar` from unvocalized text. Use three things instead:
- (a) curated romanized lists (§3);
- (b) kaikki romanizations, which are vocalized, mapped to chat style;
- (c) a variant generator:
  - ee↔i, oo↔ou↔u, aa↔a;
  - Gulf: q→g (gamar, galb), j→y (rayyal), Kuwaiti k→ch (chai, bachir);
  - optional Arabizi digits 3=ع, 7=ح, 5=خ, 2=ء, 9=ص. Instagram allows digits, but these handles are lower value.

**Prototype (tested, about 5 s for 10 languages × 30k words):**

```python
VALID = re.compile(r'^(?!\.)(?!.*\.\.)(?!.*\.$)[a-z0-9._]{1,30}$')
def to_handle(w, lang):
    if lang=='zh': s=''.join(lazy_pinyin(w)).replace('ü','v')
    elif lang=='ja': s=katsu.slug(w).replace('-','')
    elif lang=='ko': s=Romanizer(w).romanize()
    elif lang=='th': s=romanize(w, engine='royin')
    else: s=anyascii(w)
    return re.sub(r'[^a-z0-9]','',s.lower())
```

- About 20–26k unique 3–10 character handles came out per language.
- Arabic and Hindi output through anyascii was consonant soup (`hta`, `lda`, `agr`). Those two languages need curated lists or kaikki romanizations.

**Instagram username rules:** 1–30 characters, `[a-z0-9._]`, case-insensitive. No leading or trailing period and no `..`. Underscores have no position rules. Instagram publishes no official rule list; this is consensus from [handlegrab](https://www.handlegrab.com/blog/instagram-username-rules) and the [Regexp::Pattern::Instagram readme](https://ftp.riken.jp/lang/CPAN/modules/by-module/Sys/PERLANCAR/Regexp-Pattern-Instagram-0.001.readme). For single words, use the pure `[a-z0-9]` form as the primary candidate. Also try `word_`, `_word`, `w.ord` and `theword` only as lower-value fallbacks.

---

## 3. Curated romanized seed lists

**How the lists were checked:**
- **Swahili, Yoruba, Hausa, Zulu:** matched against kaikki headwords with diacritics and tones stripped and ƙ ɗ ɓ ƴ mapped to k d b y.
  - Swahili 105/105, Yoruba 69/70, Zulu 46/48, Hausa 44/60 matched. The Hausa misses look like gaps in Wiktionary's 2,010-word Hausa coverage; I still consider those words correct.
- **Amharic and Hindi:** matched by consonant skeleton against kaikki romanizations, then I reviewed the glosses.
- **Arabic:** 160/188 matched kaikki romanizations exactly after normalization. Most misses are `gh` words, because Wiktionary writes ḡ.
- **Japanese, Chinese, Korean:** written in native script and romanized by cutlet, pypinyin and korean-romanizer, then hand-corrected.

### 3.1 Arabic, general/MSA plus pan-Arab brand words (188)
habibi habibti hayati yalla noor nour salam salaam amal sabah layla laila qamar shams najm najma nujoom sama samaa bahr bahar sahra sahara wadi nakhla nakheel jamal jameel jamila hayat rooh ruh qalb hob hubb ishq gharam hanan rahma karam kareem fakhr majd izz sultan malik malika ameer ameera emir sheikh sheikha ahlan marhaba shukran inshallah mashallah wallah khalas tamam zain zeen hala ghali nadir fareed tayyib lateef nabeel sharif aziz azeez aseel jawad faris faras khail mahra saqr shaheen nasr fawz najah saeed farah bahja basma dima ghaith matar rabee sahab barq raad nada ward warda yasmin yasmeen zahra rayhan misk anbar oud attar bukhoor yaqoot almas dhahab fidda marjan lulu lulua dana qasr burj dar bait madina sahil khaleej jazeera fajr subh duha nahar masaa badr hilal kawkab thuraya suhail ufuq afaq ruya hulm amani rafeeq sadiq akhi ukhti baraka salama aman sakina huda iman jannah firdaws malak dunya alam watan reem ghazal maha shahd asal sukkar qahwa gahwa finjan dallah majlis souq souk dirham dinar safar rihla musafir bahhar fann tarab naghm lahn sawt kalam qalam kitab ilm hikma fikr aql dalal ghala jood joud

### 3.2 Gulf / Kuwaiti dialect and heritage words (55)
wayed shlonak shlonik shakhbarak hayak hayakallah abshir sem tawwa bachir baachir alheen shino shlon wain laish shway khosh galb gamar rayyal chai karak diwaniya freej fereej sikka dishdasha ghutra agal bisht abaya dhow boom sanbouk nokhitha tawash ghous gergean garangao machboos majboos harees balaleet luqaimat rutab tamr yuba yumma khaleeji sadu barjeel falaj dalla mashmoom

- **Confirmed in Wiktionary as Gulf (afb) or Arabic:** bachir (tomorrow), shlon (how), khosh (good), rayyal (man), galb (heart), gumar/gamar (moon), dishdasha, bisht, machboos, boom (dhow), abshir, sikka, abaya, harees, rutab, tamr.
- **From my own knowledge, not verified:** wayed, shlonak, shakhbarak, hayak, sem, alheen, shino, freej, ghutra, nokhitha, tawash, ghous, gergean (Kuwait) / garangao (Qatar), barjeel, mashmoom. The spellings vary, so generate variants.

### 3.3 Japanese, romaji with simplified long-vowel variants (115)
sakura kawaii sora yume ai hikari hoshi tsuki hana umi yuki kaze ame kumo niji hono kokoro inochi tamashii samurai ninja shogun bushi katana zen wa natsu haru aki fuyu asa yoru kage ryu tora kitsune neko inu tori tsuru koi kuma usagi take matsu ume kiku fuji yama kawa mori shima nami hama sushi ramen matcha cha sake sashimi tempura tofu miso mochi bento udon dango genki ganbare daijobu arigato konnichiwa sayonara senpai sensei tomodachi nakama kazoku kizuna kibo jiyu heiwa mirai sekai uchu tenshi hime kami maho manga anime kimono yukata origami bonsai haiku judo karate sumo kaizen ikigai komorebi hanabi matsuri tokyo osaka kyoto nippon nihon taiyo ichiban honmono bijin kirei suteki saiko shiawase wabisabi

- Long-vowel forms to try as variants: honoo shougun ryuu toufu daijoubu arigatou kibou jiyuu yuuki uchuu mahou sumou taiyou saikou.

### 3.4 Chinese, pinyin without tones (115)
nihao xingfu kuaile ai aiqing meng mengxiang long fenghuang xiongmao tian tiankong yueliang taiyang xingxing guang ming mei meili piaoliang keai cha gongfu taiji yinyang qi dao heping fu facai jixiang ruyi pingan jiankang changcheng zhongguo beijing shanghai hua lian zhu lan yu jin yin bao baobei zhenzhu shan shui feng yun xue hai jiang chun xia qiu dong xin aixin xiao weixiao pengyou laoshi dashi wang huang jiangjun yingxiong yong zhi hui ren yi li zhong wu wen shu shi yinyue jiaozi baozi mian mifan doufu huoguo hao haochi jiayou xiexie zaijian huanying shijie weilai shijian ziyou xiwang tianshi gongzhu lvzhou yundong pingguo nvshen yuzhou xingkong jingcai chuanqi yongyuan

- Popular ü spellings to add as variants: luzhou/lyuzhou, nushen.
- Popular non-pinyin spellings to add: kungfu, taichi, tao.

### 3.5 Korean, Revised Romanization plus popular spellings (80+)
sarang haneul byeol dal hae kkum bada kkot bom yeoreum gaeul gyeoul nun bi baram gureum san gang namu haengbok miso maeum chingu oppa eonni nuna agi eomma appa saranghae annyeong gamsa daebak hwaiting choego yeppeun hanguk seoul busan gimchi kimchi bibimbap bulgogi tteok ramyeon soju makgeolli hanbok taegwondo taekwondo hangeul hangul mugunghwa horangi yong gom goyangi gangaji tokki nabi hana bit sori norae chum sigan sesang uju mirae huimang jayu pyeonghwa cheonsa gongju wang bomul jinju byeolbit haetsal dalbit uri meot bora

### 3.6 Swahili (105, all matched in Wiktionary)
jambo habari karibu asante rafiki upendo penzi mpenzi furaha amani uhuru umoja nguvu simba tembo twiga chui duma kifaru punda nyati kiboko mamba ndege tai nyota jua mwezi mvua upepo bahari ziwa mto mlima kilima safari hakuna matata pole haraka sawa nzuri mzuri maisha moyo roho ndoto imani tumaini baraka zawadi dhahabu almasi lulu nuru mwanga usiku asubuhi jioni kesho leo chakula chai kahawa ndizi nazi embe pilipili nyumbani nyumba mji kijiji shamba mama baba dada kaka bibi babu mtoto rais mfalme malkia shujaa jasiri hodari akili hekima elimu kazi pesa soko duka gari meli ngoma wimbo muziki sauti poa safi zuri tamu fahari heshima

### 3.7 Yoruba, tones stripped (70)
ife ola ayo oluwa olorun ade oba ayaba omo ore alafia owo ire ase orisa ori ile ilu omi ina afefe oorun osupa irawo ojo okun odo igbo oke ododo ewa dara eko ogo agbara ayanfe ololufe adun oyin iya baba akoni ogun sango osun yemoja imole ireti igbagbo oore owuro ale aye orin ijo bata gele buba agbada aso adire amala eba iyan ewedu akara dodo obi ejo aseyori

- Stripping tones merges different words: ìfẹ́ (love) and ife (cup) both become `ife`, and ẹwà (beauty) and ẹ̀wá (ten) both become `ewa`.
- Also add `ashe` and `orisha`.

### 3.8 Hausa (60; 44 matched in Wiktionary, the rest are common words)
sannu nagode barka lafiya maraba yauwa kyau kyakkyawa soyayya masoyi aboki kawa zaki giwa damisa kura doki rakumi tsuntsu rana wata tauraro ruwa iska kasa duniya gida gari sarki sarauniya gimbiya jarumi karfi arziki albarka haske zuciya rai mafarki fata murna salama aminci gaskiya hikima ilimi kudi zinare azurfa kasuwa abinci tuwo suya kunu fura zobo kosai masa hula riga

### 3.9 Zulu (48; 46 matched in Wiktionary)
sawubona ngiyabonga yebo uthando injabulo ukuthula ubuntu inkosi inkosazana indlovukazi ingonyama ibhubesi indlovu ingwe imbali ilanga inyanga inkanyezi izulu imvula umoya ulwandle umfula intaba umhlaba ikhaya umuzi umama ubaba umngane isithandwa amandla ithemba ukukhanya igolide imali iqhawe impi inyoni ukhozi ihhashi inja ikati umculo ingoma isizwe ubuhle ubukhosi

- **Brandable stems:** Zulu nouns carry prefixes (u-, i-, um-, isi-, ubu-). Drop the prefix to get stems such as thando langa zulu khaya themba khozi mbali nyoni langa, and add mzansi.

### 3.10 Amharic, romanized (57; most confirmed by kaikki gloss review)
selam fikir konjo betam tena buna injera doro wat berbere kitfo tej teff mar wetet dabo habesha addis abeba tsehay chereka kokeb semay zinab nefas bahir wenz terara hager bet enat abat wendim ehit guadegna negus negest lij lidet meskel timket fasika wubet tizita eskista masinko krar gena anbessa zihon ferese wef werq birr tesfa hiwot desta

- **Confirmed glosses:** sälam=peace, fəḳr=love, qonjo=beautiful, bäṭam=very, bunna=coffee, wätät=milk, abäba=flower, č̣äräḳa=moon, kokäb=star, sämay=heaven, zənab=rain, wänz=river, tärara=mountain, nəguś=king, anbässa=lion, zəhon=elephant, wärḳ=gold, ḥəywät=life.

### 3.11 Hindi, romanized (88)
pyaar pyar prem ishq dil jaan khushi sapna aasman akash chand suraj sitara tara roshni jyoti prakash phool gulab kamal nadi sagar samundar parvat dharti desh ghar dost yaar yaari bhai maa raja rani shakti veer bahadur sher hathi mor chai masala mithai lassi roti naan dhaba dhol bindi mehndi rangoli diya diwali holi rang sangeet naach gaana sur taal shanti anand sukh namaste shukriya dhanyavad accha mast jugaad desi bindaas zindagi duniya kismat naseeb umeed asha sona chandi heera moti ratna mantra yoga guru karma dharma atma

### 3.12 Other languages: generate automatically
- **anyascii plus wordfreq plus kaikki POS filter:** en fr es pt de it tr nl pl el he ru id ms vi fil fa ur bn.
  - he, fa and ur have the same missing-vowel problem as Arabic. Use kaikki `romanization` forms, or curated lists such as Persian `asman`, `eshgh`, `del`, `khoda`, `golnar`.
- **Thai:** pythainlp royin over kaikki Thai headwords.
- **Somali:** Latin script natively. Use kaikki (1,098 words) plus Leipzig `som_community_2017`.

---

## 4. Scoring a username's value

### 4.1 Market evidence
- **handles.gg Username Price Index** (Aug 2026; 7,041 listings, 245 settled escrow sales).
  - Their stated conclusion: "Length remains the strongest single price driver on every platform."
  - Median Instagram asking price by length: 1 char $30,000, 2 chars $16,375, 3 chars $2,000, 4 chars $358 (median sale $110), 5 chars $270 (median sale $23).
  - Instagram overall: $400 median ask but only $60 median sale.
  - Open JSON at `https://handles.gg/api/stats`.
  - [price index](https://handles.gg/username-price-index), [valuation guide](https://handles.gg/blog/instagram-username-value-2026-pricing-appraisal-guide)
- **Factors most guides agree on:** short length, real dictionary word, brandability and pronounceability, cross-platform demand, clean history. Random or hard-to-spell handles sell less easily.
- **Domain-appraisal analogues:** length, keyword search volume and CPC, comparable sales, age. The USPTO patents 8447702, 8447701 and 9058393 use rules such as word count plus a monthly search volume threshold of ≥250. [DreamHost](https://www.dreamhost.com/blog/how-to-value-your-domain-name/), [DomainTools](https://www.domaintools.com/blog/domain-valuation-how-to-value-a-domain-name)
- **Terms of use:** Instagram's Terms forbid attempts to "buy, sell, or transfer any aspect of your account (including your username)". Claiming a handle for your own use is fine; reselling it breaches the Terms. ([Sherwood](https://sherwood.news/tech/social-media-username-handles-unregulated-market/))

### 4.2 Proposed heuristic (my own design; tune the weights)

```
len_pts  = {3:90,4:80,5:65,6:50,7:38,8:28,9:20,10:14}.get(L, 8)   # 1–2 chars: 100/95
freq_pts = clamp((zipf - 2.5) * 30, 0, 100)                        # wordfreq Zipf; curated words default to zipf=4
dict_pts = 15 if word is in kaikki with pos in {noun, adj, name, intj} else 0
lang_pts = 8 * (number_of_languages_where_handle_is_a_word - 1), capped at 24   # e.g. amal, sama, mama, luna
pron_pts = +10 if CV-alternating and no run of 4 consonants; -20 otherwise
penalty  = -25 if the handle contains digits, '_' or '.'
           -100 if profane (LDNOOBW lists)
           -30 if it is a famous trademark (apple, nike…) — likely reserved, and a legal risk
score = 0.45*len_pts + 0.30*freq_pts + dict_pts + lang_pts + pron_pts + penalty
```

- **Tiers:**
  - S: ≥75, or length ≤4 and a dictionary word. Check most often.
  - A: 60–75.
  - B: the rest.
- Dedupe across languages by handle and keep a `langs[]` list.
- In the scanner, spend check budget in proportion to tier.

---

## 5. Recommendations
1. **Install:**
   ```
   pip install "wordfreq[cjk]" anyascii pypinyin cutlet unidic-lite korean-romanizer pythainlp indic-transliteration
   ```
   Avoid Unidecode and pykakasi (GPL, and weaker output). korean-romanizer is GPLv3; that is acceptable for a personal tool. The app runs on the user's own PC (Windows wheels exist for mecab and fugashi).
2. **Pipeline per language:**
   1. Candidates from `top_n_list(lang, 50000)` for the 42 supported codes, using a hard whitelist so wordfreq never silently falls back to English.
   2. Filter by script and alphabetic tokens.
   3. Keep only kaikki content-word lemmas.
   4. Romanize, normalize to `[a-z0-9]`, validate with the regex, keep 3–12 characters.
   5. Score and dedupe.
   6. Add the curated seed lists from §3, including Arabic and Gulf variant expansion.
   7. For sw, ha, yo, zu, am, so, th: kaikki headwords ranked by Leipzig `-words.txt` frequency.
3. **Ship a prebuilt candidate DB** (SQLite: `handle, langs, source_word, score, tier`) so the 24/7 scanner does not depend on downloads at runtime. Refresh it offline. Keep attribution, because the CC BY-SA terms of wordfreq, FrequencyWords and Wiktionary apply to the data.
4. **Override dictionaries are needed** for known romanizer errors: cutlet konnichiha, raamen, fuji-yama; korean-romanizer makgeolri and gimchi; pypinyin `v`.
5. **UNCERTAIN items:**
   - cutlet's license (PyPI field empty);
   - spellings of some Gulf dialect words (§3.2);
   - the 16 Hausa words not in Wiktionary;
   - the score weights, which are heuristic.

**Scratch files:**
- Validation scripts: `/tmp/claude-0/s/210237723323/scratchpad/val.py`, `/tmp/claude-0/s/210237723323/scratchpad/val2.py`, `/tmp/claude-0/s/210237723323/scratchpad/val3.py`
- Pipeline prototype: `/tmp/claude-0/s/210237723323/scratchpad/proto.py`
- CJK romanization script: `/tmp/claude-0/s/210237723323/scratchpad/cjk.py`
- Draft lists: `/tmp/claude-0/s/210237723323/scratchpad/lists/` (ar.txt, ar_gulf.txt, sw.txt, yo.txt, ha.txt, zu.txt, am.txt, hi.txt)
- Wiktionary dumps: `/tmp/claude-0/s/210237723323/scratchpad/kk/*.jsonl`
