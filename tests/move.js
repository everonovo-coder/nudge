// V5.8 Movement on Health: Start moving / Done times itself, then one tap for the type. Quick resets count down. Moves can be edited and deleted.
const { chromium, devices } = require('playwright');
const OUT = process.env.OUT || require('os').tmpdir();
const R = []; const ok = (n, c, x = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (x ? ' — ' + x : ''));
const BASE = 'http://127.0.0.1:8123/';
const ET = s => new Date(s + '-05:00').getTime();   // Eastern standard time
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['Galaxy S24'], viewport: { width: 360, height: 1000 }, deviceScaleFactor: 1, timezoneId: 'America/New_York', serviceWorkers: 'block' });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  const st = () => p.evaluate(() => JSON.parse(localStorage.getItem('nudge-local-v1')));
  const moves = async () => (await st()).health.entries.filter(e => e.kind === 'move');
  const sheetOpen = () => p.evaluate(() => !document.getElementById('sheet').hidden);

  // Old data with no "moving" field still loads.
  await p.clock.install({ time: new Date('2026-12-01T10:00:00-05:00') });
  await p.goto(BASE); await p.evaluate(() => localStorage.clear());
  await p.evaluate(() => localStorage.setItem('nudge-local-v1', JSON.stringify({ v: 2, created: 1, musts: [], items: [], rests: [], health: { entries: [{ id: 'old', kind: 'move', move: 'Walk', minutes: 20, at: Date.now() - 3 * 3600e3 }] } })));
  await p.reload(); await p.waitForTimeout(200);
  ok('old data loads: moving is off', await p.evaluate(() => S.health.moving === null && S.health.entries.length === 1));
  await p.click('.ptile.t-health'); await p.waitForTimeout(200);
  ok('Start moving button, and the old walk in today’s list', (await p.locator('.movecard .btn.primary').textContent()) === 'Start moving' && (await p.locator('.tl.tap').count()) === 1);

  // Start, 23 minutes pass, Done
  await p.click('.movecard .btn:has-text("Start moving")'); await p.waitForTimeout(150);
  ok('Start saves the start time', Math.abs((await st()).health.moving.since - ET('2026-12-01T10:00')) < 5e3);
  ok('moving card: since 10:00 am', (await p.textContent('.movecard.on')).includes('Since 10:00 am'));
  await p.clock.runFor(23 * 60e3); await p.waitForTimeout(100);
  await p.evaluate(() => render());
  ok('the minutes count up', (await p.textContent('.movecard.on .big')).replace(/\s/g, '') === '23min', await p.textContent('.movecard.on .big'));
  await p.goBack(); await p.waitForTimeout(200);
  ok('Home tile says Moving', (await p.locator('.ptile.t-health .pts').textContent()) === '23m moving');
  await p.click('.ptile.t-health'); await p.waitForTimeout(200);
  await p.click('.movecard .btn:has-text("Done")'); await p.waitForTimeout(150);
  let m = await moves();
  ok('Done logs 23 min from the start time', m.length === 2 && m[1].minutes === 23 && Math.abs(m[1].at - ET('2026-12-01T10:00')) < 5e3 && Math.abs(m[1].end - ET('2026-12-01T10:23')) < 5e3 && (await st()).health.moving === null);
  ok('then asks what it was', (await p.textContent('.movecard')).includes('23 min logged. What was it?'));
  await p.screenshot({ path: OUT + '/move-ask.png' });
  await p.click('.movecard .chip:has-text("Walk")'); await p.waitForTimeout(150);
  m = await moves();
  ok('one tap sets the type', m[1].move === 'Walk' && (await p.locator('.movecard .btn.primary').textContent()) === 'Start moving');
  ok('section total', (await p.locator('.sec', { hasText: 'Movement' }).locator('.sr').textContent()) === '43 min today');

  // Under a minute isn't logged; Cancel logs nothing
  await p.click('.movecard .btn:has-text("Start moving")'); await p.clock.runFor(20e3);
  await p.click('.movecard .btn:has-text("Done")'); await p.waitForTimeout(150);
  ok('under a minute is not logged', (await moves()).length === 2 && (await p.textContent('#toast')).includes('Under a minute'));
  await p.click('.movecard .btn:has-text("Start moving")'); await p.waitForTimeout(100);
  await p.click('.movecard button:has-text("Cancel")'); await p.waitForTimeout(150);
  ok('Cancel stops without logging', (await moves()).length === 2 && (await st()).health.moving === null);

  // Left on overnight: Done opens the edit sheet
  await p.click('.movecard .btn:has-text("Start moving")'); await p.clock.setSystemTime(Date.parse('2026-12-01T15:25:00-05:00')); await p.evaluate(() => S.health.moving.since = Date.now() - 5 * 3600e3);
  await p.click('.movecard .btn:has-text("Done")'); await p.waitForTimeout(250);
  ok('over 3 hours opens the move to fix', await sheetOpen() && (await p.inputValue('[data-keep="me-min"]')) === '300');
  await p.fill('[data-keep="me-min"]', '15');
  await p.locator('.sheet .seg button', { hasText: 'Stretch' }).click();
  await p.click('.sheet .btn.primary:has-text("Save")'); await p.waitForTimeout(250);
  m = await moves();
  ok('fixed to Stretch, 15 min', m.length === 3 && m[2].minutes === 15 && m[2].move === 'Stretch' && m[2].end - m[2].at === 15 * 60e3);

  // Tap a row to edit; delete with Undo
  await p.locator('.tl.tap', { hasText: 'Walk' }).first().click(); await p.waitForTimeout(200);
  ok('tap a move to edit it', await sheetOpen() && (await p.textContent('.sheet h2')) === 'Edit move');
  await p.click('.sheet .btn:has-text("Delete")'); await p.waitForTimeout(250);
  ok('Delete removes it', (await moves()).length === 2);
  await p.click('#toast button:has-text("Undo")'); await p.waitForTimeout(150);
  ok('Undo brings it back', (await moves()).length === 3);

  // Already moved? Log it: quick pick and the form
  await p.click('button:has-text("Already moved? Log it")'); await p.waitForTimeout(200);
  ok('log sheet has the quick picks', (await p.locator('.sheet .chip').count()) === 4);
  await p.locator('.sheet .chip', { hasText: 'Walk' }).first().click(); await p.waitForTimeout(250);
  ok('quick pick logs and closes', (await moves()).length === 4 && !(await sheetOpen()));
  await p.click('button:has-text("Already moved? Log it")'); await p.waitForTimeout(200);
  await p.locator('.sheet .seg button', { hasText: 'Bike' }).click();
  await p.locator('.sheet .seg.nums button', { hasText: '45' }).click();
  await p.click('.sheet .btn.primary:has-text("Log it")'); await p.waitForTimeout(250);
  m = await moves();
  ok('form logs Bike 45 and closes', m.length === 5 && m[4].move === 'Bike' && m[4].minutes === 45 && !(await sheetOpen()));
  ok('nothing scrolls sideways at 360 px', await p.evaluate(() => document.documentElement.scrollWidth <= 360));

  // Quick reset: one small move with a countdown
  await p.evaluate(() => { UI.health.resetPick = 0; render(); });
  ok('reset card shows a small move', (await p.textContent('.movecard.reset')).includes('Stand up and stretch · 2 min'));
  await p.click('.movecard.reset .btn:has-text("Another")'); await p.waitForTimeout(100);
  ok('Another picks a different one', (await p.textContent('.movecard.reset .resettext')).startsWith('Shake out your arms and legs'));
  await p.click('.movecard.reset .btn:has-text("Go")'); await p.waitForTimeout(150);
  ok('Go starts the countdown', (await p.textContent('.movecard.on .resettext')) === 'Shake out your arms and legs' && /^[01]:\d\d left$/.test(await p.textContent('.countdown')), await p.textContent('.countdown'));
  await p.screenshot({ path: OUT + '/move-reset-on.png' });
  await p.clock.runFor(65e3);
  ok('at zero it says time’s up', (await p.textContent('.countdown')) === '0:00 Time’s up. Tap Done.', await p.textContent('.countdown'));
  await p.click('.movecard .btn:has-text("Done")'); await p.waitForTimeout(150);
  m = await moves();
  const last = m[m.length - 1];
  ok('a reset logs its type and name, no question after', m.length === 6 && last.reset === 'Shake out your arms and legs' && last.move === 'Other' && last.minutes === 1 && !(await p.textContent('.movecard')).includes('What was it'));
  ok('reset count and list row', (await p.textContent('.movecard.reset .tag')) === '1 today' && (await p.locator('.tl.tap', { hasText: 'Shake out your arms and legs' }).count()) === 1);
  ok('Send to Claude counts resets', (await p.evaluate(() => nudgeUpdate())).includes('1 quick reset'));
  // Late at night, only gentle ones
  await p.clock.setSystemTime(Date.parse('2026-12-01T23:30:00-05:00'));
  ok('late at night only gentle resets', await p.evaluate(() => resetList().every(r => r.gentle) && resetList().length === 4));
  await p.clock.setSystemTime(Date.parse('2026-12-01T15:40:00-05:00'));
  await openMove(p);
  await p.screenshot({ path: OUT + '/move-today.png', fullPage: true });
  await p.click('.movecard .btn:has-text("Start moving")'); await p.evaluate(() => { S.health.moving.since = Date.now() - 12 * 60e3; save(); render(); });
  await p.screenshot({ path: OUT + '/move-on.png' });

  ok('no errors', errs.length === 0, errs.join(' | '));
  console.log(R.join('\n'));
  console.log('errors: ' + (errs.length ? errs.join(' | ') : 'none'));
  await b.close();
})().catch(e => { console.log(R.join('\n')); console.log('CRASH ' + e.stack); process.exit(1); });
async function openMove(p) { await p.locator('.movecard').first().scrollIntoViewIfNeeded(); }
