"use strict";
const $ = (s) => document.querySelector(s);
const LABEL = {
  available: "BOŞ", dropped: "DÜŞTÜ", held: "ASKIDA", released: "SERBEST?", no_profile: "PROFİL YOK",
  taken: "ALINMIŞ", retaken: "GİTTİ", rate_limited: "LİMİT", error: "HATA", invalid: "GEÇERSİZ",
  unknown: "BEKLİYOR", confirming: "DOĞRULANIYOR",
};
const state = { tab: location.hash.replace("#", "") || "found", es: null, langs: [], paused: false,
  lastMsg: 0, lastEventId: 0, alertSince: null, lastPollOk: 0, seen: new Set(), started: false, esOpens: 0, esRetry: 0, bootRetry: 0 };
const FOUND_KINDS = new Set(["dropped", "available"]);
const FOUND_LIMIT = 200; // /api/found varsayılan sınırı
const TABS = ["found", "live", "watch", "langs", "connect"];

async function api(path, opts = {}) {
  const r = await fetch(path, {
    credentials: "same-origin",
    headers: opts.body ? { "content-type": "application/json" } : {},
    ...opts,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  if (r.status === 401) { showLogin(); throw new Error("401"); }
  if (r.status === 429) { showLogin("Çok fazla hatalı deneme. Doğru şifreyle hemen giriş yapabilirsin."); throw new Error("429"); }
  if (!r.ok) throw new Error(r.status + "");
  return r.json();
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function ago(ts) {
  if (!ts) return "";
  const s = Math.max(0, Date.now() / 1000 - ts);
  if (s < 60) return Math.floor(s) + " sn";
  if (s < 3600) return Math.floor(s / 60) + " dk";
  if (s < 86400) return Math.floor(s / 3600) + " sa";
  return Math.floor(s / 86400) + " gün";
}
function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), 2200);
}
function chip(status) { return `<span class="chip ${esc(status)}">${esc(LABEL[status] || status)}</span>`; }

/* ---------- giriş ---------- */
function showLogin(msg) {
  $("#login").hidden = false; $("#app").hidden = true; $("#offline").hidden = true;
  if (msg) { $("#loginErr").textContent = msg; $("#loginErr").hidden = false; }
  state.alertSince = null; // yeniden girişte, çıkışta kalan eski olaylar için uyarı verme
  if (state.es) { state.es.close(); state.es = null; }
}
$("#loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    const r = await fetch("/api/login", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: $("#loginToken").value.trim() }) });
    if (!r.ok) throw r.status;
    $("#login").hidden = true; $("#loginErr").hidden = true; boot();
  } catch (st) {
    $("#loginErr").textContent = st === 429 ? "Çok fazla hatalı deneme. Doğru şifreyle yine de giriş yapabilirsin." : "Şifre yanlış.";
    $("#loginErr").hidden = false;
  }
});

/* ---------- sekmeler ---------- */
function setTab(name) {
  state.tab = name;
  document.querySelectorAll(".tabs button").forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
  document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t.id === "tab-" + name));
  history.replaceState(null, "", "#" + name);
  const ignore = () => {}; // 401 -> giriş ekranı zaten açılır
  if (name === "found") loadFound().catch(ignore);
  if (name === "live") loadEvents().catch(ignore);
  if (name === "watch") loadWatch().catch(ignore);
  if (name === "langs") loadLangs().catch(ignore);
  if (name === "connect") loadConnect().catch(ignore);
}
document.querySelectorAll(".tabs button").forEach((b) => b.addEventListener("click", () => setTab(b.dataset.tab)));
// Bildirime dokununca servis çalışanı adresi /#found yapar: sekmeyi de değiştir
window.addEventListener("hashchange", () => {
  const t = location.hash.slice(1);
  if (!TABS.includes(t) || t === state.tab) return;
  if ($("#app").hidden) state.tab = t; // giriş/çevrimdışı ekranındayken: açılınca bu sekme gelsin
  else setTab(t);
});

