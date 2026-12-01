// V5.7: tags on money entries, editing entries, and the By tag breakdown. Made-up data only.
const { chromium, devices } = require('playwright');
const OUT = process.env.OUT || require('os').tmpdir();
const R = []; const ok = (n, c, x = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (x ? ' — ' + x : ''));
const BASE = 'http://127.0.0.1:8123/';
const ET = s => new Date(s + '-05:00').getTime();   // Eastern standard time
const E = (id, date, dir, amount, stream = '', note = '', tag) => Object.assign({ id, date, dir, amount, stream, note, createdAt: ET(date + 'T12:00') }, tag ? { tag } : {});
const MONEY = {
  start: { amount: 300, setAt: ET('2026-10-20T09:00') }, savTarget: null, shelfPaused: true,
  streams: [{ id: 's1', name: 'Side gig', expected: null, note: '' }, { id: 's2', name: 'Odd jobs', expected: null, note: '' }],
  entries: [E('a', '2026-11-02', 'out', 40, '', 'Groceries', 'Food'), E('b', '2026-11-10', 'out', 30, '', 'Bus pass'), E('c', '2026-11-14', 'in', 200, 'Side gig'),
    E('d', '2026-11-18', 'out', 60, '', 'Phone', 'Bills'), E('e', '2026-11-20', 'save', 50, '', 'To savings'), E('f', '2026-11-29', 'out', 10, '', 'Takeout', 'food'),
    E('g', '2026-06-01', 'out', 500, '', 'Old repair', 'Bills')],
  games: [{ id: 'g1', title: 'Old racing game', plat: 'Wii', val: 25, act: 'Sell', sold: 25, soldAt: ET('2026-11-22T12:00'), soldDate: '2026-11-22' }],
  goals: [],
};
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const ctx = await b.newContext({ ...devices['Galaxy S24'], viewport: { width: 384, height: 900 }, deviceScaleFactor: 1, timezoneId: 'America/New_York', serviceWorkers: 'block' });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.clock.setFixedTime(new Date('2026-12-01T10:00:00-05:00'));
  await p.goto(BASE); await p.evaluate(() => localStorage.clear());
  await p.evaluate(m => { localStorage.setItem('nudge-local-v1', JSON.stringify({ v: 2, created: 1, musts: [], items: [], rests: [], money: m, seenVersion: VERSION })); localStorage.setItem('nudge-folds', JSON.stringify({ 'b-trend': false, 'b-log': true, 'b-entries': true })); }, MONEY);
  await p.reload(); await p.waitForTimeout(200);
  await p.evaluate(() => go('balance')); await p.waitForTimeout(300);
  const st = () => p.evaluate(() => JSON.parse(localStorage.getItem('nudge-local-v1')).money);
  const sec = t => p.locator('section.blk', { has: p.locator('.sec .sl', { hasText: t }) });
  const rows = async () => (await sec('By tag').locator('.goal').allTextContents()).join(' | ');
  const sheetGone = async () => { await p.waitForTimeout(250); return p.evaluate(() => document.getElementById('sheet').hidden); };
  const before = await p.evaluate(() => localStorage.getItem('nudge-local-v1'));

  // By tag
  ok('By tag sits after Over time, open', (await p.locator('section.blk > .sec .sl').allTextContents()).slice(0, 4).join() === 'Goals,Over time,By tag,Revenue streams' && (await sec('By tag').locator('.goal').count()) > 0);
  ok('spent in 30 days, biggest first, capitals don’t split a tag, untagged last', (await rows()) === 'Bills$60 · 43% | Food$50 · 36% | No tag$30 · 21%', await rows());
  ok('total line', (await sec('By tag').locator('p.small').textContent()) === '$140 spent in the last 30 days');
  await sec('By tag').locator('.seg button', { hasText: '12 months' }).click(); await p.waitForTimeout(150);
  ok('12 months reaches back further', (await rows()) === 'Bills$560 · 88% | Food$50 · 8% | No tag$30 · 5%', await rows());
  await sec('By tag').locator('.seg button', { hasText: 'Earned' }).click(); await p.waitForTimeout(150);
  ok('earned with nothing tagged: a hint, not a single bar', (await sec('By tag').locator('.goal').count()) === 0 && (await sec('By tag').textContent()).includes('No tags yet'));
  ok('viewing changes no saved data', (await p.evaluate(() => localStorage.getItem('nudge-local-v1'))) === before);

  // Log money with a tag
  const logSheet = { locator: (q, o) => p.locator('.sheet ' + q, o) };
  await p.click('.hud .btn:has-text("Money out")'); await p.waitForTimeout(200);
  await p.fill('[data-keep="m-amt"]', '12.5'); await p.fill('[data-keep="m-note"]', 'Lunch');
  await logSheet.locator('.tagchips .chip', { hasText: 'Food' }).click(); await p.waitForTimeout(100);
  ok('a picked tag shows as picked', (await logSheet.locator('.tagchips .chip.on').textContent()) === 'Food' && (await p.inputValue('[data-keep="m-amt"]')) === '12.5');
  await logSheet.locator('.tagchips .chip', { hasText: 'Food' }).click(); await p.waitForTimeout(100);
  ok('tap it again to clear it', (await logSheet.locator('.tagchips .chip.on').count()) === 0);
  await logSheet.locator('.tagchips .chip', { hasText: 'New tag' }).click(); await p.waitForTimeout(100);
  await p.fill('[data-keep="m-newtag"]', 'FOOD');
  await logSheet.locator('.btn.primary', { hasText: 'Add' }).click(); await p.waitForTimeout(200);
  let m = await st();
  let lunch = m.entries.find(e => e.note === 'Lunch');
  ok('a typed tag that matches one you have uses that one', lunch && lunch.tag === 'Food' && lunch.dir === 'out' && lunch.amount === 12.5, JSON.stringify(lunch));
  await p.click('.hud .btn:has-text("Money out")'); await p.waitForTimeout(200);
  await p.fill('[data-keep="m-amt"]', '8'); await p.fill('[data-keep="m-note"]', 'Snack');
  await logSheet.locator('.btn.primary', { hasText: 'Add' }).click(); await p.waitForTimeout(200);
  m = await st();
  ok('no tag picked: the entry has no tag field', !('tag' in m.entries.find(e => e.note === 'Snack')));
  await p.click('.hud .btn:has-text("Money out")'); await p.waitForTimeout(200);
  ok('the sheet opens with no tag picked', (await logSheet.locator('.tagchips .chip.on').count()) === 0);
  await logSheet.locator('.tagchips .chip', { hasText: 'New tag' }).click(); await p.waitForTimeout(100);
  await p.fill('[data-keep="m-newtag"]', 'Pets'); await p.fill('[data-keep="m-amt"]', '20'); await p.fill('[data-keep="m-note"]', 'Cat food');
  await logSheet.locator('.btn.primary', { hasText: 'Add' }).click(); await p.waitForTimeout(200);
  await p.click('.hud .btn:has-text("Money in")'); await p.waitForTimeout(200);
  ok('a new tag joins the list', (await logSheet.locator('.tagchips .chip').allTextContents()).join() === 'Food,Bills,Transport,Games,Pets,New tag…', (await logSheet.locator('.tagchips .chip').allTextContents()).join());
  await p.goBack(); await sheetGone();

  // Entries show tags; tap one to edit it
  ok('entries show their tag', (await sec('Entries').locator('.tl', { hasText: 'Phone' }).locator('.tag').textContent()) === 'Bills');
  await sec('Entries').locator('.tl .eb', { hasText: 'Bus pass' }).click(); await p.waitForTimeout(250);
  ok('edit sheet opens filled in', (await p.inputValue('[data-keep="e-amt"]')) === '30' && (await p.inputValue('[data-keep="e-date"]')) === '2026-11-10' && (await p.inputValue('[data-keep="e-note"]')) === 'Bus pass' && (await p.locator('.sheet .seg button.on').textContent()) === 'Out');
  await p.fill('[data-keep="e-amt"]', '32.75'); await p.fill('[data-keep="e-note"]', 'Bus pass, monthly'); await p.fill('[data-keep="e-date"]', '2026-11-11');
  await p.locator('.sheet .tagchips .chip', { hasText: 'Transport' }).click(); await p.waitForTimeout(100);
  ok('typed changes survive picking a tag', (await p.inputValue('[data-keep="e-amt"]')) === '32.75' && (await p.locator('.sheet .tagchips .chip.on').textContent()) === 'Transport');
  await p.click('.sheet .btn.primary:has-text("Save")'); await sheetGone();
  m = await st();
  let bus = m.entries.find(e => e.id === 'b');
  ok('saved: amount, date, note and tag', bus.amount === 32.75 && bus.date === '2026-11-11' && bus.note === 'Bus pass, monthly' && bus.tag === 'Transport' && bus.createdAt === ET('2026-11-10T12:00'), JSON.stringify(bus));
  await p.click('#toast button'); await p.waitForTimeout(200);
  m = await st(); bus = m.entries.find(e => e.id === 'b');
  ok('Undo puts it back exactly, with no tag field', JSON.stringify(bus) === JSON.stringify(MONEY.entries[1]), JSON.stringify(bus));
  // Change money in to money out: the stream goes
  await sec('Entries').locator('.tl .eb', { hasText: 'Side gig' }).click(); await p.waitForTimeout(250);
  ok('money in shows its stream', (await p.inputValue('[data-keep="e-stream"]')) === 'Side gig');
  await p.locator('.sheet .seg button', { hasText: /^Out$/ }).click(); await p.waitForTimeout(100);
  await p.click('.sheet .btn.primary:has-text("Save")'); await sheetGone();
  m = await st(); const c = m.entries.find(e => e.id === 'c');
  ok('in to out: no stream, and the balance follows', c.dir === 'out' && c.stream === '' && await p.evaluate(() => moneyState().bal) === 300 - 40 - 30 - 200 - 60 - 10 - 12.5 - 8 - 20 + 25, JSON.stringify(c));
  await p.click('#toast button'); await p.waitForTimeout(200);
  // A tag can be cleared in the edit sheet
  await sec('Entries').locator('.tl .eb', { hasText: 'Phone' }).click(); await p.waitForTimeout(250);
  await p.locator('.sheet .tagchips .chip.on').click(); await p.click('.sheet .btn.primary:has-text("Save")'); await sheetGone();
  m = await st();
  ok('clearing a tag removes the field', !('tag' in m.entries.find(e => e.id === 'd')));
  // A game sale: amount, date and tag go to the game
  await sec('Entries').locator('.tl .eb', { hasText: 'Old racing game' }).click(); await p.waitForTimeout(250);
  ok('a sale has no In/Out or note to change', (await p.locator('.sheet .seg').count()) === 0 && (await p.locator('[data-keep="e-note"]').count()) === 0 && (await p.textContent('.sheet')).includes('Sold on the Game shelf'));
  await p.fill('[data-keep="e-amt"]', '30'); await p.locator('.sheet .tagchips .chip', { hasText: 'Games' }).click();
  await p.click('.sheet .btn.primary:has-text("Save")'); await sheetGone();
  m = await st();
  ok('sale saved on the game', m.games[0].sold === 30 && m.games[0].tag === 'Games' && m.games[0].soldDate === '2026-11-22');
  await sec('By tag').locator('.seg button', { hasText: 'Earned' }).click(); await p.waitForTimeout(100);
  ok('earned by tag counts the sale', (await rows()).startsWith('Games$30'), await rows());
  // A savings move keeps its direction and can't take savings below zero
  await sec('Entries').locator('.tl .eb', { hasText: 'To savings' }).click(); await p.waitForTimeout(250);
  ok('a savings move has no In/Out or tags', (await p.locator('.sheet .seg').count()) === 0 && (await p.locator('.sheet .tagchips').count()) === 0);
  await p.fill('[data-keep="e-amt"]', '75'); await p.click('.sheet .btn.primary:has-text("Save")'); await sheetGone();
  m = await st();
  ok('savings move edited', m.entries.find(e => e.id === 'e').amount === 75 && m.entries.find(e => e.id === 'e').dir === 'save');
  await p.evaluate(() => { S.money.entries.push({ id: 'u', date: '2026-11-30', dir: 'unsave', amount: 70, stream: '', note: 'From savings', createdAt: Date.now() }); commit(); });
  await sec('Entries').locator('.tl .eb', { hasText: 'From savings' }).click(); await p.waitForTimeout(250);
  await p.fill('[data-keep="e-amt"]', '90'); await p.click('.sheet .btn.primary:has-text("Save")'); await p.waitForTimeout(250);
  m = await st();
  ok('taking out more than savings holds is refused', m.entries.find(e => e.id === 'u').amount === 70 && (await p.textContent('#toast')).includes('below zero'));
  await p.goBack(); await sheetGone();
  // Delete from the sheet, with Undo
  await sec('Entries').locator('.tl .eb', { hasText: 'Snack' }).click(); await p.waitForTimeout(250);
  await p.click('.sheet .btn:has-text("Delete entry")'); await sheetGone();
  ok('delete from the sheet', !(await st()).entries.some(e => e.note === 'Snack'));
  await p.click('#toast button'); await p.waitForTimeout(200);
  ok('Undo brings it back', (await st()).entries.some(e => e.note === 'Snack'));

  // Setting the balance by hand changes the balance but not In and Out.
  const pills = () => p.locator('.hud .pills').textContent();
  const pillsBefore = await pills(), entriesBefore = (await st()).entries.length;
  await p.click('.hud button:has-text("Adjust balance")');
  await p.fill('[data-keep="b-set"]', '1000'); await p.click('.sheet .btn.primary'); await sheetGone();
  ok('Adjust balance keeps In and Out', (await pills()) === pillsBefore && (await p.textContent('.hud .big')).includes('1,000') && (await st()).entries.length === entriesBefore, pillsBefore + ' → ' + (await pills()));
  ok('In and Out count every entry', await p.evaluate(() => { const st = moneyState(); return st.tin === sum(st.es.filter(isIn), e => e.amount) && st.tout === sum(st.es.filter(e => e.dir === 'out'), e => e.amount) && st.tout > 0; }));
  await p.click('#toast button'); await p.waitForTimeout(200);

  // Sizes
  for (const w of [360, 384]) {
    await p.setViewportSize({ width: w, height: 900 }); await p.evaluate(() => render()); await p.waitForTimeout(150);
    const r = await p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, words: /\bfalse\b|undefined|NaN|\bnull\b|\[object/.test(document.getElementById('app').textContent) }));
    await sec('Entries').locator('.tl .eb').first().click(); await p.waitForTimeout(250);
    const r2 = await p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, words: /\bfalse\b|undefined|NaN|\bnull\b|\[object/.test(document.getElementById('sheet').textContent) }));
    await p.goBack(); await sheetGone();
    ok(w + ' px: page and edit sheet fit, nothing stray', !r.over && !r.words && !r2.over && !r2.words, JSON.stringify([r, r2]));
  }
  await p.screenshot({ path: OUT + '/balance-tags.png', fullPage: true });

  // Old data without tags or the new setting still works
  await p.evaluate(() => { delete CONFIG.entryTags; });
  await p.evaluate(() => { CONFIG.entryTags = CONFIG_DEFAULTS.entryTags; render(); });
  await p.click('.hud .btn:has-text("Money in")'); await p.waitForTimeout(200);
  ok('defaults fill in the tag list', (await logSheet.locator('.tagchips .chip').first().textContent()) === 'Food');
  await p.goBack(); await sheetGone();

  console.log(R.join('\n'));
  console.log('\n' + R.filter(r => r.startsWith('PASS')).length + ' passed, ' + R.filter(r => r.startsWith('FAIL')).length + ' failed');
  console.log('errors: ' + (errs.join(' | ') || 'none'));
  await b.close();
})().catch(e => { console.log(R.join('\n')); console.error('CRASH', e.message.split('\n').slice(0, 6).join('\n')); process.exit(1); });
