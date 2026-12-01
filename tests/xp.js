const { chromium, devices } = require('playwright');
const OUT = process.env.OUT || require('os').tmpdir();
const R = []; const ok = (n, c, x = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (x ? ' — ' + x : ''));
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ ...devices['Galaxy S24'], viewport: { width: 384, height: 1300 }, deviceScaleFactor: 1 })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://127.0.0.1:8123/');
  // what your phone has now: the import with check-in and Lock In XP
  await p.evaluate(() => localStorage.setItem('nudge-local-v1', JSON.stringify({ v: 2, created: Date.now(), musts: [], items: [], imports: ['old-nudge-1'], xpCarry: 50,
    xpHistory: [{ label: 'Sun Nov 1', note: 'Must 10 · check-in 5', xp: 15 }, { label: 'Mon Nov 2', note: 'Must 10 · check-in 5 · bonus 20', xp: 35 }] })));
  await p.reload(); await p.waitForTimeout(400);
  ok('recounted to musts only: 35 XP, Level 1', (await p.evaluate(() => xpNow().xp)) === 35 && (await p.textContent('.lvb')).includes('Level 1'));
  ok('saved, so it only happens once', await p.evaluate(() => { const s = JSON.parse(localStorage.getItem(KEY)); return s.xpCarry === 20 && s.xpMustsOnly === true; }));
  await p.click('.lvb'); await p.locator('button.sec', { hasText: 'Where the XP came from' }).click();
  const t = await p.textContent('#app');
  ok('Status: musts only, no check-in', t.includes('Musts done in your old Nudge') && t.includes('+20') && !/check-in|passed day/i.test(t), t.match(/Before.{0,120}/) ? t.match(/Before.{0,120}/)[0] : '');
  await p.reload(); await p.waitForTimeout(300);
  ok('reloading doesn’t change it again', (await p.evaluate(() => xpNow().xp)) === 35);
  await p.evaluate(() => { S.musts.push({ day: today(), text: 'x', why: '', doneAt: Date.now(), setAt: Date.now() }); save(); });
  ok('marking a must done adds 10 (45)', (await p.evaluate(() => xpNow().xp)) === 45);
  console.log(R.join('\n')); console.log('errors:', errs.length ? errs.join(' | ') : 'none');
  await b.close();
})();
