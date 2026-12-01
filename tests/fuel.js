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
  const had = () => p.evaluate(() => { const c = [...document.querySelectorAll('.nowside .hcell')].find(x => x.querySelector('.k').textContent === 'Had today'); return c && { text: c.querySelector('.v').textContent, over: c.querySelector('.v').classList.contains('over'), red: getComputedStyle(c.querySelector('.v')).color }; });

  // Morning, two drinks in
  await at('2026-12-01T10:20:00', [[ET('2026-12-01T07:40:00'), 135], [ET('2026-12-01T08:50:00'), 60]]);
  let g = await geo();
  ok('fill length matches the mg in the body now', Math.abs(share(...g.fill) - g.now / 500) < 0.005, share(...g.fill).toFixed(3) + ' vs ' + (g.now / 500).toFixed(3));
  ok('no daily-limit mark on the in-body gauge', g.marks === 0);
  let hd = await had();
  ok('Had today: everything drunk today, against 400 mg', hd && hd.text === '195 of 400 mg' && !hd.over, JSON.stringify(hd));
  ok('Fuel warn colour is the red from the design note', g.warn === '#e5776a');
  ok('gauge fits inside the card', g.box <= g.hud);
  ok('nothing scrolls sideways at 360', g.wide <= 360, String(g.wide));
  const side = await p.textContent('.nowside');
  ok('"Felt until" replaces "Under 87 mg"', side.includes('Felt until') && !side.includes('Under 87'), side);
  ok('peak time stays on one line', await p.evaluate(() => { const s = document.querySelector('.nowside .nw'); return !!s && /^at \d{1,2}:\d\d (am|pm)$/.test(s.textContent) && getComputedStyle(s).whiteSpace === 'nowrap'; }));
  ok('bedtime: about a quarter of a coffee says a quarter', /~2\d mg \(a quarter of a coffee\)/.test(await p.textContent('.bedcaf')), await p.textContent('.bedcaf'));
  await p.locator('.hud').first().screenshot({ path: OUT + '/fuel-gauge.png' });

  // Late afternoon: under the felt line, so the fill turns warn red and Felt until goes away
  await at('2026-12-01T16:30:00', [[ET('2026-12-01T07:40:00'), 135], [ET('2026-12-01T08:50:00'), 60]]);
  g = await geo();
  ok('low: fill turns warn red', g.fillColor === 'var(--warn)' && g.now < 87);
  ok('low: no Felt until', !(await p.textContent('.nowside')).includes('Felt until'));

  // Over the daily limit
  await at('2026-12-01T13:00:00', [[ET('2026-12-01T09:00:00'), 200], [ET('2026-12-01T10:00:00'), 200], [ET('2026-12-01T11:00:00'), 200]]);
  g = await geo();
  hd = await had();
  ok('high: Had today at the limit turns red', hd.text === '600 of 400 mg' && hd.over && hd.red === 'rgb(229, 119, 106)', JSON.stringify(hd));
  ok('high: gauge shows the in-body level', g.now > 400 && Math.abs(share(...g.fill) - g.now / 500) < 0.005);

  // Yesterday's drinks count in the body but not in Had today
  await at('2026-12-02T08:00:00', [[ET('2026-12-01T21:00:00'), 200], [ET('2026-12-02T07:30:00'), 96]]);
  hd = await had();
  ok('Had today only counts today', hd && hd.text === '96 of 400 mg', JSON.stringify(hd));
  await p.locator('.hud').first().screenshot({ path: OUT + '/fuel-gauge-high.png' });

  console.log(R.join('\n'));
  console.log('errors: ' + (errs.length ? errs.join(' | ') : 'none'));
  await b.close();
  process.exit(R.some(r => r.startsWith('FAIL')) ? 1 : 0);
})().catch(e => { console.log('CRASH ' + e.stack); process.exit(1); });
