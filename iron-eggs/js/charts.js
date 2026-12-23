// Weight and waist, one above the other on the same dates. Two charts, not two scales on one.
import { $ } from './ui.js';
import { addDays, avg, daysBetween, fmt, fmtDate, shortDate } from './util.js';

const W = 340, L = 34, R = 44, DAYS = 84;
let shown = null;
function scale(values, minSpan) {
  let lo = Math.min(...values), hi = Math.max(...values);
  const extra = Math.max(0, minSpan - (hi - lo)) / 2;
  lo -= extra; hi += extra;
  const step = [0.5, 1, 2, 5, 10, 20].find((x) => (hi - lo) / x <= 4) || 50;
  return { lo: Math.floor(lo / step) * step, hi: Math.ceil(hi / step) * step, step };
}
function panel(name, points, line, from, h, minSpan, unit, dates) {
  if (points.length < 2) return `<p class="muted">${name}: ${points.length ? 'one entry so far. The line starts with the second.' : 'nothing logged in these 12 weeks.'}</p>`;
  const { lo, hi, step } = scale([...points, ...line].map((p) => p.v), minSpan);
  const T = 12, B = dates ? 22 : 8;
  const x = (d) => L + (daysBetween(from, d) / (DAYS - 1)) * (W - L - R), y = (v) => T + ((hi - v) / (hi - lo)) * (h - T - B);
  const ticks = [];
  for (let v = lo; v <= hi + 1e-6; v += step) ticks.push(v);
  const end = line[line.length - 1];
  return `<svg class="chart" viewBox="0 0 ${W} ${h}" role="img" aria-label="${name}, ${fmt(line[0].v)} to ${fmt(end.v)} ${unit}">
    ${ticks.map((v) => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 3.5}" text-anchor="end">${fmt(v)}</text>`).join('')}
    ${dates ? [0, 28, 56, 83].map((n) => `<text x="${x(addDays(from, n))}" y="${h - 4}" text-anchor="middle">${shortDate(addDays(from, n))}</text>`).join('') : ''}
    <line class="cross" y1="${T}" y2="${h - B}" x1="-9" x2="-9"/>
    ${points !== line ? points.map((p) => `<circle class="raw" cx="${x(p.d)}" cy="${y(p.v)}" r="2"/>`).join('') : ''}
    <polyline class="series" points="${line.map((p) => `${x(p.d).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ')}"/>
    ${points === line ? points.map((p) => `<circle class="dot" cx="${x(p.d)}" cy="${y(p.v)}" r="4"/>`).join('') : `<circle class="dot" cx="${x(end.d)}" cy="${y(end.v)}" r="4"/>`}
    <text class="end" x="${x(end.d) + 8}" y="${y(end.v) + 4}">${fmt(end.v)}</text></svg>`;
}
export function trendCharts(s, d) {
  const from = addDays(d, -(DAYS - 1));
  const inside = (x) => x.date >= from && x.date <= d;
  const by = (a, b) => a.d.localeCompare(b.d);
  const kg = s.weights.filter(inside).map((w) => ({ d: w.date, v: Number(w.kg) })).sort(by);
  const mean = kg.map((p) => ({ d: p.d, v: avg(kg.filter((q) => q.d <= p.d && q.d > addDays(p.d, -7)).map((q) => q.v)) }));
  const cm = s.measurements.filter((m) => m.waist != null && inside(m)).map((m) => ({ d: m.date, v: Number(m.waist) })).sort(by);
  shown = { from, kg, mean, cm };
  return `<div id="trend"><p class="readout" id="readout" aria-live="polite">${kg.length || cm.length ? 'Touch the chart for a day' : 'Log a few mornings to see the trend.'}</p>
    <h3>Weight, kg <span class="muted">dots are weigh-ins, the line is the 7-day average</span></h3>${panel('Weight', kg, mean, from, 150, 2, 'kg', cm.length < 2)}
    <h3>Waist, cm</h3>${panel('Waist', cm, cm, from, 120, 4, 'cm', true)}</div>`;
}
export function bindTrend() {
  const box = $('trend');
  if (!box || !shown) return;
  const all = [...new Set([...shown.kg, ...shown.cm].map((p) => p.d))].sort();
  if (!all.length) return;
  const move = (e) => {
    const svg = box.querySelector('svg');
    if (!svg) return;
    const r = svg.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * W;
    const day = addDays(shown.from, Math.round(((px - L) / (W - L - R)) * (DAYS - 1)));
    const d = all.reduce((a, b) => (Math.abs(daysBetween(b, day)) < Math.abs(daysBetween(a, day)) ? b : a));
    const w = shown.kg.find((p) => p.d === d), m = shown.mean.find((p) => p.d === d), c = shown.cm.find((p) => p.d === d);
    $('readout').textContent = [fmtDate(d), w && `${fmt(w.v)} kg`, m && `average ${fmt(m.v)}`, c && `waist ${fmt(c.v)} cm`].filter(Boolean).join(' · ');
    const x = L + (daysBetween(shown.from, d) / (DAYS - 1)) * (W - L - R);
    box.querySelectorAll('.cross').forEach((l) => { l.setAttribute('x1', x); l.setAttribute('x2', x); });
  };
  box.addEventListener('pointermove', move);
  box.addEventListener('pointerdown', move);
}
// One lift: best estimated one-rep max per session.
export function liftChart(points) {
  if (points.length < 2) return '<p class="muted">The line starts with the second session.</p>';
  const pts = points.slice(-20), h = 130, { lo, hi, step } = scale(pts.map((p) => p.v), 5);
  const x = (i) => L + (i / (pts.length - 1)) * (W - L - R), y = (v) => 12 + ((hi - v) / (hi - lo)) * (h - 34);
  const ticks = [];
  for (let v = lo; v <= hi + 1e-6; v += step) ticks.push(v);
  const end = pts[pts.length - 1];
  return `<svg class="chart" viewBox="0 0 ${W} ${h}" role="img" aria-label="Estimated one-rep max, ${fmt(pts[0].v)} to ${fmt(end.v)} kg">
    ${ticks.map((v) => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 3.5}" text-anchor="end">${fmt(v)}</text>`).join('')}
    <text x="${L}" y="${h - 4}">${shortDate(pts[0].d)}</text><text x="${W - R}" y="${h - 4}" text-anchor="end">${shortDate(end.d)}</text>
    <polyline class="series" points="${pts.map((p, i) => `${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ')}"/>
    ${pts.map((p, i) => `<circle class="dot" cx="${x(i)}" cy="${y(p.v)}" r="4"><title>${fmtDate(p.d)}: ${p.text}</title></circle>`).join('')}
    <text class="end" x="${x(pts.length - 1) + 8}" y="${y(end.v) + 4}">${fmt(end.v)}</text></svg>`;
}
