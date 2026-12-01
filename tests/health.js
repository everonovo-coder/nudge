// V5.5: each night sits under the day you went to bed, and nights can be edited and deleted.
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
  const bars = () => p.locator('svg.chart').first().locator('rect[style*="cursor"]');
  const readout = async () => (await p.locator('.readout').first().textContent()) || '';
  const openHealth = async () => { await p.goto(BASE); await p.waitForTimeout(200); if (await p.locator('.ptile.t-health').count()) { await p.click('.ptile.t-health'); await p.waitForTimeout(200); } };   // a reload stays on the open page

  // Tue Dec 1, 9 am. Monday night 11 pm → 7 am, Sunday night 2:30 am → 10 am Monday, Saturday 10 pm → 6 am.
  await p.clock.setFixedTime(new Date('2026-12-01T09:00:00-05:00'));
  await p.goto(BASE); await p.evaluate(() => localStorage.clear());
  await p.evaluate(r => { localStorage.setItem('nudge-local-v1', JSON.stringify({ v: 2, created: 1, musts: [], items: [], rests: r })); }, [
    { start: ET('2026-11-30T23:00'), end: ET('2026-12-01T07:00') },
    { start: ET('2026-11-30T02:30'), end: ET('2026-11-30T10:00') },
    { start: ET('2026-11-28T22:00'), end: ET('2026-11-29T06:00') },
    { start: ET('2026-11-30T13:00'), end: ET('2026-11-30T13:40') },   // a 40-minute nap is not a night
  ]);
  await openHealth();
  const filed = await p.evaluate(() => recentNights(14).filter(n => n.ms).map(n => n.k + ' ' + dur(n.ms)).join(', '));
  ok('each night is filed under the day you went to bed', filed === '2026-11-28 8h, 2026-11-29 7h 30m, 2026-11-30 8h', filed);
  ok('the chart ends at last night (Monday)', await p.evaluate(() => { const ns = recentNights(14); return ns.length === 14 && ns[13].k === '2026-11-30'; }));
  ok('last night in the hero: 11 pm to 7 am', (await p.locator('.hud .tfix').allTextContents()).join(' ') === '11:00 pm 7:00 am', await p.textContent('.hud'));
  ok('Last 7 days on Fuel lines sleep up with the day you went to bed', await p.evaluate(() => nights(7).find(n => n.k === '2026-11-30').ms === 8 * 3600e3 && !nights(7).find(n => n.k === '2026-12-01').ms));
  await bars().nth(13).click();
  ok('tap a bar: the night and its times', (await readout()) === 'Mon Nov 30 night · 8h · 11:00 pm → 7:00 am', await readout());

  // Edit: move Monday night's times
  await p.click('button:has-text("Edit this night")');
  ok('edit sheet opens with the night filled in', (await p.inputValue('[data-keep="n-day"]')) === '2026-11-30' && (await p.inputValue('[data-keep="n-bed"]')) === '23:00' && (await p.inputValue('[data-keep="n-up"]')) === '07:00');
  await p.fill('[data-keep="n-bed"]', '00:30'); await p.fill('[data-keep="n-up"]', '08:15');
  await p.click('.sheet button:has-text("Save night")'); await p.waitForTimeout(300);
  let s = await st();
  let mon = s.rests.find(r => r.start === ET('2026-12-01T00:30'));
  ok('after-midnight bedtime stays on Monday night', !!mon && mon.end === ET('2026-12-01T08:15') && mon.manual === true && s.rests.length === 4);
  ok('saved: toast and new length', (await p.textContent('#toast')).includes('Night saved · 7h 45m'));

  // Change the date onto Saturday: the night already there is replaced, and Undo puts both back
  await bars().nth(13).click(); await p.click('button:has-text("Edit this night")');
  await p.fill('[data-keep="n-day"]', '2026-11-28'); await p.fill('[data-keep="n-bed"]', '23:00'); await p.fill('[data-keep="n-up"]', '07:00');
  await p.click('.sheet button:has-text("Save night")'); await p.waitForTimeout(300);
  s = await st();
  ok('moving a night to another date replaces the one there', s.rests.length === 3 && s.rests.some(r => r.start === ET('2026-11-28T23:00') && r.end === ET('2026-11-29T07:00')) && !s.rests.some(r => r.start === ET('2026-11-28T22:00')));
  ok('Monday is empty again', (await p.evaluate(() => nightRest('2026-11-30') || null)) === null);
  await p.click('#toast button:has-text("Undo")'); await p.waitForTimeout(200);
  s = await st();
  ok('Undo puts both nights back as they were', s.rests.length === 4 && s.rests.some(r => r.start === ET('2026-11-28T22:00')) && s.rests.some(r => r.start === ET('2026-12-01T00:30') && r.end === ET('2026-12-01T08:15')));

  // Times that don't fit
  await bars().nth(13).click(); await p.click('button:has-text("Edit this night")');
  await p.fill('[data-keep="n-up"]', '11:30'); await p.click('.sheet button:has-text("Save night")'); await p.waitForTimeout(150);
  ok('a wake time still ahead is refused', (await p.textContent('#toast')).includes('hasn’t happened yet') && !(await p.evaluate(() => document.getElementById('sheet').hidden)));
  await p.fill('[data-keep="n-up"]', '01:30'); await p.click('.sheet button:has-text("Save night")'); await p.waitForTimeout(150);
  ok('under 90 minutes is refused', (await p.textContent('#toast')).includes('Under 90 minutes'));
  await p.screenshot({ path: OUT + '/health-edit.png' });

  // Delete, then Undo
  await p.click('.sheet button:has-text("Delete night")'); await p.waitForTimeout(300);
  s = await st();
  ok('Delete night removes it', s.rests.length === 3 && !s.rests.some(r => r.start === ET('2026-12-01T00:30')) && (await p.evaluate(() => nightRest('2026-11-30') || null)) === null);
  await p.click('#toast button:has-text("Undo")'); await p.waitForTimeout(200);
  ok('Undo brings it back', (await st()).rests.length === 4);

  // Add a night on an empty day (Friday)
  await bars().nth(10).click();
  ok('empty night readout', (await readout()) === 'Fri Nov 27 night · not logged', await readout());
  await p.click('button:has-text("Add this night")');
  ok('add sheet starts on that date', (await p.inputValue('[data-keep="n-day"]')) === '2026-11-27' && (await p.textContent('.sheet h2')) === 'Add a night');
  await p.fill('[data-keep="n-bed"]', '22:45'); await p.fill('[data-keep="n-up"]', '06:15');
  await p.click('.sheet button:has-text("Save night")'); await p.waitForTimeout(300);
  ok('night added on Friday', await p.evaluate(() => { const r = nightRest('2026-11-27'); return !!r && r.manual && dur(r.end - r.start) === '7h 30m'; }));
  ok('nothing scrolls sideways at 360 px', await p.evaluate(() => document.documentElement.scrollWidth <= 360));
  await p.screenshot({ path: OUT + '/health-nights.png', fullPage: true });

  // Hero "Add it" when last night isn't logged: adds it under yesterday
  await p.evaluate(() => { S.rests = []; save(); render(); });
  await p.click('.hud button:has-text("Add it")');
  ok('Add it starts on last night', (await p.inputValue('[data-keep="n-day"]')) === '2026-11-30');
  await p.click('.sheet button:has-text("Save night")'); await p.waitForTimeout(300);
  s = await st();
  ok('Add it saves 11:30 pm Mon to 7:30 am Tue', s.rests.length === 1 && s.rests[0].start === ET('2026-11-30T23:30') && s.rests[0].end === ET('2026-12-01T07:30'));
  ok('Home tile reads the night', await p.evaluate(() => lastNight().ms === 8 * 3600e3));

  // Waking before 5 am: still the same Nudge day, and the night shows at once
  await p.clock.setFixedTime(new Date('2026-12-01T04:30:00-05:00'));
  await p.evaluate(r => { localStorage.setItem('nudge-local-v1', JSON.stringify({ v: 2, created: 1, musts: [], items: [], rests: r })); }, [{ start: ET('2026-11-30T21:00'), end: ET('2026-12-01T04:15') }]);
  await openHealth();
  ok('woke at 4:15 am: hero shows it, chart ends on that night', (await p.locator('.hud .tfix').allTextContents()).join(' ') === '9:00 pm 4:15 am' && await p.evaluate(() => { const ns = recentNights(14); return ns[13].k === '2026-11-30' && ns[13].ms > 0; }));

  ok('no errors', errs.length === 0, errs.join(' | '));
  console.log(R.join('\n'));
  console.log('errors: ' + (errs.length ? errs.join(' | ') : 'none'));
  await b.close();
})().catch(e => { console.log('CRASH ' + e.stack); process.exit(1); });
