# Research report: getting phone notifications and remote dashboard access for a Python 24/7 app on a home Windows PC

I sent no requests to any Instagram or Meta endpoint. I wrote no files in /home/user/zimbirti; scratch files are under /tmp/claude-0/s/210237723323/scratchpad/.

---

## 0. TL;DR recommendation

Set it up in three layers. Each layer works on its own and is backed up by the next.

1. **Push notifications use ntfy.sh, publishing as JSON (primary).**
   - No account and no port forwarding. It works on mobile data anywhere.
   - JSON publish avoids all problems with Turkish characters in headers.
   - Action buttons can copy the username to the clipboard, open the dashboard, or call the PC's API.
2. **The Telegram bot is optional: a second notification channel plus remote control.**
   - It uses `getUpdates` long polling, so no public URL is needed.
   - Commands: /status /found /pause /resume /add.
   - It is a backup if ntfy is ever unreachable.
3. **For the live dashboard, use Tailscale with `tailscale serve`.**
   - This gives a private HTTPS URL `https://<pc>.<tailnet>.ts.net` that only the user's own devices can open.
   - SSE works through it (verified in code), and the PWA can be installed because the URL is real HTTPS.
   - **Zero-setup fallback:** a Cloudflare quick tunnel (`cloudflared tunnel --url http://127.0.0.1:PORT`). Its URL is random and changes on every restart, so the app pushes the new URL through ntfy/Telegram.
   - **Quick tunnels do NOT support SSE (Cloudflare docs).** The dashboard must fall back to polling.
4. **Bind FastAPI to 127.0.0.1 only and always require a generated password/token.** Use cookie auth, because `EventSource` cannot send headers.

---

## 1. ntfy.sh

Docs: https://docs.ntfy.sh/publish/ · source: https://github.com/binwiederhier/ntfy (docs/publish.md, docs/releases.md, server/errors.go)

### 1.1 Publishing
- **Simple form:** `POST` or `PUT https://ntfy.sh/<topic>`. The body is the message. Topics are created on the fly.
- **Topic name rules:** `[-_A-Za-z0-9]`, at most 64 characters.
- **Header aliases:**

| Purpose | Header and aliases | Values |
|---|---|---|
| Title | `X-Title` / `Title` / `ti` / `t` | text |
| Priority | `X-Priority` / `Priority` / `prio` / `p` | `1` min, `2` low, `3` default, `4` high, `5` = `max`/`urgent` |
| Tags | `X-Tags` / `Tags` / `tag` / `ta` | comma-separated; emoji shortcodes such as `tada`, `rotating_light`, `warning` turn into emojis |
| Click URL | `X-Click` / `Click` | URL opened when the notification is tapped (http(s), `mailto:`, `ntfy://`, other app URIs) |
| Actions | `X-Actions` / `Actions` / `Action` | action buttons, see 1.3 |
| Markdown | `X-Markdown` / `Markdown` / `md` = `true`/`1`/`yes` | or send `Content-Type: text/markdown` |
| Other | `Icon`, `Attach`, `Filename`, `Delay`, `Email`, `Cache: no` | |

