// V5.13 fixes: a time picked on Fuel is for one log only; daytime rests aren't nights and broken nights add up;
// the must's opening hours fit at 360 px. Made-up data only.
const { chromium, devices } = require('playwright');
const R = []; const ok = (n, c, x = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (x ? ' — ' + x : ''));
const BASE = 'http://127.0.0.1:8123/';
const ET = s => new Date(s + '-05:00').getTime();   // Eastern standard time
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['Galaxy S24'], viewport: { width: 360, height: 1000 }, deviceScaleFactor: 1, timezoneId: 'America/New_York', serviceWorkers: 'block' });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  const st = () => p.evaluate(() => JSON.parse(localStorage.getItem('nudge-local-v1')));
  const start = async (when, data) => {
    await p.clock.setFixedTime(new Date(ET(when)));
    await p.goto(BASE); await p.evaluate(() => localStorage.clear());
    await p.evaluate(d => localStorage.setItem('nudge-local-v1', JSON.stringify(Object.assign({ v: 2, created: 1, musts: [], items: [], rests: [] }, d))), data);
    await p.reload(); await p.waitForTimeout(250);
    await p.evaluate(() => { history.replaceState(null, ''); show('home'); }); await p.waitForTimeout(150);   // a reload stays on the open page
  };

  /* Fuel: a picked time is for one log */
  await start('2026-12-01T12:00:00', { fuel: { entries: [], usuals: [{ id: 'u1', type: 'caffeine', item: 'Coffee, brewed (1 cup)', mg: 96 }], meds: [{ id: 'm1', item: 'Concerta (methylphenidate)', dose: 18, time: '08:00' }] } });
  await p.evaluate(() => go('fuel')); await p.waitForTimeout(250);
  await p.fill('[data-keep="f-at"]', '09:00'); await p.dispatchEvent('[data-keep="f-at"]', 'change'); await p.waitForTimeout(100);
  ok('Back to now shows while a time is picked', await p.locator('button:has-text("Back to now")').count() === 1);
  await p.locator('.chip', { hasText: 'Coffee' }).first().click(); await p.waitForTimeout(150);
  let s = await st();
  ok('the drink is logged at the picked time', s.fuel.entries[0].at === ET('2026-12-01T09:00:00'));
  ok('after logging, At is back to now', (await p.inputValue('[data-keep="f-at"]')) === '12:00' && await p.locator('button:has-text("Back to now")').count() === 0);
  await p.click('.tookit'); await p.waitForTimeout(150);
  s = await st();
  ok('Took it after that logs now, not the picked time', s.fuel.entries[1].type === 'medication' && s.fuel.entries[1].at === ET('2026-12-01T12:00:00'));
  // a time picked and left unused doesn't carry over when Fuel opens again
  await p.fill('[data-keep="f-at"]', '07:30'); await p.dispatchEvent('[data-keep="f-at"]', 'change'); await p.waitForTimeout(100);
  await p.goBack(); await p.waitForTimeout(150); await p.evaluate(() => go('fuel')); await p.waitForTimeout(200);
  ok('opening Fuel again starts from now', (await p.inputValue('[data-keep="f-at"]')) === '12:00');

  /* Health: daytime rests aren't nights; a broken night adds up */
  await start('2026-12-01T16:00:00', { rests: [
    { start: ET('2026-11-30T23:00'), end: ET('2026-12-01T07:00') },   // Monday night, 8h
    { start: ET('2026-12-01T13:00'), end: ET('2026-12-01T15:00') },   // Tuesday afternoon rest, 2h
    { start: ET('2026-11-29T23:30'), end: ET('2026-11-30T03:00') },   // Sunday night, woke at 3 am...
    { start: ET('2026-11-30T03:40'), end: ET('2026-11-30T08:10') },   // ...and slept again: 3h 30m + 4h 30m
    { start: ET('2026-11-29T19:00'), end: ET('2026-11-29T21:00') },   // Sunday evening rest, 2h
  ] });
  ok('Home tile: last night, not the afternoon rest', (await p.textContent('.ptile.t-health .pts')) === '8h last night', await p.textContent('.ptile.t-health .pts'));
  await p.evaluate(() => go('health')); await p.waitForTimeout(800);
  ok('Health hero: last night is 8h, In range', (await p.textContent('.hud')).includes('In range') && (await p.locator('.hud .tfix').allTextContents()).join(' ') === '11:00 pm 7:00 am', await p.textContent('.hud'));
  const filed = await p.evaluate(() => nights(3).map(n => n.k + ' ' + dur(n.ms)).join(', '));
  ok('afternoon and evening rests stay off the chart; the broken night counts both parts', filed === '2026-11-29 8h, 2026-11-30 8h, 2026-12-01 0m', filed);
  ok('the broken night shows as two pieces on its bar', await p.evaluate(() => { UI.pick.sleep = '2026-11-29'; return lastNight().pieces.length === 1 && nights(3)[0].pieces.length === 2; }));
  ok('Send to Claude reports last night as 8h', await p.evaluate(() => nudgeUpdate().includes('Last night: 8h, 11:00 pm to 7:00 am')));
  await p.evaluate(() => { UI.pick.sleep = '2026-11-29'; render(); }); await p.waitForTimeout(150);
  ok('the broken night says when you were up', (await p.textContent('.readout')).includes('Sun Nov 29 night · 8h · 11:30 pm → 8:10 am · up 3:00 am to 3:40 am'), await p.textContent('.readout'));
  // edit the broken night: it becomes one night with the new times; Undo brings both parts back
  await p.evaluate(() => { UI.pick.sleep = '2026-11-29'; render(); }); await p.waitForTimeout(150);
  await p.click('button:has-text("Edit this night")'); await p.waitForTimeout(150);
  ok('editing a broken night starts from its first bedtime and last wake', (await p.inputValue('[data-keep="n-bed"]')) === '23:30' && (await p.inputValue('[data-keep="n-up"]')) === '08:10');
  await p.fill('[data-keep="n-up"]', '08:30'); await p.click('.sheet button:has-text("Save night")'); await p.waitForTimeout(250);
  s = await st();
  ok('saved as one night, the two parts replaced', s.rests.length === 4 && s.rests.some(r => r.manual && r.start === ET('2026-11-29T23:30') && r.end === ET('2026-11-30T08:30')));
  await p.click('#toast button'); await p.waitForTimeout(150);
  s = await st();
  ok('Undo puts both parts back', s.rests.length === 5 && !s.rests.some(r => r.manual));
  // delete removes the whole night
  await p.evaluate(() => { UI.pick.sleep = '2026-11-29'; render(); }); await p.waitForTimeout(150);
  await p.click('button:has-text("Edit this night")'); await p.waitForTimeout(150);
  await p.click('.sheet button:has-text("Delete")'); await p.waitForTimeout(250);
  s = await st();
  ok('Delete night removes both parts', s.rests.length === 3);
  // a night added by hand always counts, even in the afternoon
  await p.evaluate(() => { S.rests.push({ start: Date.parse('2026-11-27T14:00:00-05:00'), end: Date.parse('2026-11-27T20:00:00-05:00'), manual: true }); commit(); });
  ok('a night set by hand counts whatever the hours', await p.evaluate(() => nights(5).find(n => n.k === '2026-11-27').ms === 6 * 3600e3));
  // fixing the bedtime in the hero still works
  await p.locator('.hud .tfix').first().click(); await p.waitForTimeout(100);
  await p.fill('.hud input[type=time]', '22:45'); await p.waitForTimeout(250);   // fill fires change
  ok('the hero bedtime fix moves the start', await p.evaluate(() => lastNight().start === Date.parse('2026-11-30T22:45:00-05:00')));

  /* Must: opening hours fit at 360 px */
  await start('2026-12-01T10:00:00', {});
  await p.click('.must .seg button:has-text("Call")'); await p.waitForTimeout(150);
  const w = await p.evaluate(() => [...document.querySelectorAll('.frow.hours input')].map(i => Math.round(i.getBoundingClientRect().width)));
  ok('Opens and Closes each have their own line, wide enough for am/pm', w.length === 2 && w.every(x => x >= 170), JSON.stringify(w));
  ok('labels say Opens and Closes', (await p.locator('.frow.hours .lbl').allTextContents()).join() === 'Opens,Closes');

  /* Fuel: a med with no usual time gets Took it across the card, with no empty space beside it */
  await start('2026-12-01T19:30:00', { fuel: { entries: [], usuals: [], meds: [{ id: 'm1', item: 'Concerta (methylphenidate)', dose: 18 }] } });
  await p.evaluate(() => go('fuel')); await p.waitForTimeout(250);
  const tw = await p.evaluate(() => { const b = document.querySelector('.mymed .tookit').getBoundingClientRect(), c = document.querySelector('.mymed').getBoundingClientRect(); return Math.round(b.width) + '/' + Math.round(c.width); });
  ok('no usual time: Took it spans the card', tw.split('/')[0] === tw.split('/')[1] && await p.locator('.mymed .mmt').count() === 0, tw);
  await p.evaluate(() => { myMeds()[0].time = '08:00'; save(); render(); }); await p.waitForTimeout(150);
  ok('with a usual time, it sits beside the button', (await p.textContent('.mymed .frow .mmt')) === 'usually 8:00 am' && await p.locator('.mymed .frow .tookit').count() === 1);

  console.log(R.join('\n'));
  console.log('errors: ' + (errs.length ? errs.join(' | ') : 'none'));
  await b.close();
})();
