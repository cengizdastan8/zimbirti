import { createServer } from "node:http";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawn } from "node:child_process";

const root = resolve("out");
const storageKey = "tekpanel:phase1:messages";

const mimeTypes = new Map([
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".svg", "image/svg+xml"],
  [".png", "image/png"],
  [".ico", "image/x-icon"],
]);

function serveStatic() {
  const server = createServer((request, response) => {
    const requestUrl = new URL(request.url ?? "/", "http://127.0.0.1");
    const pathname = decodeURIComponent(requestUrl.pathname) === "/"
      ? "/index.html"
      : decodeURIComponent(requestUrl.pathname);

    try {
      const filePath = join(root, pathname);
      const body = readFileSync(filePath);
      const ext = filePath.slice(filePath.lastIndexOf("."));
      response.writeHead(200, {
        "content-type": mimeTypes.get(ext) ?? "application/octet-stream",
      });
      response.end(body);
    } catch {
      response.writeHead(404, { "content-type": "text/plain" });
      response.end("not found");
    }
  });

  return new Promise((resolveServer) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      resolveServer({
        close: () => new Promise((resolveClose) => server.close(resolveClose)),
        url: `http://127.0.0.1:${address.port}`,
      });
    });
  });
}

const sleep = (ms) => new Promise((resolveSleep) => setTimeout(resolveSleep, ms));

async function fetchJson(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${url}`);
  return response.json();
}

async function waitForBrowser(debugPort) {
  const deadline = Date.now() + 12000;
  while (Date.now() < deadline) {
    try {
      return await fetchJson(`http://127.0.0.1:${debugPort}/json/version`);
    } catch {
      await sleep(200);
    }
  }
  throw new Error("Chrome debug endpoint did not start.");
}

function connectCdp(wsUrl) {
  const socket = new WebSocket(wsUrl);
  let nextId = 1;
  const pending = new Map();

  socket.addEventListener("message", (event) => {
    const message = JSON.parse(String(event.data));
    if (message.id && pending.has(message.id)) {
      const handlers = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) handlers.reject(new Error(message.error.message));
      else handlers.resolve(message.result);
    }
  });

  return new Promise((resolveConnection, rejectConnection) => {
    socket.addEventListener("open", () => {
      resolveConnection({
        send(method, params = {}) {
          const id = nextId++;
          socket.send(JSON.stringify({ id, method, params }));
          return new Promise((resolvePending, reject) => {
            pending.set(id, { resolve: resolvePending, reject });
          });
        },
        close() {
          socket.close();
        },
      });
    });
    socket.addEventListener("error", rejectConnection);
  });
}

async function openBrowser(url) {
  const debugPort = 9333 + Math.floor(Math.random() * 400);
  const userDataDir = mkdtempSync(join(tmpdir(), "pofuduk-web-smoke-"));
  const chromeCandidates = [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  ];
  const chromePath = chromeCandidates.find((candidate) => {
    try {
      readFileSync(candidate);
      return true;
    } catch {
      return false;
    }
  });
  if (!chromePath) throw new Error("Chrome or Edge not found for smoke test.");

  const browser = spawn(chromePath, [
    "--headless=new",
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${userDataDir}`,
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    "about:blank",
  ], { stdio: "ignore" });

  await waitForBrowser(debugPort);
  const target = await fetchJson(`http://127.0.0.1:${debugPort}/json/new?${url}`, {
    method: "PUT",
  });
  const cdp = await connectCdp(target.webSocketDebuggerUrl);

  return {
    cdp,
    async close() {
      cdp.close();
      browser.kill();
      await sleep(500);
      for (let attempt = 0; attempt < 5; attempt++) {
        try {
          rmSync(userDataDir, { force: true, recursive: true });
          return;
        } catch {
          await sleep(500);
        }
      }
    },
  };
}

