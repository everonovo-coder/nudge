// V5.14: same look, more life. Pages slide by direction, ticks fold away, the XP bar fills, live dots pulse,
// and reduced motion keeps it all still. Made-up data only.
const { chromium, devices } = require('playwright');
const R = []; const ok = (n, c, x = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (x ? ' — ' + x : ''));
const BASE = 'http://127.0.0.1:8123/';
const ET = s => new Date(s + '-05:00').getTime();   // Eastern standard time
const DATA = {
  v: 2, created: 1, rests: [],
  musts: [{ day: '2026-12-01', text: 'Send the form', why: '', setAt: 1 }],
  items: [
    { id: 'a', text: 'Water the plants', list: 'today', at: 1 },
    { id: 'b', text: 'Return the library book', list: 'today', at: 2 },
    { id: 'c', text: 'Call the dentist', list: 'today', at: 3 },
  ],
  fuel: { entries: [{ id: 'c1', type: 'caffeine', item: 'Coffee, brewed (1 cup)', mg: 96, at: ET('2026-12-01T09:00:00') }], usuals: [], meds: [] },
};
(async () => {
  const b = await chromium.launch(); const errs = [];
  const open = async (reduced) => {
    const ctx = await b.newContext({ ...devices['Galaxy S24'], viewport: { width: 360, height: 900 }, deviceScaleFactor: 1, timezoneId: 'America/New_York', serviceWorkers: 'block', reducedMotion: reduced ? 'reduce' : 'no-preference' });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.dismiss());
    await p.clock.setFixedTime(new Date(ET('2026-12-01T14:00:00')));
    await p.goto(BASE); await p.evaluate(() => localStorage.clear());
    await p.evaluate(d => localStorage.setItem('nudge-local-v1', JSON.stringify(d)), DATA);
    await p.reload(); await p.waitForTimeout(300);
    await p.evaluate(() => { history.replaceState(null, ''); show('home'); }); await p.waitForTimeout(200);
    return p;
  };
  const st = p => p.evaluate(() => JSON.parse(localStorage.getItem('nudge-local-v1')));
  const cls = p => p.evaluate(() => document.getElementById('app').className);

  let p = await open(false);
  /* Pages slide by direction */
  await p.click('.ptile.t-fuel'); await p.waitForTimeout(60);
  ok('opening a page slides it in from the right', /\benter\b/.test(await cls(p)) && /\bfwd\b/.test(await cls(p)), await cls(p));
  ok('the now point on Fuel\'s chart has a pulse ring', await p.locator('.chart .nowring').count() === 1);
  await p.waitForTimeout(800);
  ok('the slide class goes once it has played', !/\b(fwd|enter)\b/.test(await cls(p)), await cls(p));
  await p.goBack(); await p.waitForTimeout(60);
  ok('going back slides Home in from the left', /\bback\b/.test(await cls(p)), await cls(p));
  await p.waitForTimeout(800);

  /* Ticks fold away; the change is saved at once */
  const row = p.locator('.listsec').first().locator('.item', { hasText: 'Water the plants' });
  await row.locator('.ck').click(); await p.waitForTimeout(60);
  ok('a tick is saved right away', (await st(p)).items.find(i => i.id === 'a').doneAt > 0);
  ok('the row fills, strikes through and folds', await p.locator('.item.ticking', { hasText: 'Water the plants' }).count() === 1);
  // a second tick while the first is still folding
  await p.locator('.listsec').first().locator('.item', { hasText: 'Return the library book' }).locator('.ck').click();
  await p.waitForTimeout(800);
  const done = await p.locator('.listsec.muted .item.done').allTextContents();
  ok('both quick ticks end up in Done', done.some(t => t.includes('Water the plants')) && done.some(t => t.includes('Return the library book')), JSON.stringify(done));
  ok('Today keeps the one left', (await p.locator('.listsec').first().locator('.item').allTextContents()).join() === 'Call the dentist');
  // unticking from Done is immediate
  await p.locator('.listsec.muted .item', { hasText: 'Water the plants' }).locator('.ck').click(); await p.waitForTimeout(100);
  ok('unticking from Done puts it back at once', (await p.locator('.listsec').first().locator('.item', { hasText: 'Water the plants' }).count()) === 1);

  /* Mark done: the XP bar fills from where it was */
  const shown = () => p.evaluate(() => Math.round(document.querySelector('.xpbar i').getBoundingClientRect().width / document.querySelector('.xpbar').getBoundingClientRect().width * 100));
  const w0 = await shown();
  await p.click('.must .mdone'); await p.waitForTimeout(80);
  const w1 = await shown();
  await p.waitForTimeout(1500);
  const w2 = await shown();
  ok('after Mark done the XP bar starts where it was and fills to the new amount', Math.abs(w1 - w0) <= 2 && w2 > w0 + 10, [w0, w1, w2].join('% → ') + '%');
  ok('the must card has its moving light', await p.evaluate(() => getComputedStyle(document.querySelector('.hud.must'), '::before').animationName === 'drift'));
  ok('the Rest dot breathes', await p.evaluate(() => getComputedStyle(document.querySelector('.restpill i')).animationName === 'alive'));

  /* Reduced motion: everything still */
  p = await open(true);
  await p.click('.ptile.t-fuel'); await p.waitForTimeout(60);
  ok('reduced motion: no slide', !/\b(fwd|enter)\b/.test(await cls(p)), await cls(p));
  ok('reduced motion: the pulse ring stays still', await p.evaluate(() => getComputedStyle(document.querySelector('.chart .nowring')).animationName === 'none'));
  await p.goBack(); await p.waitForTimeout(150);
  await p.locator('.listsec').first().locator('.item', { hasText: 'Water the plants' }).locator('.ck').click(); await p.waitForTimeout(60);
  ok('reduced motion: a tick moves to Done at once', (await p.locator('.listsec.muted .item.done', { hasText: 'Water the plants' }).count()) === 1);
  const r0 = await p.evaluate(() => document.querySelector('.xpbar i').style.width);
  await p.click('.must .mdone'); await p.waitForTimeout(80);
  const r1 = await p.evaluate(() => document.querySelector('.xpbar i').style.width);
  ok('reduced motion: the XP bar jumps straight to the new amount', parseFloat(r1) > parseFloat(r0), r0 + ' → ' + r1);
  ok('reduced motion: the must card and Rest dot stay still', await p.evaluate(() => getComputedStyle(document.querySelector('.hud.must'), '::before').animationName === 'none' && getComputedStyle(document.querySelector('.restpill i')).animationName === 'none'));

  ok('no page errors', errs.length === 0, errs.join(' | '));
  console.log(R.join('\n'));
  await b.close();
})();
