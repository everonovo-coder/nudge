const { chromium, devices } = require('playwright');
const OUT = process.env.OUT || require('os').tmpdir();
const R = []; const ok = (n, c, x = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (x ? ' — ' + x : ''));
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['Galaxy S24'], viewport: { width: 384, height: 832 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  let loads = 0; p.on('load', () => loads++);
  const cdp = await ctx.newCDPSession(p);
  const swipe = async (from, to, steps = 12) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 192, y: from }] });
    for (let i = 1; i <= steps; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 192, y: from + (to - from) * i / steps }] }); await p.waitForTimeout(16); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await p.waitForTimeout(900);
  };
  await p.goto('http://127.0.0.1:8123/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
  await p.evaluate(() => { for (let i = 0; i < 20; i++) S.items.push({ id: 'i' + i, text: 'Task ' + i, list: 'today', doneAt: null, created: 1 }); save(); render(); });
  ok('version shows next to the title', (await p.textContent('.htop .ver')) === 'V' + await p.evaluate(() => VERSION));
  let l0 = loads;
  await swipe(200, 260);
  ok('a short pull does nothing', loads === l0);
  // midway through a pull, the pill shows
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 192, y: 200 }] });
  for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 192, y: 200 + i * 20 }] });
  ok('pulling shows "Release to refresh"', (await p.textContent('#ptr')).includes('Release to refresh'));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.waitForTimeout(1200);
  ok('releasing refreshes the page', loads === l0 + 1);
  await p.waitForTimeout(300);
  // scrolled down: a pull scrolls back up, it doesn't refresh
  await p.evaluate(() => { document.getElementById('scroll').scrollTop = 600; });
  l0 = loads;
  await swipe(200, 420);
  ok('pulling from further down the page does not refresh', loads === l0);
  // while typing
  await p.evaluate(() => { document.getElementById('scroll').scrollTop = 0; });
  await p.locator('.listsec').first().locator('button:has-text("+ Add")').click();
  await p.fill('[data-keep="add-today"]', 'half typed'); await p.focus('[data-keep="add-today"]');
  await p.evaluate(() => { document.getElementById('scroll').scrollTop = 0; });
  l0 = loads;
  await swipe(150, 450);
  ok('never while typing', loads === l0 && (await p.inputValue('[data-keep="add-today"]')) === 'half typed');
  ok('page itself still never scrolls', await p.evaluate(() => document.scrollingElement.scrollTop === 0));
  console.log(R.join('\n')); console.log('errors:', errs.length ? errs.join(' | ') : 'none');
  await b.close();
})();
