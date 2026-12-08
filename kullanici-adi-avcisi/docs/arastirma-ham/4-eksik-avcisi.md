## Gaps resolved

I sent nothing to Instagram or Meta. Every finding below comes from cloned source in `/tmp/claude-0/s/210237723323/scratchpad/repos/`, raw GitHub files, or local Python runs.

### 1. The signup check cannot tell taken, banned/deactivated, 14-day hold and reserved apart. Its result also depends on the page language.
- **InternetNamesMCP (Oct 2026), `_interpret_instagram_validation`:**
  - It returns only two statuses, `SUCCESS` and `VALIDATION_ERROR`, plus an `error.message`.
  - It compares the message case-insensitively with `"the username {u} is not available."`. Any other message counts as REJECTED (malformed or restricted).
  - There is no error code that separates held from banned from reserved. The source: https://github.com/drewster99/InternetNamesMCP/blob/main/src/internet_names_mcp/social_checks.py
- **How it decides when a name has no profile and signup refuses it:**
  1. It validates a random 24-letter control name.
  2. If the control is also refused, the result is "throttling, unconfirmed".
  3. If the control is accepted, the name is "Reserved by Instagram or held by a removed or deactivated account".
  4. Taken names never reach the signup check; the profile page settles them first.
- **Language:** it forces the browser locale `en-US` (`BROWSER_LOCALE`) and sends `Accept-Language: en-US`, because the message comparison is English text.
- **itsregza** (https://github.com/itsregza/Instagram-Username-Checker, `checker.py`) only checks `status == "SUCCESS"`, so it does not depend on language. It sends `accept-language: en-GB,en-US`.
- **Implications for implementation:**
  - Keep a single HELD state that covers banned, deactivated, the 14-day hold and reserved names. Re-check HELD names on a schedule.
  - Force en-US everywhere.
  - Classify any message other than the English "not available" text as INVALID, not HELD.
  - `SUCCESS` is the only signal that should trigger a notification.
- **doc_id:** spawnpoint hard-codes `DOC_ID_FIELD_VALIDATION = '25391252800555418'` and itsregza uses `26387190147557007`. They differ, so the doc_id rotates. Prefer driving the real signup form in Playwright, or scrape the doc_id each session.

### 2. The cheap profile-page check (L1) can go blind partway through a run. Calibration is mandatory, not optional.
- **igcheck README, measured 2026-09-05** (https://codeberg.org/devcheckra1n/igcheck):
  - The profile page "worked earlier the same day, then began serving a byte-equivalent shell for every name".
  - 13 body markers were tested on 6 known-taken and 6 known-free names: `profile_id`, `og:title`, `"username":"<name>"`, `PolarisErrorRoot`, `follower_count`, `biography` and others. Every marker scored either 6/6 on both groups or 0/6 on both.
  - No response header tells them apart.
  - `/<name>/embed/` also served the same shell for every name.
  - Before the control check existed, the tool reported `zuck` and `nasa` as unclaimed.
- **The same bug exists in a maintained tool.** instagram_monitor 4.2.x (Dec 2026), `_public_page_profile`, raises "not found" whenever the page lacks a matching `xig_user_by_username` with a numeric `pk`. It cannot tell a blocked shell from a missing account. Source: https://github.com/misiektoja/instagram_monitor (`instagram_monitor.py` around line 8790, and RELEASE_NOTES 4.2: "Targets are now read from their public embed and profile page").
- **instaloader `get_page_data` and `_get_page`** (instaloader, Nov 2026, `instaloader/instaloadercontext.py` lines 833-869):
  - It needs navigation headers.
  - It raises an error on 404 or a login redirect.
  - It otherwise returns the embedded `__bbox` data, which may be empty.
- **Implementation rules:**
  - A missing profile marker means only "candidate or unknown".
  - Run a control pair before trusting L1: a known account plus a random 20-letter name. Repeat every 100-250 checks and after every backoff.
  - The known account must read TAKEN. If it does not, the route is blind: stop L1 and spend no L2 budget.
  - Use `curl_cffi<0.17` with impersonation. 0.17 breaks DNS (instagram_monitor 4.2.1 notes).
- **Consequence:** a blind L1 that is not caught would spend the whole small L2 signup budget on false candidates.

### 3. ntfy and non-ASCII text: confirmed in code. JSON publish is safe.
- **Python side.** Run locally: `http.client.putheader('X-Title','Düştü')` raises `UnicodeEncodeError: 'latin-1' codec can't encode 'ş'`. `'über'` goes out as the raw byte `\xfc`, which is not UTF-8.
- **Server side.**
  - `readHeaderParam` calls `maybeDecodeHeader`, which uses Go `mime.WordDecoder.DecodeHeader`. So RFC 2047 `=?UTF-8?B?...?=` works, and other values pass through unchanged. Source: https://github.com/binwiederhier/ntfy/blob/main/server/util.go (lines 56-66 and 176-185).
  - `Message.SanitizeUTF8()` *replaces* invalid UTF-8 in the title, message and tags. A latin-1 `ü` therefore becomes U+FFFD (garbled) rather than an error. Source: https://github.com/binwiederhier/ntfy/blob/main/model/model.go (lines 73-91).
- **JSON path is safe.** `transformBodyJSON` reads the JSON body, then sets `X-Title`, `X-Tags` and `X-Actions` internally from Go strings, which are valid UTF-8. It requires `topicRegex` to match the topic. Source: https://github.com/binwiederhier/ntfy/blob/main/server/server.go (line 2353ff).
- **Verdict:** `requests.post("https://ntfy.sh/", json={...})` is correct for Turkish, Arabic and emoji text. Never put non-ASCII text in raw headers. If a header is unavoidable, RFC 2047-encode it.

### 4. wordfreq language coverage and silent fallback: confirmed locally (wordfreq 3.1.1, scratch venv)
- `available_languages('best')` returns exactly 42 languages: ar bg bn ca cs da de el en es fa fi fil fr he hi hu id is it ja ko lt lv mk ms nb nl pl pt ro ru sh sk sl sv ta tr uk ur vi zh.
- `top_n_list('sw'|'am'|'zu', 5)` returns `['the','to','and','of','a']`, with only a logging WARNING "Using the nearest match, which is 'en'". This silent fallback is confirmed.
- `th` and `xx` raise `No wordlist 'best' available`.
- Region codes are folded silently:
  - `ar-KW` gives the generic `ar` list (`في من على`). There is no Gulf or Kuwaiti dialect data.
  - `zh-TW` gives the Simplified `zh` list.
- **Rules:**
  - Accept a language only if the code is exactly in `available_languages('best')`.
  - Treat the warning as fatal, for example with `logging.getLogger('wordfreq')` and raise on warning.
  - Gulf dialect words must come from the curated or kaikki lists.
- Spot values: `zipf_frequency('oasis','en')=3.56`, `zipf_frequency('habibi','ar')=1.84`. Arabic-script lookups of romanized words return near zero, so curated Arabic words need a default score, as the words report already proposes.

## Remaining uncertainties

- **"Düşürmek" may mean auto-claim, not just notify.** The user's wording ("düşürene kadar uğraşıyor, düşürdüğünü bildirim verip") can be read as *snagging* the name. None of the three reports covers claiming.
  - Claimers exist: NightfallGT/IG-Sniper and useragents' claimer POST to `/accounts/edit/`; Asiphme (Jun 2025) uses Playwright, 2Captcha and proxies.
  - Claiming needs a logged-in account and violates Instagram's ToS.
  - The current endpoint is unverified, and automated edits risk an account ban.
  - Recommendation: build notify plus a `copy` action plus manual claim, and tell the user plainly that auto-claim was left out.
- **Throughput versus "all words in all languages".**
  - L1 manages about 3-5k checks per day per home IP. L2 manages about 700-960 per day: 15-20 per 30 minutes, if the reported limits hold.
  - A list of more than 50k handles would revisit each name only every 10-17 days. That is too slow to catch a 14-day-hold release before competing snipers.
  - The design needs a small, prioritized hot list (S tier plus HELD names) checked often, and a slow rotation for the rest.
  - Set expectations: most valuable dictionary words are long taken, and real drops are rare.
- **Unknown whether a name in the 14-day hold, or one pending deletion, returns `SUCCESS` from signup validation.** If it does, notifications could fire on names that cannot actually be claimed. Notify only after two `SUCCESS` results some minutes apart, and phrase the notification as "appears free, try now".
- **Unknown whether a missing account returns HTTP 404 or a 200 page with no embedded user today.** Code must handle both, behind calibration.
- **Per-IP thresholds are second-hand and must be measured on the user's line.** Reported figures: L2 at 20-40 checks per 25 minutes, or about 5 proxyless (itsregza); L1 at about 200 per hour (Scrapfly). The app should learn them adaptively.
- **Headless Playwright versus `curl_cffi` for L1 is unproven.** igcheck's shell problem was seen with Go net/http; InternetNamesMCP's browser approach worked in Oct 2026. Neither has been tested against the other.
- **Not re-verified here:** the ntfy.sh 250 messages/day limit and the `copy` action version requirements. These rest on the phone report's reading of the docs.

## Sources
- https://github.com/drewster99/InternetNamesMCP/blob/main/src/internet_names_mcp/social_checks.py
- https://github.com/itsregza/Instagram-Username-Checker
- https://github.com/Ari-S-123/spawnpoint (`src/lib/instagram.ts`)
- https://codeberg.org/devcheckra1n/igcheck
- https://github.com/misiektoja/instagram_monitor
- https://github.com/instaloader/instaloader/blob/master/instaloader/instaloadercontext.py
- https://github.com/binwiederhier/ntfy/blob/main/server/util.go
- https://github.com/binwiederhier/ntfy/blob/main/server/server.go
- https://github.com/binwiederhier/ntfy/blob/main/model/model.go
- https://pypi.org/project/wordfreq/
- [88um/sniper](https://github.com/88um/sniper) and [code-l0n3ly/instagram-auto-claimer](https://github.com/code-l0n3ly/instagram-auto-claimer), as evidence that claimers exist; not inspected.

The cloned repos used are in `/tmp/claude-0/s/210237723323/scratchpad/repos/`, and the ntfy source files are in `/tmp/claude-0/s/210237723323/scratchpad/ntfysrc/`.