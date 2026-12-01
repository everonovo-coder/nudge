// Fuel: Right now leads with meds, then caffeine in body and caffeine today; one chart for the day; editing logs.
const { chromium, devices } = require('playwright');
const OUT = require('path').join(process.env.OUT || require('os').tmpdir(), 'nudge-shots'); require('fs').mkdirSync(OUT, { recursive: true });
const URL = 'http://127.0.0.1:8123/';
const R = [];
const ok = (n, c, x = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (x ? '  — ' + x : ''));
const ET = s => new Date(s + '-05:00').getTime();   // Eastern standard time

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['Galaxy S24'], viewport: { width: 360, height: 900 }, deviceScaleFactor: 1, timezoneId: 'America/New_York' });
  const p = await ctx.newPage();
  const errs = [];
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  const at = async (when, doses) => {
    await p.clock.setFixedTime(new Date(ET(when)));
    await p.goto(URL); await p.evaluate(() => localStorage.clear()); await p.reload();
    await p.evaluate(d => { d.forEach(([t, mg], i) => S.fuel.entries.push({ id: 'd' + i, type: 'caffeine', item: 'Test drink', mg, at: t })); commit(); go('fuel'); }, doses);
    await p.waitForTimeout(300);
  };
  // Angle of a point on the gauge, as a share of the 270° arc that starts bottom-left (0) and ends bottom-right (1).
  const share = (x, y) => { let a = Math.atan2(y - 70, x - 70) - Math.PI * 0.75; while (a < 0) a += 2 * Math.PI; return a / (Math.PI * 1.5); };
  const geo = () => p.evaluate(() => {
    const g = document.querySelector('.gauge'), paths = g.querySelectorAll('path');
    const end = d => d.trim().split(/[A ]/).slice(-2).map(Number);
    return { fill: paths[1] ? end(paths[1].getAttribute('d')) : null, fillColor: paths[1] && paths[1].getAttribute('stroke'), marks: g.querySelectorAll('line').length,
      warn: getComputedStyle(document.documentElement).getPropertyValue('--warn').trim(), box: g.getBoundingClientRect().right,
      hud: document.querySelector('.hud').getBoundingClientRect().right, now: +g.querySelector('.gn').dataset.count, wide: document.documentElement.scrollWidth };
  });
  const tot = () => p.evaluate(() => { const d = document.querySelector('.daytot'); return { n: d.querySelector('b').textContent, of: d.querySelector('small').textContent, over: d.classList.contains('over'), w: d.querySelector('.bar i').style.width, red: getComputedStyle(d.querySelector('b')).color }; });
  // the one chart: the Timeline
  const chart = () => p.evaluate(() => {
    const c = document.querySelector('svg.chart'); if (!c) return null;
    const pick = sel => { const el = c.querySelector(sel); return el && [+el.getAttribute('cx'), +el.getAttribute('cy')]; };
    return { n: document.querySelectorAll('svg.chart').length, labels: [...c.querySelectorAll('text')].map(x => x.textContent), now: pick('.nowdot'), bed: pick('.bed'),
      aria: c.getAttribute('aria-label'), ahead: !!c.querySelector('.ahead'), ghost: !!c.querySelector('.ghost'), right: c.getBoundingClientRect().right };
  });
  const card = () => p.evaluate(() => document.querySelector('.hud').innerText);
  const secs = () => p.locator('#app .sec .sl').allTextContents();

  // Morning, two drinks in, no meds set up
  await at('2026-12-01T10:20:00', [[ET('2026-12-01T07:40:00'), 135], [ET('2026-12-01T08:50:00'), 60]]);
  let g = await geo();
  ok('gauge fill matches the caffeine in the body now', Math.abs(share(...g.fill) - g.now / 500) < 0.005, share(...g.fill).toFixed(3) + ' vs ' + (g.now / 500).toFixed(3));
  ok('gauge says what the mg is', (await p.textContent('.gauge .gu')) === 'mg in body' && g.marks === 0);
  let t = await tot();
  ok('Caffeine today: 195 / 400 mg with a bar about half full', t.n === '195' && t.of === '/ 400 mg' && t.w === '48.8%' && !t.over && (await p.textContent('.daytot .k')) === 'Caffeine today', JSON.stringify(t));
  ok('Fuel warn colour is the red from the design note', g.warn === '#e5776a');
  ok('no meds: one quiet line first, caffeine after', /^Right now\s+No meds active/.test(await card()), await card());
  let c = await chart();
  ok('one chart on the page, right after Right now', c && c.n === 1 && (await secs())[0] === 'Timeline', (await secs()).join(','));
  ok('chart says what the mg is', c.labels.some(l => / mg caffeine$/.test(l)));
  ok('chart: solid to now, dashed after, dot at now', c.ahead && c.now && c.labels.includes('now'));
  ok('chart: bedtime moon and the caffeine left then', c.labels.includes('☾') && c.labels.includes('25 mg') && c.aria.includes('About 25 mg caffeine at bedtime, 11:00 pm'), c.aria);
  ok('felt is shown one way only: the green band, no 87 mg line', c.labels.includes('Caffeine felt') && !/felt$/.test(c.labels.join('|').replace('Caffeine felt', '')) && !(await card()).includes('felt'));
  ok('card is short: no old text lines', !/Had today|Today’s peak|Felt until|At bedtime|One more|mg now/.test(await card()), await card());
  ok('gauge and chart fit, nothing scrolls sideways at 360', g.box <= g.hud && c.right <= 360 && g.wide <= 360, String(g.wide));
  await p.click('.mini.more'); await p.waitForTimeout(150);
  c = await chart();
  ok('+1 drink: ghost line and bedtime before → after', c.ghost && c.labels.includes('25 → 43 mg') && (await p.getAttribute('.mini.more', 'aria-pressed')) === 'true', JSON.stringify(c.labels));
  await p.click('.mini:has-text("Prev")'); await p.waitForTimeout(150);
  ok('Prev: yesterday has no +1 drink and no dashed future', await p.locator('.mini.more').count() === 0 && !(await chart() || {}).ahead);
  await p.click('.mini:has-text("Today")'); await p.waitForTimeout(150);

  // A med set up and taken: it leads the card with its state, meter and refill
  await p.evaluate(() => {
    S.fuel.meds.push({ id: 'm1', item: 'Concerta (methylphenidate)', dose: 18, time: '08:00', supply: 30, pickup: '2026-11-04' });
    S.fuel.entries.push({ id: 'md', type: 'medication', item: 'Concerta (methylphenidate)', dose: 18, at: new Date('2026-12-01T08:00:00-05:00').getTime() });
    commit();
  });
  await p.waitForTimeout(200);
  ok('meds lead Right now: name, state, meter, refill', /^Right now\s+Concerta 18 mg/.test(await card()) && (await p.textContent('.hud .mymed .mmt')) === 'Taken 8:00 am · active to ~6:00 pm' && await p.locator('.hud .mymed .bar').count() === 1 && (await p.textContent('.hud .mymed .mmr')).startsWith('3 days left'), await card());
  ok('caffeine comes after the meds', await p.evaluate(() => { const m = document.querySelector('.hud .mymeds'), n = document.querySelector('.hud .nowrow'); return !!(m.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING); }));
  ok('no separate My meds section once a med is set', !(await secs()).includes('My meds'));
  ok('chart has the med lane', (await chart()).labels.some(l => l.startsWith('Concerta 8:00 am')));
  await p.locator('.hud').first().screenshot({ path: OUT + '/fuel-now.png' });

  // Over the daily limit
  await at('2026-12-01T13:00:00', [[ET('2026-12-01T09:00:00'), 200], [ET('2026-12-01T10:00:00'), 200], [ET('2026-12-01T11:00:00'), 200]]);
  g = await geo(); t = await tot();
  ok('high: Caffeine today at the limit turns red, bar full', t.n === '600' && t.over && t.w === '100%' && t.red === 'rgb(229, 119, 106)', JSON.stringify(t));
  ok('high: gauge shows the in-body level, calm colour', g.now > 400 && Math.abs(share(...g.fill) - g.now / 500) < 0.005 && g.fillColor === '#8fb8a6');

  // Yesterday's drinks count in the body but not in Caffeine today
  await at('2026-12-02T08:00:00', [[ET('2026-12-01T21:00:00'), 200], [ET('2026-12-02T07:30:00'), 96]]);
  t = await tot();
  ok('Caffeine today only counts today', t.n === '96', JSON.stringify(t));

  // Nothing at all
  await at('2026-12-02T08:00:00', []);
  ok('nothing logged: the chart says so, meds line still shows', (await p.textContent('#app')).includes('Nothing logged on this day.') && (await card()).includes('No meds active'));

  /* Editing logs and usuals */
  await p.clock.setFixedTime(new Date(ET('2026-12-01T10:20:00')));
  await p.goto(URL); await p.evaluate(() => localStorage.clear()); await p.reload();
  await p.evaluate(() => {
    const t = h => new Date('2026-12-01T' + h + ':00-05:00').getTime();
    S.fuel.usuals.push({ id: 'u1', type: 'caffeine', item: 'Test brew', mg: 100, dose: null, amount: '' });
    S.fuel.entries.push({ id: 'e1', type: 'caffeine', item: 'Test brew', mg: 100, at: t('07:40') },
      { id: 'e2', type: 'medication', item: 'Concerta (methylphenidate)', dose: 18, at: t('08:00') },
      { id: 'e3', type: 'other', item: 'Water', amount: '1 glass', at: t('09:00') });
    commit(); go('fuel');
  });
  await p.waitForTimeout(300);
  const fe = () => p.evaluate(() => S.fuel.entries.map(e => ({ id: e.id, item: e.item, mg: e.mg, dose: e.dose, amount: e.amount, at: e.at })));
  const row = name => p.locator('.card.list-card .tl.tap', { hasText: name });
  ok('Today rows are tappable, no × or time button', await row('Test brew').count() === 1 && await p.locator('.card.list-card .x').count() === 0 && await p.locator('.card.list-card button.t').count() === 0);
  await row('Test brew').click(); await p.waitForTimeout(200);
  ok('drink sheet: name, mg, time, change-my-usual box', (await p.inputValue('[data-keep="fe-item"]')) === 'Test brew' && (await p.inputValue('[data-keep="fe-mg"]')) === '100' && (await p.inputValue('[data-keep="fe-time"]')) === '07:40' && await p.locator('[data-keep="fe-usual"]').count() === 1);
  await p.fill('[data-keep="fe-mg"]', '');
  await p.click('.sheet .btn.primary:has-text("Save")'); await p.waitForTimeout(150);
  ok('empty mg is refused', (await p.textContent('#toast')).includes('Set the mg first') && await p.locator('.sheet').count() === 1);
  await p.fill('[data-keep="fe-mg"]', '180'); await p.fill('[data-keep="fe-time"]', '07:10'); await p.check('[data-keep="fe-usual"]');
  await p.click('.sheet .btn.primary:has-text("Save")'); await p.waitForTimeout(300);
  let es = await fe(), us = await p.evaluate(() => S.fuel.usuals[0]);
  ok('drink saved: mg, time, and the usual too', es[0].mg === 180 && es[0].at === ET('2026-12-01T07:10:00') && us.mg === 180, JSON.stringify([es[0], us]));
  ok('gauge and Today follow the edit', (await p.textContent('.daytot b')) === '180');
  await p.click('#toast button'); await p.waitForTimeout(200);
  es = await fe(); us = await p.evaluate(() => S.fuel.usuals[0]);
  ok('Undo puts both back', es[0].mg === 100 && es[0].at === ET('2026-12-01T07:40:00') && us.mg === 100);
  // without the box, the usual stays
  await row('Test brew').click(); await p.waitForTimeout(200);
  await p.fill('[data-keep="fe-mg"]', '150'); await p.click('.sheet .btn.primary:has-text("Save")'); await p.waitForTimeout(300);
  ok('without the box only the entry changes', (await fe())[0].mg === 150 && (await p.evaluate(() => S.fuel.usuals[0].mg)) === 100);
  // med dose
  await row('Concerta').click(); await p.waitForTimeout(200);
  ok('med sheet: med picker and dose', (await p.inputValue('[data-keep="fe-item"]')) === 'Concerta (methylphenidate)' && (await p.inputValue('[data-keep="fe-mg"]')) === '18');
  await p.fill('[data-keep="fe-mg"]', '27'); await p.click('.sheet .btn.primary:has-text("Save")'); await p.waitForTimeout(300);
  ok('med dose saved', (await fe())[1].dose === 27);
  // other: amount
  await row('Water').click(); await p.waitForTimeout(200);
  await p.fill('[data-keep="fe-amt"]', '2 glasses'); await p.click('.sheet .btn.primary:has-text("Save")'); await p.waitForTimeout(300);
  ok('other: amount saved', (await fe())[2].amount === '2 glasses');
  // delete with Undo
  await row('Water').click(); await p.waitForTimeout(200);
  await p.click('.sheet .btn:has-text("Delete")'); await p.waitForTimeout(300);
  ok('Delete removes it', (await fe()).length === 2 && await row('Water').count() === 0);
  await p.click('#toast button'); await p.waitForTimeout(200);
  ok('Undo brings it back in place', (await fe()).map(e => e.id).join() === 'e1,e2,e3');
  // usuals: Edit, then tap one to change it
  await p.click('.qhead button:has-text("Edit")');
  ok('Edit mode says tap to change', (await p.textContent('.qhead .k')) === 'Tap one to change it');
  await p.locator('.chip.edit', { hasText: 'Test brew' }).click(); await p.waitForTimeout(200);
  ok('usual sheet opens with its mg', (await p.inputValue('[data-keep="fu-mg"]')) === '100');
  await p.fill('[data-keep="fu-mg"]', '190'); await p.click('.sheet .btn.primary:has-text("Save")'); await p.waitForTimeout(300);
  ok('usual mg saved, past entries unchanged', (await p.evaluate(() => S.fuel.usuals[0].mg)) === 190 && (await fe())[0].mg === 150);
  await p.locator('.chip.edit', { hasText: 'Test brew' }).click(); await p.waitForTimeout(200);
  await p.click('.sheet .btn:has-text("Remove")'); await p.waitForTimeout(300);
  ok('Remove takes the usual away', (await p.evaluate(() => S.fuel.usuals.length)) === 0);
  await p.click('#toast button'); await p.waitForTimeout(200);
  ok('Undo brings the usual back', (await p.evaluate(() => S.fuel.usuals.length)) === 1);
  await p.click('.qhead button:has-text("Done")');
  await p.locator('.chip.acc', { hasText: 'Test brew' }).click(); await p.waitForTimeout(200);
  ok('one tap now logs the new amount', (await fe()).slice(-1)[0].mg === 190);
  await row('Concerta').click(); await p.waitForTimeout(200);
  await p.locator('.sheet').screenshot({ path: OUT + '/fuel-edit-med.png' });
  await p.locator('.sheet .x').click(); await p.waitForTimeout(200);
  ok('nothing scrolls sideways with a sheet', await p.evaluate(() => document.documentElement.scrollWidth) <= 360);

  console.log(R.join('\n'));
  console.log('errors: ' + (errs.length ? errs.join(' | ') : 'none'));
  await b.close();
  process.exit(R.some(r => r.startsWith('FAIL')) ? 1 : 0);
})().catch(e => { console.log('CRASH ' + e.stack); process.exit(1); });
