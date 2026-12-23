// Dates, numbers and text helpers. Dates are local 'YYYY-MM-DD' strings throughout.
export const pad = (n) => String(n).padStart(2, '0');
export const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => isoDate(new Date());
export const isDay = (x) => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x);
export const parseDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = parseDate(s); d.setDate(d.getDate() + n); return isoDate(d); };
export const daysBetween = (a, b) => Math.round((parseDate(b) - parseDate(a)) / 86400000);
export const weekStart = (s) => addDays(s, -((parseDate(s).getDay() + 6) % 7)); // Monday
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const shortDate = (s) => { const d = parseDate(s); return `${d.getDate()} ${MON[d.getMonth()]}`; };
export const fmtDate = (s) => `${DOW[parseDate(s).getDay()]} ${shortDate(s)}`;
export const dowLetter = (s) => DOW[parseDate(s).getDay()][0];
// A timestamp on the given date: now for today, midday for another day.
export const nowOn = (date) => { if (date === today()) return new Date().toISOString(); const d = parseDate(date); d.setHours(12); return d.toISOString(); };
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const num = (v) => { if (v === null || v === undefined || String(v).trim() === '') return null; const n = Number(String(v).trim().replace(',', '.')); return Number.isFinite(n) ? n : null; };
export const round1 = (n) => Math.round(n * 10) / 10;
export const fmt = (n) => (n === null || n === undefined || !Number.isFinite(Number(n)) ? '—' : String(round1(Number(n))));
export const signed = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmt(Math.abs(n))}`;
export const clone = (x) => JSON.parse(JSON.stringify(x));
export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
