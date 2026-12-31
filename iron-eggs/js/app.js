// Start-up, the tab bar and drawing the current screen.
/* global Photos */
import { KEY, app, follow, load, save } from './store.js';
import { $, closeSheet, listen, on, render, seg, setPainter, toast, ui } from './ui.js';
import { plural, today } from './util.js';
import { Drive } from './drive.js';
import { Backgrounds } from './backgrounds.js';
import { viewToday } from './view-today.js';
import { tick, viewTrain } from './view-train.js';
import './view-custom.js';
import { takeShared } from './view-videos.js';
import { viewFoodLog } from './view-food.js';
import { viewDay } from './view-day.js';
import { viewRecipes } from './view-recipes.js';
import { afterBody, viewBody } from './view-body.js';
import { backupBar, paintDrive, viewFirst, viewMore } from './view-more.js';

const viewFood = () => `${seg('food-tab', [['log', 'Log'], ['plan', 'Plan'], ['recipes', 'Recipes']], ui.food, 'Food')}${ui.food === 'recipes' ? viewRecipes() : ui.food === 'plan' ? viewDay() : viewFoodLog()}`;
const TABS = [['today', 'Today', viewToday], ['train', 'Train', viewTrain], ['food', 'Food', viewFood], ['body', 'Body', viewBody], ['more', 'More', viewMore]];
let shown = '', drawnOn = '';
setPainter(() => {
  const y = window.scrollY;
  document.documentElement.dataset.contrast = app.S?.settings.highContrast ? 'high' : 'normal';
  $('bar').innerHTML = backupBar();
  $('nav').hidden = !app.S;
  // The full logo opens Today and the first run; the other tabs keep the small bar.
  $('logo').hidden = !!app.S && ui.tab !== 'today'; $('top').hidden = !$('logo').hidden;
  if (!app.S) { $('view').innerHTML = viewFirst(); return; }
  drawnOn = today();
  $('nav').innerHTML = TABS.map(([k, t]) => `<button data-act="go" data-v="${k}" ${k === ui.tab ? 'aria-current="page"' : ''}>${t}</button>`).join('');
  $('view').innerHTML = (TABS.find(([k]) => k === ui.tab) || TABS[0])[2]();
  if (ui.tab === 'body') afterBody();
  tick();
  Backgrounds.on(ui.tab === 'train' && !['log', 'browse'].includes(ui.train) ? ui.train : ui.tab === 'food' && ui.food === 'recipes' ? 'recipes' : ui.tab);
  window.scrollTo(0, shown === ui.tab ? y : 0);
  shown = ui.tab;
});
on({ go: (el) => { ui.tab = el.dataset.v; ui.today = 'day'; ui.week = 0; closeSheet(); render(); } });

const typing = () => !!$('sheet-wrap') || ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
function catchUp() {
  const r = follow();
  if (r?.added) toast(`${plural(r.added, 'new entry').replace('entrys', 'entries')} from the current app`);
  return !!(r?.added || r?.updated);
}
listen();
load();
catchUp();
if (app.S) save(); // proves storage works before anything is typed
render();
takeShared();
// "Scan a barcode" on the home screen icon's long-press menu.
if (new URLSearchParams(location.search).has('scan')) { history.replaceState(null, '', location.pathname); if (app.S) document.querySelector('[data-act="scan"]')?.click(); }
Backgrounds.next();
Backgrounds.load().then(() => { if (ui.tab === 'more') render(); });
Drive.start({
  getState: () => app.S, save, today, photos: () => Photos.all(),
  onStatus: () => { $('bar').innerHTML = backupBar(); paintDrive(); },
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !app.S) return;
  Backgrounds.next();
  const changed = catchUp();
  if ((changed || drawnOn !== today()) && !typing()) render();
  Drive.onVisible();
});
// Open in two tabs: take the other tab's save rather than writing over it.
window.addEventListener('storage', (e) => { if (e.key === KEY && e.newValue) { load(); if (!typing()) render(); } });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
navigator.storage?.persist?.().catch(() => {});
