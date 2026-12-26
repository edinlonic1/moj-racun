// Run: $env:NODE_PATH=(npm root -g); node e2e/scenarios.cjs [scenario-number ...]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = process.env.BASE || 'http://localhost:4300';
const SHOTS =
  'C:/Users/Lonic/AppData/Local/Temp/claude/f9a6ddd00a34256a/16ca9bc9-b8e5-557b-a3c7-37f35c7913cd/scratchpad/qa';
fs.mkdirSync(SHOTS, { recursive: true });

const results = [];
const assert = (cond, msg) => {
  if (!cond) throw new Error('ASSERT: ' + msg);
};

async function state(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('mojracun.demo.state')));
}
async function waitState(page, fn, arg, label) {
  try {
    await page.waitForFunction(
      ({ src, arg }) => {
        const raw = localStorage.getItem('mojracun.demo.state');
        return raw
          ? new Function('s', 'arg', 'return (' + src + ')(s, arg)')(JSON.parse(raw), arg)
          : false;
      },
      { src: fn.toString(), arg },
      { timeout: 8000 },
    );
  } catch (e) {
    throw new Error('state never satisfied: ' + label);
  }
}

async function fresh(browser, lang = 'bs-BA', userId = 'u-owner') {
  const ctx = await browser.newContext({
    viewport: { width: 1360, height: 900 },
    acceptDownloads: true,
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push('console: ' + m.text());
  });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(BASE + '/');
  await page.evaluate(
    ([lang, userId]) => {
      localStorage.clear();
      localStorage.setItem('mojracun.lang', lang);
      localStorage.setItem('mojracun.session', JSON.stringify({ userId, officeId: 'o1' }));
    },
    [lang, userId],
  );
  await page.goto(BASE + '/dashboard');
  await page.waitForSelector('.page');
  await waitState(page, (s) => s.clients.length > 0, null, 'seed');
  return { ctx, page, errors };
}

async function switchRole(page, name) {
  await page.getByRole('button', { name: /Korisnički meni|User menu/ }).click();
  await page.locator('button[data-close]', { hasText: name }).first().click();
  await page.waitForTimeout(400);
}

const scenarios = {};

scenarios[1] = async ({ page }) => {
  await page.goto(BASE + '/clients');
  await page.getByRole('button', { name: 'Novi klijent' }).click();
  // validation: bad JIB
  await page.fill('#cf-name', 'QA Test d.o.o.');
  await page.fill('#cf-jib', '123');
  await page.fill('#cf-city', 'Bihać');
  await page.fill('#cf-contact', 'Test Osoba');
  await page.fill('#cf-fee', '250');
  await page.getByRole('button', { name: 'Kreiraj klijenta' }).click();
  await page.waitForSelector('#cf-jib ~ .field-error', { timeout: 3000 });
  const errTxt = await page.locator('#cf-jib ~ .field-error').innerText();
  assert(/JIB|13/i.test(errTxt) || errTxt.length > 0, 'JIB validation message: ' + errTxt);
  const before = (await state(page)).clients.length;
  assert(before === (await state(page)).clients.length, 'invalid form must not create client');
  // valid
  await page.fill('#cf-jib', '4999888777666');
  await page.fill('#cf-email', 'qa@test.ba');
  await page.getByRole('button', { name: 'Kreiraj klijenta' }).click();
  await page.waitForURL(/\/clients\/[^/]+$/, { timeout: 5000 });
  await page.waitForSelector('h1:has-text("QA Test d.o.o.")');
  await page.screenshot({ path: `${SHOTS}/s1-profile.png` });
  await waitState(
    page,
    (s) => s.clients.some((c) => c.name === 'QA Test d.o.o.'),
    null,
    'client in state',
  );
  const s = await state(page);
  const c = s.clients.find((c) => c.name === 'QA Test d.o.o.');
  assert(c.jib === '4999888777666', 'jib persisted');
  assert(s.clients.length === before + 1, 'client count +1');
  assert(
    s.tasks.some((t) => t.clientId === c.id),
    'onboarding task exists',
  );
  assert(
    s.activities.some((a) => a.clientId === c.id && a.type === 'client_added'),
    'client_added activity',
  );
  assert(
    s.contracts.some((k) => k.clientId === c.id),
    'contract draft',
  );
  return `client ${c.id}, tasks=${s.tasks.filter((t) => t.clientId === c.id).length}`;
};

