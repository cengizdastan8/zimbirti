# How open-source Instagram username checkers work in 2024-2026

Every request I sent went to GitHub, Codeberg or search engines; none went to Instagram or Meta. I cloned 30 repositories into `/tmp/claude-0/s/210237723323/scratchpad/repos/` and read their source.

## 0. Main findings

1. **Do not treat a 404 as "available".**
   - **`web_profile_info`:** the anonymous `i.instagram.com/api/v1/users/web_profile_info/` lookup has answered HTTP 404 for every account since November 2026. Source: the instagram_monitor troubleshooting page, https://misiektoja.github.io/instagram_monitor/troubleshooting/ ("In November 2026 Instagram removed the profile lookup that no-login runs used. It now answers HTTP 404 for every account.").
   - **Profile page:** Instagram sometimes serves the same logged-out shell for every name. igcheck reported `zuck` and `nasa` as unclaimed until its author added a control check (https://codeberg.org/devcheckra1n/igcheck, measured 2026-09-05).
   - **Effect on naive checkers:** most simple checkers (`404 → available`) now produce false "available" results.
2. **A name with no public profile can still be impossible to register.** Banned or deactivated accounts, the hold after a username change, and Instagram's reserved names all look like "no profile". Only the signup validation step tells them apart. Two sources say this directly:
   - Apify goat255 actor: "A handle held by a deactivated or banned account can be invisible to every public check, so it may show as available even though Instagram still refuses it at sign-up."
   - InternetNamesMCP: no profile plus signup refusal means "Reserved by Instagram or held by a removed or deactivated account".
3. **The only availability check reported working in late 2026 is the web signup form's GraphQL validation.** The query is `useCAARegistrationFieldValidationQuery`, posted to `POST /api/graphql`, and the response field is `xfb_caa_registration_field_validation`. Two working repos use it: itsregza (Oct 2026) and drewster99/InternetNamesMCP (Oct 2026).
4. **Older endpoints are blocked when logged out.**
   - `web_create_ajax/attempt` (both paths) and `users/check_username` returned "429 with an empty body, instantly, on a fresh session … edge block, not a rate limit you can shape around" (igcheck, 2026-09-05).
5. **The signup check has a small budget per IP.**
   - About 20-40 checks per IP, then roughly 25 minutes of throttling (InternetNamesMCP README).
   - "rate limited after like 5 checks" without proxies (itsregza README).
   - About 25-30 checks per fixed IP (Apify goat255).
   - **While throttled, it answers "not available" for every name.** A random control name is needed to detect this.

## 1. Repos read (pushed date, method, notes)

| # | Repo | Last push | Method | How results are classified |
|---|---|---|---|---|
| 1 | github.com/itsregza/Instagram-Username-Checker (`checker.py`) | 2026-10-27 | GraphQL CAA validation, raw HTTP via `httpcloak` with a Chrome TLS preset | `status=="SUCCESS"` → available; anything else → taken. Checks a random 20-character control name first; if the control fails it reports "proxy flagged" |
| 2 | github.com/drewster99/InternetNamesMCP (`src/internet_names_mcp/social_checks.py`) | 2026-10-05 | Headless Playwright: profile page first, then types into the signup form and captures the GraphQL validation reply | Best layered logic found; details in §3 |
| 3 | codeberg.org/devcheckra1n/igcheck (`checker.go`) | 2026-09-05 | Tries 4 routes in order: check_username → web_create_ajax → web_profile_info (with session) → profile page | Has calibration controls and a measured record of which routes failed logged out |
| 4 | github.com/amirhosse1n/namescope (`checkers/instagram.py`) | 2026-09-18 | `web_profile_info` with `X-IG-App-ID: 936619743392459`, then HTML fallback | 404 → POSSIBLY_AVAILABLE; `data.user` present → TAKEN; 429 → RATE_LIMITED |
| 5 | github.com/vexis-07/botcher-username-checker-and-generetor- (`main.py`) | 2026-10-08 | `i.instagram.com/api/v1/users/web_profile_info/`, optional `sessionid` and csrftoken | 200 with user → TAKEN; 200 without user or 404 → AVAILABLE (**now wrong**); 403 → "RESERVED"; 401 → invalid session; 429 → reads Retry-After, default 12 s. Token bucket at 0.4 requests/s |
| 6 | github.com/touchmeangel/username_finder (`service/instagram.py`) | 2026-09-30 | `web_profile_info`, scrapes the app ID from an old JS bundle | 404 → available, 200 → taken, 429 → RateError (**now wrong**) |
| 7 | github.com/fadiuniv1/ig_username_checker | 2026-12-08 | `GET https://www.instagram.com/{u}/` with redirects off | 404 → available; 403/429 → stop |
| 8 | github.com/g4nbi/ig-username-checker, Wahajj007/ig_username_checker, l-a-t-e-r/KN1GHT, virus334/username-monitor, FadeHack/instagram-username-finder | 2024-2026 | Profile page status code plus body markers | 404, "Sorry, this page isn't available" or "The link you followed may be broken" → available. FadeHack and g4nbi correctly call it "POSSIBLY_AVAILABLE" |
| 9 | github.com/NotAzie/handlequid (`probes/instagram.py`) | 2026-12-03 | Playwright with a logged-in session; text markers ("this account is unavailable", "profile is unavailable") | Low confidence; never signs up |
| 10 | github.com/qxxa/instahunt (`availability_check.py`) | 2024-12-03 | `POST https://www.instagram.com/api/v1/web/accounts/web_create_ajax/attempt/` | `errors.username[].code=="username_is_taken"` → taken, otherwise available |
| 11 | github.com/6t9xstar/4L-Username-Checker, quehole/Instagram-short-username-sniper | 2026 pushes, 2022-era code | Legacy `POST /accounts/web_create_ajax/attempt/` with a hard-coded csrftoken | The `feedback_required … "spam":true` body → error; `"code": "username_is_taken"` → taken |
| 12 | focusq8/Check-14-days-usernames, AhmadSci/InstagramKit | 2021 | `POST https://i.instagram.com/api/v1/accounts/create_validated/` (old Android user agent) | `username_held_by_others` → in the 14-day hold; `username_is_taken` → fully taken; "Please wait a few minutes" → blocked |
| 13 | subzeroid/instagrapi `mixins/signup.py`, subzeroid/aiograpi | 2026-12-05 | Mobile `users/check_username/` with `data={"username":u,"_uuid":uuid}`; aiograpi sets `login=True` | Response shape in §2(d) |
| 14 | NightfallGT/IG-Sniper (`main.go`) | 2021 | Profile page, then web_create_ajax | Lists the strings `username_is_taken`, `username_held_by_others`, "username isn't available", "spam", "try again" |
| 15 | misiektoja/instagram_monitor, instaloader/instaloader | 2026-12 | Not checkers, but they document the late-2026 endpoint changes | §2(a) and §2(b) |

## 2. Methods compared

### (a) `GET /api/v1/users/web_profile_info/?username=`
- **Headers in the code:**
  - User-Agent: a browser string.
  - `X-IG-App-ID: 936619743392459` (desktop web).
  - `X-Requested-With: XMLHttpRequest`, `Referer: https://www.instagram.com/{u}/`.
  - Optional cookies: `csrftoken` and `sessionid`.
- **Response mapping in the code:**
  - 200 with `data.user.username` → TAKEN.
  - 404 → "available".
  - 429 → rate limited.
  - 401 `{"message":"Please wait a few minutes before you try again.","require_login":true,"igweb_rollout":true,"status":"fail"}` → login wall or throttle.
- **2025-2026 status: broken for availability checks.**
  - Feb 2025: logged-out 401 `require_login` (https://stackoverflow.com/questions/79461395; instaloader #2511).
  - Mar 2026: HTTP/1.1 got an instant 429 while HTTP/2 still worked (instaloader #2655).
  - Sep 2026: a login wall for desktop app-ID requests (https://harvestmydata.com/blog/instagram-web-profile-info-login-wall-2026). Their workaround was `X-IG-App-ID: 3419628305025917` plus an Instagram Android WebView user agent. With a mismatched pair the server answers `400 {"message":"useragent mismatch"}`.
  - Sep 2026: signed-in requests get `400 feedback_required` (misiektoja).
  - Nov 2026: anonymous requests get 404 for every account (misiektoja).
  - Scrapfly (Oct 2026) also reports 401 or 400 "make sure you are logged in".
- **Verdict: do not use.** It is unreliable, and a 404 now means nothing.

### (b) `GET https://www.instagram.com/{username}/` (profile page)
- **Request:** browser-navigation headers, as instaloader's `_get_page` does: `Accept: text/html`, `Sec-Fetch-Dest: document`, `Sec-Fetch-Mode: navigate`, `Sec-Fetch-Site: none`, `allow_redirects=False`. Instaloader notes "Instagram only embeds the data when the request looks like a browser's page navigation."
- **Reliable TAKEN signal:** parse every `<script type="application/json">` block, walk `__bbox.result.data`, and find `xig_user_by_username` whose `username` matches and whose `pk` is numeric (instaloader 4.16 `get_page_data` plus `instagram_monitor._public_page_user`).
- **Other TAKEN signals:** `"profile_id"` in the body (igcheck). In a headless browser, `document.title` containing `(@handle)` (InternetNamesMCP).
- **"No profile" signals:**
  - HTTP 404.
  - Body text "Sorry, this page isn't available", "Profile isn't available" or "Sorry, something went wrong" (InternetNamesMCP `INSTAGRAM_NO_PROFILE_MARKERS`).
- **Blocked signals:**
  - A redirect to `/accounts/login` or `/challenge`.
  - A generic `<title>Instagram</title>` shell with no markers. Treat that as UNKNOWN, never as available.
- **Fallback:** `GET /{u}/embed/`. instagram_monitor uses it; 404 there means no public profile. igcheck saw it serve the login shell for every name on 2026-09-05.
- **No login needed**, but it depends on TLS fingerprint and IP.
  - instagram_monitor uses `curl_cffi<0.17` with browser impersonation and says "A 429 on the very first request of a run is usually a blocked TLS fingerprint."
  - Python `requests` and `httpx` are fingerprinted (Scrapfly).

### (c) `POST /api/v1/web/accounts/web_create_ajax/attempt/` (signup dry-run; the legacy path is `/accounts/web_create_ajax/attempt/`)
- **Setup:** `GET https://www.instagram.com/accounts/emailsignup/`, then take the `csrftoken` cookie, or regex `"csrf_token":"([^"]+)"` from the HTML. Sherlock PR #1844 says any 32-character `[a-zA-Z0-9]` string was accepted as csrftoken in 2023.
- **Headers** (igcheck):
  - `Content-Type: application/x-www-form-urlencoded`, `X-CSRFToken: <token>`.
  - `X-Requested-With: XMLHttpRequest`, `X-Instagram-AJAX: 1`.
  - `X-IG-App-ID: 936619743392459`, `X-IG-WWW-Claim: 0`.
  - `Origin: https://www.instagram.com`, `Referer: https://www.instagram.com/accounts/emailsignup/`.
- **Body** (igcheck): `email=u<rand>@gmail.com&username=<u>&first_name=Alex&password=Pw<rand>!aZ&client_id=<rand>&seamless_login_enabled=1&opt_into_one_tap=false&tos_version=row`. qxxa uses `emailOrPhone`, `fullName`, `enc_password=#PWD_INSTAGRAM_BROWSER:0:<ts>:<pw>`, `client_id=<mid cookie>`.
- **Response mapping:**
  - `errors.username[].code == "username_is_taken"` → TAKEN.
  - Other username error codes (`username_held_by_others`, `username_has_special_char`, `username_only_has_number`, …) → UNUSABLE, HELD or INVALID.
  - `dryrun_passed:true` with no username error → AVAILABLE.
  - `spam:true` / `feedback_required` (`"feedback_url":"repute/report_problem/scraping/"`) / `checkpoint_required` / "wait a few minutes" / `error_type:"signup_block"` / 429 → RATE_LIMITED, never available.
  - Older text format: `"errors": {"username": ["This username isn't available. Please try another."]}`, `"error_type":"email_is_taken, username_is_taken"` (InstagramApiSharp comments).
- **Status:** dead when logged out. 429 with an empty body, `server: proxygen-bolt`, no Retry-After (igcheck, 2026-09-05). The web signup now calls the GraphQL CAA validation instead.

### (d) Mobile `POST https://i.instagram.com/api/v1/users/check_username/`
- **Body:** `username=<u>&_uuid=<uuid>` (instagrapi), historically signed (`signed_body=…&ig_sig_key_version`). Uses the mobile user agent and `X-IG-App-ID`.
- **Response:** `{"status":"ok","available":false,"username":"xxx","error_type":"username_is_taken","error":"The username xxx is not available."}` (instagram_private_api docs: https://instagram-private-api.readthedocs.io/en/latest/api.html). Older versions also returned `"existing_user_password":false`.
- **Mapping:** `available:true` → AVAILABLE; `error_type=="username_is_taken"` → TAKEN; anything else (for example `username_held_by_others`) → UNUSABLE or HELD. Trust it only when `status=="ok"` and `username` echoes the request (igcheck).
- **Status:** aiograpi marks it `login=True`. The web-host variant (`www.instagram.com/api/v1/users/check_username/`) returned an empty 429 logged out (igcheck, 2026-09). With a logged-in mobile session: **UNCERTAIN**. No 2026 report found, and it risks the account.

### (e) Others
- **Current GraphQL signup validation:** `POST https://www.instagram.com/api/graphql`, from itsregza `checker.py`.
  - **Tokens:** from `GET /accounts/emailsignup/` (navigation headers) take the `csrftoken` cookie, LSD via regex `"LSD"\s*,\s*\[\]\s*,\s*\{"token":"([^"]+)"`, and `client_revision` via regex `"client_revision"\s*:\s*(\d+)`.
  - **Headers:**
    - `x-csrftoken`, `x-ig-app-id: 936619743392459`, `x-fb-lsd: <lsd>`.
    - `x-fb-friendly-name: useCAARegistrationFieldValidationQuery`, `x-asbd-id: 359341`, `x-ig-max-touch-points: 0`.
    - `content-type: application/x-www-form-urlencoded`, `origin: https://www.instagram.com`, `referer: https://www.instagram.com/accounts/emailsignup/`.
    - Full Chrome `sec-ch-ua*` and `sec-fetch-*`.
  - **Form body:**
    ```
    av=0&__d=www&__user=0&qpl_active_flow_ids=516759801&fb_api_caller_class=RelayModern
    &fb_api_req_friendly_name=useCAARegistrationFieldValidationQuery
    &variables={"input":{"fetch_username_suggestions":true,"field_name":"USERNAME","username":{"sensitive_string_value":"<u>"}},"scale":1}
    &doc_id=26387190147557007
    &fb_api_analytics_tags=["qpl_active_flow_ids=516759801"]
    ```
  - **The doc_id rotates:** `25391252800555418` in Ari-S-123/spawnpoint (Feb 2026) vs `26387190147557007` in itsregza (Oct 2026). Hard-coding it will break. Driving the real form in Playwright, as InternetNamesMCP does, avoids this.
  - **Response:** `data.xfb_caa_registration_field_validation = {status: "SUCCESS" | "VALIDATION_ERROR", error: {message}}`.
    - `SUCCESS` → registrable.
    - `VALIDATION_ERROR` with message exactly `"The username <u> is not available."` → not available (taken or held).
    - Any other message → INVALID or rejected (malformed or restricted).
  - **Throttle trap:** while throttled it refuses every name. Validate a random 20-24 letter control name; if the control is refused, the result is UNKNOWN.
- **Logged-out GraphQL profile query:** `POST https://www.instagram.com/graphql/query`, `doc_id=7663723823674585`, `variables={"id":"<pk>","render_surface":"PROFILE"}`, with `X-FB-LSD`/`lsd` set to any matching string (HarvestMyData, Sep 2026). It needs a numeric user ID, so it is useless for availability checks.
- **Dead or useless routes:** `i.instagram.com/api/v1/users/<name>/usernameinfo/` → 403 (igcheck). Old `graphql/query?query_hash=` → 401 or `feedback_required` for many queries (instaloader #2511; misiektoja, Oct 2026).

## 3. Reference design: InternetNamesMCP `_judge_instagram_username`
1. Load `https://www.instagram.com/<u>/` in headless Chromium and poll this JS:
   - title contains `(@u)` or starts with `@u ` → `profile`;
   - path starts with `/accounts/login` or `/challenge` → `login_redirect`;
   - body text contains a no-profile marker → `no_profile`.
2. `profile` → UNAVAILABLE (taken). `login_redirect` → error/throttled.
3. `no_profile` → open `/accounts/emailsignup/` once and reuse it. Fill `input[aria-label='Username']`, press Tab, and use `page.expect_response` on `/api/graphql` where the post data contains `useCAARegistrationFieldValidationQuery` and `variables.input.username.sensitive_string_value == u`.
4. `SUCCESS` → AVAILABLE. Otherwise validate a random 24-letter control name:
   - control refused → "throttling", result unconfirmed;
   - control accepted and the error message ≠ "The username u is not available." → REJECTED (invalid);
   - control accepted and the message is the "not available" one → "Reserved by Instagram or held by a removed or deactivated account" (**HELD/BANNED**).
5. Taken names are settled by the profile page and don't use the signup budget. The throttle tripped after about 20-40 signup checks per IP and cleared in about 25 minutes.

## 4. Rate limits and error handling observed

| Source | Observation |
|---|---|
| InternetNamesMCP README (2026) | Signup validation: about 20-40 checks per IP, clears in about 25 minutes |
| itsregza README (Oct 2026) | Proxyless GraphQL: about 5 checks |
| Apify goat255 actor | About 25-30 checks per fixed IP; residential rotation recommended |
| Apify corent1robert changelog (2026-06-02) | "Instagram blocks all anonymous username-check requests since mid-2025"; session cookies made mandatory; concurrency 5 |
| Scrapfly (Oct 2026) | About 200 requests per hour per IP anonymous; datacenter IPs blocked on the first request |
| Instaloader RateController | 75 "other" requests per 11 minutes; iPhone endpoint 199 per 30 minutes (their estimates) |
| igcheck | Defaults: 3 workers, 700 ms + jitter. On 429: pause the pool, back off 20 s doubling to 3 minutes, refresh csrf, retry once. After 3 consecutive failures, stop using a route and re-probe every 100 names. Re-run the control check every 250 names |
| Sherlock PR #1844 (2023) | A 429 lasts about 1 hour |
| gallery-dl, mikf (2023) | About 5 anonymous requests per IP before the login prompt |

**Treat these responses as RATE_LIMITED or UNKNOWN, never AVAILABLE:**
- HTTP 429 (often an empty body, no Retry-After).
- 401 with `"Please wait a few minutes before you try again."`. This text comes bundled with `require_login:true`, so check for `require_login` in the body; a login wall is not a rate limit (HarvestMyData, igcheck).
- 400 `feedback_required`, `"spam":true`, `checkpoint_required`, `error_type:"signup_block"` / "flagged as an open proxy".
- A redirect to `/accounts/login` or `/challenge`.
- A generic shell page.
- A signup refusal of the control name.

## 5. Can a "no profile" (404) name actually be claimed?
- **Banned or deactivated accounts:**
  - Deactivated accounts keep their username.
  - Accounts removed for Community Standards violations may make the name unusable. Instagram's help text, as quoted by poster.ly: "you may not be able to reuse that username".
  - Public checks show "no profile" for these, but signup refuses them. Classify as HELD.
- **Deleted accounts:** permanently deleted 30 days after the request; the process can take up to 90 days. Afterwards the username can be reused "as long as it has not been taken by a new person" (help text quoted by poster.ly: https://www.poster.ly/guides/catch-released-instagram-username).
  - The release timing for other people's names is not published (**UNCERTAIN**).
  - HandleGrab claims about 30 days, and that popular names may be held longer (https://www.handlegrab.com/blog/what-happens-to-deleted-usernames). Unverified marketing.
- **Username change:** the old name is held about 14 days for the previous owner to revert, "in most cases" (Fortune 2019, https://fortune.com/2019/03/21/instagram-name-change-feature/; Bustle; Digital Trends "usually, but not always").
  - Old mobile signup checks returned error code `username_held_by_others` for names in this hold, versus `username_is_taken` for active owners (focusq8, AhmadSci, IG-Sniper).
  - A watched name may go TAKEN → no profile (held 14 days) → registrable. Poll HELD names repeatedly.
- **Inactive-but-claimed names:** no transfer for ordinary users (help.instagram.com/513717858639392, per search results).

## 6. Username rules
- **Length:** at most 30 characters (all sources; igcheck `maxNameLen=30`).
- **Characters:** only `a-z 0-9 . _`, case-insensitive (stored lowercase).
  - Accented letters are not allowed (HandleGrab rules page: https://www.handlegrab.com/blog/instagram-username-rules).
  - Non-Latin scripts (Arabic, Chinese, Japanese, Cyrillic) cannot be used. This follows from the a-z rule; no official statement names them (**UNCERTAIN wording, but every checker uses `^[a-z0-9._]+$`**).
  - So words from other languages must be romanized: e.g. `habibi`, `sakura`, `nihao`, `merci`.
- **Periods:** no consecutive periods, no leading or trailing period, not periods only (igcheck `Validate`; third-party guides).
- **Only digits:** probably rejected; the `username_only_has_number` error code exists (AhmadSci). sov2tuff also assumes a 3-character minimum and no digit-only names (**UNCERTAIN**).
- **Reserved route names:** igcheck refuses `about, accounts, admin, ajax, api, challenge, developer(s), direct, directory, download, emails, explore, graphql, help, instagram, legal, login, logout, oauth, press, privacy, register, reels, reset, security, session(s), settings, signup, static, stories, support, terms, tv, web`.
- **Regex:** `^(?!.*\.\.)(?!\.)(?!.*\.$)(?!^\d+$)[a-z0-9._]{1,30}$`.

## 7. Recommended check strategy for a 24/7 monitor

**States:** `INVALID`, `TAKEN`, `NO_PROFILE`, `HELD` (no profile but signup refuses it: banned, deactivated, 14-day hold or reserved), `AVAILABLE` (signup validation passed), `RATE_LIMITED`, `UNKNOWN`. Notify only on a transition to AVAILABLE, confirmed twice.

**L0, local (free).** Lowercase the name and apply the regex and reserved list from §6. Romanize non-Latin words before they enter the watch list.

**L1, cheap existence check, for every name in rotation.** No login, browser-like client: `curl_cffi` with `impersonate="chrome"`, HTTP/2, `curl_cffi<0.17` as instagram_monitor pins it. A Playwright-headless variant is more robust but heavier.
```
GET https://www.instagram.com/{u}/
Accept: text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8
Accept-Language: en-US,en;q=0.9
Sec-Fetch-Dest: document
Sec-Fetch-Mode: navigate
Sec-Fetch-Site: none
Sec-Fetch-User: ?1
Upgrade-Insecure-Requests: 1
(redirects not followed)
```
Classification:
- 200 and any `<script type="application/json">` → `__bbox.result.data.xig_user_by_username.username == u` with numeric `pk` → **TAKEN**. Secondary markers: `"profile_id"`, title containing `(@u)`.
- 404, or the body contains "Sorry, this page isn't available" / "Profile isn't available" → **NO_PROFILE** (a candidate only).
- 3xx to `/accounts/login` or `/challenge`, 429, 401, or a generic `<title>Instagram</title>` shell with no markers → **UNKNOWN / RATE_LIMITED**, then back off.
- Optional second opinion: `GET /{u}/embed/`; 404 means no public profile.

**Calibration (mandatory, from igcheck).** Every about 250 L1 checks, and after any backoff, probe a known account (e.g. `instagram`) and a random 20-letter name. Only trust L1 if the first reads TAKEN and the second reads NO_PROFILE. Otherwise mark the whole route blind and report UNKNOWN.

**L2, confirm, only for names that move TAKEN → NO_PROFILE or stay NO_PROFILE/HELD.**
- **Preferred: Playwright.** Keep a persistent `/accounts/emailsignup/` page open, fill `input[aria-label='Username']`, press Tab, and capture the `/api/graphql` reply where the post data contains `useCAARegistrationFieldValidationQuery` and the `sensitive_string_value` matches u. This is immune to doc_id rotation.
- **Fallback: raw HTTP** from itsregza (§2e). Re-scrape csrftoken, LSD, client_revision and, ideally, doc_id from the signup page on each session.
- **Mapping:**
  - `status=="SUCCESS"` → **AVAILABLE**: notify.
  - `VALIDATION_ERROR` + "The username u is not available." + L1 says NO_PROFILE → **HELD**. Re-check daily; it may be the 14-day hold or a deletion in progress.
  - Other message → **INVALID**.
  - Before trusting any refusal, validate a random 24-letter control name. Control refused → **RATE_LIMITED**; do not record a verdict.
- **Budget:** at most about 15-20 L2 checks per IP per 30 minutes, given the 20-40 per IP limit and about 25 minutes of cooldown reported. Spend it only on candidates.

**Pacing and backoff for L1.**
- Single home IP: 1 request every 15-30 s with jitter, which is about 120-240 per hour, below the roughly 200 per hour per IP reported. That is about 3-5k names per day per IP, so rotate the watch list by priority.
- On 429 or a throttle response: pause all workers, back off 20 s → 40 s → … up to 3 minutes. If it repeats, take a 30-60 minute circuit-breaker pause.
- Residential or mobile IPs only if needed. Datacenter IPs are pre-blocked (igcheck, Scrapfly, instagram_monitor).

**Avoid.**
- `web_profile_info` in any form for availability; its 404 is meaningless.
- Logged-out `web_create_ajax` and `check_username`; both are edge-blocked.
- Using the user's main Instagram account for automated queries. If a session is used at all, use a throwaway account (igcheck advice).
- Telling the user a NO_PROFILE name is "free". Only L2 SUCCESS means registrable, and even that is a moment-in-time result (poster.ly: "Instagram decides at save time").

**UNCERTAIN items to re-test live in the app (with the user's consent, from the user's PC):**
- whether the profile-page JSON key is still `xig_user_by_username`;
- the current CAA doc_id;
- whether the exact "The username X is not available." wording varies by locale; force `Accept-Language: en-US`;
- the actual per-IP thresholds on the user's own connection.