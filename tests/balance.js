// V5.6: Balance over time. Spendable against all goals, money in and out by week or month,
// and each stream's share of money in. Made-up data only. Nothing on the page may change saved data.
const { chromium, devices } = require('playwright');
const OUT = process.env.OUT || require('os').tmpdir();
const R = []; const ok = (n, c, x = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (x ? ' — ' + x : ''));
const BASE = 'http://127.0.0.1:8123/';
const ET = s => new Date(s + '-05:00').getTime();   // Eastern standard time
const E = (date, dir, amount, stream = '', note = '') => ({ id: date + dir + amount, date, dir, amount, stream, note, createdAt: ET(date + 'T12:00') });
const GOALS = [{ id: 'a', name: 'Winter coat', target: 180, taxed: true, level: 'High', prio: 0 }, { id: 'b', name: 'Headphones', target: 200, taxed: true, level: 'Medium', prio: 1 }, { id: 'c', name: 'Desk lamp', target: 60, taxed: true, level: 'Low', prio: 2 }];
const WEEKS = {
  start: { amount: 310, setAt: ET('2026-10-26T09:00') }, savTarget: null, shelfPaused: true,
  streams: [{ id: 's1', name: 'Side gig', expected: null, note: '' }, { id: 's2', name: 'Odd jobs', expected: null, note: '' }],
  entries: [E('2026-10-28', 'in', 120, 'Side gig'), E('2026-11-02', 'out', 45.5, '', 'Groceries'), E('2026-11-06', 'in', 80, 'Odd jobs'), E('2026-11-10', 'out', 32, '', 'Bus pass'),
    E('2026-11-14', 'in', 200, 'Side gig'), E('2026-11-18', 'out', 60, '', 'Phone'), E('2026-11-20', 'save', 100, '', 'To savings'), E('2026-11-25', 'in', 150, 'Side gig'),
    E('2026-11-27', 'out', 89.99, '', 'Boots'), E('2026-11-30', 'in', 40, 'Odd jobs')],
  games: [{ id: 'g1', title: 'Old racing game', plat: 'Wii', val: 25, act: 'Sell', sold: 25, soldAt: ET('2026-11-22T12:00'), soldDate: '2026-11-22' }],
  goals: GOALS,
};
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const open = async (money, width = 384, folds = {}) => {
    const ctx = await b.newContext({ ...devices['Galaxy S24'], viewport: { width, height: 900 }, deviceScaleFactor: 1, timezoneId: 'America/New_York', serviceWorkers: 'block' });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    await p.clock.setFixedTime(new Date('2026-12-01T10:00:00-05:00'));
    await p.goto(BASE); await p.evaluate(() => localStorage.clear());
    await p.evaluate(([m, f]) => { localStorage.setItem('nudge-local-v1', JSON.stringify({ v: 2, created: 1, musts: [], items: [], rests: [], money: m, seenVersion: VERSION })); localStorage.setItem('nudge-folds', JSON.stringify(f)); }, [money, folds]);
    await p.reload(); await p.waitForTimeout(200);
    await p.evaluate(() => go('balance')); await p.waitForTimeout(300);
    return p;
  };
  const sec = p => p.locator('section.blk', { has: p.locator('.sec .sl', { hasText: 'Over time' }) });
  const readout = async p => (await sec(p).locator('.tread > *').allTextContents()).join(' ');
  const stray = p => p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth,
    zeros: [...document.querySelectorAll('#app svg.chart')].reduce((n, svg) => n + [...svg.childNodes].filter(c => c.nodeType === 3).length, 0), words: /\bfalse\b|undefined|NaN|\bnull\b|\[object|Infinity/.test(document.getElementById('app').textContent + [...document.querySelectorAll('svg.chart *')].map(e => [...e.attributes].map(a => a.value).join(' ')).join(' ')) }));

  // Six weeks of made-up money: the latest week is this one, Mon Nov 30 to Sun Dec 6.
  let p = await open(WEEKS);
  const before = await p.evaluate(() => localStorage.getItem('nudge-local-v1'));
  ok('Over time sits right after Goals, open, grouped by week', (await p.locator('section.blk > .sec .sl').allTextContents()).slice(0, 2).join() === 'Goals,Over time' && (await sec(p).locator('.sec .sr').textContent()) === 'by week' && (await sec(p).locator('svg.chart').count()) === 2);
  const H = await p.evaluate(() => { const x = moneyHistory(moneyState()); return { b: x.buckets.map(b => [b.from, b.tin, b.tout, b.end]), endOf: x.endOf, now: moneyState().spendable }; });
  ok('six weeks, Monday to Sunday, the latest is this week', H.b.length === 6 && H.b[0][0] === '2026-10-26' && H.b[5][0] === '2026-11-30', H.b.map(x => x[0]).join(' '));
  ok('money in and out per week (savings moves are neither; a sold game is money in)', JSON.stringify(H.b.map(x => [x[1], x[2]])) === JSON.stringify([[120, 0], [80, 45.5], [200, 32], [25, 60], [150, 89.99], [40, 0]]), JSON.stringify(H.b.map(x => [x[1], x[2]])));
  ok('spendable ends at today’s figure and starts at the balance you set', H.endOf['2026-12-01'] === H.now && H.now === 597.51 && H.endOf['2026-10-26'] === 310 && !('2026-10-25' in H.endOf));
  ok('putting money in savings lowers spendable that day', H.endOf['2026-11-19'] === 572.5 && H.endOf['2026-11-20'] === 472.5);
  ok('spendable at the end of each week', JSON.stringify(H.b.map(x => x[3])) === JSON.stringify([430, 464.5, 632.5, 497.5, 557.51, 597.51]), JSON.stringify(H.b.map(x => x[3])));
  ok('legend: spendable, all goals with their total after tax, in, out', (await sec(p).locator('.legend').allTextContents()).join(' | ') === 'SpendableAll goals $497.20 | InOut', (await sec(p).locator('.legend').allTextContents()).join(' | '));
  ok('a dashed all-goals line', (await sec(p).locator('svg.chart line[stroke-dasharray]').count()) === 1);
  ok('one column up for each week with money in, one down for each with money out', (await sec(p).locator('svg.chart path[fill="var(--accent)"]').count()) === 6 + 1 && (await sec(p).locator('svg.chart path[fill="var(--out)"]').count()) === 4);
  ok('week labels under the columns', (await sec(p).locator('svg.chart').nth(1).locator('text').allTextContents()).join() === '$200,$0,−$100,Oct 26,Nov 2,Nov 9,Nov 16,Nov 23,Nov 30', (await sec(p).locator('svg.chart').nth(1).locator('text').allTextContents()).join());
  ok('readout shows this week until you tap', (await readout(p)) === 'This week In +$40 · Out $0 · Spendable $597.51', await readout(p));
  await sec(p).locator('svg.chart').nth(1).locator('rect[style*="cursor"]').nth(3).click(); await p.waitForTimeout(200);
  ok('tap a week: its money in and out, and spendable at its end', (await readout(p)) === 'Week of Nov 16 In +$25 · Out −$60 · Spendable $497.50', await readout(p));
  ok('the tapped week is marked in both charts and its label is bright', (await sec(p).locator('svg.chart rect[fill="var(--accent-soft)"]').count()) === 2 && (await sec(p).locator('svg.chart text[style*="--fg"]').textContent()) === 'Nov 16');
  await sec(p).locator('svg.chart').first().locator('rect[style*="cursor"]').nth(3).click(); await p.waitForTimeout(200);
  ok('tap it again: back to this week', (await readout(p)).startsWith('This week'));
  await sec(p).locator('svg.chart').first().locator('rect[style*="cursor"]').nth(0).click(); await p.waitForTimeout(200);
  ok('tap the spendable chart: same weeks', (await readout(p)) === 'Week of Oct 26 In +$120 · Out $0 · Spendable $430', await readout(p));
  const streams = await p.locator('section.blk', { has: p.locator('.sec .sl', { hasText: 'Revenue streams' }) });
  await p.locator('button.sec', { hasText: 'Revenue streams' }).click(); await p.waitForTimeout(150);
  const st = (await streams.locator('.goal').allTextContents()).join(' | ');
  ok('each stream shows its share of money in', st.includes('3 entries · 76% of money in') && st.includes('2 entries · 20% of money in') && st.includes('1 entry · 4% of money in') && (await streams.locator('.goal .bar').count()) === 3, st);
  await p.locator('button.sec', { hasText: 'Over time' }).click(); await p.waitForTimeout(150);
  ok('Over time folds away', (await sec(p).locator('svg.chart').count()) === 0);
  await p.locator('button.sec', { hasText: 'Over time' }).click(); await p.waitForTimeout(150);
  ok('looking and tapping changes no saved data', (await p.evaluate(() => localStorage.getItem('nudge-local-v1'))) === before);
  let s = await stray(p); ok('384 px: nothing scrolls sideways, no stray words', !s.over && !s.zeros && !s.words, JSON.stringify(s));
  await p.screenshot({ path: OUT + '/balance-over-time.png', fullPage: true });
  await p.context().close();

  // 360 px, every fold open.
  p = await open(WEEKS, 360, { 'b-log': true, 'b-streams': true, 'b-entries': true });
  s = await stray(p); ok('360 px: nothing scrolls sideways, no stray words', !s.over && !s.zeros && !s.words, JSON.stringify(s));
  await p.context().close();

  // A date ahead of today counts as today; an entry with a broken date falls back to when it was logged.
  p = await open(Object.assign({}, WEEKS, { entries: WEEKS.entries.concat([E('2026-12-20', 'in', 10, 'Odd jobs'), Object.assign(E('2026-11-03', 'out', 5), { date: 'soon' })]) }));
  const F = await p.evaluate(() => { const x = moneyHistory(moneyState()); return { last: x.buckets[5].tin, nov2: x.buckets[1].tout, end: x.endOf['2026-12-01'], now: moneyState().spendable }; });
  ok('a future date counts this week, a broken one on the day it was logged', F.last === 50 && F.nov2 === 50.5 && F.end === F.now, JSON.stringify(F));
  await p.context().close();

  // Ten months of history: grouped by month, a year at most.
  const ms = []; for (let m = 2; m <= 11; m++) { const mm = String(m).padStart(2, '0'); ms.push(E(`2026-${mm}-03`, 'in', 300, 'Side gig'), E(`2026-${mm}-12`, 'out', 120, '', 'Groceries')); }
  p = await open({ start: { amount: 150, setAt: ET('2026-02-01T09:00') }, entries: ms, streams: WEEKS.streams, goals: GOALS, games: [] });
  const Mo = await p.evaluate(() => moneyHistory(moneyState()).buckets.map(b => b.from));
  ok('over 16 weeks of history: by month, Feb to Dec', (await sec(p).locator('.sec .sr').textContent()) === 'by month' && Mo.length === 11 && Mo[0] === '2026-02-01' && Mo[10] === '2026-12-01', Mo.join(' '));
  await sec(p).locator('svg.chart').nth(1).locator('rect[style*="cursor"]').nth(9).click(); await p.waitForTimeout(200);
  ok('tap a month', (await readout(p)) === 'November In +$300 · Out −$120 · Spendable $1,950', await readout(p));
  await p.evaluate(() => { S.money.entries.push({ id: 'old', date: '2024-06-02', dir: 'in', amount: 40, stream: '', note: '', createdAt: 1 }); render(); });
  const Y = await p.evaluate(() => moneyHistory(moneyState()).buckets.map(b => b.from));
  ok('older history: the last 12 months only', Y.length === 12 && Y[0] === '2026-01-01', Y.join(' '));
  s = await stray(p); ok('monthly: no stray words', !s.over && !s.zeros && !s.words, JSON.stringify(s));
  await p.context().close();

  // No goals: no goals line. Below zero: the axis goes under zero.
  p = await open(Object.assign({}, WEEKS, { goals: [], start: { amount: 0, setAt: ET('2026-10-26T09:00') }, entries: [E('2026-10-27', 'out', 140, '', 'Rent share')].concat(WEEKS.entries) }));
  ok('no goals: no goals line or legend', (await sec(p).locator('svg.chart line[stroke-dasharray]').count()) === 0 && !(await sec(p).locator('.legend').first().textContent()).includes('goals'));
  ok('spendable below zero: the axis reaches under zero', (await sec(p).locator('svg.chart').first().locator('text').allTextContents()).some(t => t.startsWith('−$')));
  s = await stray(p); ok('below zero: no stray words', !s.over && !s.zeros && !s.words, JSON.stringify(s));
  await p.context().close();

  // Only the balance set: the spendable chart, no in and out.
  p = await open({ start: { amount: 420, setAt: ET('2026-11-29T09:00') }, entries: [], streams: [], goals: [], games: [] });
  ok('only a balance set: spendable only, no In or Out', (await sec(p).locator('.legend').count()) === 1 && (await readout(p)) === 'This week In $0 · Out $0 · Spendable $420', await readout(p));
  s = await stray(p); ok('balance only: no stray words', !s.over && !s.zeros && !s.words, JSON.stringify(s));
  await p.context().close();

  // Nothing yet, and old saved data with only some money fields.
  p = await open({ start: null, entries: [], streams: [], goals: [], games: [] });
  ok('nothing logged: a plain line instead of a chart', (await sec(p).locator('svg.chart').count()) === 0 && (await sec(p).textContent()).includes('Log money or set your balance'));
  await p.context().close();
  p = await open({ entries: [E('2026-11-24', 'in', 75)] });
  ok('old data with only entries still draws', (await sec(p).locator('svg.chart').count()) === 2 && (await readout(p)).includes('Spendable $75'), await readout(p));
  const few = await p.evaluate(() => moneyHistory(moneyState()).buckets.map(b => b.from));
  ok('little history: three weeks, not six mostly empty ones', few.join() === '2026-11-16,2026-11-23,2026-11-30', few.join());
  await p.context().close();

  console.log(R.join('\n'));
  console.log('\n' + R.filter(r => r.startsWith('PASS')).length + ' passed, ' + R.filter(r => r.startsWith('FAIL')).length + ' failed');
  console.log('errors: ' + (errs.join(' | ') || 'none'));
  await b.close();
})().catch(e => { console.log(R.join('\n')); console.error('CRASH', e.message.split('\n').slice(0, 6).join('\n')); process.exit(1); });
