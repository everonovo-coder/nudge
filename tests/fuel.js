// Fuel's "Right now" card: the caffeine gauge matches the numbers, and its labels read plainly.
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
  const curve = () => p.evaluate(() => {
    const c = document.querySelector('.cafsvg'); if (!c) return null;
    const vb = c.viewBox.baseVal, r = c.getBoundingClientRect(), dot = c.querySelector('.nowdot'), bed = c.querySelector('.bed'), felt = c.querySelector('line.felt'), un = c.querySelector('.under');
    return { w: vb.width, right: r.right, labels: [...c.querySelectorAll('text')].map(x => x.textContent), now: dot && [+dot.getAttribute('cx'), +dot.getAttribute('cy')], bed: bed && [+bed.getAttribute('cx'), +bed.getAttribute('cy')], feltY: felt && +felt.getAttribute('y1'),
      under: un && [+un.getAttribute('cx'), +un.getAttribute('cy')], aria: c.getAttribute('aria-label'), words: c.textContent.replace(/[\d:apm☾→\s]/g, '') };
  });
  const card = () => p.evaluate(() => document.querySelector('.hud').innerText);

  // Morning, two drinks in
  await at('2026-12-01T10:20:00', [[ET('2026-12-01T07:40:00'), 135], [ET('2026-12-01T08:50:00'), 60]]);
  let g = await geo();
  ok('gauge fill matches the mg in the body now', Math.abs(share(...g.fill) - g.now / 500) < 0.005, share(...g.fill).toFixed(3) + ' vs ' + (g.now / 500).toFixed(3));
  ok('no daily-limit mark on the in-body gauge', g.marks === 0);
  let t = await tot();
  ok('Today: 195 / 400 mg with a bar about half full', t.n === '195' && t.of === '/ 400 mg' && t.w === '48.8%' && !t.over, JSON.stringify(t));
  ok('Fuel warn colour is the red from the design note', g.warn === '#e5776a');
  let c = await curve();
  // today's peak (161 mg) puts the top of the plot at 200 mg; the plot runs from y 84 (0 mg) up to y 16
  ok('curve: now dot sits on the curve at the gauge value', c.now && Math.abs(c.now[1] - (84 - g.now / 200 * 68)) < 1.5, JSON.stringify(c.now));
  ok('curve: felt-until dot sits on the felt line, labelled with the time', c.under && Math.abs(c.under[1] - c.feltY) < 0.1 && c.labels.includes('2:10p') && c.aria.includes('Felt until about 2:10 pm'), JSON.stringify(c.labels));
  ok('curve: bedtime moon and what is left then', c.bed && c.labels.includes('☾') && c.labels.includes('25') && c.aria.includes('About 25 mg at bedtime, 11:00 pm'), c.aria);
  ok('curve: only one word on it (felt)', c.words === 'felt', c.words);
  ok('card is short: no old text lines', !/Had today|Today’s peak|Felt until|At bedtime|One more/.test(await card()), await card());
  ok('curve fits inside the card', c.right <= g.hud + 0.5 && g.box <= g.hud);
  ok('nothing scrolls sideways at 360', g.wide <= 360, String(g.wide));
  await p.click('.nowfoot .more'); await p.waitForTimeout(150);
  c = await curve();
  ok('+1 drink: ghost curve and bedtime before → after', c.labels.includes('25 → 43') && await p.locator('.cafsvg .ghost').count() === 1 && (await p.getAttribute('.nowfoot .more', 'aria-pressed')) === 'true', JSON.stringify(c.labels));
  await p.locator('.hud').first().screenshot({ path: OUT + '/fuel-now.png' });

  // Late afternoon: under the felt line, so the gauge turns warn red and there's no felt-until dot
  await at('2026-12-01T16:30:00', [[ET('2026-12-01T07:40:00'), 135], [ET('2026-12-01T08:50:00'), 60]]);
  g = await geo(); c = await curve();
  ok('low: gauge fill turns warn red', g.fillColor === 'var(--warn)' && g.now < 87);
  ok('low: no felt-until dot', !c.under);

  // Over the daily limit
  await at('2026-12-01T13:00:00', [[ET('2026-12-01T09:00:00'), 200], [ET('2026-12-01T10:00:00'), 200], [ET('2026-12-01T11:00:00'), 200]]);
  g = await geo(); t = await tot();
  ok('high: Today at the limit turns red, bar full', t.n === '600' && t.over && t.w === '100%' && t.red === 'rgb(229, 119, 106)', JSON.stringify(t));
  ok('high: gauge shows the in-body level', g.now > 400 && Math.abs(share(...g.fill) - g.now / 500) < 0.005);
  await p.locator('.hud').first().screenshot({ path: OUT + '/fuel-high.png' });

  // Yesterday's drinks count in the body but not in Today
  await at('2026-12-02T08:00:00', [[ET('2026-12-01T21:00:00'), 200], [ET('2026-12-02T07:30:00'), 96]]);
  t = await tot();
  ok('Today only counts today', t.n === '96', JSON.stringify(t));

  // Nothing at all: no curve and no button, just the gauge, the total and the meds line
  await at('2026-12-02T08:00:00', []);
  ok('nothing logged: no curve, no +1 drink', await p.locator('.cafsvg').count() === 0 && await p.locator('.nowfoot .more').count() === 0 && (await card()).includes('No meds active'));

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
