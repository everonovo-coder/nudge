// Add links in the original format: a must, list items, done items without dates, and XP carried from old musts.
const { chromium, devices } = require('playwright');
const OUT = process.env.OUT || require('os').tmpdir();
const BASE = 'http://127.0.0.1:8123/';
const pack = { v: 1, id: 'old-nudge-test', title: 'From your old Nudge',
  must: { day: '2026-11-30', text: 'Call the clinic', why: '$600/yr' },
  items: [{ text: 'Clinic prep', list: 'today' }, { text: 'Email the landlord', list: 'coming', value: 'Wed' },
    { text: 'Sign-up form', done: true }, { text: 'Book eye exam', done: true }, { text: 'Return library books', done: true }, { text: 'Dentist visit', done: true }],
  xp: { carry: 30, days: [{ label: 'Sun Nov 1', note: 'Must 10 · check-in 5', xp: 15 }, { label: 'Mon Nov 2', note: 'Must 10 · bonus 5', xp: 15 }] } };
const link = BASE + '#add=' + Buffer.from(JSON.stringify(pack)).toString('base64url');
const R = []; const ok = (n, c, x = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (x ? ' — ' + x : ''));
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['Galaxy S24'], viewport: { width: 384, height: 1500 }, deviceScaleFactor: 1, timezoneId: 'America/New_York' });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.setFixedTime(new Date('2026-11-30T15:00:00-05:00'));
  await p.goto(BASE); await p.evaluate(() => { localStorage.clear(); });
  // something already on the phone that must be kept
  await p.evaluate(() => { localStorage.setItem('nudge-local-v1', JSON.stringify({ v: 2, created: Date.now(), musts: [], items: [{ id: 'mine', text: 'Laundry', list: 'today', doneAt: null, created: 1 }], fuel: { entries: [{ id: 'f', type: 'caffeine', item: 'Coffee, brewed (1 cup)', mg: 96, at: Date.now() - 3600e3 }], usuals: [] }, rests: [] })); });
  await p.goto('about:blank'); await p.goto(link); await p.waitForTimeout(500);
  ok('opening the link shows what it will add', await p.isVisible('.sheet') && (await p.textContent('.sheet')).includes('Call the clinic') && (await p.textContent('.sheet')).includes('+20 XP from old musts'));
  ok('the code is removed from the address bar', !(await p.evaluate(() => location.hash)));
  await p.click('.sheet .btn.primary:has-text("Add")'); await p.waitForTimeout(400);
  const s = await p.evaluate(() => S);
  ok('must set for today with its payoff', (await p.textContent('.must .task')).includes('Call the clinic') && (await p.textContent('.must .pay')).replace(/\s/g, '') === '$600/yr');
  ok('Today and Coming up added, your own item kept', (await p.textContent('.listsec >> nth=0')).includes('Clinic prep') && (await p.textContent('.listsec >> nth=0')).includes('Laundry') && (await p.textContent('.listsec >> nth=1')).includes('Email the landlord'));
  const done = await p.locator('.listsec.muted .item').allTextContents();
  ok('Done shows the four, in order, with no made-up dates', done.length === 4 && done[0].startsWith('Sign-up form') && done[3].startsWith('Dentist visit') && done.every(t => !/Today|Mon|Nov/.test(t)), done.join(' | '));
  ok('only must XP carries over: 35 XP, Level 1', (await p.evaluate(() => xpNow().xp)) === 35 && (await p.textContent('.lvb')).includes('Level 1'));
  ok('Fuel data untouched', s.fuel.entries.length === 1);
  await p.click('.lvb'); await p.waitForTimeout(200);
  const f = p.locator('button.sec', { hasText: 'Where the XP came from' }); if ((await f.getAttribute('aria-expanded')) === 'false') await f.click();
  ok('Status shows where the XP came from', (await p.textContent('#app')).includes('Musts done in your old Nudge') && !(await p.textContent('#app')).includes('check-in'));
  await p.goBack(); await p.waitForTimeout(200);
  await p.goto('about:blank'); await p.goto(link); await p.waitForTimeout(400);
  await p.click('.sheet .btn.primary:has-text("Add")'); await p.waitForTimeout(300);
  const n2 = await p.evaluate(() => S.items.length), xp2 = await p.evaluate(() => xpNow().xp), t2 = await p.textContent('#toast');
  ok('opening it twice adds nothing twice', n2 === 7 && xp2 === 35 && t2.includes('Already added'), 'items ' + n2 + ', xp ' + xp2 + ', toast "' + t2 + '"');
  ok('no page errors', errs.length === 0, errs.join(' / '));
  await p.screenshot({ path: OUT + '/added.png' });
  console.log(R.join('\n')); console.log(R.filter(r => r.startsWith('PASS')).length + '/' + R.length);
  await b.close();
})();
