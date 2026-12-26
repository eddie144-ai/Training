// The name check: a card on Train when something looks wrong, and a list to go through before anything changes.
import { app, save, saveDrafts } from './store.js';
import { S, card, closeSheet, on, render, sheet, toast } from './ui.js';
import { clone, esc, plural } from './util.js';
import { fixNames, mixedUp, nameFixes } from './names.js';

export function namesCard() {
  const fixes = nameFixes(S(), app.drafts), bad = fixes.filter((f) => f.spelt).length, mixed = mixedUp(S(), app.drafts).length;
  if (!fixes.length && !mixed) return '';
  const say = [bad && `${plural(bad, 'name')} ${bad === 1 ? 'looks' : 'look'} misspelt`, fixes.length - bad && `${plural(fixes.length - bad, 'name')} ${fixes.length - bad === 1 ? 'needs' : 'need'} capitals`, mixed && `${plural(mixed, 'exercise')} ${mixed === 1 ? 'is' : 'are'} mixed up with another`].filter(Boolean);
  return card('Check your exercise names', `<p>${say.join(', ')}.</p><button class="primary" data-act="names">See and fix</button>`);
}
const tick = (kind, i, html) => `<li><label class="check"><input type="checkbox" checked data-names="${kind}" value="${i}"><span>${html}</span></label></li>`;
let list = [], pairs = [];
const picked = (kind) => { const on_ = new Set([...document.querySelectorAll(`[data-names="${kind}"]:checked`)].map((x) => Number(x.value))); return [(kind === 'pair' ? pairs : list).filter((_, i) => on_.has(i)), (kind === 'pair' ? pairs : list).filter((_, i) => !on_.has(i))]; };
on({
  names: () => {
    list = nameFixes(S(), app.drafts); pairs = mixedUp(S(), app.drafts);
    const rows = (spelt) => list.map((f, i) => (f.spelt === spelt ? tick('fix', i, `<span class="muted">${esc(f.from)}</span><br><b>${esc(f.to)}</b>${f.joins ? `<br><span class="muted">You already have ${esc(f.to)}. Their histories join up.</span>` : ''}`) : '')).join('');
    sheet('Exercise names', `<p class="muted">Untick any that are already right. Your history and best lifts move with the name.</p>
      ${pairs.length ? `<h3>Mixed up</h3><p class="muted">These share one history, so their best lifts are muddled. Fixing it counts each on its own.</p><ul class="rows">${pairs.map((p, i) => tick('pair', i, `<b>${esc(p.a)}</b><br><span class="muted">counted as ${esc(p.b)}</span>`)).join('')}</ul>` : ''}
      ${list.some((f) => f.spelt) ? `<h3>Spelling</h3><ul class="rows">${rows(true)}</ul>` : ''}${list.some((f) => !f.spelt) ? `<h3>Capitals</h3><ul class="rows">${rows(false)}</ul>` : ''}
      <button class="primary" data-act="names-go">Fix the ticked ones</button>`);
  },
  'names-go': () => {
    const was = clone(app.S), drafts = clone(app.drafts), [yes, no] = picked('fix'), [split, keep] = picked('pair'), s = S();
    fixNames(s, app.drafts, yes, split.map((p) => p.key));
    if (no.length) s.settings.namesOk = [...(s.settings.namesOk || []), ...no.map((f) => f.from)];
    if (keep.length) s.settings.pairsOk = [...(s.settings.pairsOk || []), ...keep.map((p) => p.key)];
    save(); saveDrafts(); closeSheet(); render();
    toast(yes.length || split.length ? 'Names fixed' : 'Left as they are', () => { app.S = was; app.drafts = drafts; save(); saveDrafts(); render(); });
  },
});