/* ---------- üst durum ---------- */
function renderState(s) {
  const st = s.stats, eng = s.engine;
  if (st) {
    const b = st.by_status || {};
    $("#sFound").textContent = b.available || 0;
    $("#sHeld").textContent = (b.held || 0) + (b.no_profile || 0);
    $("#s24").textContent = st.checked_24h ?? 0;
    $("#sQueue").textContent = b.unknown || 0;
  }
  if (eng) applyEngine(eng);
}
function applyEngine(eng) {
  state.paused = eng.paused;
  $("#pauseBtn").textContent = eng.paused ? "Devam et" : "Duraklat";
  $("#pauseBtn").classList.toggle("primary", eng.paused);
  $("#live").classList.toggle("paused", eng.paused);
  const ban = $("#banner");
  const l2 = eng.checker && eng.checker.l2;
  let msg = "";
  if (eng.paused) msg = "Tarama duraklatıldı.";
  else if (eng.limiter && eng.limiter.cooldown_left > 0)
    msg = `Instagram hız sınırı: ${Math.ceil(eng.limiter.cooldown_left / 60)} dk bekleniyor, sonra kendiliğinden devam eder.`;
  else if (eng.last_error) msg = eng.last_error;
  if (ban.textContent !== msg || ban.hidden !== !msg) {
    ban.textContent = msg; ban.hidden = !msg;
    fixTabsTop(); // başlık yüksekliği değişti: sekmeler başlığın altında kalmasın
  }
  const parts = [`Bu oturumda ${eng.session_checks} kontrol`, `${eng.rate_per_min}/dk`, `gecikme ${eng.limiter?.delay ?? "?"} sn`];
  if (l2) parts.push(`doğrulama ${l2.used}/${l2.limit}` + (l2.cooldown_left ? ` (bekleme ${Math.ceil(l2.cooldown_left / 60)} dk)` : ""));
  $("#engineInfo").textContent = parts.join(" · ");
}
async function refreshState() {
  if ($("#app").hidden) return false;
  try {
    const s = await api("/api/state"); renderState(s); renderRecent(s.recent || []);
    const avail = (s.stats && s.stats.by_status && s.stats.by_status.available) || 0;
    // Olay üretmeyen değişiklikler (boş -> askıda vb.) de listeye yansısın
    if (state.tab === "found" && Math.min(avail, FOUND_LIMIT) !== $("#foundList").children.length) loadFoundSoon();
    return true;
  } catch { return false; }
}
$("#pauseBtn").addEventListener("click", async () => {
  const eng = await api("/api/pause", { method: "POST", body: { paused: !state.paused } });
  applyEngine(eng); toast(eng.paused ? "Duraklatıldı" : "Tarama sürüyor");
});

/* ---------- bulunanlar ---------- */
function foundRow(r, isNew) {
  const langs = (r.lang_names || []).join(", ");
  const meaning = r.meaning ? ` · ${esc(r.meaning)}` : "";
  const word = r.word && r.word !== r.username ? ` · ${esc(r.word)}` : "";
  return `<li class="row${isNew ? " new" : ""}" data-u="${esc(r.username)}">
    <span class="name">@${esc(r.username)}</span>
    <span class="score ${r.score >= 60 ? "hi" : ""}">${r.score}/100</span>
    <span class="meta">${esc(langs)}${word}${meaning} · ${ago(r.status_since)} önce</span>
    <span class="actions">
      <button class="btn small" data-act="copy">Kopyala</button>
      <a class="btn small primary" data-act="open" href="https://www.instagram.com/accounts/edit/" target="_blank" rel="noopener" style="display:grid;place-items:center;text-decoration:none">Instagram'da al</a>
      <button class="star ${r.watch ? "on" : ""}" data-act="star" aria-label="İzle">★</button>
    </span></li>`;
}
let foundT;
function loadFoundSoon() { clearTimeout(foundT); foundT = setTimeout(() => loadFound().catch(() => {}), 400); }
function removeFoundRow(u) {
  document.querySelectorAll("#foundList li[data-u]").forEach((li) => { if (li.dataset.u === u) li.remove(); });
  $("#foundEmpty").hidden = $("#foundList").children.length > 0;
}
async function loadFound() {
  const rows = await api("/api/found?limit=" + FOUND_LIMIT);
  $("#foundList").innerHTML = rows.map((r) => foundRow(r)).join("");
  $("#foundEmpty").hidden = rows.length > 0;
}
document.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-act]");
  if (!btn) return;
  const u = btn.closest("[data-u]")?.dataset.u;
  if (!u) return;
  if (btn.dataset.act === "copy" || btn.dataset.act === "open") {
    try { await navigator.clipboard.writeText(u); toast(`@${u} kopyalandı`); } catch { toast(u); }
  }
  if (btn.dataset.act === "star") {
    const on = !btn.classList.contains("on");
    await api("/api/watch", { method: "POST", body: { username: u, watch: on } });
    btn.classList.toggle("on", on); toast(on ? "İzlemeye alındı" : "İzlemeden çıkarıldı");
  }
});

