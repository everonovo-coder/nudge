// Full test of Nudge v4 (matches the Nudge current spec) on a simulated Galaxy S24+.
const { chromium, devices } = require('playwright');
const fs = require('fs');
const OUT = require('path').join(process.env.OUT || require('os').tmpdir(), 'nudge-shots'); require('fs').mkdirSync(OUT, { recursive: true });
fs.mkdirSync(OUT, { recursive: true });
const URL = 'http://127.0.0.1:8123/';
const R = [];
const ok = (n, c, x = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (x ? '  — ' + x : ''));
const st = p => p.evaluate(() => JSON.parse(localStorage.getItem('nudge-local-v1')));
const S24P = { ...devices['Galaxy S24'], viewport: { width: 384, height: 832 }, screen: { width: 384, height: 832 }, deviceScaleFactor: 1 };
const openSec = async (p, label) => { const b = p.locator('button.sec', { hasText: label }).first(); if (!(await b.count())) return; if ((await b.getAttribute('aria-expanded')) === 'false') await b.click(); };
const sheetGone = async p => { await p.waitForTimeout(250); return p.evaluate(() => document.getElementById('sheet').hidden); };
const home = async p => { await p.evaluate(() => { while (history.state && history.state.page) { history.back(); break; } }); await p.waitForTimeout(250); };
const txt = (p, s) => p.textContent(s);

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...S24P, acceptDownloads: true });
  const p = await ctx.newPage();
  const errs = [];
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('dialog', d => d.accept());
  await p.goto(URL); await p.evaluate(() => localStorage.clear()); await p.reload();

  /* HOME */
  ok('home top row: title, level badge, rest pill', (await txt(p, '.ttl')) === 'Nudge' && (await txt(p, '.lvb')).includes('Level 1') && (await txt(p, '.restpill')).includes('Rest'));
  ok('no tab bar, no check-in, no food anywhere on Home', (await p.locator('#tabs').count()) === 0 && !/check-in|meal|food/i.test(await txt(p, '#app')));
  await p.fill('[data-keep="must-text"]', 'Call the clinic');
  await p.fill('[data-keep="must-why"]', '$600/yr');
  await p.click('.must button[type=submit]');
  ok('must: payoff large with a small unit, then the task', (await txt(p, '.must .pay')).replace(/\s/g, '') === '$600/yr' && (await txt(p, '.must .pay small')) === '/yr' && (await txt(p, '.must .task')) === 'Call the clinic');
  ok('must label shows the day', /Must · (Mon|Tue|Wed|Thu|Fri|Sat|Sun)/.test(await txt(p, '.must .k')));
  ok('tiles: Balance, Fuel, Health, Stuck', (await p.locator('.ptile .pth span').allTextContents()).join() === 'Balance,Fuel,Health,Stuck');
  await p.click('.must .mdone');
  await p.waitForTimeout(250);
  ok('Mark done -> "Done · +10 XP", disabled', (await txt(p, '.must .mdone')).includes('Done · +10 XP') && await p.locator('.must .mdone').isDisabled());
  ok('XP counted (15 + 10)', (await p.evaluate(() => xpNow().xp)) === 25);
  // Today / Coming up / Done
  await p.locator('.listsec', { hasText: 'Today' }).locator('button:has-text("+ Add")').click();
  await p.fill('[data-keep="add-today"]', 'Sort old papers'); await p.fill('[data-keep="addv-today"]', '$$$');
  await p.click('.listsec button[type=submit]');
  await p.fill('[data-keep="add-today"]', 'Laundry'); await p.press('[data-keep="add-today"]', 'Enter'); await p.press('[data-keep="addv-today"]', 'Enter');
  await p.locator('.listsec', { hasText: 'Today' }).locator('button:has-text("Cancel")').click();
  await p.locator('.listsec', { hasText: 'Coming up' }).locator('button:has-text("+ Add")').click();
  await p.fill('[data-keep="add-coming"]', 'Email the landlord'); await p.fill('[data-keep="addv-coming"]', 'Wed');
  await p.locator('.listsec', { hasText: 'Coming up' }).locator('button[type=submit]').click();
  ok('Today rows show a short value on the right', (await txt(p, '.listsec >> nth=0')).includes('Sort old papers') && (await p.locator('.listsec').first().locator('.val').first().textContent()) === '$$$');
  ok('Coming up row with its day', (await p.locator('.listsec', { hasText: 'Coming up' }).locator('.val').textContent()) === 'Wed');
  await p.locator('.listsec').first().locator('.item', { hasText: 'Laundry' }).locator('.ck').click(); await p.waitForTimeout(800);   // it folds away first
  ok('ticked item moves to Done, struck through', (await p.locator('.listsec.muted .item.done', { hasText: 'Laundry' }).count()) === 1);
  await p.locator('.listsec').first().locator('.txt', { hasText: 'Sort old papers' }).click();
  await p.locator('.sheet .seg button', { hasText: 'Coming up' }).click();
  await p.click('.sheet .btn.primary:has-text("Save")'); await sheetGone(p);
  ok('move between Today and Coming up', (await p.locator('.listsec', { hasText: 'Coming up' }).locator('.item').count()) === 2);
  await p.screenshot({ path: OUT + '/home.png', fullPage: true });

  /* STATUS */
  await p.click('.lvb');
  ok('status: level, XP, progress, musts done', (await txt(p, '.hud')).includes('25 XP') && (await txt(p, '.hud')).includes('25 / 40 XP toward Level 2') && (await txt(p, '.hud')).includes('1 must done'));
  await openSec(p, 'The curve');
  ok('status: the curve', (await txt(p, '#app')).includes('2950 XP') && (await txt(p, '#app')).includes('+1000 XP a level'));
  await p.goBack(); await p.waitForTimeout(200);
  ok('Back returns to Home', (await txt(p, '.ttl')) === 'Nudge');

  /* REST */
  await p.click('.restpill');
  ok('rest page: awake dial says Rest', (await txt(p, '.restcore')).includes('Rest') && (await p.evaluate(() => document.documentElement.dataset.tab)) === 'rest');
  await p.click('.restcore');
  ok('resting: I’m back, violet, since time', (await txt(p, '.restcore')).includes('I’m back') && (await p.evaluate(() => document.documentElement.dataset.tab)) === 'resting' && (await txt(p, '.reststat')).startsWith('Since'));
  await p.goBack(); await p.waitForTimeout(200);
  ok('Home pill shows Resting', (await txt(p, '.restpill')).includes('Resting'));
  await p.evaluate(() => { S.rest.since = Date.now() - (8 * 60 + 15) * 60e3; save(); });
  await p.click('.restpill'); await p.click('.restcore'); await p.waitForTimeout(150);
  ok('I’m back logs the rest as a night', (await st(p)).rests.length === 1);
  // This suite runs on the real clock. Only a rest that touches midnight to 10 am is a night,
  // so place it at 11 pm to 7:15 am, ending at the latest 7:15 am, whatever time the tests run.
  await p.evaluate(() => {
    const end = new Date(); end.setHours(7, 15, 0, 0); if (end.getTime() > Date.now()) end.setDate(end.getDate() - 1);
    S.rests[0].end = end.getTime(); S.rests[0].start = end.getTime() - (8 * 60 + 15) * 60e3; save();
  });
  await p.goBack(); await p.waitForTimeout(200);

  /* STUCK */
  await p.click('.ptile.t-stuck');
  ok('stuck: step 1 with ring and example', (await p.getAttribute('.stephead .ring', 'aria-label')) === 'Step 1 of 7' && !(await txt(p, '.hud')).includes('Step 1 of 7') && (await txt(p, '.hud .q')) === 'What’s the task?' && (await p.locator('.stephead .ring').count()) === 1);
  await p.click('.hud .btn.primary:has-text("Next")'); await p.click('.hud .btn.primary:has-text("Next")');
  await p.reload(); await p.waitForTimeout(300);
  ok('current step remembered on the phone', (await p.getAttribute('.stephead .ring', 'aria-label')) === 'Step 3 of 7' && (await txt(p, '.ttl')) === 'Stuck');
  await openSec(p, 'Too much at once');
  await p.fill('[data-keep="dump"]', 'A\nB\nC\nD\nE');
  await p.click('.btn:has-text("Sort it")');
  const rows = p.locator('.sortrow');
  for (let i = 0; i < 4; i++) await rows.nth(i).locator('.seg button', { hasText: /^Today$/ }).click();
  ok('at most 3 for today', (await p.locator('.sortrow .seg button.on', { hasText: /^Today$/ }).count()) === 3);
  await rows.nth(3).locator('.seg button', { hasText: 'This week' }).click();
  await rows.nth(4).locator('.seg button', { hasText: 'Drop' }).click();
  await p.click('.btn:has-text("Put them on Home")');
  let s = await st(p);
  ok('sorted onto Home: Today and Coming up', ['A', 'B', 'C'].every(t => s.items.some(i => i.text === t && i.list === 'today')) && s.items.some(i => i.text === 'D' && i.list === 'coming' && i.value === 'this week') && !s.items.some(i => i.text === 'E'));
  await openSec(p, 'Thought traps');
  ok('thought traps', (await txt(p, '#app')).includes('Readiness usually comes after starting.'));
  await p.screenshot({ path: OUT + '/stuck.png', fullPage: true });
  await p.goBack(); await p.waitForTimeout(200);

  /* FUEL */
  await p.click('.ptile.t-fuel');
  ok('fuel: Right now with meds line and gauge', (await txt(p, '.hud')).includes('Right now') && (await p.locator('.gauge').count()) === 1 && (await p.locator('.hud .addmed .btn', { hasText: 'Add my med' }).count()) === 1);
  ok('today total sits beside the gauge, not on it', (await p.locator('.gauge line').count()) === 0 && (await txt(p, '.daytot')).includes('/ 400 mg'));
  await openSec(p, 'Something else');
  await p.selectOption('[data-keep="f-drink"]', 'Coffee, brewed (1 cup)');
  ok('drink preset fills mg', (await p.inputValue('[data-keep="f-mg"]')) === '96');
  await p.check('[data-keep="f-usual"]');
  await p.click('.btn.primary:has-text("Log it")');
  await p.locator('.seg button', { hasText: 'Meds' }).click();
  await p.selectOption('[data-keep="f-med"]', 'Concerta (methylphenidate)');
  await p.fill('[data-keep="f-dose"]', '18');
  const twoAgo = await p.evaluate(() => { const d = new Date(Date.now() - 2 * 3600e3); return pad(d.getHours()) + ':' + pad(d.getMinutes()); });
  await p.fill('[data-keep="f-at"]', twoAgo); await p.locator('[data-keep="f-at"]').dispatchEvent('change');
  await p.click('.btn.primary:has-text("Log it")');
  s = await st(p);
  ok('logged at the chosen time', Math.abs(s.fuel.entries[1].at - (Date.now() - 2 * 3600e3)) < 120e3 && s.fuel.entries[1].dose === 18);
  ok('med shows in Right now with its state and meter', /Concerta 18 mg/.test(await txt(p, '.hud .mymeds')) && /Taken .* · active to ~/.test(await txt(p, '.hud .mymeds .mmt')) && (await p.locator('.hud .mymeds .bar').count()) === 1);
  ok('after logging, At is back to now', (await p.locator('button:has-text("Back to now")').count()) === 0);
  await p.locator('.chip.acc', { hasText: 'Coffee' }).click();
  ok('usual chip logs', (await st(p)).fuel.entries.length === 3);
  ok('recent chips list other recent items', (await p.locator('.chip', { hasText: 'Concerta' }).count()) >= 1);
  ok('one chart on the page', (await p.locator('svg.chart').count()) === 1);
  // edit a time from Today's list
  await p.locator('.card.list-card .tl.tap', { hasText: 'Concerta' }).click();
  const threeAgo = await p.evaluate(() => { const d = new Date(Date.now() - 3 * 3600e3); return pad(d.getHours()) + ':' + pad(d.getMinutes()); });
  await p.fill('[data-keep="fe-time"]', threeAgo);
  await p.click('.sheet .btn.primary:has-text("Save")'); await sheetGone(p);
  s = await st(p);
  ok('tap an entry to change its time', s.fuel.entries.some(e => Math.abs(e.at - (Date.now() - 3 * 3600e3)) < 120e3));
  await p.locator('svg.chart').first().scrollIntoViewIfNeeded();
  const box = await p.locator('svg.chart').first().boundingBox();
  await p.mouse.click(box.x + box.width * 0.5, box.y + 40);
  ok('timeline readout', /mg caffeine/.test(await txt(p, '.readout')));
  ok('no Last 7 days list on Fuel', (await p.locator('.sec .sl', { hasText: 'Last 7 days' }).count()) === 0);
  await openSec(p, 'For your doctor');
  const sum1 = await txt(p, '.sumtext');
  ok('doctor summary: meds, caffeine, sleep, no check-in', sum1.includes('Concerta: on 1 of 14 days') && sum1.includes('Caffeine') && sum1.includes('Sleep') && !/Check-in/.test(sum1));
  await p.screenshot({ path: OUT + '/fuel.png', fullPage: true });
  await p.goBack(); await p.waitForTimeout(200);

  /* HEALTH */
  await p.click('.ptile.t-health');
  ok('health: sleep and movement only', !/meal|food|snack/i.test(await txt(p, '#app')));
  ok('last night with range tag and night bar', (await txt(p, '.hud')).includes('8h') && (await txt(p, '.hud .tag')) === 'In range' && (await p.locator('.nightbar').count()) === 1);
  await p.locator('.tfix').first().click();
  const bedIn = p.locator('.bedup input[type=time]');
  const bedNew = await p.evaluate(() => { const r = S.rests[0]; const d = new Date(r.start - 40 * 60e3); return pad(d.getHours()) + ':' + pad(d.getMinutes()); });
  await bedIn.fill(bedNew); await p.waitForTimeout(100);
  s = await st(p);
  ok('tap Bed to fix it; kept as set by hand', Math.abs((s.rests[0].end - s.rests[0].start) / 60000 - 535) <= 1 && s.rests[0].manual === true);
  await p.click('button:has-text("Already moved? Log it")');
  await p.locator('.sheet .chip', { hasText: 'Walk' }).first().click(); await p.waitForTimeout(250);
  await p.click('button:has-text("Already moved? Log it")');
  await p.locator('.sheet .seg button', { hasText: 'Bike' }).click();
  await p.locator('.sheet .seg.nums button', { hasText: '45' }).click();
  await p.click('.sheet .btn.primary:has-text("Log it")'); await p.waitForTimeout(250);
  s = await st(p);
  ok('movement logged', s.health.entries.filter(e => e.kind === 'move').length === 2);
  await openSec(p, 'Movement');
  ok('sleep and movement charts', (await p.locator('svg.chart').count()) === 2);
  await p.screenshot({ path: OUT + '/health.png', fullPage: true });
  await p.goBack(); await p.waitForTimeout(200);

  /* BALANCE */
  await p.click('.ptile.t-balance');
  ok('balance page name and hero', (await txt(p, '.ttl')) === 'Balance' && (await txt(p, '.hud')).includes('Not set yet'));
  await p.click('.hud button:has-text("Adjust balance")');
  await p.fill('[data-keep="b-set"]', '500'); await p.click('.sheet .btn.primary'); await sheetGone(p);
  ok('Money in and Money out sit in the top frame', (await p.locator('.hud .hlog .btn').allTextContents()).join() === '+ Money in,− Money out' && (await p.locator('button.sec', { hasText: 'Log money' }).count()) === 0);
  await p.click('.hud .btn:has-text("Money in")');
  ok('Money in opens Log money with In picked', (await p.textContent('.sheet h2')) === 'Log money' && (await p.textContent('.sheet .seg button.on')) === 'In');
  await p.fill('[data-keep="m-amt"]', '120'); await p.selectOption('[data-keep="m-stream"]', '__new'); await p.fill('[data-keep="m-newstream"]', 'Side gig');
  await p.click('.sheet .btn.primary:has-text("Add")'); await sheetGone(p);
  ok('Add closes the sheet', await p.evaluate(() => document.getElementById('sheet').hidden));
  await p.click('.hud .btn:has-text("Money out")');
  ok('Money out opens it with Out picked', (await p.textContent('.sheet .seg button.on')) === 'Out');
  await p.fill('[data-keep="m-amt"]', '45.50'); await p.fill('[data-keep="m-note"]', 'Groceries');
  await p.click('.sheet .btn.primary:has-text("Add")'); await sheetGone(p);
  ok('balance = 500 + 120 - 45.50', (await txt(p, '.hud .big')).includes('574.5'));
  await p.click('.hud button:has-text("Savings")');
  await p.fill('[data-keep="b-sav"]', '100'); await p.click('.sheet .btn:has-text("Put in savings")'); await sheetGone(p);
  ok('savings and spendable line', (await txt(p, '.savline')).includes('Savings $100') && (await txt(p, '.savline')).includes('Spendable $474.50'));
  for (const [n, v, l] of [['Headphones', '200', 'Medium'], ['Winter boots', '300', 'High'], ['Desk lamp', '1000', 'Low']]) {
    await p.click('.btn:has-text("+ Add a goal")');
    await p.fill('[data-keep="g-name"]', n); await p.fill('[data-keep="g-price"]', v); await p.selectOption('[data-keep="g-lvl"]', l);
    await p.click('.sheet .btn.primary:has-text("Add goal")'); await sheetGone(p);
  }
  const gt = await p.locator('.goal').allTextContents();
  ok('goals: High first, filled from spendable in order', gt[0].includes('Winter boots') && gt[0].includes('✓ Covered') && gt[1].includes('Headphones') && gt[1].includes('$135.50 of $226'), gt.join(' | '));
  ok('segmented bar and "to go" total', (await p.locator('.segbar span').count()) === 3 && (await txt(p, '#app')).includes('to go'));
  ok('cover line is amber between 25% and 50%', (await p.locator('.cov.tight').count()) === 1, await txt(p, '.cov'));
  ok('goal cards hide tags and arrows (in the edit form)', (await p.locator('.goal .tag').count()) === 0 && (await p.locator('.goal .mini', { hasText: 'Up' }).count()) === 0);
  ok('goals have no Edit or Remove buttons on the card', (await p.locator('.goal .mini').count()) === 0);
  await p.locator('.goal', { hasText: 'Desk lamp' }).click(); await p.waitForTimeout(150);
  await p.click('.sheet .btn:has-text("Delete")'); await sheetGone(p);
  ok('delete a goal from its sheet', (await p.locator('#app .goal').count()) === 2);
  ok('cover line amber/green above 25%', (await p.locator('.cov.low').count()) === 0);
  await p.locator('.goal', { hasText: 'Headphones' }).click();
  ok('edit form has tax, category, order', await p.isVisible('[data-keep="ge-tax"]') && await p.isVisible('[data-keep="ge-cat"]') && (await p.locator('.sheet .mini', { hasText: 'Up' }).count()) === 1);
  await p.goBack(); await sheetGone(p);
  await openSec(p, 'Revenue streams'); await p.click('.btn:has-text("+ Add a stream")'); await p.waitForTimeout(150);
  await p.fill('[data-keep="s-name"]', 'Pay'); await p.fill('[data-keep="s-exp"]', '60'); await p.click('.sheet .btn.primary:has-text("Add stream")'); await sheetGone(p);
  ok('expected income in the frame', (await txt(p, '.hud')).includes('+$60/mo'));
  await openSec(p, 'Entries');
  ok('entries listed', (await p.locator('.card.list-card .tl').count()) >= 3);
  await p.screenshot({ path: OUT + '/balance.png', fullPage: true });
  await p.click('button.sec:has-text("Game shelf")');
  ok('game shelf opens with ← Balance', (await txt(p, '.ttl')) === 'Game shelf' && (await txt(p, '.back')).includes('Balance'));
  await p.fill('[data-keep="gm-title"]', 'Zelda'); await p.fill('[data-keep="gm-val"]', '40'); await p.click('.btn.primary:has-text("Add game")');
  await p.click('.back'); await p.waitForTimeout(200);
  ok('← Balance goes back to Balance', (await txt(p, '.ttl')) === 'Balance');
  await p.goBack(); await p.waitForTimeout(200);
  ok('then Back to Home', (await txt(p, '.ttl')) === 'Nudge');

  /* BACKUP */
  await p.click('button:has-text("Backup")');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('.btn:has-text("Save a backup")')]);
  const bp = OUT + '/' + dl.suggestedFilename(); await dl.saveAs(bp);
  const bk = JSON.parse(fs.readFileSync(bp, 'utf8'));
  ok('backup has everything', bk.fuel.entries.length === 3 && bk.money.goals.length === 2 && bk.rests.length === 1 && bk.items.length >= 7);
  await openSec(p, 'Storage'); await p.click('.btn:has-text("Erase all data")'); await p.waitForTimeout(150);
  ok('erase asks first, in a sheet', (await st(p)).musts.length > 0 && (await p.locator('.sheet .btn.danger', { hasText: 'Erase everything' }).count()) === 1);
  await p.click('.sheet .btn.danger'); await p.waitForTimeout(250);
  ok('erase', (await st(p)).musts.length === 0);
  await p.setInputFiles('input[type=file]', bp); await p.waitForTimeout(300);
  await p.click('.sheet .btn:has-text("Replace with the backup")'); await p.waitForTimeout(300);
  ok('restore', (await st(p)).money.goals.length === 2);
  await p.goBack(); await p.waitForTimeout(200);

  /* OLD DATA: Later becomes Coming up */
  await p.evaluate(() => { const x = JSON.parse(localStorage.getItem(KEY)); x.items.push({ id: 'old', text: 'Old later item', list: 'later', week: true, doneAt: null, created: 1 }); localStorage.setItem(KEY, JSON.stringify(x)); });
  await p.reload(); await p.waitForTimeout(300);
  ok('old Later items show under Coming up', (await p.locator('.listsec', { hasText: 'Coming up' }).locator('.item', { hasText: 'Old later item' }).count()) === 1);

  /* OFFLINE */
  await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(800);
  await ctx.setOffline(true); await p.reload(); await p.waitForTimeout(300);
  let offline = (await txt(p, '.ttl')) === 'Nudge';
  for (const t of ['fuel', 'health', 'balance', 'stuck', 'rest']) { await p.click(t === 'rest' ? '.restpill' : '.ptile.t-' + t); await p.waitForTimeout(100); offline = offline && (await p.locator('.ttl').count()) === 1; await p.goBack(); await p.waitForTimeout(150); }
  ok('every page opens offline', offline);
  await ctx.setOffline(false);

  /* SIZES: no sideways scroll, no stray words or zeros, page never scrolls */
  for (const [name, dev] of [['S24+ 384', S24P], ['S24 360', { ...devices['Galaxy S24'], deviceScaleFactor: 1 }]]) {
    const c2 = await b.newContext(dev); const q = await c2.newPage();
    q.on('pageerror', e => errs.push('pageerror(' + name + '): ' + e.message));
    await q.goto(URL);
    await q.evaluate(x => { localStorage.setItem('nudge-local-v1', x); localStorage.setItem('nudge-folds', JSON.stringify({ 'fuel-7': true, 'fuel-doc': true, 'h-move': true, 'h-more': true, 'b-log': true, 'b-streams': true, 'b-entries': true, 'st-all': true, 'st-much': true, 'st-traps': true, 'st-pattern': true, 'st-xp': true, 'st-curve': true, 'm-edit': true, 'm-storage': true, 'rest-how': true })); }, JSON.stringify(bk));
    await q.reload();
    const bad = [];
    for (const pg of ['home', 'status', 'rest', 'fuel', 'health', 'balance', 'shelf', 'stuck', 'backup']) {
      if (pg !== 'home') await q.evaluate(x => go(x), pg);
      await q.waitForTimeout(120);
      const r = await q.evaluate(() => {
        const zeros = []; const w = document.createTreeWalker(document.getElementById('app'), NodeFilter.SHOW_TEXT); let n;
        while ((n = w.nextNode())) if (n.nodeValue.trim() === '0' && n.parentNode.childNodes.length > 1) zeros.push(1);
        return { over: document.documentElement.scrollWidth - innerWidth, pageScroll: document.scrollingElement.scrollHeight - innerHeight, words: /\bfalse\b|undefined|NaN|\bnull\b|\[object/.test(document.getElementById('app').textContent), zeros: zeros.length };
      });
      if (r.over > 0 || r.pageScroll > 1 || r.words || r.zeros) bad.push(pg + ' ' + JSON.stringify(r));
      if (pg !== 'home') { await q.goBack(); await q.waitForTimeout(120); }
    }
    ok(name + ': every page fits, nothing stray', !bad.length, bad.join(', '));
    await c2.close();
  }

  console.log(R.join('\n'));
  console.log('\n' + R.filter(r => r.startsWith('PASS')).length + ' passed, ' + R.filter(r => r.startsWith('FAIL')).length + ' failed');
  console.log('\nConsole errors/warnings:\n' + (errs.join('\n') || '(none)'));
  await b.close();
})().catch(e => { console.log(R.join('\n')); console.error('CRASH', e.message.split('\n').slice(0, 6).join('\n')); process.exit(1); });
