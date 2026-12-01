'use strict';
/* =====================================================================
   REST: one big button in a dial. Rest pauses nothing.
   A rest of 90 minutes or more in the night hours becomes a night in Health.
   ===================================================================== */
function restDial(on) {
  const C = 120, R = 108, ticks = [];
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2 - Math.PI / 2, long = i % 5 === 0;
    ticks.push(sv('line', {
      x1: C + Math.cos(a) * (R - (long ? 12 : 7)), y1: C + Math.sin(a) * (R - (long ? 12 : 7)),
      x2: C + Math.cos(a) * R, y2: C + Math.sin(a) * R,
      stroke: on ? 'var(--accent)' : 'var(--line2)', 'stroke-width': long ? 2.5 : 1.5, 'stroke-linecap': 'round', opacity: on ? (long ? 1 : 0.6) : 1,
    }));
  }
  return sv('svg', { class: 'dialsvg', viewBox: '0 0 240 240', 'aria-hidden': 'true' }, ticks);
}

PAGES.rest = {
  theme: () => (S.rest.on ? 'resting' : 'rest'),
  render() {
    const on = S.rest.on, since = S.rest.since;
    const sameDay = since && new Date(since).toDateString() === new Date().toDateString();
    const last = S.rests.slice().sort((a, b) => b.end - a.end)[0];
    return [
      pageHead('Rest', on ? 'Resting' : 'Awake'),
      h('div', { class: 'restwrap' },
        h('div', { class: 'restdial' + (on ? ' on' : '') },
          restDial(on),
          h('button', { class: 'restcore', type: 'button', 'aria-pressed': String(on), onclick: () => (on ? restOff() : restOn()) },
            icon(on ? 'moon' : 'sun'), h('span', { text: on ? 'I’m back' : 'Rest' }))),
        h('p', { class: 'reststat', text: on ? 'Since ' + (sameDay ? '' : new Date(since).toLocaleDateString('en-US', { weekday: 'short' }) + ' ') + time12(since) : 'Tap when you go to rest' }),
        // From your rules: if Rest has been on for more than a day, say so once.
        on && Date.now() - since > 24 * 3600e3 && h('p', { class: 'note', style: 'text-align:center', text: 'Rest has been on since ' + dayLabel(dayKey(since)) + ', ' + time12(since) + '. If you forgot it, tap I’m back.' }),
        !on && last && h('p', { class: 'small', style: 'text-align:center', text: 'Last rest: ' + time12(last.start) + ' → ' + time12(last.end) + ' · ' + dur(last.end - last.start) })),
      sec('rest-how', 'How it works', () => h('p', { class: 'note', text: 'Tap Rest when you go to rest, and I’m back when you’re up. A rest of 90 minutes or more with part of it between midnight and 10 am becomes a night in Health; rests under an hour apart count as one. Afternoon and evening rests stay rests. Rest doesn’t pause anything, and only this button turns it off.' })),
    ];
  },
};
