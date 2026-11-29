// Mede a abertura de conversas no TeamTalk como um usuário de celular.
//
// Executado pelo GitHub Actions contra `next start` (build de produção em
// modo demonstração, sem credenciais). Emula um Android de 390×844 com CPU 4×
// mais lenta e dois perfis de rede lenta. Para cada conversa, mede a partir
// do toque no item da lista:
//   - shell: cabeçalho do chat visível (abertura perceptível);
//   - historico: mensagens (ou estado vazio) visíveis no lugar do carregamento;
//   - rsc: duração da requisição de navegação ao servidor (?_rsc=), se houver;
//   - voltar: toque em "Voltar" até a lista estar visível de novo.
// Cada conversa é aberta duas vezes (1ª abertura e reabertura).
//
// Variáveis: PERF_URL (padrão http://localhost:3100), PERF_ROUNDS (padrão 2),
// PERF_OUT (JSON de saída), PERF_ENFORCE=1 para falhar fora das metas.
import { chromium } from "playwright";
import { appendFileSync, writeFileSync } from "node:fs";

const BASE = process.env.PERF_URL ?? "http://localhost:3100";
const ROUNDS = Number(process.env.PERF_ROUNDS ?? 2);
const BUDGET = { shell: 1000, historico: 2000 };

// Perfis no padrão do Chrome DevTools (latência de ida e volta, banda em bytes/s).
// `server`: atraso extra em cada resposta RSC, simulando o que o servidor local
// do CI não tem: função fria na Vercel + ida e volta do proxy ao Supabase Auth.
const SLOW_SERVER_MS = Number(process.env.PERF_SLOW_SERVER_MS ?? 800);
const PROFILES = [
  { name: "4G lento", latency: 150, down: (1.6 * 1024 * 1024) / 8, up: (750 * 1024) / 8, cpu: 4, server: 0 },
  { name: "3G", latency: 300, down: (780 * 1024) / 8, up: (330 * 1024) / 8, cpu: 4, server: 0 },
  { name: `4G lento + servidor lento (+${SLOW_SERVER_MS} ms)`, latency: 150, down: (1.6 * 1024 * 1024) / 8, up: (750 * 1024) / 8, cpu: 4, server: SLOW_SERVER_MS },
];

const median = (a) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return Math.round(s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2);
};
const p75 = (a) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  return Math.round(s[Math.min(s.length - 1, Math.ceil(s.length * 0.75) - 1)]);
};

