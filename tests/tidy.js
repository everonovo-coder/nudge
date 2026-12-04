// V5.20.1: the same thing looks the same on every page. Card labels, section summaries,
// Health's colour, counts, Med guide once, nothing cut off or sideways at 360 px. Made-up data only.
const { chromium, devices } = require('playwright');
const R = []; const ok = (n, c, x = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (x ? ' — ' + x : ''));
const BASE = 'http://127.0.0.1:8123/';
const ET = s => new Date(s + '-05:00').getTime();
const DATA = {
  v: 2, created: ET('2026-11-20T09:00'), musts: [{ day: '2026-12-02', text: 'Call the clinic', why: '$600/yr', doneAt: ET('2026-12-02T11:00') }],
  items: [], rests: [{ start: ET('2026-12-02T23:10'), end: ET('2026-12-03T07:20'), manual: true }],
  health: { entries: [{ id: 'm1', kind: 'move', move: 'Walk', minutes: 20, at: ET('2026-12-03T09:00') }], moving: null },
  money: { start: { amount: 300, setAt: ET('2026-11-01T09:00') }, savTarget: null, entries: [], streams: [], goals: [], games: [{ id: 'g1', title: 'Test game', plat: 'PS3', val: 20, status: 'Sell' }], shelfPaused: true },
  seenVersion: '5.20.1',
};
(async () => {
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ ...devices['Galaxy S24'], viewport: { width: 360, height: 800 }, deviceScaleFactor: 1, timezoneId: 'America/New_York', serviceWorkers: 'block' });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.clock.setFixedTime(new Date('2026-12-03T14:30:00-05:00'));
  await p.goto(BASE); await p.evaluate(() => localStorage.clear());
  await p.evaluate(d => localStorage.setItem('nudge-local-v1', JSON.stringify(d)), DATA);
  await p.reload(); await p.waitForTimeout(300);
  const open = async pg => { await p.evaluate(pg => pg === 'home' ? show('home') : go(pg), pg); await p.waitForTimeout(250); };
  const leadCaps = () => p.evaluate(() => { const k = document.querySelector('#app .hud>.k:first-child, #app .card>.k:first-child'); const cs = k && getComputedStyle(k); return !!cs && cs.textTransform === 'uppercase' && cs.fontSize === '11.5px'; });

  // Card labels: the same small capitals as Must, Balance and Last night.
  for (const pg of ['status', 'backup', 'medguide']) { await open(pg); ok(pg + ': the card’s first label is in small capitals', await leadCaps()); }

  // Section summaries are never cut off at 360 px.
  await open('status');
  ok('Status: Where the XP came from shows its total in full', await p.evaluate(() => { const s = [...document.querySelectorAll('.sec')].find(x => x.textContent.includes('Where the XP')).querySelector('.sr'); return s.scrollWidth <= s.clientWidth && /^\d+ XP$/.test(s.textContent); }));
  ok('Status: Since and the start date, not Days with Nudge', (await p.textContent('#app')).includes('Since') && !(await p.textContent('#app')).includes('Days with Nudge'));

  // Counts read 1 night, 1 game.
  await open('backup');
  const counts = await p.textContent('#app');
  ok('Backup counts: 1 must, 1 night, 1 move, 1 game', /1 must ·/.test(counts) && counts.includes('1 night ·') && counts.includes('1 move ·') && counts.includes('1 game.') && !/\b1 (musts|nights|moves|games)\b/.test(counts));
  ok('Backup: no monospace text left', await p.evaluate(() => ![...document.querySelectorAll('#app *')].some(e => getComputedStyle(e).fontFamily.includes('Mono'))));
  await open('shelf');
  ok('Game shelf: 1 game', (await p.textContent('#app')).includes('1 game · $20'));

  // Health: titles like every other page, movement in Health's own colour.
  await open('health');
  const secs = await p.evaluate(() => [...document.querySelectorAll('.sec')].map(s => s.querySelector('.sl').textContent + '|' + (s.querySelector('.sr') ? s.querySelector('.sr').textContent : '')));
  ok('Health sections: Sleep, Movement, Last 7 days, numbers on the right', JSON.stringify(secs) === JSON.stringify(['Sleep|14 nights', 'Movement|20 min today', 'Last 7 days|20 min']), JSON.stringify(secs));
  ok('Health: a move’s dot is in Health’s colour', await p.evaluate(() => getComputedStyle(document.querySelector('.tl .dot')).backgroundColor === getComputedStyle(document.querySelector('.btn.primary')).backgroundColor));

  // Fuel with no med yet: Med guide shows once, beside Add my med.
  await open('fuel');
  ok('Fuel, no med: one Med guide link', (await p.locator('button', { hasText: 'Med guide' }).count()) === 1 && (await p.locator('.hud button', { hasText: 'Med guide' }).count()) === 1);

  // Auto: four day choices on one line each.
  await open('auto');
  ok('Auto: 10 days fits on one line', await p.evaluate(() => [...document.querySelectorAll('.seg.sm button')].every(b => b.getBoundingClientRect().height < 50)));

  // Nothing scrolls sideways at 360 px, on any page.
  const wide = [];
  for (const pg of await p.evaluate(() => Object.keys(PAGES))) { await open(pg); if (await p.evaluate(() => document.getElementById('scroll').scrollWidth > innerWidth)) wide.push(pg); }
  ok('no page scrolls sideways at 360 px', wide.length === 0, wide.join(', '));

  R.forEach(r => console.log(r)); console.log('errors: ' + (errs.join(' | ') || 'none'));
  await b.close();
})();