- **What each priority does on Android:**
  - 5: really long vibration burst plus pop-over.
  - 4: long vibration plus pop-over.
  - 3: short vibration and sound.
  - 2: silent, only shows when the drawer is pulled down.
  - 1: under the fold.
  - The Android app has **one notification channel per priority**, so the user can give priority 5 its own sound and let it override Do Not Disturb (https://docs.ntfy.sh/subscribe/phone/).

### 1.2 JSON publishing (use this)
- `POST https://ntfy.sh/` — **the root URL, not the topic URL** (the docs warn about this explicitly). The body is JSON.
- **Fields:**
  - `topic` (string, required)
  - `message`, `title` (string)
  - `tags` (string array)
  - `priority` (int 1-5)
  - `actions` (JSON array)
  - `click`, `attach` (URL)
  - `markdown` (bool)
  - `icon`, `filename`, `delay`, `timezone` (string)
  - `email` (address or `yes`), `call`
  - `sequence_id` (string)
- **The response** is the message object: `id`, `time`, `expires`, `event:"message"`, `topic`, and so on.

### 1.3 Action buttons (at most 3 per notification)

| Action | Fields | Notes |
|---|---|---|
| `view` | `label`, `url`, `clear` | opens a browser or app |
| `http` | `label`, `url`, `method` (default **POST**), `headers` (map), `body` (string), `clear` (default false; the notification is cleared only if the request succeeds) | the request is sent **by the phone** |
| `broadcast` | | Android only |
| `copy` | `label`, `value`, `clear` | copies `value` to the clipboard; Android app v1.23.0 (2026-02-22) and server v2.17.0 (2026-02-08) and later |

- **Header short format:**
  ```
  view, Paneli aç, https://pc.tailXXXX.ts.net/, clear=true; http, Duraklat, https://pc.tailXXXX.ts.net/api/pause, method=POST, headers.Authorization=Bearer xyz
  ```
  Separate actions with `;` and key/values with `,`. Quote values that contain commas.
- **The JSON form** is an array of objects, for example `{"action":"copy","label":"Kopyala","value":"oasis"}`.
- **For this app:** a `copy` button with the found username is very useful, because the user taps it and pastes into Instagram's change-username screen.
- **Caveat for `http` actions:** the phone must be able to reach the PC URL. That means the Tailscale VPN must be on, or the quick-tunnel URL must be current. Any auth header placed in the action is stored on ntfy.sh with the message and is readable by anyone who knows the topic. Use a separate low-privilege action token, or no action token at all.

### 1.4 UTF-8 and Turkish characters — important, code-level verified
- ntfy reads headers as UTF-8. **But Python `http.client` (used by `requests` and `urllib`) encodes header values with `.encode('latin-1')`.** I verified this in `HTTPConnection.putheader` source.
- So a title containing `ş ğ ı İ Ş Ğ` raises `UnicodeEncodeError`.
- `ü ö ç` pass the latin-1 check, but they go out as single latin-1 bytes (for example 0xFC). ntfy reads these as invalid UTF-8, so the text comes out garbled. A third-party project ran into exactly this (search result on newreleases.io, docksentry v1.69.0).
- **Fix options:**
  - (a) **JSON publish — recommended.** The title lives in the JSON body, so no header encoding is involved. `requests.post(url, json=...)` escapes non-ASCII as `\uXXXX`, which is valid JSON.
  - (b) RFC 2047-encode every non-ASCII header: `=?UTF-8?B?<base64>?=`. ntfy supports this on any header since about v2.x (releases.md: "Support encoding any header as RFC 2047", #737).
- The body must be sent as UTF-8 bytes. The ntfy Python example uses `.encode('utf-8')`.

### 1.5 Limits on the public ntfy.sh server (anonymous; a "visitor" is an IP address)
- Message size: at most **4,096 bytes**. Anything larger becomes an attachment.
- Request bucket: **burst 60, refilled at 1 request per 5 s**.
  - Server config defaults: `visitor-request-limit-burst: 60`, `visitor-request-limit-replenish: "5s"`.
- **Daily message limit on ntfy.sh: 250 messages per visitor per day.**
- Emails: 5 per day. Attachments: 2 MB each, 20 MB total per visitor, kept for 3 h. Bandwidth: 200 MB per day.
- Open subscriptions: 30 connections per visitor. Title at most 1 KB, tags at most 512 bytes; larger values get HTTP 400.
- Messages are cached for 12 h by default. `Cache: no` disables caching.
- **Error JSON when over a limit:** HTTP 429.
  - `{"code":42901,"http":429,"error":"limit reached: too many requests","link":"https://ntfy.sh/docs/publish/#limitations"}`
  - Daily quota exceeded: code `42908`, "limit reached: daily message quota reached".
  - New-topic flood: code `42911`.
  - The server sends a `Retry-After` header (errors.go).
- **Paid tiers** (https://ntfy.sh/#pricing): Supporter $5/month gives 2,500 messages/day and 3 reserved topics. Pro $10 gives 20,000/day. Business $20 gives 50,000/day.
- **Implication:** send only "FOUND/dropped" events and rare errors or daily summaries through ntfy. Never send per-check status. Add a local de-duplication and throttle step, for example at most 1 message per username per 6 h and a global cap of about 200 per day.

### 1.6 Topic secrecy and authentication
- With no sign-up, **the topic name is effectively the password.** Anyone who knows it can read and publish.
- Generate it with `"kad-" + secrets.token_urlsafe(18)`, then remove any characters outside `[-_A-Za-z0-9]` (`token_urlsafe` already only uses `-` and `_`). Keep the total at 64 characters or fewer.
- **Access tokens:**
  - `Authorization: Bearer tk_...`
  - Basic auth `user:pass`, or `-u :tk_...` (empty username).
  - `?auth=<raw-base64 of the Authorization header value, no trailing '='>`
- On ntfy.sh, protecting a topic (reserving it) needs an account plus a paid tier. **UNCERTAIN:** whether the free account tier includes any reservations. The pricing page lists none for Free.
- Never put the dashboard password inside ntfy messages on a public topic.

### 1.7 Android app behaviour
- **Play Store build:** uses Firebase (FCM) **only for ntfy.sh**. The docs say: "FCM is the only Google approved way...". Without instant delivery, "messages may arrive with a significant delay".
- **"Instant delivery":** a foreground service with a permanent notification. It keeps a live connection and works "even when your phone is in doze mode". It can be turned on per subscription.
- **F-Droid build:** no Firebase; instant delivery is always on.
- **Self-hosted servers:** never use FCM; they always use instant delivery.
- **Battery:** the docs do not quantify it (UNCERTAIN). Instant delivery is generally reported as light. Advise the user to:
  - enable "Instant delivery" for the topic,
  - exempt ntfy from battery optimisation (the app has a setting for this),
  - set the priority-5 channel to override DND.
- **Subscribing:** open the app, tap +, enter the topic name; the server is `ntfy.sh` by default.
- **Deep link:** `ntfy://ntfy.sh/<topic>` subscribes in one tap. The PC can show it as a QR code. An `https://…/subscribe` style link is NOT supported.
- **Subscriber API** (the dashboard could also read history from here): `GET https://ntfy.sh/<topic>/json|sse|raw|ws`, `?poll=1&since=12h|all|<id>|<unix>`. Event types: `open`, `keepalive`, `message`, `poll_request`. Default `keepalive-interval` is 45 s (server.yml).

### 1.8 Self-hosting
- `ntfy serve` is a single Go binary (Windows builds exist) or a Docker image. You configure your own limits and auth (ACLs) with no daily caps.
- The phone needs to reach it, so it would sit behind Tailscale. Self-hosted servers use instant delivery only (no FCM).
- Not needed for this project. It is an upgrade path if the 250/day limit or privacy ever matters.

### 1.9 Python snippet (JSON, Turkish-safe)
```python
import requests
def ntfy_send(topic, title, message, priority=5, tags=("tada",), click=None, actions=None, server="https://ntfy.sh"):
    payload = {"topic": topic, "title": title, "message": message,
               "priority": int(priority), "tags": list(tags)}
    if click: payload["click"] = click
    if actions: payload["actions"] = actions[:3]
    r = requests.post(server.rstrip("/") + "/", json=payload, timeout=15)
    if r.status_code == 429:
        raise RuntimeError(f"ntfy limit: {r.json().get('error')} retry-after={r.headers.get('Retry-After')}")
    r.raise_for_status()
    return r.json()["id"]

# ntfy_send(topic, "Kullanıcı adı düştü: oasis 🇸🇦", "Şimdi al! Dil: ar, ülke: SA",
#   actions=[{"action":"copy","label":"Kopyala","value":"oasis"},
#            {"action":"view","label":"Panel","url":"https://pc.tailXXXX.ts.net/"}])
```

---

## 2. Telegram Bot API (Bot API 10.5, 2026-11-22, per https://core.telegram.org/bots/api)

### 2.1 Setup and getting the chat_id
1. In Telegram, open @BotFather, send `/newbot`, and pick a name and a username ending in `bot`. You get a token like `123456:ABC...`.
2. The user must message the bot first, for example `/start`. A bot cannot start a conversation.
3. Call `GET https://api.telegram.org/bot<TOKEN>/getUpdates`. The chat id is in `result[i].message.chat.id`.
   - For a private chat it is a positive integer, the same as `from.id`.
   - The app can do this automatically: on first run, show "send /start to your bot", long-poll, and save the first `chat.id` it sees to config.

### 2.2 Long polling with getUpdates — no public URL, works behind NAT
- `GET/POST https://api.telegram.org/bot<TOKEN>/getUpdates`
- **Parameters:**
  - `offset`: last `update_id` + 1. An update is "confirmed" once you call with a higher offset. A negative value means that many from the end.
  - `limit`: 1–100, default 100.
  - `timeout`: long-poll seconds; the default 0 is short polling, which is "for testing only". Use about 50, and set the HTTP client timeout higher, about 60 s.
  - `allowed_updates`: JSON array, for example `["message","callback_query"]`.
- **Rules and errors:**
  - Updates are kept for at most **24 hours**.
  - getUpdates **does not work while a webhook is set**. Call `deleteWebhook` once if needed.
  - Only one poller may run. A second one makes the API answer HTTP **409** `"Conflict: terminated by other getUpdates request; make sure that only one bot instance is running"`. The error string is from common knowledge and widely reported; the exact wording is UNCERTAIN.
- **Response envelope:** `{"ok":true,"result":[{"update_id":N,"message":{"message_id":..,"from":{..},"chat":{"id":123,"type":"private"},"date":..,"text":"/status"}}]}`
- **Errors:** `{"ok":false,"error_code":429,"description":"Too Many Requests: retry after X","parameters":{"retry_after":X}}`. `ResponseParameters.retry_after` = "the number of seconds left to wait before the request can be repeated".

### 2.3 sendMessage
- `POST https://api.telegram.org/bot<TOKEN>/sendMessage` with JSON.
- **Parameters:**
  - `chat_id` (int or `@channel`)
  - `text` (**1-4096 characters after entities parsing**)
  - `parse_mode` (`HTML` | `MarkdownV2` | legacy `Markdown`)
  - `link_preview_options` (`{"is_disabled":true}`)
  - `disable_notification`
  - `reply_markup`
- **HTML mode** (recommended; easiest to escape):
  - Supported tags: `<b> <i> <u> <s> <tg-spoiler> <a href> <code> <pre> <blockquote [expandable]>`.
  - Every `<`, `>` and `&` that is not part of markup must be `&lt; &gt; &amp;`. Only those named entities plus `&quot;` are allowed.
  - Use `html.escape(s, quote=False)` on usernames.
- **MarkdownV2:** these characters must be escaped with `\`: `_ * [ ] ( ) ~ ` > # + - = | { } . !` — painful, so avoid it.

### 2.4 Inline keyboard
- `reply_markup = {"inline_keyboard": [[{"text":"Instagram'da aç","url":"https://..."},{"text":"⏸ Duraklat","callback_data":"pause"}]]}`
- **InlineKeyboardButton:** exactly one of these: `url` (http/https/tg://), `callback_data` (**1-64 bytes**), `web_app`, `login_url`, `switch_inline_query*`, `copy_text` (`{"text":"oasis"}` copies to the clipboard — useful), `callback_game`, `pay`.
- Newer optional fields: `style` (`"danger"`/`"success"`/`"primary"`) and `disabled`.
- **Callback buttons:**
  - They arrive as `update.callback_query` (`id`, `data`, `from`, `message`).
  - You must call `answerCallbackQuery` with `callback_query_id`, otherwise the client shows a spinner.
- **UNCERTAIN:** Telegram may reject `url` buttons that point to localhost or private IPs. A `*.ts.net` or `*.trycloudflare.com` https URL is fine.
- `web_app` buttons (Mini Apps) need an HTTPS URL. A ts.net URL would load inside Telegram on the phone if Tailscale is on. Optional and not needed.

### 2.5 Commands
- `setMyCommands` takes `commands=[{"command":"status","description":"Durum"},...]`.
- `BotCommand.command`: 1-32 characters, **lowercase English letters, digits and underscores only**. Description: 1-256 characters. Turkish text is fine in the description, not in the command.
- Suggested set: `status`, `found`, `add <word>`, `pause`, `resume`, `stats`, `link` (send the current dashboard URL).
- **Security:** anyone can find and message a bot. **Ignore every update whose `chat.id` is not the saved owner id.**

### 2.6 Rate limits (https://core.telegram.org/bots/faq)
- Per chat, avoid more than 1 message/second; short bursts are OK.
- Groups: 20 messages/minute.
- Bulk across chats: about 30 messages/second. Paid broadcasts allow up to 1000/s.
- Going over these limits returns 429 with `retry_after`.
- For a single owner chat this is far more than enough. Still, batch multiple finds within a few seconds into one message.

### 2.7 Library choice
- Plain `requests`/`httpx` in a background thread is about 80 lines and has no dependency risk.
- `python-telegram-bot` 22.8 (PyPI, Python ≥3.10) is fine but heavier.

### 2.8 Turkey availability note
- OONI found **Telegram Web (`web.telegram.org`) blocked** on TTNET and Turkcell Superonline on 19–20 March 2025 and 8 September 2025, during protests.
- Endpoints used by the mobile app still connected (https://ooni.org/post/2025-turkiye-throttling-social-media/).
- **UNCERTAIN:** whether `api.telegram.org` was affected.
- This is another reason to treat ntfy as primary and Telegram as secondary, and to send through both.
- No reports were found of ntfy.sh being blocked in Turkey (no evidence either way).

---

## 3. PWA on Android Chrome

### 3.1 Install criteria (https://web.dev/articles/install-criteria)
Chrome shows the install prompt and fires `beforeinstallprompt` only when:
- the app is not already installed;
- the user has tapped the page at least once and spent at least 30 s on it;
- the page is **served over HTTPS**;
- the manifest has:
  - `short_name` or `name`
  - `icons` including **192px and 512px**
  - `start_url`
  - `display` set to one of `fullscreen` / `standalone` / `minimal-ui` / `window-controls-overlay`
  - `prefer_related_applications` absent or false.

### 3.2 Service worker requirement
Source: https://developer.chrome.com/blog/update-install-criteria
- The requirement for a service worker with a `fetch` handler was **removed for installing from the browser menu** in Chrome **108 on mobile** (112 on desktop).
- The **automatic install prompt still requires a `fetch()` handler**.
- Lighthouse removed its PWA category.
- **Recommendation:** ship a tiny `sw.js` with a pass-through `fetch` handler anyway, so the prompt can appear.

### 3.3 HTTPS and secure context
- Service workers, Notifications, Web Push and installability all need a **secure context**: HTTPS, or `http://localhost` / `127.0.0.1`.
- **`http://192.168.x.x:8000` on the LAN is NOT secure.** You get no service worker and no real WebAPK install. Chrome's "Add to Home screen" then only makes a browser shortcut.
- There is a dev workaround: `chrome://flags/#unsafely-treat-insecure-origin-as-secure`. It is not suitable for a non-technical user. **UNCERTAIN** whether it allows a WebAPK install on Android.
- **Implications:**
  - **Tailscale Serve URL** (`https://pc.tailnet.ts.net`, a real Let's Encrypt certificate): installable PWA with a stable origin. Best option.
  - **Cloudflare quick tunnel** (HTTPS, but the hostname changes on every restart): technically installable, but the installed PWA breaks after every PC or tunnel restart. Treat it as "open the latest link from the notification" instead.
- Web Push from the PWA itself (VAPID plus a push subscription) is possible over HTTPS but adds complexity. **ntfy already covers push**, so the PWA only needs to show live state.

### 3.4 Minimal manifest
```json
{"name":"Kullanıcı Adı Avcısı","short_name":"KAvcı","start_url":"/","scope":"/","display":"standalone",
 "background_color":"#0b0b0b","theme_color":"#0b0b0b",
 "icons":[{"src":"/icon-192.png","sizes":"192x192","type":"image/png"},
          {"src":"/icon-512.png","sizes":"512x512","type":"image/png","purpose":"any maskable"}]}
```
- Add `<link rel="manifest" href="/manifest.webmanifest">` and register `sw.js` with `self.addEventListener('fetch', e => {})`. A network pass-through is enough.

---

## 4. Remote access options

### 4.1 Tailscale — recommended for the dashboard
- **Free Personal plan** (https://tailscale.com/pricing):
  - up to **6 users** and **unlimited user devices**; 50 tagged resources; 3 ACL groups; MagicDNS included.
  - non-commercial use only.
  - accounts on Gmail and similar public domains land on Personal automatically.
- **Install:** the Windows app from tailscale.com/download (runs as a service and survives reboot). On Android, the Play Store "Tailscale" app. Sign in to both with the **same Google account**.
- **Enable HTTPS** (https://tailscale.com/kb/1153/enabling-https):
  - MagicDNS is required.
  - Admin console → DNS → HTTPS Certificates → **Enable HTTPS**.
  - Warning: machine names and the tailnet name are published in the public Certificate Transparency log. Do not use a sensitive PC name; rename the machine first if needed.
  - Certificates come from Let's Encrypt.
- **Serve** (https://tailscale.com/kb/1312/serve, https://tailscale.com/kb/1242/tailscale-serve):
  - `tailscale serve --bg 8765` (or `tailscale serve --bg --https=443 localhost:8765`) gives `https://<machine>.<tailnet>.ts.net` → `http://127.0.0.1:8765`.
  - `--bg` keeps it running and **it resumes after a reboot** or a `tailscale down/up`.
  - `tailscale serve status` lists servers. `tailscale serve reset` clears them, or repeat the command with `off`.
  - Forwarding a port does not need Administrator on Windows; serving files or directories does.
  - If HTTPS is not enabled yet, the CLI prompts the user and opens a consent page.
- **Access:** only devices in the tailnet can reach the URL (ACLs apply). Serve adds identity headers `Tailscale-User-Login`, `Tailscale-User-Name` and `Tailscale-User-Profile-Pic`. The app can check these as an extra factor. Funnel, the public-internet version, does not add them.
- **SSE and streaming:** I verified this in code.
  - Serve uses Go `httputil.ReverseProxy` (tailscale `ipn/ipnlocal/serve.go`).
  - Go's `flushInterval()` returns -1 (flush immediately) when the response is `Content-Type: text/event-stream` or `ContentLength == -1`.
  - So SSE streams without buffering.
- **Android caveats:**
  - Only one VPN can be active at a time, so it conflicts with other VPN apps.
  - The Tailscale VPN must be on to open the dashboard.
  - Push notifications via ntfy do not need Tailscale.
- **Funnel** (public HTTPS on ts.net) exists, but avoid it here; Serve is private, which is better.

### 4.2 Cloudflare quick tunnel — zero-account fallback
Docs: https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/trycloudflare/
- **Command:** `cloudflared tunnel --url http://localhost:8080`. Newer CLI equivalent: `cf tunnels quick-start http://localhost:8080`.
- It prints a `https://<random-words>.trycloudflare.com` URL. No account is needed.
- **Documented limits:**
  - "no uptime guarantee";
  - **at most 200 in-flight requests** (more get HTTP 429);
  - **"Quick Tunnels do not support Server-Sent Events (SSE)"**;
  - the hostname changes on every start.
- **UNCERTAIN** (older docs): a quick tunnel refuses to start if `%USERPROFILE%\.cloudflared\config.yaml` exists.
- **Windows binary:** https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe
  - The Python app can download it on first run and launch it with `subprocess`.
  - It then reads stderr and extracts the URL with the regex `https://[a-z0-9-]+\.trycloudflare\.com`.
  - Then it **pushes the new URL via ntfy (as `click`) and Telegram**, so the user always has the current link.
  - Winget ID `Cloudflare.cloudflared` is UNCERTAIN; I could not verify it because GitHub API access to winget-pkgs was blocked in this session.
- **Named tunnels** (stable hostname) need a Cloudflare account plus a domain on Cloudflare. That is too technical for this user.
- The cloudflared source flushes on every write for `text/event-stream`, `application/x-ndjson`, missing Content-Length or chunked responses (commit TUN-9255, https://git.nixnet.services/curben/cloudflared-mirror/commit/73a9980f381a341f4f07abc7408574730e4e9f37). Even so, **Cloudflare officially says quick tunnels do not support SSE**, so design for polling there.
- Cloudflare closes idle streams after about 100 s (https://levelup.gitconnected.com/the-125-second-silence-why-your-ai-stream-dies-behind-cloudflare-40f776d9e055). If SSE is attempted, send a heartbeat every ≤15–30 s.
- **The URL is public:** anyone who finds it reaches the login page, so strong auth is mandatory.

### 4.3 ngrok free (https://ngrok.com/pricing, https://ngrok.com/docs/faq/browser-warning)
- 1 GB data out; 20k HTTP requests with a 4k/min rate limit; 3 endpoints and 3 agents; 1 dev domain (stable); one-time $5 credit; TCP needs a credit card.
- **Free endpoints show an interstitial warning page** for browser GET requests. It can be skipped only with a client-sent `ngrok-skip-browser-warning` header or a non-browser User-Agent, which a phone browser or PWA cannot easily do.
- A 20k-requests cap plus a polling dashboard means the quota runs out quickly. **Not recommended.**

### 4.4 Security model (recommended)
- **Bind uvicorn to `127.0.0.1` only** (`uvicorn.run(app, host="127.0.0.1", port=8765)`). Tailscale Serve and cloudflared both connect to localhost.
- Only bind `0.0.0.0` if LAN access is explicitly wanted, and keep auth on in that case too.
- **First run:** generate `ADMIN_TOKEN = secrets.token_urlsafe(24)`, save it to config, and show it in the PC console and window. The user types it once on the phone.
- `POST /login` checks it with `secrets.compare_digest` and sets a cookie: `HttpOnly; Secure; SameSite=Lax`, about a 30-day signed session (`itsdangerous` or an HMAC).
- **Use cookie auth because `EventSource` cannot send an Authorization header.** A `?token=` query parameter works too, but it leaks into logs and history.
- Rate-limit failed logins (for example 5 per 15 min per IP; behind cloudflared, read `CF-Connecting-IP`).
- On Tailscale, the app can optionally also check `Tailscale-User-Login` against the owner's login.
- **ntfy:** use a random topic. Messages contain only the username plus non-secret links, never the admin token.
- **Telegram:** whitelist the owner `chat_id`.
- Control endpoints (`/api/pause`, `/api/resume`, `/api/words`) must be `POST` and require the session. Add a CSRF check, either an `Origin` header check or a double-submit token.

---

## 5. Server-Sent Events with FastAPI

### 5.1 Options
- **Native SSE in FastAPI ≥ 0.135.0** (https://fastapi.tiangolo.com/tutorial/server-sent-events/). Current PyPI: fastapi 0.165.2, which needs **Python ≥3.11**.
  - Import with `from fastapi.sse import EventSourceResponse, ServerSentEvent`.
  - Use `@app.get("/api/stream", response_class=EventSourceResponse)` with an `async def` that `yield`s.
  - **Sends a keep-alive `ping` comment every 15 s automatically.**
  - Sets `Cache-Control: no-cache` and `X-Accel-Buffering: no`.
  - `ServerSentEvent` fields: `data` (JSON-encoded), `raw_data`, `event`, `id`, `retry` (ms), `comment`.
  - Read `Last-Event-ID` with `Header()` to resume after a reconnect.
- **sse-starlette 3.7.1** (https://github.com/sysid/sse-starlette, Python ≥3.11):
  - `from sse_starlette import EventSourceResponse`
  - default `ping=15` s (set 0 to disable), `ping_message_factory`, `send_timeout`
  - sets `Cache-Control: no-store` and `X-Accel-Buffering: no`
  - detects client disconnects and shuts down gracefully.
- **Plain `StreamingResponse(gen(), media_type="text/event-stream")`** works, but you must format `data: ...\n\n` yourself, write heartbeats yourself, and handle disconnects with `await request.is_disconnected()`.
- **Choice:** native FastAPI SSE (0.135 or later). Fall back to sse-starlette if pinned to an older FastAPI.

### 5.2 Design
- Keep an in-process `asyncio.Queue` per client, or a broadcast list. The scanner thread pushes events with `loop.call_soon_threadsafe(q.put_nowait, evt)`.
- Event types: `found`, `checked` (sampled, for example at most 1/s), `stats`, `state` (paused/running).
- **The client must handle both paths:**
```js
let es; function startSSE(){ es = new EventSource('/api/stream', {withCredentials:true});
  es.addEventListener('found', e => addFound(JSON.parse(e.data)));
  es.onerror = () => { es.close(); startPolling(); }; }
function startPolling(){ setInterval(async()=>{ const r = await fetch('/api/state?since='+lastId,{credentials:'include'}); render(await r.json()); }, 4000); }
```
- **Simplest robust choice:** make **polling `/api/state?since=<id>` every 3–5 s the baseline**, because it works through every tunnel. Upgrade to SSE when the URL host ends with `.ts.net`, or when the first SSE event arrives within about 5 s.
- At one request per 4 s, a quick tunnel's 200 in-flight limit is irrelevant.

---

## 6. Recommended setup for a non-technical Turkish Windows user (step by step)

### A. PC (one time)
1. Install Python 3.12 or 3.13 from python.org and tick "Add python.exe to PATH". FastAPI 0.165 needs 3.11 or later.
2. Unzip the app and run `kurulum.bat`, which does `py -m venv .venv` and `pip install -r requirements.txt` (fastapi, uvicorn, requests).
3. Run `baslat.bat`. On first run the app:
   - generates the ntfy topic and admin password and saves them to `config.json`;
   - prints a **QR code** for `ntfy://ntfy.sh/<topic>` (the `qrcode` package, printed in the terminal and shown on the local page `http://127.0.0.1:8765`);
   - optionally asks for the Telegram bot token and auto-detects the chat_id after the user sends `/start`.
4. Optional auto-start: a shortcut in `shell:startup`, or a Task Scheduler task "At log on". Disable sleep in Windows power settings ("Uyku: Hiçbir zaman").

### B. Phone notifications (2 minutes)
1. Install **ntfy** from the Play Store, then tap + and enter the topic, or scan the QR code.
2. In the topic settings, turn on **"Anında teslim / Instant delivery"**. Exempt ntfy from battery optimisation. In Android notification settings, set the "Max priority" channel to a loud sound plus "Rahatsız Etmeyin'i geçersiz kıl" (override DND).
3. Optional Telegram: install it, open the bot link `t.me/<botname>` and press Start.

### C. Live dashboard from anywhere (5 minutes, recommended)
1. Install Tailscale on the PC from tailscale.com/download and sign in with Google. Install the Tailscale app on the phone and sign in with the same Google account.
2. In the Tailscale admin console → DNS: make sure MagicDNS is on, then click **Enable HTTPS**. (Before this, rename the PC if its name is sensitive.)
3. On the PC, run once in a terminal: `tailscale serve --bg 8765`. The app can also run this itself through `subprocess` and read the URL from `tailscale serve status`.
4. On the phone, with Tailscale connected, open `https://<pc>.<tailnet>.ts.net`, enter the admin password, then Chrome menu → **"Ana ekrana ekle / Uygulamayı yükle"** to install the PWA.

### D. No-Tailscale fallback (automatic)
- If the config sets `tunnel: "cloudflare"`, the app downloads `cloudflared-windows-amd64.exe`, starts a quick tunnel, parses the trycloudflare URL, and sends it to ntfy and Telegram ("Panel adresi: …", with `click` set to the URL).
- The dashboard then runs in polling mode, because quick tunnels have no SSE.
- The user opens the latest link from the notification and does not install a PWA, because the URL changes on every restart.

### E. Notification content per drop
- Priority 5, tags `tada,rotating_light`.
- Title: `Düştü: oasis (ar/SA)`.
- Message: language, category, time first seen free, last-checked timestamp.
- Actions: `copy` username · `view` Instagram app/site · `view` dashboard.
- Send through both ntfy and Telegram (Telegram with a `copy_text` button and a "⏸ Duraklat" callback). Apply a per-username cooldown and a daily cap to stay under ntfy's 250/day.

---

## 7. Uncertain points (summary)
- The free ntfy.sh account's reserved-topic allowance. Pricing lists reservations only for paid tiers.
- Whether `api.telegram.org` is reachable during Turkish protest-time blocks; only web.telegram.org was confirmed blocked.
- The exact 409 Conflict description string from Telegram.
- Whether Telegram rejects localhost or private-IP `url` buttons.
- The cloudflared `config.yaml` conflict with quick tunnels, and the winget IDs (`Cloudflare.cloudflared`, `Python.Python.3.12`).
- Whether the Android Chrome flag "unsafely-treat-insecure-origin-as-secure" enables a full WebAPK install.
- Battery cost of ntfy instant delivery; not quantified in the docs.

## 8. Sources
- https://docs.ntfy.sh/publish/
- https://docs.ntfy.sh/subscribe/phone/
- https://docs.ntfy.sh/subscribe/api/
- https://ntfy.sh/#pricing
- https://raw.githubusercontent.com/binwiederhier/ntfy/main/docs/publish.md
- https://raw.githubusercontent.com/binwiederhier/ntfy/main/docs/releases.md
- https://raw.githubusercontent.com/binwiederhier/ntfy/main/server/errors.go
- https://raw.githubusercontent.com/binwiederhier/ntfy/main/server/server.yml
- https://newreleases.io/project/github/amayer1983/docksentry/release/v1.69.0
- Python `http.client.HTTPConnection.putheader` source (local inspection)
- https://core.telegram.org/bots/api
- https://core.telegram.org/bots/faq
- https://ooni.org/post/2025-turkiye-throttling-social-media/
- https://web.dev/articles/install-criteria
- https://developer.chrome.com/blog/update-install-criteria
- https://tailscale.com/pricing
- https://tailscale.com/kb/1312/serve
- https://tailscale.com/kb/1242/tailscale-serve
- https://tailscale.com/kb/1153/enabling-https
- https://raw.githubusercontent.com/tailscale/tailscale/main/ipn/ipnlocal/serve.go
- https://raw.githubusercontent.com/golang/go/master/src/net/http/httputil/reverseproxy.go
- https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/trycloudflare/
- https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/
- https://git.nixnet.services/curben/cloudflared-mirror/commit/73a9980f381a341f4f07abc7408574730e4e9f37
- https://levelup.gitconnected.com/the-125-second-silence-why-your-ai-stream-dies-behind-cloudflare-40f776d9e055
- https://ngrok.com/pricing
- https://ngrok.com/docs/faq/browser-warning
- https://fastapi.tiangolo.com/tutorial/server-sent-events/
- https://github.com/sysid/sse-starlette (README, sse_starlette/sse.py)
- PyPI JSON: fastapi 0.165.2, sse-starlette 3.7.1, uvicorn 0.56.0, python-telegram-bot 22.8
