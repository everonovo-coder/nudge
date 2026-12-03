// V5.18 Auto: repeating items, times on items, must roll-over, dose reminder, refill from logs, the Auto page.
// Eastern time. Mon Nov 30 2026 is a Monday; Fri Dec 4, Sat Dec 5, Mon Dec 7. All data made up.
const { chromium, devices } = require('playwright');
const OUT = process.env.OUT || require('os').tmpdir();
const R = []; const ok = (n, c, x = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (x ? ' — ' + x : ''));
const at = s => new Date(s + '-05:00');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['Galaxy S24'], viewport: { width: 360, height: 1400 }, deviceScaleFactor: 1, timezoneId: 'America/New_York', serviceWorkers: 'block' });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  const T = async s => { await p.clock.setFixedTime(at(s)); await p.evaluate(() => { render(); if (SHEET.name) renderSheet(); }); await p.waitForTimeout(120); };
  // Open Nudge fresh at a time (the way the phone does: boot runs Auto first)
  const open = async s => { await p.evaluate(() => history.replaceState(null, '', location.pathname)); await p.clock.setFixedTime(at(s)); await p.reload(); await p.waitForTimeout(300); };
  const txt = async sel => ((await p.locator(sel).first().textContent().catch(() => '')) || '');
  const st = () => p.evaluate(() => JSON.parse(localStorage.getItem('nudge-local-v1')));
  const setData = fn => p.evaluate(fn);
  const noSideScroll = () => p.evaluate(() => { const sc = document.getElementById('scroll'); return sc.scrollWidth <= sc.clientWidth + 1 && document.documentElement.scrollWidth <= 361; });
  const sheetGone = () => p.waitForFunction(() => document.getElementById('sheet').hidden, null, { timeout: 2000 }).catch(() => {});

  await p.clock.setFixedTime(at('2026-11-30T10:00:00'));
  await p.goto('http://127.0.0.1:8123/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);

  /* ── Saved data ── */
  ok('new install: Auto on, refill from settings, nothing hidden or moved', await p.evaluate(() => JSON.stringify(S.auto) === JSON.stringify({ roll: true, dose: true, refillDays: null, skip: {}, moved: [] })));
  await p.evaluate(() => { const o = { v: 2, created: Date.now(), musts: [{ day: '2026-11-29', text: 'Old must', why: '', doneAt: null, setAt: 1 }], items: [{ id: 'a', text: 'Old item', list: 'today', doneAt: null, created: 1 }], checkins: {}, rest: { on: false, since: null }, rests: [], fuel: { entries: [], usuals: [], meds: [] }, health: { entries: [] }, money: { start: null, entries: [], streams: [], goals: [], games: [] }, notes: { pattern: '' }, lastBackup: null, seenVersion: '5.16.1' }; localStorage.setItem('nudge-local-v1', JSON.stringify(o)); });
  await open('2026-11-30T10:00:00');
  ok('older data without Auto gets the defaults and keeps everything', await p.evaluate(() => S.auto && S.auto.roll === true && S.auto.dose === true && Array.isArray(S.auto.moved) && S.items[0].text === 'Old item' && S.musts[0].text === 'Old must'));
  await p.evaluate(() => { localStorage.clear(); }); await open('2026-11-30T10:00:00');

  /* ── The Auto page ── */
  ok('Home foot links: Send to Claude, Auto, Backup', (await p.locator('.foot .link').allTextContents()).join('|') === 'Send to Claude|Auto|Backup');
  await p.click('.foot .link:has-text("Auto")'); await p.waitForTimeout(300);
  ok('Auto page: title and three sections', (await txt('#app h1')) === 'Auto' && (await p.locator('#app .sec .sl').allTextContents()).join('|') === 'Repeating|Must|Meds');
  ok('Auto page: On/Off for roll-over and the dose reminder, refill days', (await p.locator('#app .seg.onoff').count()) === 2 && (await p.locator('#app .seg.onoff button.on').allTextContents()).join() === 'On,On' && (await txt('#app .seg:not(.onoff) button.on')) === '7 days');
  ok('Auto page: nothing scrolls sideways at 360 px', await noSideScroll());

  /* ── Repeating items ── */
  await p.click('#app .link:has-text("+ Add")'); await p.waitForTimeout(200);
  ok('Repeating item sheet: Daily, Weekly, Monthly; starts today', (await p.locator('.sheet .seg button').allTextContents()).join() === 'Daily,Weekly,Monthly' && await p.inputValue('[data-keep="ra-date"]') === '2026-11-30');
  await p.fill('[data-keep="ra-text"]', 'Water the plants');
  await p.click('.sheet .seg button:has-text("Weekly")');
  ok('typed text stays when picking Weekly', await p.inputValue('[data-keep="ra-text"]') === 'Water the plants');
  await p.click('.sheet .btn:has-text("Add")'); await sheetGone(); await p.waitForTimeout(200);
  ok('listed on Auto: Weekly · Mon', (await txt('#app .tl .w')) === 'Water the plants' && (await txt('#app .tl .d')) === 'Weekly · Mon' && (await txt('#app .sec .sr')) === '1');
  await p.evaluate(() => go('home')); await p.waitForTimeout(300);
  const row = p.locator('.listsec', { hasText: 'Today' }).locator('.item', { hasText: 'Water the plants' });
  ok('on Today with the loop mark', await row.count() === 1 && await row.locator('.rp svg').count() === 1 && (await row.locator('.rp').getAttribute('aria-label')) === 'Weekly · Mon');
  await row.locator('.ck').click(); await p.waitForTimeout(800);
  let s = await st();
  const nx = s.items.filter(i => i.text === 'Water the plants' && !i.doneAt);
  ok('ticked: done, and the next one is on Mon Dec 7 in Coming up', s.items.some(i => i.text === 'Water the plants' && i.doneAt) && nx.length === 1 && nx[0].date === '2026-12-07' && nx[0].list === 'coming' && nx[0].repeat === 'weekly', JSON.stringify(nx));
  ok('Coming up shows it with its date', (await p.locator('.listsec', { hasText: 'Coming up' }).locator('.item', { hasText: 'Water the plants' }).locator('.val').textContent()) === 'Dec 7');
  await p.locator('.listsec.muted .item', { hasText: 'Water the plants' }).locator('.ck').click(); await p.waitForTimeout(300);
  s = await st();
  ok('unticked in Done: the next one is taken back off', s.items.filter(i => i.text === 'Water the plants').length === 1 && !s.items[0].doneAt);
  // ticked late: back on its own weekday
  await T('2026-12-02T11:00:00');
  await p.locator('.listsec', { hasText: 'Today' }).locator('.item', { hasText: 'Water the plants' }).locator('.ck').click(); await p.waitForTimeout(800);
  s = await st();
  ok('ticked late on Wed: next is still Mon Dec 7, not Wed Dec 9', s.items.filter(i => i.text === 'Water the plants' && !i.doneAt).map(i => i.date).join() === '2026-12-07');
  // the schedule itself
  ok('next dates: daily, weekly, monthly, 31st through short months, early ticks', await p.evaluate(() => {
    const k = '2026-12-02';
    return nextDate({ repeat: 'daily' }, k) === '2026-12-03' && nextDate({ repeat: 'daily', date: '2026-11-20' }, k) === '2026-12-03'
      && nextDate({ repeat: 'weekly', date: '2026-12-04' }, k) === '2026-12-11'
      && nextDate({ repeat: 'monthly', date: '2026-11-15' }, k) === '2026-12-15'
      && nextDate({ repeat: 'monthly', date: '2027-01-31', anchor: 31 }, '2027-01-31') === '2027-02-28'
      && nextDate({ repeat: 'monthly', date: '2027-02-28', anchor: 31 }, '2027-02-28') === '2027-03-31'
      && nextDate({ repeat: 'monthly', date: '2027-12-31', anchor: 31 }, '2027-12-31') === '2028-01-31';
  }));
  // daily, from the item sheet
  await p.evaluate(() => { S.items.push({ id: 'vit', text: 'Vitamins', value: '', list: 'today', doneAt: null, created: Date.now() }); save(); render(); });
  await p.locator('.listsec:not(.muted) .item button.txt', { hasText: 'Vitamins' }).click(); await p.waitForTimeout(200);
  await p.click('.sheet .seg.rep button:has-text("Daily")');
  await p.click('.sheet .btn.primary:has-text("Save")'); await sheetGone(); await p.waitForTimeout(200);
  ok('item sheet: Daily saved', await p.evaluate(() => S.items.find(i => i.id === 'vit').repeat === 'daily'));
  await p.locator('.listsec:not(.muted) .item', { hasText: 'Vitamins' }).locator('.ck').click(); await p.waitForTimeout(800);
  ok('daily ticked: next one Tomorrow in Coming up', (await p.locator('.listsec', { hasText: 'Coming up' }).locator('.item', { hasText: 'Vitamins' }).locator('.val').textContent()) === 'Tomorrow');
  await T('2026-12-03T09:00:00');
  ok('next morning it is on Today by itself', await p.locator('.listsec', { hasText: 'Today' }).locator('.item', { hasText: 'Vitamins' }).count() === 1);
  // Once stops it
  await p.locator('.listsec:not(.muted) .item button.txt', { hasText: 'Vitamins' }).click(); await p.waitForTimeout(200);
  await p.click('.sheet .seg.rep button:has-text("Once")');
  await p.click('.sheet .btn.primary:has-text("Save")'); await sheetGone(); await p.waitForTimeout(200);
  await p.locator('.listsec:not(.muted) .item', { hasText: 'Vitamins' }).locator('.ck').click(); await p.waitForTimeout(800);
  ok('set to Once: ticking it makes no next one', await p.evaluate(() => !S.items.some(i => i.text === 'Vitamins' && !i.doneAt)));
  // Next from Today, Make it the must, Delete
  await p.evaluate(() => { S.items = S.items.filter(i => i.list !== 'today' || i.doneAt); S.items.push({ id: 'r1', text: 'Stretch', value: '', list: 'today', repeat: 'daily', doneAt: null, created: 1 }); S.musts.push({ day: today(), text: 'Made-up must', why: '', doneAt: Date.now(), setAt: 1 }); save(); render(); });
  await p.click('.nextup .btn:has-text("Done")'); await p.waitForTimeout(300);
  ok('Done from Next from Today makes the next one', await p.evaluate(() => S.items.filter(i => i.text === 'Stretch' && !i.doneAt && i.date === '2026-12-04').length === 1));
  await p.evaluate(() => { S.musts = []; S.items.push({ id: 'r2', text: 'Tidy desk', value: '', list: 'today', repeat: 'weekly', doneAt: null, created: 2 }); save(); render(); });
  await p.locator('.listsec:not(.muted) .item button.txt', { hasText: 'Tidy desk' }).click(); await p.waitForTimeout(200);
  await p.click('.sheet .btn:has-text("Make it the must")'); await p.waitForTimeout(500);
  ok('a repeating item made the must carries on next week', await p.evaluate(() => mustFor(today()).text === 'Tidy desk' && S.items.filter(i => i.text === 'Tidy desk').map(i => i.date).join() === '2026-12-10'));
  await p.locator('.listsec:not(.muted) .item button.txt', { hasText: 'Tidy desk' }).click(); await p.waitForTimeout(200);
  await p.click('.sheet .btn:has-text("Delete")'); await sheetGone(); await p.waitForTimeout(200);
  ok('Delete stops it: no next one', await p.evaluate(() => !S.items.some(i => i.text === 'Tidy desk')));

  /* ── Times on items ── */
  await p.evaluate(() => { S.musts = []; S.items = [
    { id: 't1', text: 'First thing', value: '', list: 'today', doneAt: null, created: 1 },
    { id: 't2', text: 'Call the bank', value: '', list: 'today', time: '14:00', doneAt: null, created: 2 },
    { id: 't3', text: 'Second thing', value: '', list: 'today', doneAt: null, created: 3 }]; save(); });
  await T('2026-12-03T10:00:00');
  let order = await p.locator('.listsec', { hasText: 'Today' }).locator('.item .txt').allTextContents();
  ok('before its time: waits at the bottom of Today with 2:00 pm', order.join('|') === 'First thing|Second thing|Call the bank' && (await txt('.item:has-text("Call the bank") .val.wait')) === '2:00 pm', order.join('|'));
  await T('2026-12-03T14:05:00');
  order = await p.locator('.listsec', { hasText: 'Today' }).locator('.item .txt').allTextContents();
  ok('from its time: at the top, in the accent', order.join('|') === 'Call the bank|First thing|Second thing' && await p.locator('.item:has-text("Call the bank") .val.due').count() === 1, order.join('|'));
  await p.locator('.listsec:not(.muted) .item button.txt', { hasText: 'First thing' }).click(); await p.waitForTimeout(200);
  await p.fill('[data-keep="it-time"]', '16:30');
  await p.click('.sheet .btn.primary:has-text("Save")'); await sheetGone(); await p.waitForTimeout(200);
  ok('item sheet: At saves a time', await p.evaluate(() => S.items.find(i => i.id === 't1').time === '16:30') && (await txt('.item:has-text("First thing") .val')) === '4:30 pm');

  /* ── Must roll-over ── */
  const callMust = (day, extra) => Object.assign({ day, text: 'Call the clinic', why: '', doneAt: null, setAt: 1, kind: 'call', phone: '555-0100', open: '09:00', close: '16:00', weekdays: true, notes: 'Ref 12' }, extra || {});
  await setData(() => { S.items = []; S.musts = []; save(); });
  await p.evaluate(m => { S.musts = [m]; save(); }, callMust('2026-12-04'));
  await open('2026-12-04T10:00:00');
  ok('during its hours: it stays', await p.evaluate(() => mustFor('2026-12-04') && !S.auto.moved.length) && await p.locator('.nowcard').count() === 0);
  await open('2026-12-04T17:30:00');
  s = await st();
  ok('opened after close on Fri: moved to Mon, once, with its details', s.musts.length === 1 && s.musts[0].day === '2026-12-07' && s.musts[0].rolled === 1 && s.musts[0].from === '2026-12-04' && s.musts[0].phone === '555-0100' && s.musts[0].notes === 'Ref 12', JSON.stringify(s.musts));
  ok('Home says so once: Moved to Mon, the must, Did it', (await txt('.nowcard .nr.moved b')) === 'Moved to Mon' && (await txt('.nowcard .nr.moved .nt span')) === 'Call the clinic' && await p.locator('.nowcard .nr.moved .btn', { hasText: 'Did it' }).count() === 1);
  ok('the notice fits on one line at 360 px', await p.evaluate(() => { const b = document.querySelector('.nowcard .nr.moved b'); return b.scrollWidth <= b.clientWidth && b.getClientRects().length === 1 && b.offsetHeight < 26; }));
  ok('today is free for another must', await p.locator('[data-keep="must-text"]').count() === 1);
  ok('Home with the Now card: nothing scrolls sideways', await noSideScroll());
  await p.screenshot({ path: OUT + '/auto-home-moved.png' });
  await p.click('.nowcard .nr.moved .x'); await p.waitForTimeout(200);
  ok('× clears it', await p.locator('.nowcard').count() === 0);
  await open('2026-12-04T19:00:00');
  ok('reopened: it doesn’t come back', await p.locator('.nowcard').count() === 0);
  await open('2026-12-05T10:00:00');
  ok('next day: the notice list is cleared', await p.evaluate(() => S.auto.moved.length === 0));
  // only once
  await open('2026-12-07T17:00:00');
  s = await st();
  ok('missed again on Mon: it stays put (only one move by itself)', s.musts.length === 1 && s.musts[0].day === '2026-12-07' && !s.auto.moved.length);
  ok('and the card offers the move by hand', (await txt('.must .movebtn')) === 'Move it to tomorrow');
  // Already done
  await p.evaluate(m => { S.musts = [m]; S.auto.moved = []; save(); }, callMust('2026-12-04'));
  await open('2026-12-04T17:00:00');
  await p.click('.nowcard .nr.moved .btn:has-text("Did it")'); await p.waitForTimeout(400);
  s = await st();
  ok('Did it: back on Fri, marked done, +10 XP, notice gone', s.musts.length === 1 && s.musts[0].day === '2026-12-04' && !!s.musts[0].doneAt && await p.locator('.nowcard').count() === 0 && (await txt('#toast')).startsWith('Must done'));
  ok('Fri’s must card shows it done', (await txt('.must .mdone')).startsWith('Done'));
  // next open day already has a must
  await p.evaluate(m => { S.musts = [m, { day: '2026-12-07', text: 'Made-up Monday must', why: '', doneAt: null, setAt: 1 }]; S.auto.moved = []; save(); }, callMust('2026-12-04'));
  await open('2026-12-04T18:00:00');
  ok('Mon already has a must: it goes to Tue, Mon’s stays', await p.evaluate(() => mustFor('2026-12-08') && mustFor('2026-12-08').text === 'Call the clinic' && mustFor('2026-12-07').text === 'Made-up Monday must') && (await txt('.nowcard .nr.moved b')) === 'Moved to Tue');
  // a weekend must, opened on Saturday
  await p.evaluate(m => { S.musts = [m]; S.auto.moved = []; save(); }, callMust('2026-12-05'));
  await open('2026-12-05T09:30:00');
  ok('a weekdays-only call on Saturday: moved to Mon', await p.evaluate(() => S.musts[0].day === '2026-12-07'));
  // missed Friday, opened on Monday morning: today
  await p.evaluate(m => { S.musts = [m]; S.auto.moved = []; save(); }, callMust('2026-12-04'));
  await open('2026-12-07T08:00:00');
  ok('Fri’s missed call opened Mon morning: moved to today', await p.evaluate(() => S.musts[0].day === '2026-12-07') && (await txt('.nowcard .nr.moved b')) === 'Moved to today' && (await txt('.must .task')) === 'Call the clinic');
  // old ones stay put
  await p.evaluate(m => { S.musts = [m]; S.auto.moved = []; save(); }, callMust('2026-11-30'));
  await open('2026-12-07T10:00:00');
  ok('a call must from a week ago doesn’t follow you: carry-over is offered instead', await p.evaluate(() => S.musts[0].day === '2026-11-30') && (await txt('.must .carry')).includes('Call the clinic'));
  // tasks and forms don't roll
  await p.evaluate(() => { S.musts = [{ day: '2026-12-04', text: 'Made-up task', why: '', doneAt: null, setAt: 1 }]; save(); });
  await open('2026-12-05T10:00:00');
  ok('a plain task must doesn’t move by itself', await p.evaluate(() => S.musts[0].day === '2026-12-04'));
  // off
  await p.evaluate(m => { S.musts = [m]; S.auto.roll = false; save(); }, callMust('2026-12-04'));
  await open('2026-12-04T17:00:00');
  ok('roll-over off: it stays', await p.evaluate(() => S.musts[0].day === '2026-12-04' && !S.auto.moved.length));
  // coming back to Nudge (not only opening it) also runs it
  await p.evaluate(() => { S.auto.roll = true; save(); });
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForTimeout(200);
  ok('coming back to Nudge runs it too', await p.evaluate(() => S.musts[0].day === '2026-12-07'));

  /* ── Dose reminder ── */
  await p.evaluate(() => { S.musts = []; S.auto.moved = []; S.fuel.meds = [{ id: 'm1', item: 'Concerta (methylphenidate)', dose: 36, time: '08:00', supply: 30, pickup: '2026-11-20' }]; S.fuel.entries = []; save(); });
  await open('2026-12-03T07:30:00');
  ok('before the usual time: nothing', await p.locator('.nowcard').count() === 0);
  await T('2026-12-03T08:00:00');
  ok('at the usual time, not logged: name, usual time, Took it', (await txt('.nowcard .nr.dose b')) === 'Concerta 36 mg' && (await txt('.nowcard .nr.dose .nt span')) === 'usually 8:00 am' && await p.locator('.nowcard .nr.dose .btn.primary', { hasText: 'Took it' }).count() === 1);
  ok('its button is in Fuel’s colour', (await p.locator('.nowcard .nr.dose .btn').evaluate(el => getComputedStyle(el).backgroundColor)) === 'rgb(255, 154, 69)');
  await p.screenshot({ path: OUT + '/auto-home-dose.png' });
  await p.click('.nowcard .nr.dose .btn'); await p.waitForTimeout(300);
  ok('Took it logs the dose and the reminder goes', await p.evaluate(() => S.fuel.entries.filter(e => e.type === 'medication' && e.item === 'Concerta (methylphenidate)' && e.dose === 36).length === 1) && await p.locator('.nowcard').count() === 0);
  await open('2026-12-04T09:00:00');
  await p.click('.nowcard .nr.dose .x'); await p.waitForTimeout(200);
  ok('× hides it for today', await p.locator('.nowcard').count() === 0 && (await txt('#toast')).startsWith('Hidden for today'));
  await open('2026-12-04T11:00:00');
  ok('still hidden after reopening', await p.locator('.nowcard').count() === 0);
  await open('2026-12-05T08:30:00');
  ok('back the next day', await p.locator('.nowcard .nr.dose').count() === 1);
  await p.evaluate(() => { S.auto.dose = false; save(); render(); });
  ok('dose reminder off: nothing', await p.locator('.nowcard').count() === 0);
  // learned from logs
  await p.evaluate(() => {
    S.auto.dose = true; S.fuel.meds = [{ id: 'm2', item: 'Biphentin (methylphenidate)', dose: 20, time: '', supply: null, pickup: '' }];
    const t = (d, hm) => new Date(d + 'T' + hm + ':00-05:00').getTime();
    S.fuel.entries = [['2026-12-01', '07:50'], ['2026-12-02', '08:05'], ['2026-12-03', '08:10'], ['2026-12-03', '20:00']].map(([d, hm], i) => ({ id: 'e' + i, type: 'medication', item: 'Biphentin (methylphenidate)', dose: 20, at: t(d, hm) }));
    save();
  });
  await open('2026-12-04T08:10:00');
  ok('no usual time set: learned from logs (first dose of 3 days, middle one)', await p.evaluate(() => usualTime(S.fuel.meds[0]) === '08:05') && (await txt('.nowcard .nr.dose .nt span')) === 'usually 8:05 am');
  await p.click('.foot .link:has-text("Auto")'); await p.waitForTimeout(300);
  ok('Auto page shows the time and where it came from', (await p.locator('#app .tl').allTextContents()).some(t => t === '8:05 amBiphentin 20 mgfrom logs'), (await p.locator('#app .tl').allTextContents()).join('|'));
  await p.evaluate(() => { S.fuel.entries = S.fuel.entries.slice(2); save(); render(); });
  ok('fewer than 3 days logged: not enough logs, no reminder', (await p.locator('#app .tl').allTextContents()).some(t => t.includes('not enough logs')) && await p.evaluate(() => usualTime(S.fuel.meds[0]) === null));

  /* ── Refill ── */
  await p.evaluate(() => {
    S.fuel.meds = [{ id: 'm3', item: 'Concerta (methylphenidate)', dose: 36, time: '08:00', supply: 30, pickup: '2026-11-10' }];
    const t = (d, hm) => new Date(d + 'T' + hm + ':00-05:00').getTime();
    S.fuel.entries = [];
    ['2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29'].forEach((d, i) => S.fuel.entries.push({ id: 'd' + i, type: 'medication', item: 'Concerta (methylphenidate)', dose: 36, at: t(d, '08:00') }));
    save();
  });
  await open('2026-11-30T10:00:00');
  ok('one dose a day: runs out Dec 10 as before', await p.evaluate(() => refillOf(S.fuel.meds[0]).runOut === '2026-12-10' && refillOf(S.fuel.meds[0]).left === 10 && !refillOf(S.fuel.meds[0]).soon));
  await p.evaluate(() => { const t = (d, hm) => new Date(d + 'T' + hm + ':00-05:00').getTime(); S.fuel.entries.push({ id: 'x1', type: 'medication', item: 'Concerta (methylphenidate)', dose: 36, at: t('2026-11-26', '14:00') }, { id: 'x2', type: 'medication', item: 'Concerta (methylphenidate)', dose: 36, at: t('2026-11-28', '14:00') }); save(); });
  ok('two extra doses logged: runs out 2 days sooner', await p.evaluate(() => refillOf(S.fuel.meds[0]).runOut === '2026-12-08' && refillOf(S.fuel.meds[0]).left === 8));
  await p.click('.foot .link:has-text("Auto")'); await p.waitForTimeout(300);
  await p.click('#app .seg:not(.onoff) button:has-text("10 days")'); await p.waitForTimeout(200);
  ok('refill warning set to 10 days on Auto: saved, and it warns now', await p.evaluate(() => S.auto.refillDays === 10 && refillOf(S.fuel.meds[0]).soon === true));
  await p.evaluate(() => go('home')); await p.waitForTimeout(300);
  ok('the Fuel tile warns: 8 days', (await p.locator('.t-fuel .pts').textContent()) === '8 days Concerta refill', await p.locator('.t-fuel .pts').textContent());
  await p.click('.foot .link:has-text("Auto")'); await p.waitForTimeout(300);
  ok('Auto page with meds: nothing scrolls sideways', await noSideScroll());
  await p.screenshot({ path: OUT + '/auto-page.png' });

  /* ── Add links and Send to Claude ── */
  const pack = { v: 1, id: 'auto-test-1', items: [{ text: 'Gym', date: '2026-12-03', repeat: 'weekly', time: '18:00' }, { text: 'Plain item' }] };
  const code = Buffer.from(JSON.stringify(pack)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  await p.evaluate(() => { S.items = []; save(); go('home'); });
  await p.evaluate(c => { location.hash = '#add=' + c; }, code); await p.waitForTimeout(400);
  ok('add link preview shows the time and the repeat', (await p.locator('.sheet .tl').allTextContents()).some(t => t.includes('Gym') && t.includes('6:00 pm') && t.includes('weekly')));
  await p.click('.sheet .btn.primary:has-text("Add")'); await p.waitForTimeout(300);
  ok('added with repeat and time; a plain one stays plain', await p.evaluate(() => { const g = S.items.find(i => i.text === 'Gym'), q = S.items.find(i => i.text === 'Plain item'); return g.repeat === 'weekly' && g.time === '18:00' && g.list === 'coming' && !q.repeat && !q.time; }));
  ok('Send to Claude: (Thu Dec 3, weekly, from 6:00 pm)', await p.evaluate(() => nudgeUpdate().includes('Gym (Thu Dec 3, weekly, from 6:00 pm)')));

  ok('no page errors', errs.length === 0, errs.join(' | '));
  console.log(R.join('\n'));
  console.log('errors: ' + (errs.length ? errs.join(' | ') : 'none'));
  console.log(R.filter(r => r.startsWith('PASS')).length + '/' + R.length);
  await b.close();
})().catch(e => { console.log('CRASH ' + e.stack); process.exit(1); });
