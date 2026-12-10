// Test cap-coadă în browser: node e2e/smoke.mjs [url] [folder capturi]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const URL = process.argv[2] || 'http://localhost:4173/';
const OUT = process.argv[3] || 'test-results';
const assert = (c, m) => {
  if (!c) throw new Error('EȘEC: ' + m);
  console.log('✓ ' + m);
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: Number(process.env.DSF || 1) });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

await page.goto(URL);
await page.getByRole('button', { name: '+ Tablou nou' }).click();
await page.waitForSelector('g[data-rail-id]');
assert((await page.locator('g[data-rail-id]').count()) === 2, 'proiect nou cu 2 rânduri');

// Tragere RCD pe primul rând, la început
const rail = page.locator('g[data-rail-id] .rail-area').first();
const rb = await rail.boundingBox();
const lib = await page.locator('[data-family="rcd"]').boundingBox();
await page.mouse.move(lib.x + lib.width / 2, lib.y + lib.height / 2);
await page.mouse.down();
await page.mouse.move(rb.x + 60, rb.y + 100, { steps: 8 });
await page.mouse.move(rb.x + 40, rb.y + 100, { steps: 4 });
await page.mouse.up();
assert((await page.locator('g.device').count()) === 1, 'RCD tras pe șină');

// Clic pe MCB de 4 ori → se pun în primele locuri libere
for (let i = 0; i < 4; i++) await page.locator('[data-family="mcb"]').click();
assert((await page.locator('g.device').count()) === 5, 'adăugare prin clic');

// Editare nume circuit + cod
await page.getByPlaceholder('ex. Prize bucătărie').fill('Iluminat');
await page.getByPlaceholder('scris de tine').first().fill('ABC-123');
// Schimb curentul în 10A
await page.locator('label.field', { hasText: 'Curent nominal' }).locator('select').selectOption('10');

// SPD pe rândul 2 prin tragere
const rail2 = await page.locator('g[data-rail-id] .rail-area').nth(1).boundingBox();
const spd = await page.locator('[data-family="spd"]').boundingBox();
await page.mouse.move(spd.x + spd.width / 2, spd.y + spd.height / 2);
await page.mouse.down();
await page.mouse.move(rail2.x + 200, rail2.y + 100, { steps: 10 });
await page.mouse.up();
assert((await page.locator('g.device').count()) === 6, 'SPD pe rândul 2');

// Mutare: tragem primul MCB de pe rândul 1 pe rândul 2
const firstMcb = page.locator('g[data-rail-id]').first().locator('g.device').nth(1);
const mb = await firstMcb.boundingBox();
await page.mouse.move(mb.x + mb.width / 2, mb.y + 60);
await page.mouse.down();
await page.mouse.move(rail2.x + 20, rail2.y + 100, { steps: 10 });
await page.mouse.up();
assert((await page.locator('g[data-rail-id]').nth(1).locator('g.device').count()) === 2, 'mutare între rânduri');

// Ștergere + anulare
await page.locator('g[data-rail-id]').nth(1).locator('g.device').first().click();
await page.keyboard.press('Delete');
assert((await page.locator('g.device').count()) === 5, 'Delete șterge');
await page.keyboard.press('Control+z');
assert((await page.locator('g.device').count()) === 6, 'Ctrl+Z anulează');

