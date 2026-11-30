'use strict';
/* =====================================================================
   STUCK: the 7 CBT steps, my pattern, too much at once, thought traps
   Only the current step is remembered, on this phone.
   ===================================================================== */
const STEPS = [
  ['What’s the task?', 'A few plain words. Reply to that message. Post the listing.'],
  ['What’s my brain telling me?', '“I’ll do it with more energy.” “It has to be perfect.”'],
  ['What kind of thought is it?', 'Later will be better, it has to be perfect, or it’s too big.'],
  ['What’s a more honest version?', '“A short reply beats no reply.” “Ten dishes counts.”'],
  ['First step under two minutes?', 'Run the hot water. Open the chat. Get the number on screen.'],
  ['When exactly?', 'A time, like 7:30 pm or right after lunch. Not “soon.”'],
  ['Afterward: how did it go?', 'Compare with what you expected. Usually faster, less bad.'],
];
const TRAPS = [
  ['“Later will be better.”', 'Later feels the same, with the task hanging over it longer.'],
  ['“If I can’t do it all, why start?”', 'Partial counts.'],
  ['“It’ll take forever.”', 'Most tasks take less time than expected. Try a 10 minute timer.'],
  ['“I already failed.”', 'A missed plan is information, not a verdict.'],
  ['“I need to feel ready first.”', 'Readiness usually comes after starting.'],
];
const DUMP = { lines: null };

function stepTo(n) { S.notes.stuckStep = clamp(n, 0, STEPS.length - 1); save(); render(); }
function stepRing(n, of) {
  const r = 26, c = 2 * Math.PI * r;
  return sv('svg', { class: 'ring', viewBox: '0 0 64 64', 'aria-hidden': 'true' },
    sv('circle', { cx: 32, cy: 32, r, fill: 'none', stroke: 'var(--line2)', 'stroke-width': 5 }),
    sv('circle', { cx: 32, cy: 32, r, fill: 'none', stroke: 'var(--accent)', 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-dasharray': `${(c * n / of).toFixed(1)} ${c.toFixed(1)}`, transform: 'rotate(-90 32 32)' }),
    sv('text', { x: 32, y: 37, 'text-anchor': 'middle', text: n + '/' + of }));
}

PAGES.stuck = {
  theme: 'stuck',
  render() {
    const i = clamp(S.notes.stuckStep || 0, 0, STEPS.length - 1);
    return [
      pageHead('Stuck', 'CBT steps'),
      hud(null,
        h('div', { class: 'stephead' }, stepRing(i + 1, STEPS.length),
          h('div', null, h('span', { class: 'k', text: 'Step ' + (i + 1) + ' of ' + STEPS.length }), h('p', { class: 'q', text: STEPS[i][0] }))),
        h('p', { class: 'hint', text: STEPS[i][1] }),
        h('div', { class: 'row-btns' },
          i > 0 && h('button', { class: 'btn', type: 'button', onclick: () => stepTo(i - 1) }, 'Back'),
          i < STEPS.length - 1
            ? h('button', { class: 'btn primary', type: 'button', onclick: () => stepTo(i + 1) }, 'Next')
            : h('button', { class: 'btn primary', type: 'button', onclick: () => stepTo(0) }, 'Start over'))),
      sec('st-all', 'All steps', () => h('div', { class: 'blk' },
        h('div', { class: 'card list-card' }, h('div', { class: 'list' }, STEPS.map((s, n) => h('button', {
          class: 'tl' + (n === i ? ' cur' : ''), type: 'button', style: 'width:100%;background:none;border-left:0;border-right:0;border-bottom:0;text-align:left;font:inherit',
          onclick: () => { stepTo(n); toTop(); },
        }, h('span', { class: 't', style: 'min-width:24px', text: String(n + 1) }), h('span', { class: 'w', text: s[0] }))))),
        h('button', { class: 'link acc', type: 'button', onclick: () => { stepTo(0); toTop(); } }, 'Start over'))),
      sec('st-pattern', 'My pattern', () => {
        const t = h('textarea', { class: 'field', 'data-keep': 'pattern', rows: 4, maxlength: 1200, placeholder: 'What usually happens when you get stuck, in your words. Saved on this phone only.' });
        t.value = S.notes.pattern || '';
        t.addEventListener('change', () => { S.notes.pattern = t.value.trim(); save(); toast('Saved.'); });
        return h('div', { class: 'blk' }, t, h('p', { class: 'small', text: 'Step 7 is the counter: each time you check how it really went, you build proof that starting before you feel ready goes fine.' }));
      }),
      sec('st-much', 'Too much at once', tooMuch),
      sec('st-traps', 'Thought traps', () => h('div', { class: 'card' }, TRAPS.map(([q, r]) => h('div', { class: 'trap' }, h('b', { text: q }), r)))),
      h('p', { class: 'small', text: 'CBT-based self-help, not therapy.' }),
    ];
  },
};

// Brain-dump, sort into four piles, at most 3 for today. Today goes to Home's Today; this week and later go to Coming up.
function tooMuch() {
  if (!DUMP.lines) {
    const t = h('textarea', { class: 'field', 'data-keep': 'dump', rows: 5, placeholder: 'One messy list, no order. One thing per line.' });
    return h('div', { class: 'form' },
      h('p', { class: 'hint', text: '1 · Brain-dump everything. 2 · Sort into four piles: Today, This week, Later, Drop. 3 · Pick at most 3 for today; everything else is officially “not now.”' }),
      t,
      h('button', { class: 'btn primary', type: 'button', onclick: () => {
        const lines = t.value.split(/\n+/).map(x => x.trim()).filter(Boolean).slice(0, 40);
        if (!lines.length) { t.focus(); return; }
        t.value = ''; DUMP.lines = lines.map(text => ({ text, pile: null })); render();
      } }, 'Sort it'));
  }
  const nToday = DUMP.lines.filter(d => d.pile === 'today').length;
  return h('div', { class: 'form' },
    h('p', { class: 'hint', text: 'Today: ' + nToday + ' of 3. Drop is allowed.' }),
    h('div', null, DUMP.lines.map(d => h('div', { class: 'sortrow' },
      h('span', { style: 'color:var(--fg)', text: d.text }),
      seg([{ v: 'today', l: 'Today' }, { v: 'week', l: 'This week' }, { v: 'later', l: 'Later' }, { v: 'drop', l: 'Drop' }], d.pile, v => {
        if (v === 'today' && d.pile !== 'today' && nToday >= 3) { toast('Three is the limit for today.'); return; }
        d.pile = v; render();
      })))),
    h('div', { class: 'row-btns' },
      h('button', { class: 'btn primary', type: 'button', onclick: () => {
        let n = 0;
        DUMP.lines.forEach(d => {
          if (!d.pile || d.pile === 'drop') return;
          S.items.push({ id: uid(), text: d.text.slice(0, 140), value: d.pile === 'week' ? 'this week' : d.pile === 'later' ? 'later' : '', list: d.pile === 'today' ? 'today' : 'coming', doneAt: null, created: Date.now() });
          n++;
        });
        DUMP.lines = null; save(); render(); toast(n + ' added to Home.');
      } }, 'Put them on Home'),
      h('button', { class: 'btn ghost', type: 'button', onclick: () => { DUMP.lines = null; render(); } }, 'Start over')));
}
