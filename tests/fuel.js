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

  console.log(R.join('\n'));
  console.log('errors: ' + (errs.length ? errs.join(' | ') : 'none'));
  await b.close();
  process.exit(R.some(r => r.startsWith('FAIL')) ? 1 : 0);
})().catch(e => { console.log('CRASH ' + e.stack); process.exit(1); });
