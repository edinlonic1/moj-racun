// Run: $env:NODE_PATH=(npm root -g); node e2e/sweep.cjs
const { chromium } = require('playwright');
const fs = require('fs');

const BASE = process.env.BASE || 'http://localhost:4300';
const nav = fs.readFileSync(__dirname + '/../src/app/layout/nav.ts', 'utf8');
const routes = [...new Set([...nav.matchAll(/route: '([^']+)'/g)].map((m) => m[1]))];
const office = routes.filter((r) => !r.startsWith('/portal'));
const portal = routes.filter((r) => r.startsWith('/portal'));
const KEYRE =
  /\b(common|nav|status|enums|dashboard|clients|documents|grants|integrations|assistant|accounting|invoicing|banking|tasks|calendar|portal|tax|payroll|assets|reports|settings|admin|presentation|shell|notifications|activity|roles|brand)\.[a-zA-Z.]+/g;
const INPROGRESS = /^\/(tax|payroll|assets|reports)/;

const findings = [];
async function ctxFor(browser, userId, lang, theme, width) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  await ctx.addInitScript(
    ([userId, lang, theme]) => {
      if (!sessionStorage.getItem('qa-init')) {
        sessionStorage.setItem('qa-init', '1');
        localStorage.clear();
        localStorage.setItem('mojracun.lang', lang);
        localStorage.setItem('mojracun.theme', theme);
        localStorage.setItem('mojracun.session', JSON.stringify({ userId, officeId: 'o1', roadmap: true }));
      }
    },
    [userId, lang, theme],
  );
  return ctx;
}

async function visit(page, route, tag, checkOverflow) {
  const errs = [];
  const onC = (m) => m.type() === 'error' && errs.push('console: ' + m.text().slice(0, 200));
  const onP = (e) => errs.push('pageerror: ' + e.message.slice(0, 200));
  page.on('console', onC);
  page.on('pageerror', onP);
  await page.goto(BASE + route);
  await page
    .waitForSelector('.page, main', { timeout: 10000 })
    .catch(() => errs.push('no .page/main rendered'));
  await page.waitForTimeout(500);
  const info = await page.evaluate(() => ({
    text: document.body.innerText,
    overflow:
      document.scrollingElement.scrollWidth > innerWidth
        ? document.scrollingElement.scrollWidth
        : 0,
    url: location.pathname,
  }));
  page.off('console', onC);
  page.off('pageerror', onP);
  const keys = [...new Set(info.text.match(KEYRE) || [])].filter(
    (k) => !/\.(ba|com|org)$/.test(k) && !/^(dashboard|assets)\.$/.test(k),
  );
  const bucket = INPROGRESS.test(route) ? 'in-progress' : 'ok-scope';
  const push = (kind, detail) => findings.push({ bucket, route, tag, kind, detail });
  errs.forEach((e) => push('error', e));
  keys.forEach((k) => push('untranslated', k));
  if (checkOverflow && info.overflow) push('overflow', info.overflow + 'px');
  if (info.url !== route) push('redirected', info.url);
}

(async () => {
  const browser = await chromium.launch();
  for (const [lang, theme] of [
    ['bs-BA', 'light'],
    ['en-US', 'dark'],
    ['bs-BA', 'dark'],
    ['en-US', 'light'],
  ]) {
    const tag = `${lang}/${theme}`;
    const first = lang === 'bs-BA' && theme === 'light';
    // office, owner
    let ctx = await ctxFor(browser, 'u-owner', lang, theme, 1280);
    let page = await ctx.newPage();
    for (const r of office) await visit(page, r, tag + '@1280', first || theme === 'dark');
    await ctx.close();
    // portal as Emir, 1280 then 390
    for (const w of [1280, 390]) {
      ctx = await ctxFor(browser, 'u-client', lang, theme, w);
      page = await ctx.newPage();
      for (const r of portal) await visit(page, r, `${tag}@${w}`, w === 390 || first);
      await ctx.close();
    }
  }
  // RBAC
  const rb = [];
  let ctx = await ctxFor(browser, 'u-client', 'bs-BA', 'light', 1280);
  let page = await ctx.newPage();
  await page.goto(BASE + '/accounting/journal');
  await page.waitForTimeout(800);
  rb.push([
    'Emir /accounting/journal',
    new URL(page.url()).pathname,
    /^\/portal/.test(new URL(page.url()).pathname),
  ]);
  await ctx.close();
  ctx = await ctxFor(browser, 'u-acc', 'bs-BA', 'light', 1280);
  page = await ctx.newPage();
  await page.goto(BASE + '/integrations');
  await page.waitForTimeout(800);
  const p2 = new URL(page.url()).pathname;
  rb.push(['Lejla /integrations', p2, p2 !== '/integrations']);
  await ctx.close();
  await browser.close();

  const uniq = new Map();
  for (const f of findings) {
    const k = [f.bucket, f.kind, f.route, f.detail].join('|');
    if (!uniq.has(k)) uniq.set(k, { ...f, tags: new Set() });
    uniq.get(k).tags.add(f.tag);
  }
  for (const b of ['ok-scope', 'in-progress']) {
    console.log(`== ${b} ==`);
    const rows = [...uniq.values()].filter((f) => f.bucket === b);
    if (!rows.length) console.log('  (none)');
    rows.forEach((f) =>
      console.log(
        `  ${f.kind.padEnd(12)} ${f.route.padEnd(26)} ${f.detail}  [${[...f.tags].join(', ')}]`,
      ),
    );
  }
  console.log('== RBAC ==');
  rb.forEach(([n, u, ok]) => console.log(`  ${ok ? 'PASS' : 'FAIL'} ${n} -> ${u}`));
})();