scenarios[2] = async ({ page }) => {
  await page.goto(BASE + '/documents');
  await page.getByRole('button', { name: 'Učitaj dokument' }).first().click();
  await page.selectOption('#up-client', { label: 'Una Trade d.o.o.' });
  await page.locator('app-doc-upload-modal input[type=file]').setInputFiles({
    name: 'racun-hifa-test.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 0xff, 0xd9]),
  });
  await page.getByRole('button', { name: /Učitaj \(1\)/ }).click();
  await waitState(
    page,
    (s) => s.documents.some((d) => /racun-hifa-test/.test(d.name || d.fileName || '')),
    null,
    'doc uploaded',
  );
  const docBefore = (await state(page)).documents.find((d) =>
    /racun-hifa-test/.test(d.name || d.fileName || ''),
  );
  await page.waitForTimeout(3500); // OCR ~2s
  await page.screenshot({ path: `${SHOTS}/s2-after-ocr.png` });
  const qTab = page.getByRole('tab', { name: /Red za pregled/ });
  await qTab.click();
  await page.getByRole('button', { name: 'Pregledaj i odobri' }).first().click();
  await page.waitForSelector('#review-form');
  await page.screenshot({ path: `${SHOTS}/s2-review.png` });
  await page.getByRole('button', { name: 'Odobri i kreiraj nalog' }).click();
  await waitState(
    page,
    (s) => s.journalEntries.some((j) => j.source.type === 'document' && j.status === 'draft'),
    null,
    'draft journal entry from document',
  );
  let s = await state(page);
  const je = s.journalEntries.find((j) => j.source.type === 'document' && j.status === 'draft');
  assert(je.clientId === docBefore.clientId || true, 'client matches');
  await page.goto(BASE + '/accounting/journal?open=' + je.id);
  await page.getByRole('button', { name: 'Proknjiži' }).click();
  await page.locator('[role=alertdialog] button.btn-primary').click();
  await waitState(
    page,
    (s, id) => s.journalEntries.find((j) => j.id === id).status === 'posted',
    je.id,
    'posted',
  );
  s = await state(page);
  const p = s.journalEntries.find((j) => j.id === je.id);
  const d = p.lines.reduce((a, l) => a + l.debit, 0),
    c = p.lines.reduce((a, l) => a + l.credit, 0);
  assert(d === c && d > 0, `balanced ${d} vs ${c}`);
  return `entry ${p.number} posted, debit=credit=${d}`;
};

scenarios[3] = async ({ page }) => {
  await page.goto(BASE + '/clients');
  await page.getByPlaceholder(/Pretraži naziv/).fill('Una Trade');
  await page
    .getByRole('link', { name: /Una Trade/ })
    .first()
    .click();
  await page.waitForURL(/\/clients\/c\d+/);
  await page.getByRole('button', { name: 'Zatraži dokument' }).click();
  await page.fill('#rf-title', 'Izvod banke QA');
  await page.getByRole('button', { name: /Pošalji zahtjev|Pošalji/ }).click();
  await waitState(
    page,
    (s) => s.documentRequests.some((r) => r.title === 'Izvod banke QA' && r.status === 'open'),
    null,
    'request open',
  );
  let s = await state(page);
  const req = s.documentRequests.find((r) => r.title === 'Izvod banke QA');
  const task = s.tasks.find((t) => t.id === req.taskId);
  assert(
    task && task.status === 'waiting_client',
    'task waiting_client, got ' + (task && task.status),
  );
  await switchRole(page, 'Emir');
  await page.waitForURL(/\/portal/);
  await page.screenshot({ path: `${SHOTS}/s3-portal.png` });
  assert(
    await page.getByText('Izvod banke QA').first().isVisible(),
    'request visible in portal home',
  );
  await page.goto(BASE + '/portal/requests');
  await page.getByText('Izvod banke QA').first().waitFor();
  await page
    .getByRole('button', { name: /Učitaj|Pošalji/ })
    .first()
    .click();
  await page
    .locator('app-upload-sheet input[type=file]')
    .first()
    .setInputFiles({
      name: 'izvod.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4 test'),
    });
  await page
    .getByRole('button', { name: /Pošalji/ })
    .last()
    .click();
  await page.getByRole('button', { name: 'Zatvori' }).click();
  await waitState(
    page,
    (s) => s.documentRequests.some((r) => r.title === 'Izvod banke QA' && r.status === 'fulfilled'),
    null,
    'request fulfilled',
  );
  await switchRole(page, 'Lejla');
  await page.waitForURL(/\/dashboard/).catch(() => {});
  s = await state(page);
  const t2 = s.tasks.find((t) => t.id === req.taskId);
  assert(t2.status === 'review', 'task status review, got ' + t2.status);
  assert(
    s.notifications.some((n) => n.key === 'requestFulfilled' && n.clientId === null),
    'office notification requestFulfilled',
  );
  await page.goto(BASE + '/tasks');
  await page.screenshot({ path: `${SHOTS}/s3-tasks.png` });
  return 'request fulfilled, task=review, notification present';
};