/* ---------- canlı ---------- */
const EVENT_TEXT = { dropped: "boşa düştü!", available: "boş bulundu", released: "hesap kalktı, doğrulanıyor", retaken: "artık alınamıyor" };
function eventRow(e) {
  const sc = e.row ? `${e.row.score}/100` : "";
  return `<li class="crow" data-u="${esc(e.username)}" data-id="${Number(e.id) || 0}">${chip(e.kind)}<span class="n">@${esc(e.username)}</span><span class="t">${ago(e.ts)}</span>
    <span class="sub">${esc(EVENT_TEXT[e.kind] || e.kind)} ${sc ? "· " + sc : ""}</span></li>`;
}
function recentRow(c) {
  return `<li class="crow">${chip(c.status)}<span class="n">@${esc(c.username)}</span><span class="t">${c.score}</span></li>`;
}
function renderRecent(items) { $("#recentList").innerHTML = items.slice(0, 30).map(recentRow).join(""); }
async function loadEvents() {
  const ev = await api("/api/events?limit=60");
  if (ev.length) state.lastEventId = Math.max(state.lastEventId, ev[0].id);
  $("#eventList").innerHTML = ev.map(eventRow).join("");
  $("#eventEmpty").hidden = ev.length > 0;
}

/* ---------- izleme ---------- */
function watchRow(r) {
  return `<li class="crow" data-u="${esc(r.username)}">${chip(r.status)}<span class="n">@${esc(r.username)}</span>
    <button class="star ${r.watch ? "on" : ""}" data-act="star" aria-label="İzle">★</button>
    <span class="sub">${r.score}/100 · ${esc((r.lang_names || []).join(", "))}${r.last_checked ? " · " + ago(r.last_checked) + " önce" : ""}</span></li>`;
}
async function loadWatch() {
  const rows = await api("/api/watch");
  $("#watchList").innerHTML = rows.map(watchRow).join("");
  $("#watchEmpty").hidden = rows.length > 0;
}
$("#addForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const words = $("#addInput").value.trim();
  if (!words) return;
  const r = await api("/api/add", { method: "POST", body: { words, watch: true } });
  $("#addInput").value = "";
  toast(`${r.added.length} ad eklendi` + (r.rejected.length ? `, ${r.rejected.length} geçersiz` : ""));
  loadWatch();
});
let searchT;
$("#searchInput").addEventListener("input", () => {
  clearTimeout(searchT);
  searchT = setTimeout(async () => {
    const q = $("#searchInput").value.trim();
    $("#searchList").innerHTML = q ? (await api("/api/search?q=" + encodeURIComponent(q))).map(watchRow).join("") : "";
  }, 250);
});

