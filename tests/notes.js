// Patch notes and the one-time "Updated to" line.
const { chromium, devices } = require('playwright');
const OUT = process.env.OUT || require('os').tmpdir();
const R = []; const ok = (n, c, x = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (x ? ' — ' + x : ''));
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['Galaxy S24'], viewport: { width: 384, height: 900 }, deviceScaleFactor: 1, timezoneId: 'America/New_York', serviceWorkers: 'block' });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.clock.setFixedTime(new Date('2026-12-01T10:00:00-05:00'));
  await p.goto('http://127.0.0.1:8123/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);

  // First install: no "Updated" line.
  ok('first install: no Updated line', (await p.locator('.updated').count()) === 0);
  ok('first install stores the version', await p.evaluate(() => S.seenVersion === VERSION && VERSION === '5.18.2'));

  // Tap the version: patch notes, newest first, current marked.
  ok('version label is a button', (await p.locator('.brandline button.ver').textContent()) === 'V5.18.2');
  await p.click('.brandline .ver'); await p.waitForTimeout(300);
  const vs = await p.locator('.note-card .nv').allTextContents();
  ok('notes page lists versions newest first', vs[0] === 'V5.18.2' && vs[1] === 'V5.18.1' && vs[vs.length - 1] === 'V1.0' && vs.length === 39, vs.join(' '));
  ok('current version is marked', (await p.locator('.note-card.cur .nv').textContent()) === 'V5.18.2' && (await p.locator('.note-card.cur .k').textContent()).startsWith('This version'));
  ok('header says which version you are on', (await p.textContent('#app')).includes('You’re on V5.18.2'));
  const txt = await p.textContent('#app');
  ok('notes have no add links or email addresses', !/#add=|@[a-z0-9-]+\./i.test(txt));
  await p.goBack(); await p.waitForTimeout(300);
  ok('Back returns to Home', (await p.locator('.brandline').count()) === 1);

  // An existing user from V5.1 (saved data without seenVersion): Updated line once.
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('nudge-local-v1')); delete s.seenVersion; localStorage.setItem('nudge-local-v1', JSON.stringify(s)); });
  await p.reload(); await p.waitForTimeout(300);
  ok('upgrade from 5.1 shows the Updated line', (await p.locator('.updated').count()) === 1 && (await p.textContent('.updated')).includes('Updated to V5.18.2'), await p.locator('.updated').count() ? await p.textContent('.updated') : 'none');
  ok('Updated line sits above the must', await p.evaluate(() => { const u = document.querySelector('.updated'), m = document.querySelector('.must'); return !!(u && m && (u.compareDocumentPosition(m) & Node.DOCUMENT_POSITION_FOLLOWING)); }));
  await p.click('.updated .un'); await p.waitForTimeout(300);
  ok('tapping it opens the notes', (await p.locator('.note-card').count()) === 39);
  await p.goBack(); await p.waitForTimeout(300);
  ok('after reading, the line is gone', (await p.locator('.updated').count()) === 0);
  await p.reload(); await p.waitForTimeout(300);
  ok('and stays gone after a reload', (await p.locator('.updated').count()) === 0);

  // Dismiss with the ×.
  await p.evaluate(() => { S.seenVersion = '5.1'; save(); render(); });
  ok('line back for the dismiss test', (await p.locator('.updated').count()) === 1);
  await p.click('.updated .x'); await p.waitForTimeout(300);
  ok('× dismisses it', (await p.locator('.updated').count()) === 0 && await p.evaluate(() => JSON.parse(localStorage.getItem('nudge-local-v1')).seenVersion === '5.18.2'));

  // Versions compare part by part: 5.10 > 5.9, 5.9.1 > 5.9, and an older app never says "Updated".
  ok('verCmp orders three-part versions', await p.evaluate(() => verCmp('5.10', '5.9') > 0 && verCmp('5.9.1', '5.9') > 0 && verCmp('5.9.2', '5.9.1') > 0 && verCmp('5.10', '5.9.2') > 0 && verCmp('6.0', '5.10') > 0 && verCmp('5.9', '5.9.0') === 0 && verCmp('5.8', '5.9') < 0));
  await p.evaluate(() => { S.seenVersion = '5.11'; save(); render(); });
  ok('5.11 to 5.18.2 shows the Updated line', (await p.locator('.updated').count()) === 1);
  await p.evaluate(() => { S.seenVersion = '5.18.2'; save(); render(); });
  ok('seen a newer version: no Updated line', (await p.locator('.updated').count()) === 0);
  await p.evaluate(() => { S.seenVersion = VERSION; save(); render(); });

  // Restoring an old backup doesn't bring the line back.
  await p.evaluate(() => { const s = JSON.parse(JSON.stringify(S)); delete s.seenVersion; window.__bk = JSON.stringify(s); });
  await p.evaluate(async () => { await restore({ text: async () => window.__bk }); });
  await p.waitForTimeout(200); await p.click('.sheet .btn:has-text("Replace with the backup")');
  await p.waitForTimeout(300);
  ok('restore keeps the line dismissed', (await p.locator('.updated').count()) === 0 && await p.evaluate(() => S.seenVersion === '5.18.2'));

  // Line wraps cleanly at phone width, nothing overflows.
  await p.evaluate(() => { S.seenVersion = '5.1'; save(); render(); });
  ok('no horizontal overflow on Home', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.getElementById('app').scrollWidth <= innerWidth));
  await p.screenshot({ path: OUT + '/notes-home.png' });
  await p.click('.brandline .ver'); await p.waitForTimeout(300);
  ok('no horizontal overflow on notes', await p.evaluate(() => document.getElementById('app').scrollWidth <= innerWidth));
  await p.screenshot({ path: OUT + '/notes-page.png' });

  ok('no page errors', errs.length === 0, errs.join(' / '));
  console.log(R.join('\n')); console.log(R.filter(r => r.startsWith('PASS')).length + '/' + R.length);
  await b.close();
})();