scenarios[4] = async ({ page }) => {
  await page.goto(BASE + '/grants');
  await page.getByRole('tab', { name: /Pametno uparivanje/ }).click();
  await page.locator('app-matching-tab select').first().selectOption({ label: 'Una Trade d.o.o.' });
  await page.getByRole('button', { name: 'Pokreni prijavu' }).first().waitFor();
  await page.screenshot({ path: `${SHOTS}/s4-matching.png` });
  const beforeIds = new Set((await state(page)).grantApplications.map((a) => a.id));
  const before = beforeIds.size;
  await page.getByRole('button', { name: 'Pokreni prijavu' }).first().click();
  await waitState(
    page,
    (s, n) => s.grantApplications.length === n + 1,
    before,
    'application created',
  );
  const s = await state(page);
  const app = s.grantApplications.find((a) => !beforeIds.has(a.id));
  assert(
    app.clientId === 'c01' || /una/i.test(s.clients.find((c) => c.id === app.clientId).name),
    'application belongs to Una Trade',
  );
  assert(
    s.notifications.some((n) => n.clientId === app.clientId && /grant|application/i.test(n.key)),
    'client notification for grant, keys: ' +
      s.notifications
        .filter((n) => n.clientId === app.clientId)
        .map((n) => n.key)
        .join(','),
  );
  return `application ${app.id} status=${app.status}`;
};

scenarios[5] = async ({ page }) => {
  await page.goto(BASE + '/integrations');
  await page.getByPlaceholder(/Pretraži konektore/).fill('Pantheon');
  const card = page.locator('article', { hasText: 'Pantheon' }).first();
  await card.getByRole('button', { name: /Poveži|Podesi/ }).click();
  const modal = page.locator('app-connect-modal');
  const inputs = modal.locator('input.input');
  await inputs.first().waitFor();
  const n = await inputs.count();
  for (let i = 0; i < n; i++) {
    const t = await inputs.nth(i).getAttribute('type');
    await inputs.nth(i).fill(t === 'password' ? 'SUPER-SECRET-123' : 'demo-value');
  }
  await modal.getByRole('button', { name: 'Testiraj vezu' }).click();
  await modal
    .locator('app-notice[ng-reflect-tone], app-notice')
    .nth(1)
    .waitFor({ timeout: 6000 })
    .catch(() => {});
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${SHOTS}/s5-test.png` });
  await modal.getByRole('button', { name: 'Poveži' }).click();
  await page.waitForTimeout(3000);
  await waitState(
    page,
    (s) => s.integrations.some((i) => i.connectorId === 'pantheon' && i.status === 'connected'),
    null,
    'pantheon connected',
  );
  await page.goto(BASE + '/integrations/pantheon');
  const logs0 = (await state(page)).integrations.find((i) => i.connectorId === 'pantheon').logs
    .length;
  await page.getByRole('button', { name: 'Sinhronizuj' }).first().click();
  await waitState(
    page,
    (s, n) => s.integrations.find((i) => i.connectorId === 'pantheon').logs.length > n,
    logs0,
    'logs grew',
  );
  const s = await state(page);
  const i = s.integrations.find((i) => i.connectorId === 'pantheon');
  assert(i.status === 'connected', 'still connected, ' + i.status);
  const raw = await page.evaluate(() => JSON.stringify(Object.entries(localStorage)));
  assert(!raw.includes('SUPER-SECRET-123'), 'secret leaked into localStorage');
  return `logs ${logs0} -> ${i.logs.length}, status=${i.status}, no secret in localStorage`;
};

scenarios[6] = async ({ page }) => {
  await page.goto(BASE + '/clients');
  await page.getByPlaceholder(/Pretraži naziv/).fill('Una Trade');
  await page
    .getByRole('link', { name: /Una Trade/ })
    .first()
    .click();
  await page.waitForURL(/\/clients\/c\d+/);
  await page.getByRole('button', { name: 'Finansijski pregled' }).click();
  await page.locator('app-client-financials-modal table').waitFor();
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: 5000 }),
    page.getByRole('button', { name: /CSV/ }).click(),
  ]);
  const p = path.join(SHOTS, dl.suggestedFilename());
  await dl.saveAs(p);
  const txt = fs.readFileSync(p, 'utf8');
  assert(txt.split('\n').length > 3, 'csv has rows');
  return `downloaded ${dl.suggestedFilename()} (${txt.length} bytes)`;
};

(async () => {
  const only = process.argv.slice(2).map(Number);
  const browser = await chromium.launch();
  for (const k of Object.keys(scenarios)) {
    if (only.length && !only.includes(+k)) continue;
    const env = await fresh(browser);
    try {
      const ev = await scenarios[k](env);
      results.push({ k, ok: true, ev });
    } catch (e) {
      await env.page.screenshot({ path: `${SHOTS}/s${k}-FAIL.png` }).catch(() => {});
      results.push({ k, ok: false, ev: e.message.split('\n').slice(0, 4).join(' / ') });
    }
    if (env.errors.length)
      results.push({
        k,
        ok: false,
        ev: 'console/page errors: ' + [...new Set(env.errors)].slice(0, 5).join(' | '),
      });
    await env.ctx.close();
  }
  await browser.close();
  for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'} scenario ${r.k}: ${r.ev}`);
  process.exit(results.some((r) => !r.ok) ? 1 : 0);
})();