/* ---------- diller ---------- */
async function loadLangs() {
  state.langs = await api("/api/langs");
  $("#langList").innerHTML = state.langs.map((l) => `<label class="crow">
    <input type="checkbox" value="${esc(l.code)}" ${l.active ? "checked" : ""}>
    <span class="n" style="font-family:inherit">${esc(l.name)}</span><span class="t">${l.count}</span>
    <span class="sub">${esc(l.regions)}</span></label>`).join("");
}
function setAllLangs(v) { document.querySelectorAll("#langList input").forEach((i) => (i.checked = v)); }
$("#langAll").addEventListener("click", () => setAllLangs(true));
$("#langNone").addEventListener("click", () => setAllLangs(false));
$("#langSave").addEventListener("click", async () => {
  const boxes = [...document.querySelectorAll("#langList input")];
  const on = boxes.filter((i) => i.checked).map((i) => i.value);
  if (!on.length) { toast("En az bir dil seç"); return; }
  await api("/api/langs", { method: "POST", body: { langs: on.length === boxes.length ? [] : on } });
  toast("Diller kaydedildi");
});

/* ---------- telefon ---------- */
async function loadConnect() {
  const c = await api("/api/connect");
  $("#loginQr").innerHTML = c.login_qr; $("#loginUrl").textContent = c.login_url;
  const local = /localhost|127\.0\.0\.1/.test(c.login_url);
  $("#urlHint").textContent = c.public_url
    ? "Bu adres her yerden çalışır (tünel / Tailscale)."
    : local ? "Bu adres yalnızca bu bilgisayarda çalışır. Telefon için README'deki 'Evden uzakta izleme' adımını uygula ya da aynı Wi-Fi'de bilgisayarın IP adresini kullan."
      : "Bu adres aynı Wi-Fi ağında çalışır. Evden uzakta izlemek için README'deki tünel adımını uygula.";
  $("#ntfyTopic").textContent = c.ntfy_topic; $("#ntfyQr").innerHTML = c.ntfy_qr;
  $("#ntfyLink").href = c.ntfy_deeplink;
  $("#tgInfo").textContent = c.telegram && !c.telegram_claimed && c.telegram_code
    ? `Kurulum: kendi botuna şunu yaz →  /start ${c.telegram_code}`
    : c.telegram
    ? "Telegram botu açık. Bota /durum, /bulunanlar, /ekle oasis yazabilirsin."
    : "Kapalı. README'deki Telegram adımıyla açarsan bota /durum, /bulunanlar yazıp uzaktan kontrol edersin.";
}
$("#testNotify").addEventListener("click", async () => {
  const r = await api("/api/test-notify", { method: "POST" });
  $("#testResult").textContent = !r.configured ? "Bildirim ayarlı değil."
    : r.sent.length && r.sent.every(Boolean) ? "Gönderildi. Telefonuna düşmediyse konu adını kontrol et."
    : "Gönderilemedi: " + ((r.errors || []).join(" · ") || "internet / ayar");
});