async function measureProfile(browser, profile) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: "pt-BR",
    userAgent:
      "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36",
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: profile.latency,
    downloadThroughput: profile.down,
    uploadThroughput: profile.up,
  });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: profile.cpu });
  if (profile.server) {
    await page.route("**/*", async (route) => {
      if (route.request().headers()["rsc"] === "1") await new Promise((r) => setTimeout(r, profile.server));
      await route.fallback();
    });
  }

  // Requisições de navegação (RSC) feitas durante cada abertura.
  let rsc = [];
  page.on("requestfinished", (req) => {
    if (!req.url().includes("_rsc=") && !req.headers()["rsc"]) return;
    const t = req.timing();
    if (t.responseEnd > 0) rsc.push({ url: req.url(), ms: t.responseEnd, prefetch: !!req.headers()["next-router-prefetch"] });
  });

  // Login com uma conta de demonstração (Colaborador).
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle", timeout: 120_000 });
  await page.getByRole("button", { name: /Marcos Lima/ }).click();
  await page.waitForURL(/\/conversas$/, { timeout: 60_000 });
  const listLinks = page.locator('ul a[href^="/conversas/"]');
  await listLinks.first().waitFor({ state: "visible", timeout: 60_000 });
  const hrefs = (await listLinks.evaluateAll((as) => as.map((a) => a.getAttribute("href"))))
    .filter((h) => h && /^\/conversas\/[0-9a-f-]{36}$/.test(h))
    .slice(0, 3);
  if (!hrefs.length) throw new Error("Nenhuma conversa na lista de demonstração");

  const samples = [];
  for (let round = 1; round <= ROUNDS; round++) {
    for (const href of hrefs) {
      // Usuário olhando a lista antes de tocar (dá tempo aos prefetches).
      await page.waitForTimeout(1500);
      rsc = [];
      await page.evaluate((target) => {
        const w = window;
        const visible = (el) => !!el && el.getClientRects().length > 0;
        const p = { t0: performance.now(), shell: null, historico: null };
        w.__ttPerf = p;
        const check = () => {
          const head = document.querySelector(`a[href="${target}/detalhes"]`);
          if (p.shell === null && visible(head)) p.shell = performance.now() - p.t0;
          const section = head?.closest("section");
          const scroller = section?.querySelector(".tt-scroll");
          if (
            p.historico === null &&
            visible(scroller) &&
            scroller.children.length > 0 &&
            !scroller.querySelector('[role="status"], [data-skeleton]')
          ) {
            p.historico = performance.now() - p.t0;
          }
          if (p.shell !== null && p.historico !== null) obs.disconnect();
        };
        const obs = new MutationObserver(() => requestAnimationFrame(check));
        obs.observe(document.body, { subtree: true, childList: true, attributes: true });
        document.querySelector(`ul a[href="${target}"]`).click();
      }, href);
      await page.waitForFunction(() => window.__ttPerf?.shell !== null && window.__ttPerf?.historico !== null, null, {
        timeout: 30_000,
        polling: 50,
      });
      const open = await page.evaluate(() => window.__ttPerf);
      const nav = rsc.filter((r) => !r.prefetch && r.url.includes(href));

      // Voltar para a lista.
      await page.waitForTimeout(600);
      const back = await page.evaluate((target) => {
        return new Promise((resolve) => {
          const t0 = performance.now();
          const done = () => {
            const item = document.querySelector(`ul a[href="${target}"]`);
            if (item && item.getClientRects().length > 0) {
              obs.disconnect();
              resolve(performance.now() - t0);
            }
          };
          const obs = new MutationObserver(() => requestAnimationFrame(done));
          obs.observe(document.body, { subtree: true, childList: true, attributes: true });
          document.querySelector('section header a[aria-label="Voltar"]').click();
        });
      }, href);
      samples.push({ round, href, shell: open.shell, historico: open.historico, rsc: nav[0]?.ms ?? null, voltar: back });
      console.log(
        `[${profile.name}] rodada ${round} ${href.slice(-8)}: shell ${Math.round(open.shell)} ms · histórico ${Math.round(open.historico)} ms · rsc ${nav[0] ? Math.round(nav[0].ms) + " ms" : "—"} · voltar ${Math.round(back)} ms`,
      );
    }
  }
  await context.close();
  return samples;
}

const browser = await chromium.launch();
const results = {};
try {
  for (const profile of PROFILES) results[profile.name] = await measureProfile(browser, profile);
} finally {
  await browser.close();
}

const rows = [];
let failed = false;
for (const [name, samples] of Object.entries(results)) {
  for (const [label, filter] of [
    ["1ª abertura", (s) => s.round === 1],
    ["reabertura", (s) => s.round > 1],
  ]) {
    const set = samples.filter(filter);
    const pick = (k) => set.map((s) => s[k]).filter((v) => v !== null);
    const row = {
      perfil: name,
      caso: label,
      n: set.length,
      shell: median(pick("shell")),
      shellP75: p75(pick("shell")),
      historico: median(pick("historico")),
      historicoP75: p75(pick("historico")),
      rsc: median(pick("rsc")),
      voltar: median(pick("voltar")),
    };
    if (row.shellP75 > BUDGET.shell || row.historicoP75 > BUDGET.historico) failed = true;
    rows.push(row);
  }
}

const fmt = (v) => (v === null ? "—" : `${v} ms`);
const table = [
  "| Rede | Caso | n | Abertura perceptível (mediana · p75) | Histórico visível (mediana · p75) | Requisição RSC | Voltar |",
  "|---|---|---|---|---|---|---|",
  ...rows.map(
    (r) =>
      `| ${r.perfil} | ${r.caso} | ${r.n} | ${fmt(r.shell)} · ${fmt(r.shellP75)} | ${fmt(r.historico)} · ${fmt(r.historicoP75)} | ${fmt(r.rsc)} | ${fmt(r.voltar)} |`,
  ),
].join("\n");

console.log("\n" + table + "\n");
console.log(`Metas (p75): abertura < ${BUDGET.shell} ms · histórico < ${BUDGET.historico} ms`);
if (process.env.PERF_OUT) writeFileSync(process.env.PERF_OUT, JSON.stringify({ rows, results }, null, 2));
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    `### Abertura de conversas (Android 390×844, CPU 4×)\n\n${table}\n\nMetas (p75): abertura < ${BUDGET.shell} ms · histórico < ${BUDGET.historico} ms\n`,
  );
}
if (failed && process.env.PERF_ENFORCE === "1") {
  console.error("Fora das metas de desempenho.");
  process.exit(1);
}