// Fire: modul „Leagă fire”, clic pe borna de jos a RCD, apoi pe borna de sus a primului MCB
await page.keyboard.press('f');
const ids = await page.locator('g[data-rail-id]').first().locator('g.device').evaluateAll((els) => els.map((e) => e.getAttribute('data-device-id')));
await page.locator(`[data-term="${ids[0]}:bottom:0"]`).click();
await page.locator(`[data-term="${ids[1]}:top:0"]`).click();
assert((await page.locator('g.wire').count()) === 1, 'fir tras între RCD și MCB');
assert(await page.getByText('Lungime estimată').isVisible(), 'panoul firului arată lungimea');
await page.locator(`[data-term="${ids[0]}:bottom:1"]`).click();
await page.locator(`[data-term="${ids[1]}:top:1"]`).click();
// fază cu nul → avertisment
await page.locator(`[data-term="${ids[0]}:bottom:0"]`).click();
await page.locator(`[data-term="${ids[2]}:top:1"]`).click();
assert(await page.getByText('Atenție: legi L1 cu N.').isVisible(), 'avertisment fază cu nul');
assert((await page.locator('g.wire').count()) === 3, '3 fire');
await page.keyboard.press('Delete');
assert((await page.locator('g.wire').count()) === 2, 'firul greșit se șterge cu Delete');
// fir între rânduri: N de la RCD la SPD de pe rândul 2
const spdId = await page.locator('g[data-rail-id]').nth(1).locator('g.device').last().getAttribute('data-device-id');
await page.locator(`[data-term="${ids[0]}:bottom:0"]`).click();
await page.locator(`[data-term="${spdId}:bottom:0"]`).click();
assert((await page.locator('g.wire').count()) === 3, 'fir între rânduri, prin canalul lateral');
// Ajustare traseu: firul dintre rânduri e selectat → mutăm segmentul vertical și îl trecem pe dreapta
const wsel = page.locator('g.wire.selected path').nth(3);
const before = await wsel.getAttribute('d');
const hb = await page.locator('[data-seg="s"]').boundingBox();
await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
await page.mouse.down();
await page.mouse.move(hb.x + hb.width / 2 - 12, hb.y + hb.height / 2, { steps: 5 });
await page.mouse.up();
assert((await wsel.getAttribute('d')) !== before, 'segmentul lateral se mută cu mouse-ul');
const ha = await page.locator('[data-seg="a"]').boundingBox();
await page.mouse.move(ha.x + ha.width / 2, ha.y + ha.height / 2);
await page.mouse.down();
await page.mouse.move(ha.x + ha.width / 2, ha.y + ha.height / 2 + 15, { steps: 5 });
await page.mouse.up();
assert(await page.getByRole('button', { name: 'Resetează traseul (automat)' }).isVisible(), 'segmentul din canal se mută, apare „Resetează”');
await page.getByRole('button', { name: 'Pe dreapta' }).click();
const right = await page.locator('[data-seg="s"]').boundingBox();
assert(right.x > hb.x + 300, 'firul trece pe marginea din dreapta');
await page.keyboard.press('Control+z');
assert((await page.locator('[data-seg="s"]').boundingBox()).x < hb.x + 50, 'Ctrl+Z readuce firul pe stânga');
await page.getByRole('button', { name: 'Resetează traseul (automat)' }).click();
assert(!(await page.getByRole('button', { name: 'Resetează traseul (automat)' }).isVisible()), 'traseul revine la automat');
// Bloc de borne: legătură pe al 4-lea șurub, cu fir prin spate
await page.keyboard.press('m');
const allIds = () => page.locator('g.device').evaluateAll((els) => els.map((e) => e.getAttribute('data-device-id')));
const beforeIds = await allIds();
await page.locator('[data-family="terminal"]').click();
await page.keyboard.press('f');
const blockId = (await allIds()).find((x) => !beforeIds.includes(x));
assert((await page.locator(`[data-term^="${blockId}:top:"]`).count()) === 6, 'blocul de borne are 6 borne sus');
assert((await page.locator(`[data-term^="${blockId}:bottom:"]`).count()) === 6, '…și 6 jos');
await page.locator(`[data-term="${ids[1]}:bottom:0"]`).click();
await page.locator(`[data-term="${blockId}:top:3"]`).click();
const ghosts = page.locator('[data-ghost-id]');
const g0 = await ghosts.count();
assert(await page.locator('.via', { hasText: 'Prin canalul de cablu' }).isVisible(), 'panoul arată pe unde trece: prin canal');
assert((await page.getByRole('button', { name: 'Prin spate' }).count()) === 0, 'nu mai există setarea „Pe unde trece”');
// trag segmentul orizontal în spatele aparatelor de pe rândul 1
const dev0 = await page.locator('g[data-rail-id]').first().locator('g.device').first().boundingBox();
const hbh = await page.locator('[data-seg="a"]').boundingBox();
await page.mouse.move(hbh.x + hbh.width / 2, hbh.y + hbh.height / 2);
await page.mouse.down();
await page.mouse.move(hbh.x + hbh.width / 2, dev0.y + dev0.height / 2 + 6, { steps: 8 });
await page.mouse.up();
assert((await ghosts.count()) === g0 + 1, 'firul tras în spate se vede punctat peste aparate');
assert(!(await page.locator('.via', { hasText: 'Prin canalul de cablu' }).isVisible()), 'panoul arată că trece prin spate');
await page.waitForTimeout(200);
await page.screenshot({ path: `${OUT}/9-fir-tras-liber.png` });
// și înapoi în canal
const hb2 = await page.locator('[data-seg="a"]').boundingBox();
await page.mouse.move(hb2.x + hb2.width / 2, hb2.y + hb2.height / 2);
await page.mouse.down();
await page.mouse.move(hb2.x + hb2.width / 2, hbh.y + hbh.height / 2, { steps: 8 });
await page.mouse.up();
assert((await ghosts.count()) === g0, 'firul tras înapoi în canal nu mai trece prin spate');
await page.keyboard.press('Control+z');
assert((await ghosts.count()) === g0 + 1, 'Ctrl+Z îl readuce în spate');
await page.keyboard.press('Escape');
// Fire îndoite liber: apăs pe mijlocul unui fir și trag
const midOf = (id) =>
  page.evaluate((wid) => {
    const path = document.querySelector(`g.wire[data-wire-id="${wid}"] path`);
    const l = path.getTotalLength();
    const p = path.getPointAtLength(l / 2);
    const m = path.getScreenCTM();
    return { x: p.x * m.a + m.e, y: p.y * m.d + m.f };
  }, id);