/* ---------- canlı akış (SSE) ---------- */
// Tek olay işleyici: canlı akış, yeniden bağlanınca yakalama ve yoklama yedeği hepsi bunu kullanır.
// Olay listesini id'ye göre (yeniden eskiye) sıralı tut: yakalanan eski olaylar yeni olayların üstüne çıkmasın
function insertEventRow(e) {
  const id = Number(e.id) || 0, ul = $("#eventList");
  if (ul.querySelector(`li[data-id="${id}"]`)) return;
  const after = [...ul.children].find((li) => (Number(li.dataset.id) || 0) < id);
  if (after) after.insertAdjacentHTML("beforebegin", eventRow(e));
  else ul.insertAdjacentHTML("beforeend", eventRow(e));
}
// Uyarı yalnızca panel açıldıktan (veya yeniden girişten) sonra olan olaylar için; sınır sunucu
// saatinden alınır (telefon saati farklı olabilir). Eski olaylar listeye yine eklenir.
function isFresh(e) { return state.alertSince !== null && (e.ts || 0) >= state.alertSince - 2; }
function markSeen(id) {
  state.seen.add(id);
  if (state.seen.size > 500) state.seen.delete(state.seen.values().next().value);
}
function handleEvent(e, live, quiet) {
  // Tek bir "en son id" yerine görülen id kümesi: yakalama isteğiyle yarışan canlı olay, kaçanları atlatmasın
  if (state.seen.has(e.id)) return false;
  markSeen(e.id);
  state.lastEventId = Math.max(state.lastEventId, e.id);
  insertEventRow(e);
  $("#eventEmpty").hidden = true;
  removeFoundRow(e.username); // aynı ad iki kez görünmesin; 'kapıldı' ise listeden çıksın
  if (FOUND_KINDS.has(e.kind)) {
    if (live && e.row) {
      const r = e.row;
      const langs = (r.langs || "").split(",").filter(Boolean);
      $("#foundList").insertAdjacentHTML("afterbegin", foundRow({ ...r, langs, lang_names: r.lang_names || langs, watch: !!r.watch }, true));
      $("#foundEmpty").hidden = true;
    } else loadFoundSoon();
    if (!quiet && isFresh(e)) alertFound(e);
  }
  return true;
}
// Kopan bağlantı sırasında kaçan olayları getir (telefonda Wi-Fi <-> 4G geçişleri sık olur)
async function catchUp() {
  try {
    const ev = await api("/api/events?limit=50");
    const found = [];
    ev.slice().reverse().forEach((e) => { if (handleEvent(e, false, true) && FOUND_KINDS.has(e.kind) && isFresh(e)) found.push(e); });
    // Kopukluk sırasında birden çok ad düştüyse tek tek değil, tek bildirimde göster
    const last = new Map(found.map((e) => [e.username, e]));
    ev.forEach((e) => { if (e.kind === "retaken" && last.has(e.username) && e.id > last.get(e.username).id) last.delete(e.username); });
    if (last.size === 1) alertFound([...last.values()][0]);
    else if (last.size > 1) {
      [...last.values()].forEach((e) => alertFound(e, true));
      toast(`${last.size} ad alınabilir: ` + [...last.keys()].map((u) => "@" + u).join(", "));
    }
    return true;
  } catch { return false; }
}
function connectStream() {
  if (state.es) state.es.close();
  const es = new EventSource("/api/stream");
  state.es = es;
  es.onopen = () => {
    state.lastMsg = Date.now(); state.esRetry = 0; state.lastPollOk = 0; $("#live").classList.add("on");
    if (state.esOpens++ > 0) { catchUp(); refreshState(); }
  };
  es.onerror = () => {
    if (Date.now() - state.lastPollOk > 10000) $("#live").classList.remove("on"); // yoklama çalışıyorsa yeşil kalsın
    state.lastMsg = 0; // akış koptu: yoklama yedeği 25 sn beklemeden bir sonraki turda başlasın
    // HTTP hata kodu (ör. tünel 502) EventSource'u kalıcı kapatır: kendimiz yeniden açarız
    if (es.readyState === EventSource.CLOSED && state.es === es && !$("#app").hidden) {
      const wait = Math.min(30000, 2000 * 2 ** state.esRetry++);
      setTimeout(() => reopenStream(es), wait);
    }
  };
  es.addEventListener("state", (m) => { state.lastMsg = Date.now(); $("#live").classList.add("on"); applyEngine(JSON.parse(m.data)); });
  es.addEventListener("check", (m) => {
    state.lastMsg = Date.now();
    const c = JSON.parse(m.data);
    const ul = $("#recentList");
    ul.insertAdjacentHTML("afterbegin", recentRow(c));
    while (ul.children.length > 30) ul.lastElementChild.remove();
  });
  es.addEventListener("event", (m) => {
    state.lastMsg = Date.now();
    if (handleEvent(JSON.parse(m.data), true)) refreshState();
  });
}
// Önce ucuz bir istekle oturumu sına: 401/429 ise giriş ekranı açılır, kör deneme yapılmaz
async function reopenStream(es) {
  if (state.es !== es || $("#app").hidden) return;
  try { await api("/api/state"); }
  catch (err) {
    $("#live").classList.remove("on"); state.lastPollOk = 0;
    if (err.message !== "401" && err.message !== "429")
      setTimeout(() => reopenStream(es), Math.min(30000, 2000 * 2 ** state.esRetry++));
    return;
  }
  if (state.es === es) connectStream();
}
function streamDead() { return !state.es || state.es.readyState === EventSource.CLOSED; }
window.addEventListener("online", () => { if (state.started && !$("#app").hidden && streamDead()) connectStream(); });
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && state.started && !$("#app").hidden) {
    if (streamDead()) connectStream(); else catchUp();
  }
});
function alertFound(e, noToast) {
  if (!noToast) toast(`@${e.username} ${e.kind === "dropped" ? "DÜŞTÜ" : "BOŞ"}!`);
  if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
  if ("Notification" in window && Notification.permission === "granted" && document.hidden) {
    const title = `@${e.username} alınabilir`, opts = { body: "Ad Avcısı", tag: e.username, data: { url: "/#found" } };
    // Android Chrome'da new Notification() yasak: servis çalışanı üzerinden göster
    if (navigator.serviceWorker) navigator.serviceWorker.ready.then((r) => r.showNotification(title, opts)).catch(() => {});
    else try { new Notification(title, opts); } catch {}
  }
}