async function main() {
  const server = await serveStatic();
  const browser = await openBrowser(server.url);
  const { cdp } = browser;

  try {
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      deviceScaleFactor: 2,
      height: 844,
      mobile: true,
      width: 390,
    });

    const evaluate = async (expression) => {
      const result = await cdp.send("Runtime.evaluate", {
        awaitPromise: true,
        expression,
        returnByValue: true,
      });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
      return result.result.value;
    };

    const reloadPage = async () => {
      await cdp.send("Page.reload", { ignoreCache: true });
      await sleep(1000);
    };

    await cdp.send("Page.navigate", { url: server.url });
    await sleep(1200);
    await evaluate("localStorage.clear(); true");
    await reloadPage();

    const initial = await evaluate(`({
      hasBrand: document.body.innerText.includes('Single') && document.body.innerText.includes('Panel'),
      hasSearch: Boolean(document.querySelector('.yum-search input')),
      hasThreeTabs: ['Inbox', 'Stats', 'Channels'].every((label) => document.body.innerText.includes(label)),
      hasNoLegacyClutter: !document.body.innerText.includes('Gun ozeti') && !document.body.innerText.includes('Otomasyon'),
      isDark: getComputedStyle(document.querySelector('.yum-screen')).backgroundColor === 'rgb(5, 7, 10)',
      hasNoOverflow: document.documentElement.scrollWidth <= document.documentElement.clientWidth
    })`);

    const neutralLegacyOutlines = await evaluate(`(() => {
      const probe = document.createElement('article');
      probe.className = 'platform-card';
      probe.dataset.source = 'WhatsApp';
      document.body.appendChild(probe);
      const borderColor = getComputedStyle(probe).borderColor;
      const sourceStripe = getComputedStyle(probe, '::before').display;
      probe.remove();
      return { borderColor, sourceStripe };
    })()`);

    const messages = [
      {
        id: "native-whatsapp-1",
        sourceApp: "WhatsApp",
        sourcePackage: "com.whatsapp",
        senderName: "Cem Usta",
        messageText: "Randevu var mi? Yarin ogleden sonra musaitseniz gelmek istiyorum.",
        receivedAt: new Date().toISOString(),
        captureMethod: "notification",
        status: "new",
        priority: "high",
      },
      {
        id: "native-whatsapp-2",
        sourceApp: "WhatsApp",
        sourcePackage: "com.whatsapp",
        senderName: "Cem Usta",
        messageText: "Saat 15 uygun olur mu?",
        receivedAt: new Date(Date.now() - 1800000).toISOString(),
        captureMethod: "notification",
        status: "new",
        priority: "medium",
      },
      {
        id: "native-instagram-1",
        sourceApp: "Instagram",
        sourcePackage: "com.instagram.android",
        senderName: "Derya",
        messageText: "Fiyat alabilir miyim?",
        receivedAt: new Date(Date.now() - 3600000).toISOString(),
        captureMethod: "notification",
        status: "new",
        priority: "medium",
      },
      {
        id: "native-facebook-1",
        sourceApp: "Facebook",
        sourcePackage: "com.facebook.orca",
        senderName: "Murat",
        messageText: "Adres nerede?",
        receivedAt: new Date(Date.now() - 7200000).toISOString(),
        captureMethod: "notification",
        status: "new",
        priority: "medium",
      },
    ];

    await evaluate(`localStorage.setItem('${storageKey}', ${JSON.stringify(JSON.stringify(messages))}); true`);
    await reloadPage();

    const seeded = await evaluate(`({
      rowCount: document.querySelectorAll('.yum-conversation-row').length,
      hasMessages: ['Cem Usta', 'Derya', 'Murat'].every((name) => document.body.innerText.includes(name)),
      hasChannelBadges: document.querySelectorAll('.yum-source-badge').length === 3,
      sourceDotCount: document.querySelectorAll('.yum-app-dot').length,
      hasNoConversationIcons: document.querySelectorAll('.yum-conversation-row img').length === 0,
      sourceDotColors: Array.from(document.querySelectorAll('.yum-app-dot')).map((dot) => getComputedStyle(dot).backgroundColor),
      searchFilterGap: document.querySelector('.yum-search input')?.getBoundingClientRect().bottom < document.querySelector('.yum-channel-filters button')?.getBoundingClientRect().top,
      searchHasSingleFrame: getComputedStyle(document.querySelector('.yum-search')).borderTopWidth === '0px' && getComputedStyle(document.querySelector('.yum-search')).backgroundColor === 'rgba(0, 0, 0, 0)',
      hasNoOverflow: document.documentElement.scrollWidth <= document.documentElement.clientWidth
    })`);
    const portraitCapture = await cdp.send("Page.captureScreenshot", { format: "png" });
    writeFileSync(resolve("out", "pofuduk-portrait.png"), Buffer.from(portraitCapture.data, "base64"));

    const searched = await evaluate(`(() => {
      const input = document.querySelector('.yum-search input');
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, 'Derya');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    await sleep(300);
    const searchResult = await evaluate(`({
      searched: ${JSON.stringify(searched)},
      rowCount: document.querySelectorAll('.yum-conversation-row').length,
      hasDerya: document.body.innerText.includes('Derya'),
      hasNoCem: !document.body.innerText.includes('Cem Usta')
    })`);

    const filterColors = await evaluate(`(async () => {
      const buttons = Array.from(document.querySelectorAll('.yum-channel-filters button'));
      const colors = [];
      for (const button of buttons) {
        button.click();
        await new Promise((resolve) => setTimeout(resolve, 30));
        colors.push(getComputedStyle(button).backgroundColor);
      }
      buttons[0]?.click();
      return colors;
    })()`);

    await evaluate(`(() => {
      const input = document.querySelector('.yum-search input');
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, '');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    await sleep(200);
    await evaluate(`document.querySelector('.yum-conversation-row')?.click(); true`);
    await sleep(300);

    const detail = await evaluate(`({
      hasBack: Boolean(document.querySelector('button[aria-label="Back"]')),
      hasStatus: Boolean(document.querySelector('.yum-status-button')),
      quickReplyCount: document.querySelectorAll('.yum-quick-replies button').length,
      hasComposer: Boolean(document.querySelector('.yum-composer input')),
      hasNoOverflow: document.documentElement.scrollWidth <= document.documentElement.clientWidth
    })`);

    await evaluate(`(() => {
      document.querySelector('.yum-status-button')?.click();
      return true;
    })()`);
    await sleep(150);
    await evaluate(`(() => {
      Array.from(document.querySelectorAll('.yum-status-menu button')).find((button) => button.innerText.includes('Open'))?.click();
      document.querySelector('.yum-quick-replies button')?.click();
      return true;
    })()`);
    await sleep(300);
    const detailEdited = await evaluate(`({
      draftFilled: Boolean(document.querySelector('.yum-composer input')?.value),
      storedStatus: JSON.parse(localStorage.getItem('${storageKey}') || '[]')[0]?.status
    })`);

    await evaluate(`document.querySelector('button[aria-label="Back"]')?.click(); true`);
    await sleep(200);
    await evaluate(`Array.from(document.querySelectorAll('.yum-bottom-nav button')).find((button) => button.innerText.includes('Stats'))?.click(); true`);
    await sleep(200);
    const stats = await evaluate(`({
      cardCount: document.querySelectorAll('.yum-stat-grid article').length,
      hasPriority: Boolean(document.querySelector('.yum-section-label')),
      hasNoOverflow: document.documentElement.scrollWidth <= document.documentElement.clientWidth
    })`);

    await evaluate(`Array.from(document.querySelectorAll('.yum-bottom-nav button')).find((button) => button.innerText.includes('Channels'))?.click(); true`);
    await sleep(200);
    const channels = await evaluate(`(() => {
      const first = document.querySelector('.yum-channel-row[data-package="com.whatsapp"]');
      const before = first?.getAttribute('aria-pressed');
      first?.click();
      return {
        before,
        rowCount: document.querySelectorAll('.yum-channel-row').length,
        firstPackage: first?.getAttribute('data-package'),
        hasScan: document.body.innerText.includes('Add channel'),
        hasNoOverflow: document.documentElement.scrollWidth <= document.documentElement.clientWidth
      };
    })()`);
    await sleep(250);
    await evaluate(`Array.from(document.querySelectorAll('button')).find((button) => (button.textContent || '').includes('Add channel'))?.click(); true`);
    await sleep(300);
    const picker = await evaluate(`(() => {
      const rows = Array.from(document.querySelectorAll('.yum-picker-row'));
      const whatsapp = document.querySelector('.yum-picker-row[data-package="com.whatsapp"]');
      const before = whatsapp?.getAttribute('aria-pressed');
      whatsapp?.click();
      return {
        hasDialog: Boolean(document.querySelector('.yum-picker-sheet[role="dialog"]')),
        rowCount: rows.length,
        firstPackage: rows[0]?.getAttribute('data-package'),
        firstCount: rows[0]?.querySelector('small')?.textContent,
        before,
        hasNoOverflow: document.documentElement.scrollWidth <= document.documentElement.clientWidth
      };
    })()`);
    const pickerCapture = await cdp.send("Page.captureScreenshot", { format: "png" });
    writeFileSync(resolve("out", "singlepanel-channel-picker.png"), Buffer.from(pickerCapture.data, "base64"));
    await sleep(250);
    const channelToggle = await evaluate(`({
      changed: document.querySelector('.yum-picker-row[data-package="com.whatsapp"]')?.getAttribute('aria-pressed') !== ${JSON.stringify(picker.before)}
    })`);

    await cdp.send("Emulation.setDeviceMetricsOverride", {
      deviceScaleFactor: 2,
      height: 390,
      mobile: true,
      width: 844,
    });
    await reloadPage();
    const landscape = await evaluate(`({
      hasNoOverflow: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      navVisible: Boolean(document.querySelector('.yum-bottom-nav')),
      screenHeight: document.querySelector('.yum-screen')?.getBoundingClientRect().height,
      viewportHeight: window.innerHeight
    })`);
    const landscapeCapture = await cdp.send("Page.captureScreenshot", { format: "png" });
    writeFileSync(resolve("out", "pofuduk-landscape.png"), Buffer.from(landscapeCapture.data, "base64"));

    await evaluate(`localStorage.setItem('${storageKey}', '{bad json'); true`);
    await reloadPage();
    const corruptedStorageFallback = await evaluate(`({
      storedCount: JSON.parse(localStorage.getItem('${storageKey}') || '[]').length,
      hasBrand: document.body.innerText.includes('Single') && document.body.innerText.includes('Panel'),
      hasNoOverflow: document.documentElement.scrollWidth <= document.documentElement.clientWidth
    })`);

    const result = {
      channelToggle,
      channels,
      corruptedStorageFallback,
      detail,
      detailEdited,
      initial,
      landscape,
      neutralLegacyOutlines,
      picker,
      searchResult,
      seeded,
      filterColors,
      stats,
    };

    const assertions = [
      initial.hasBrand,
      initial.hasSearch,
      initial.hasThreeTabs,
      initial.hasNoLegacyClutter,
      initial.isDark,
      initial.hasNoOverflow,
      neutralLegacyOutlines.borderColor === 'rgba(255, 255, 255, 0.1)',
      neutralLegacyOutlines.sourceStripe === 'none',
      seeded.rowCount === 3,
      seeded.hasMessages,
      seeded.hasChannelBadges,
      seeded.sourceDotCount === 3,
      seeded.hasNoConversationIcons,
      JSON.stringify(seeded.sourceDotColors) === JSON.stringify(['rgb(37, 211, 102)', 'rgb(225, 48, 108)', 'rgb(24, 119, 242)']),
      seeded.searchFilterGap,
      seeded.searchHasSingleFrame,
      seeded.hasNoOverflow,
      JSON.stringify(filterColors) === JSON.stringify(['rgb(24, 119, 242)', 'rgb(37, 211, 102)', 'rgb(225, 48, 108)', 'rgb(24, 119, 242)']),
      searchResult.searched,
      searchResult.rowCount === 1,
      searchResult.hasDerya,
      searchResult.hasNoCem,
      detail.hasBack,
      detail.hasStatus,
      detail.quickReplyCount === 3,
      detail.hasComposer,
      detail.hasNoOverflow,
      detailEdited.draftFilled,
      detailEdited.storedStatus === "follow_up",
      stats.cardCount === 3,
      stats.hasPriority,
      stats.hasNoOverflow,
      channels.rowCount >= 3,
      channels.firstPackage === 'com.whatsapp',
      channels.hasScan,
      channels.hasNoOverflow,
      picker.hasDialog,
      picker.rowCount >= 7,
      picker.firstPackage === 'com.whatsapp',
      picker.firstCount === '2 messages',
      picker.before === 'false',
      picker.hasNoOverflow,
      channelToggle.changed,
      landscape.hasNoOverflow,
      landscape.navVisible,
      Math.abs(landscape.screenHeight - landscape.viewportHeight) <= 1,
      corruptedStorageFallback.storedCount === 0,
      corruptedStorageFallback.hasBrand,
      corruptedStorageFallback.hasNoOverflow,
    ];

    if (assertions.some((value) => !value)) {
      console.log(JSON.stringify(result, null, 2));
      throw new Error("Web smoke assertion failed.");
    }

    console.log(JSON.stringify(result, null, 2));
  } finally {
    await browser.close();
    await server.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
