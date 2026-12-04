// V5.13 and 5.13.1: edit anything after the fact, one way to edit and delete, small pictures and build-up. Made-up data only.
const { chromium, devices } = require('playwright');
const R = []; const ok = (n, c, x = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (x ? ' — ' + x : ''));
const BASE = 'http://127.0.0.1:8123/';
const ET = s => new Date(s + '-05:00').getTime();   // Eastern standard time
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['Galaxy S24'], viewport: { width: 360, height: 1000 }, deviceScaleFactor: 1, timezoneId: 'America/New_York', serviceWorkers: 'block' });
  const p = await ctx.newPage(); const errs = [], dialogs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => { dialogs.push(d.message()); d.dismiss(); });
  const st = () => p.evaluate(() => JSON.parse(localStorage.getItem('nudge-local-v1')));
  const txt = sel => p.textContent(sel);
  const start = async (when, data) => {
    await p.clock.setFixedTime(new Date(ET(when)));
    await p.goto(BASE); await p.evaluate(() => localStorage.clear());
    await p.evaluate(d => localStorage.setItem('nudge-local-v1', JSON.stringify(Object.assign({ v: 2, created: 1, musts: [], items: [], rests: [] }, d))), data);
    await p.reload(); await p.waitForTimeout(250);
    await p.evaluate(() => { history.replaceState(null, ''); show('home'); }); await p.waitForTimeout(150);
  };
  const sheetGone = async () => { await p.waitForTimeout(300); return p.evaluate(() => document.getElementById('sheet').hidden); };

  /* Home: tiles have a picture each; a done must can be taken back */
  const homeData = {
    musts: [{ day: '2026-12-01', text: 'Send the form', why: '', doneAt: ET('2026-12-01T11:00:00'), setAt: 1 }],
    rests: [{ start: ET('2026-11-30T23:00:00'), end: ET('2026-12-01T06:00:00') }],
    fuel: { entries: [{ id: 'd', type: 'medication', item: 'Concerta (methylphenidate)', dose: 18, at: ET('2026-12-01T08:00:00') }], usuals: [], meds: [] },
    notes: { stuckStep: 2 },
  };
  await start('2026-12-01T14:00:00', homeData);
  const viz = await p.evaluate(() => [...document.querySelectorAll('.ptile')].map(t => { const v = t.querySelector('.tviz i'); return v ? v.style.width : t.querySelectorAll('.tdots i.on').length + ' of ' + t.querySelectorAll('.tdots i').length; }));
  ok('each Home tile has a small picture', viz.length === 4 && viz.every(Boolean), JSON.stringify(viz));
  ok('Fuel tile: how far through the dose; Health: 7h on a 12h scale with the 7 to 9 h band; Stuck: 3 of 7 steps', await p.evaluate(() => {
    const f = document.querySelector('.t-fuel .tviz'), hl = document.querySelector('.t-health .tviz');
    return f.classList.contains('med') && parseFloat(f.querySelector('i').style.width) === Math.round(medState(S.fuel.entries[0]).pct * 10) / 10
      && hl.querySelector('i').style.width === '58.3%' && hl.querySelector('b').style.left === '58.3%' && hl.querySelector('b').style.width === '16.7%';
  }) && viz[3] === '3 of 7');
  ok('Stuck tile shows the step number', (await txt('.t-stuck .pts')) === 'Step ' + (await p.evaluate(() => S.notes.stuckStep + 1)), await txt('.t-stuck .pts'));

  /* V5.13.1: the pictures line up across each row, whatever the text; the Fuel picture follows its line */
  const tilesAt = () => p.evaluate(() => [...document.querySelectorAll('.ptile')].map(t => {
    const v = t.querySelector('.tviz, .tdots').getBoundingClientRect(), hd = t.querySelector('.pth').getBoundingClientRect();
    return { bar: Math.round(v.bottom), head: Math.round(hd.top), lines: Math.round(t.querySelector('.pts').getBoundingClientRect().height / 18) };
  }));
  const lined = ts => Math.abs(ts[0].bar - ts[1].bar) <= 1 && Math.abs(ts[2].bar - ts[3].bar) <= 1 && ts[0].head === ts[1].head && ts[2].head === ts[3].head;
  let ts = await tilesAt();
  ok('tile pictures and titles line up across each row', lined(ts), JSON.stringify(ts));
  await start('2026-12-01T14:00:00', {
    rests: [{ start: ET('2026-11-30T23:00:00'), end: ET('2026-12-01T07:00:00') }],
    fuel: { entries: [], usuals: [], meds: [{ id: 'm1', item: 'Concerta (methylphenidate)', dose: 18, time: '', supply: 30, pickup: '2026-11-04' }] },
    notes: { stuckStep: 3 },
  });
  ts = await tilesAt();
  ok('still lined up when one tile in a row has two lines and the other one', lined(ts) && ts.some((t, i) => t.lines !== ts[i ^ 1].lines), JSON.stringify(ts));
  ok('Fuel tile: a refill line shows days left as its picture', (await txt('.t-fuel .pts')) === '3 days Concerta refill'
    && await p.evaluate(() => { const f = document.querySelector('.t-fuel .tviz'); return f.classList.contains('refill') && parseFloat(f.querySelector('i').style.width) === 10; }));
  ok('the sleep goal is a stretch of the bar, not a box', await p.evaluate(() => { const b = getComputedStyle(document.querySelector('.t-health .tviz b')); return b.borderTopWidth === '0px' && b.top === '0px'; }));
  await start('2026-12-01T14:00:00', homeData);
  ok('a done must shows Not done', await p.locator('.must .mlinks button', { hasText: 'Not done' }).count() === 1);
  await p.click('.must .mlinks button:has-text("Not done")'); await p.waitForTimeout(200);
  ok('Not done takes it back, any time that day', (await st()).musts[0].doneAt === null && !(await p.getAttribute('.must .mdone', 'disabled')));
  await p.click('#toast button'); await p.waitForTimeout(200);
  ok('Undo marks it done again', (await st()).musts[0].doneAt === ET('2026-12-01T11:00:00'));
  // Clear: no pop-up, Undo instead
  await p.evaluate(() => { S.musts[0].doneAt = null; commit(); });
  await p.click('.must .mlinks button:has-text("Edit")'); await p.click('.must .btn.ghost:has-text("Clear")'); await p.waitForTimeout(200);
  ok('Clear works without a pop-up and offers Undo', (await st()).musts.length === 0 && dialogs.length === 0 && (await txt('#toast')).includes('Undo'));
  await p.click('#toast button'); await p.waitForTimeout(200);
  ok('Undo puts the must back', (await st()).musts.length === 1);
  // Moving onto a day that has a must asks in a sheet
  await p.evaluate(() => {
    Object.assign(S.musts[0], { kind: 'call', phone: '555-0100', open: '09:00', close: '12:00', weekdays: true });
    S.musts.push({ day: '2026-12-02', text: 'Other must', why: '', doneAt: null, setAt: 1 }); commit();
  });
  await p.click('.must .movebtn'); await p.waitForTimeout(200);
  ok('moving onto a day with a must asks in a sheet, not a pop-up', (await txt('.sheet h2')) === 'Move the must' && dialogs.length === 0);
  await p.click('.sheet .btn.primary:has-text("Use this one")'); await p.waitForTimeout(300);
  let s = await st();
  ok('Use this one moves it and puts the other on Today', s.musts.length === 1 && s.musts[0].day === '2026-12-02' && s.musts[0].text === 'Send the form' && s.items.some(i => i.text === 'Other must' && i.list === 'today'));
  // item sheet: Edit item with labels
  await p.locator('.item .txt', { hasText: 'Other must' }).click(); await p.waitForTimeout(200);
  ok('item sheet: Edit item, labelled What, When, At, Note, with Once to Monthly', (await txt('.sheet h2')) === 'Edit item' && (await p.locator('.sheet .frow > .lbl').allTextContents()).join() === 'What,When,At,Note'
    && (await p.locator('.sheet .seg.rep button').allTextContents()).join() === 'Once,Daily,Weekly,Monthly' && (await txt('.sheet .seg.rep button.on')) === 'Once');
  await p.click('.sheet .x'); await sheetGone();
  // Status: one XP line, no Pages row
  await p.evaluate(() => go('status')); await p.waitForTimeout(200);
  ok('Status: no Pages row, one line about the next level', !(await txt('#app')).includes('Pages') && (await p.locator('.hud p.small').count()) === 1);

  /* Health: tap a day on Last 7 days (Movement) to change its moves */
  await start('2026-12-01T14:00:00', { health: { entries: [
    { id: 'a', kind: 'move', move: 'Walk', minutes: 30, at: ET('2026-11-29T10:00:00') },
    { id: 'b', kind: 'move', move: 'Bike', minutes: 45, at: ET('2026-11-30T17:00:00') },
    { id: 'c', kind: 'move', move: 'Walk', minutes: 10, at: ET('2026-12-01T09:00:00') }] } });
  await p.evaluate(() => { setOpen('h-move', true); go('health'); }); await p.waitForTimeout(400);
  const mv = await p.evaluate(() => { const c = [...document.querySelectorAll('svg.chart')][1]; return [...c.querySelectorAll('text')].map(t => t.textContent); });
  ok('Movement chart has a scale on the left like Sleep', mv.slice(0, 3).join() === '0m,30m,60m', mv.join(','));
  await p.evaluate(() => { const c = [...document.querySelectorAll('svg.chart')][1], r = c.querySelectorAll('rect[fill=transparent]'); r[5].dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  await p.waitForTimeout(200);
  ok('tapping a day lists its moves', (await p.locator('.readout', { hasText: 'Mon Nov 30 · 45 min' }).count()) === 1 && await p.locator('.tl.tap', { hasText: 'Bike' }).count() === 1);
  await p.locator('.tl.tap', { hasText: 'Bike' }).click(); await p.waitForTimeout(200);
  await p.fill('[data-keep="me-min"]', '50'); await p.click('.sheet .btn.primary:has-text("Save")'); await p.waitForTimeout(300);
  s = await st();
  ok('a past move is changed and keeps its day', s.health.entries.find(e => e.id === 'b').minutes === 50 && s.health.entries.find(e => e.id === 'b').at === ET('2026-11-30T17:00:00'));
  await p.locator('.tl.tap', { hasText: 'Bike' }).click(); await p.waitForTimeout(200);
  await p.click('.sheet .btn:has-text("Delete")'); await p.waitForTimeout(300);
  ok('a past move can be deleted', !(await st()).health.entries.some(e => e.id === 'b'));
  await p.click('#toast button'); await p.waitForTimeout(200);

  /* Balance: goals, streams, entries, game shelf */
  const entries = []; for (let i = 0; i < 70; i++) entries.push({ id: 'e' + i, date: '2026-11-' + String(1 + (i % 28)).padStart(2, '0'), dir: 'out', stream: '', amount: 1 + i, note: 'Thing ' + i, createdAt: i });
  entries.push({ id: 'p1', date: '2026-11-20', dir: 'in', stream: 'Shifts', amount: 100, note: '', createdAt: 99 });
  await start('2026-12-01T14:00:00', { money: { start: { amount: 5000, setAt: 0 }, entries, goals: [{ id: 'g1', name: 'Boots', target: 100, taxed: false, level: 'High', cat: 'Clothes', due: '2026-12-20', prio: 0 }],
    streams: [{ id: 's1', name: 'Shifts', expected: { amount: 300, per: 'month', when: '' }, note: '' }, { id: 's2', name: 'Benefit', expected: { amount: 900, per: 'quarter', when: '' }, note: '' }], games: [{ id: 'gm', title: 'Puzzle game', plat: 'Switch', val: 20, act: 'Sell', sold: null }] } });
  await p.evaluate(() => { setOpen('b-streams', true); setOpen('b-entries', true); go('balance'); }); await p.waitForTimeout(400);
  ok('a goal shows its category and date, with no buttons on the card', (await txt('.goal .gm')).includes('Clothes · by Dec 20') && await p.locator('.goal .mini').count() === 0);
  ok('all covered: no "All goals covered" line repeated under the bar', !(await txt('#app')).includes('All goals covered'));
  ok('expected income is per month in both places', (await txt('.hud')).includes('+$300/mo') && (await p.locator('.sec', { hasText: 'Revenue streams' }).textContent()).includes('~$300/mo'));
  await p.locator('.goal', { hasText: 'Shifts' }).click(); await p.waitForTimeout(200);
  ok('tap a stream: Edit stream with its name and expected amount', (await txt('.sheet h2')) === 'Edit stream' && (await p.inputValue('[data-keep="s-name"]')) === 'Shifts' && (await p.inputValue('[data-keep="s-exp"]')) === '300');
  await p.fill('[data-keep="s-name"]', 'Weekend shifts'); await p.fill('[data-keep="s-exp"]', '250');
  await p.click('.sheet .btn.primary:has-text("Save")'); await sheetGone();
  s = await st();
  ok('renaming a stream moves its entries to the new name', s.money.streams[0].name === 'Weekend shifts' && s.money.streams[0].expected.amount === 250 && s.money.entries.find(e => e.id === 'p1').stream === 'Weekend shifts');
  await p.click('#toast button'); await p.waitForTimeout(200);
  s = await st();
  ok('Undo puts the old name back on both', s.money.streams[0].name === 'Shifts' && s.money.entries.find(e => e.id === 'p1').stream === 'Shifts');
  ok('entries: 60 shown, tap to edit, no ×', await p.locator('#app .list-card .tl.tap').count() === 60 && await p.locator('#app .list-card .x').count() === 0);
  await p.click('.btn:has-text("Show 11 more")'); await p.waitForTimeout(200);
  ok('Show more reaches the older entries', await p.locator('#app .list-card .tl.tap').count() === 71);
  await p.locator('#app .list-card .tl.tap').last().click(); await p.waitForTimeout(200);
  ok('entry sheet: labels on the left, Delete', (await p.locator('.sheet .frow > .lbl.fixed').allTextContents()).join() === 'Amount,Note,Date' && await p.locator('.sheet .btn.ghost', { hasText: /^Delete$/ }).count() === 1);
  await p.click('.sheet .x'); await sheetGone();
  await p.evaluate(() => go('shelf')); await p.waitForTimeout(300);
  await p.click('button[aria-label="Edit Puzzle game"]'); await p.waitForTimeout(200);
  await p.fill('[data-keep="ge-title"]', 'Puzzle game deluxe'); await p.fill('[data-keep="ge-val"]', '25');
  await p.click('.sheet .btn.primary:has-text("Save")'); await sheetGone();
  s = await st();
  ok('a game is renamed and revalued in a sheet, no pop-up boxes', s.money.games[0].title === 'Puzzle game deluxe' && s.money.games[0].val === 25 && dialogs.length === 0);

  /* Build-up: on page open only, and never with reduced motion */
  await p.evaluate(() => go('home')); await p.waitForTimeout(100);
  await p.evaluate(() => go('health')); await p.waitForTimeout(50);
  ok('charts build up when a page opens', await p.evaluate(() => document.getElementById('app').classList.contains('build')));
  await p.waitForTimeout(1600);
  ok('then stay still', await p.evaluate(() => !document.getElementById('app').classList.contains('build')));
  const rc = await b.newContext({ ...devices['Galaxy S24'], viewport: { width: 360, height: 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const q = await rc.newPage(); await q.goto(BASE); await q.waitForTimeout(300);
  ok('reduced motion: nothing builds up', await q.evaluate(() => { go('health'); return !document.getElementById('app').classList.contains('build'); }));
  await rc.close();

  ok('no pop-up boxes anywhere in these steps', dialogs.length === 0, dialogs.join(' | '));
  console.log(R.join('\n'));
  console.log('errors: ' + (errs.length ? errs.join(' | ') : 'none'));
  await b.close();
})();