/* ---------- yoklama yedeği ----------
   Cloudflare hızlı tüneli canlı akışı (SSE) resmi olarak desteklemiyor; akış 25 sn sessiz
   kalırsa 5 sn'de bir sorarak devam ederiz. Nokta yalnızca sunucu gerçekten cevap verirse yeşil. */
async function pollFallback() {
  if (Date.now() - state.lastMsg < 25000 || $("#app").hidden) return;
  const ok = (await refreshState()) && (await catchUp());
  if (ok) state.lastPollOk = Date.now();
  $("#live").classList.toggle("on", ok);
}

/* ---------- açılış ---------- */
function fixTabsTop() {
  document.documentElement.style.setProperty("--top-h", document.querySelector(".top").offsetHeight + "px");
}
async function boot() {
  try {
    const s = await api("/api/state");
    $("#offline").hidden = true; $("#app").hidden = false; $("#login").hidden = true;
    if (state.alertSince === null) state.alertSince = s.now || Date.now() / 1000;
    renderState(s); renderRecent(s.recent || []);
  } catch (err) {
    if (err.message === "401" || err.message === "429") return; // giriş ekranı gösterildi
    // Bilgisayar kapalı / tünel 502 / telefon çevrimdışı: boş ekran yerine bilgi + otomatik tekrar
    $("#app").hidden = true; $("#offline").hidden = false;
    const wait = Math.min(30000, 3000 * 2 ** state.bootRetry++);
    $("#offlineMsg").textContent = `Bilgisayara ulaşılamıyor (${err.message === "Failed to fetch" ? "bağlantı yok" : err.message}). ${Math.round(wait / 1000)} sn sonra tekrar denenecek.`;
    clearTimeout(boot._t); boot._t = setTimeout(boot, wait);
    return;
  }
  state.bootRetry = 0;
  fixTabsTop();
  setTab(TABS.includes(state.tab) ? state.tab : "found");
  try {
    const ev = await api("/api/events?limit=1");
    if (ev.length) state.lastEventId = Math.max(state.lastEventId, ev[0].id);
  } catch {}
  state.lastMsg = Date.now();
  connectStream();
  if (state.started) return; // yeniden girişte zamanlayıcılar ikinci kez kurulmasın
  state.started = true;
  window.addEventListener("resize", fixTabsTop);
  if (window.ResizeObserver) new ResizeObserver(fixTabsTop).observe(document.querySelector(".top"));
  setInterval(refreshState, 30000);
  setInterval(pollFallback, 5000);
  if ("Notification" in window && Notification.permission === "default") {
    document.addEventListener("click", () => Notification.requestPermission().catch(() => {}), { once: true });
  }
}
$("#offlineRetry").addEventListener("click", () => { state.bootRetry = 0; clearTimeout(boot._t); boot(); });
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
if (new URLSearchParams(location.search).get("giris") === "hata") $("#loginErr").hidden = false;
boot();