const wid = await page.locator('g.wire').first().getAttribute('data-wire-id');
const mid = await midOf(wid);
await page.mouse.move(mid.x, mid.y);
await page.mouse.down();
await page.mouse.move(mid.x + 30, mid.y - 25, { steps: 8 });
await page.mouse.up();
assert((await page.locator('.ctrl-handle').count()) >= 1, 'firul tras din mijloc se îndoaie (apare un punct de îndoire)');
assert(await page.locator('.wire-shape', { hasText: 'Îndoit de mână' }).isVisible(), 'panoul arată „Îndoit de mână”');
assert(await page.locator(`g.wire.free[data-wire-id="${wid}"]`).isVisible(), 'firul e desenat ca o curbă liberă');
await page.waitForTimeout(200);
await page.screenshot({ path: `${OUT}/10-fire-realiste.png` });
const nCtrl = await page.locator('.ctrl-handle').count();
const h0 = await page.locator('.ctrl-handle').first().boundingBox();
await page.mouse.move(h0.x + h0.width / 2, h0.y + h0.height / 2);
await page.mouse.down();
await page.mouse.move(h0.x + h0.width / 2 + 20, h0.y + h0.height / 2 + 15, { steps: 5 });
await page.mouse.up();
const h1 = await page.locator('.ctrl-handle').first().boundingBox();
assert(Math.abs(h1.x - h0.x) > 5, 'punctul de îndoire se mută');
await page.locator('.ctrl-handle').first().dblclick();
assert((await page.locator('.ctrl-handle').count()) === nCtrl - 1, 'dublu-clic șterge punctul de îndoire');
await page.keyboard.press('Control+z');
assert((await page.locator('.ctrl-handle').count()) === nCtrl, 'Ctrl+Z readuce punctul');
await page.getByRole('button', { name: 'Resetează traseul (automat)' }).click();
assert((await page.locator('.ctrl-handle').count()) === 0, 'resetarea readuce traseul automat');
await page.keyboard.press('Escape');
// Marcaje IN / OUT și alimentare de jos
assert((await page.locator('[data-flow="top:IN"]').count()) > 0, 'aparatele arată IN sus');
assert((await page.locator('[data-flow="bottom:OUT"]').count()) > 0, 'și OUT jos');
await page.keyboard.press('m');
const mcb = page.locator('g[data-rail-id]').first().locator('g.device').nth(1);
await mcb.click();
await page.getByLabel('Alimentat de jos (IN jos, OUT sus)').check();
assert((await mcb.locator('[data-flow="top:OUT"]').count()) === 1, 'alimentat de jos: OUT sus');
assert((await mcb.locator('[data-flow="bottom:IN"]').count()) === 1, '…și IN jos');
await page.getByLabel('Alimentat de jos (IN jos, OUT sus)').uncheck();

// Selectez un MCB și pun nume pentru captură
await page.locator('g[data-rail-id]').first().locator('g.device').nth(1).click();
await page.getByPlaceholder('ex. Prize bucătărie').fill('Prize camere');
await page.waitForSelector('.save.saved');
await page.waitForTimeout(500);
await page.screenshot({ path: `${OUT}/1-tablou.png` });

// Reîncărcare → proiectul e tot acolo
await page.reload();
await page.waitForSelector('g[data-rail-id]');
assert((await page.locator('g.device').count()) === 7, 'proiectul rămâne după reîncărcare');

// Lista de materiale
await page.getByRole('button', { name: 'Listă de materiale' }).click();
const txt = await page.locator('.bom table').innerText();
assert(txt.includes('ABC-123'), 'codul apare în listă');
assert(/Întrerupător automat 1P\+N C10 6kA/.test(txt), 'MCB modificat la 10A apare în listă');
assert(/Descărcător supratensiune T2/.test(txt), 'SPD în listă');
assert(/Mască pentru module libere/.test(txt), 'măști pentru module libere');
assert(/H07V-K/.test(txt), 'conductoare în lista de materiale');
await page.screenshot({ path: `${OUT}/2-materiale.png`, fullPage: true });

// Exemplu apartament
await page.goto(URL);
await page.getByRole('button', { name: /exemplu/ }).click();
await page.waitForSelector('g[data-rail-id]');
assert((await page.locator('g.device').count()) === 12, 'exemplu apartament încărcat');
assert((await page.locator('g.wire').count()) === 12, 'exemplul are 12 fire');
assert((await page.locator('[data-ghost-id]').count()) === 2, 'exemplul are 2 fire prin spate');
await page.waitForTimeout(300);
await page.screenshot({ path: `${OUT}/3-exemplu-apartament.png` });
await page.goto(URL);
await page.waitForSelector('.project-card');
assert((await page.locator('.project-card').count()) === 2, 'listă cu 2 proiecte');
await page.screenshot({ path: `${OUT}/4-proiecte.png` });

assert(errors.length === 0, 'fără erori în consolă ' + errors.join(' | '));
await browser.close();
