// PUSYA GAMES 1.11.3
(function (platform) {
'use strict';
// ── core.js ──
// PUSYA GAMES v1.0 — ядро: окно, меню игр, хранилище, окна-диалоги.
var VERSION = '1.11.3';

// Окно живёт в документе фрагмента. При повторном монтировании старая копия
// снимает свои обработчики и удаляет свой корень.
var pdoc = document, pwin = window;
try { if (typeof pwin.__PGAMES_OFF === 'function') pwin.__PGAMES_OFF(); } catch (e) {}
var GEN = (pwin.__PGAMES_GEN || 0) + 1;
try { pwin.__PGAMES_GEN = GEN; } catch (e) {}
function alive() { try { return pwin.__PGAMES_GEN === GEN; } catch (e) { return false; } }

var offs = [];
function onWin(name, fn, opt) {
  pwin.addEventListener(name, fn, opt);
  offs.push(function () { try { pwin.removeEventListener(name, fn, opt); } catch (e) {} });
}
var seenAt = {};
function onPlug(name, fn) {
  function once(d) {
    if (!alive()) return;
    var at = d && d.at;
    if (at) { if (seenAt[at]) return; seenAt[at] = 1; }
    fn(d || {});
  }
  onWin(name, function (e) { once(e && e.detail); });
  try { if (platform === 'tavo' && typeof tavo !== 'undefined' && tavo.plugin && tavo.plugin.on) tavo.plugin.on(name, once); } catch (e) {}
}
var ROOT_ID = 'pg-root';
try {
  pwin.__PGAMES_OFF = function () {
    if (disposeWindow) disposeWindow();
    for (var i = 0; i < offs.length; i++) { try { offs[i](); } catch (e) {} }
    offs = [];
    try { leaveGame(); } catch (e) {}
    var r = pdoc.getElementById(ROOT_ID); if (r && r.parentNode) r.parentNode.removeChild(r);
    var d = pdoc.getElementById('pg-dock'); if (d && d.parentNode) d.parentNode.removeChild(d);
  };
} catch (e) {}

// ── мелочи ──
function el(tag, cls, html) { var e = pdoc.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
function rnd(n) { return Math.random() * n | 0; }
function shuffleArr(a) { for (var i = a.length - 1; i > 0; i--) { var j = rnd(i + 1), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function fmtTime(s) { s = Math.max(0, s | 0); var m = s / 60 | 0; s %= 60; return m + ':' + (s < 10 ? '0' : '') + s; }

// ── язык ──
function languageOf(pref) {
  if (['ru', 'en', 'zh-CN'].indexOf(pref) >= 0) return pref;
  var host = '';
  try {
    if (platform === 'tavo' && typeof tavo !== 'undefined') host = tavo.plugin.i18n.locale;
    if (platform === 'st') host = pdoc.documentElement.lang;
  } catch (e) {}
  host = host || pwin.navigator.language || 'en';
  return /^zh/i.test(host) ? 'zh-CN' : /^(ru|uk|be|kk)/i.test(host) ? 'ru' : 'en';
}
var LANG = languageOf('auto');
function L(k, vars) {
  var s = (STR[LANG] && STR[LANG][k]) || STR.ru[k] || k;
  if (vars) for (var v in vars) s = s.split('{' + v + '}').join(vars[v]);
  return s;
}
function tr(o) { return typeof o === 'string' ? o : (o[LANG] || (LANG === 'zh-CN' && Object.prototype.hasOwnProperty.call(ZH_NAMES, o.en) && ZH_NAMES[o.en]) || o.en || o.ru); }

// ── хранилище: localStorage сразу, файл Tavo (общий для всех чатов) — копией ──
var LS_KEY = platform === 'st' ? 'pusya_games_st_v1' : 'pusya_games_v1', FILE_KEY = 'pusya_games.json';
var ls = null;
try { pwin.localStorage.setItem('__pg', '1'); pwin.localStorage.removeItem('__pg'); ls = pwin.localStorage; } catch (e) {}
var DB = { v: 1, ts: 0, best: {}, saves: {}, set: { skin: 'neon', vib: true, theme: 'light', styles: {} } };
// Стиль фигур: общий в настройках, свой у игры поверх общего.
// Неоновый стиль переводит экран игры в неон целиком — неоновым фигурам нужен тёмный фон.
var GAME_STYLE = null;
function STYLE_DEF() { return DB.set.style || 'classic'; }
// переход со старой настройки: общий стиль — классика, «Три в ряд» сохраняет прежний скин
function migrateStyle() { if (DB.set.style) return; DB.set.style = 'classic'; DB.set.styles = DB.set.styles || {}; if (!DB.set.styles.match3) DB.set.styles.match3 = { neon: 'neon', gems: 'classic', faces: 'faces' }[DB.set.skin] || 'neon'; }
function ST() { return GAME_STYLE || STYLE_DEF(); }
function TH() { return (cur && GAME_STYLE === 'neon') ? 'neon' : (DB.set.theme || 'light'); }
function applyTheme() { if (!root) return; root.classList.toggle('th-dark', TH() === 'dark'); root.classList.toggle('th-neon', TH() === 'neon'); }
function mergeDB(o) {
  if (!o || typeof o !== 'object') return;
  DB.ts = o.ts || 0;
  DB.best = o.best || {};
  DB.saves = o.saves || {};
  DB.set = Object.assign({ skin: 'neon', vib: true, theme: 'light', styles: {} }, o.set || {});
  LANG = languageOf(DB.set.lang);
  migrateStyle();
}
function hasFile(n) { try { return platform === 'tavo' && typeof tavo !== 'undefined' && tavo && tavo.file && typeof tavo.file[n] === 'function'; } catch (e) { return false; } }
function loadDB() {
  try { var raw = ls && ls.getItem(LS_KEY); if (raw) mergeDB(JSON.parse(raw)); } catch (e) {}
  if (!hasFile('load')) return;
  try {
    Promise.resolve(tavo.file.load(FILE_KEY, { scope: 'global' })).then(function (v) {
      if (!v || !alive()) return;
      try { var o = JSON.parse(String(v)); if ((o.ts || 0) > (DB.ts || 0)) { mergeDB(o); applyTheme(); refreshGameWindow(); if (!cur && root && root.classList.contains('on')) hub(); } } catch (e) {}
    }, function () {});
  } catch (e) {}
}
var fileT = 0;
function saveDB() {
  DB.ts = Date.now();
  var s = JSON.stringify(DB);
  try { if (ls) ls.setItem(LS_KEY, s); } catch (e) {}
  clearTimeout(fileT);
  fileT = setTimeout(function () {
    if (!hasFile('save')) return;
    try { Promise.resolve(tavo.file.save(FILE_KEY, JSON.stringify(DB), { scope: 'global' })).catch(function () {}); } catch (e) {}
  }, 800);
}
function vib(ms) { try { if (DB.set.vib && pwin.navigator.vibrate) pwin.navigator.vibrate(ms); } catch (e) {} }

// ── значки ──
function ico(p) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>'; }
var IC = {
  back: ico('<path d="M15 5l-7 7 7 7"/>'),
  expand: ico('<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>'),
  shrink: ico('<path d="M4 9h5V4m11 5h-5V4M9 20v-5H4m11 5v-5h5"/>'),
  close: ico('<path d="M6 6l12 12M18 6L6 18"/>'),
  gear: ico('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
  undo: ico('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'),
  restart: ico('<path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v5h-5"/>'),
  flag: ico('<path d="M6 21V4"/><path d="M6 4h11l-2.5 4L17 12H6"/>'),
  level: ico('<path d="M5 20V11M12 20V4M19 20v-6"/>'),
  hint: ico('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>'),
  info: ico('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>'),
  palette: ico('<path d="M12 3a9 9 0 1 0 0 18c1.2 0 2-.8 2-2 0-.5-.2-1-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1.1.9-2 2-2h2.3A4.7 4.7 0 0 0 22 9.7C22 5.9 17.5 3 12 3z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10" cy="7" r="1.2"/><circle cx="15" cy="7" r="1.2"/>'),
  cards: ico('<rect x="3" y="6" width="11" height="15" rx="2"/><path d="M8 3h11a2 2 0 0 1 2 2v13"/>'),
  plus: ico('<path d="M12 5v14M5 12h14"/>'),
  minus: ico('<path d="M5 12h14"/>'),
  fill: ico('<rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor"/>'),
  dice: ico('<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="15" cy="15" r="1.2" fill="currentColor"/>')
};

// ── реестр игр ──
var GAMES = [];
function reg(def) { GAMES.push(def); }
var SOON = [];

// ── окно ──
var root, titleEl, toolsEl, statsEl, bodyEl, modalEl, dlgEl, toastEl, backBtn;
var cur = null;
function build() {
  disposeWindow();
  var old = pdoc.getElementById(ROOT_ID); if (old && old.parentNode) old.parentNode.removeChild(old);
  root = el('div', platform === 'st' ? 'pg-st' : ''); root.id = ROOT_ID;
  root.innerHTML = '<div class="pg-scr"><div class="pg-grab" aria-hidden="true"><i></i></div><header class="pg-top"><div class="pg-title"></div></header>' +
    '<div class="pg-stats"></div><div class="pg-body"></div>' +
    '<footer class="pg-bar"><button class="pg-ib" data-a="back"></button><div class="pg-bar-gap"></div><div class="pg-tools"></div>' +
    '<div class="pg-window-actions"><button type="button" class="pg-ib pg-font">Aa</button><button type="button" class="pg-ib pg-expand"></button><button type="button" class="pg-ib pg-x"></button></div></footer>' +
    '<button type="button" class="pg-resize-grip"></button></div>' +
    '<div class="pg-modal"><div class="pg-dlg"></div></div><div class="pg-toast"></div><div class="pg-mobile-scroll" aria-hidden="true" hidden><div></div></div>' +
    '<svg width="0" height="0" style="position:absolute;width:0;height:0" aria-hidden="true"><defs>' + SHARED_DEFS() + '</defs></svg>';
  // SillyTavern's mobile body is fixed and may have no height.
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'PUSYA GAMES');
  var innerDlg = root.querySelector('.pg-dlg');
  innerDlg.setAttribute('role', 'dialog');
  innerDlg.setAttribute('aria-modal', 'true');
  innerDlg.setAttribute('aria-label', 'PUSYA GAMES');
  root.querySelector('.pg-toast').setAttribute('role', 'status');
  (platform === 'st' ? pdoc.documentElement : (pdoc.body || pdoc.documentElement)).appendChild(root);
  applyTheme();
  titleEl = root.querySelector('.pg-title'); toolsEl = root.querySelector('.pg-tools');
  statsEl = root.querySelector('.pg-stats'); bodyEl = root.querySelector('.pg-body');
  modalEl = root.querySelector('.pg-modal'); dlgEl = root.querySelector('.pg-dlg'); toastEl = root.querySelector('.pg-toast');
  backBtn = root.querySelector('[data-a=back]');
  backBtn.onclick = function () { if (modalEl.classList.contains('on') && modalEl.dataset.lock) return; closeModal(); back(); };
  var hideBtn = root.querySelector('.pg-x');
  hideBtn.innerHTML = IC.close; hideBtn.title = L('closeKeep'); hideBtn.setAttribute('aria-label', hideBtn.title);
  hideBtn.onclick = hide;
  modalEl.addEventListener('click', function (e) { if (e.target === modalEl && !modalEl.dataset.lock) closeModal(); });
  setupGameWindow();
}
function setTitle(html, logo, onTap) { titleEl.innerHTML = html; titleEl.classList.toggle('logo', !!logo); titleEl.classList.toggle('tap', !!onTap); titleEl.onclick = onTap || null; }
var hubScroll = 0;
function showHelp(g, then) { modal({ title: tr(g.name), html: helpHTML(g.id), lock: !!then, buttons: [{ label: L('helpOk'), primary: true, fn: then }] }); }
function setTools(list) {
  toolsEl.innerHTML = '';
  var map = {};
  (list || []).forEach(function (t) {
    var b = el('button', 'pg-ib', t.ic); if (t.title) b.title = t.title;
    b.onclick = function () { if (!modalEl.classList.contains('on')) t.fn(b); };
    toolsEl.appendChild(b); if (t.id) map[t.id] = b;
  });
  return map;
}
function back() { if (cur) { leaveGame(); hub(); } else close(); }
function open() {
  if (!cur) LANG = languageOf(DB.set.lang);
  if (!root || !root.isConnected) build();
  if (root.classList.contains('on')) return;
  root.classList.add('on'); refreshGameWindow();
  if (!cur) hub();
  else { cur.show(); forceGameRelayout(); }
  if (platform === 'st') backBtn.focus({ preventScroll: true });
  syncDock();
}
function close() { if (cur) leaveGame(); closeModal(); root.classList.remove('on'); syncDock(); }
// Крестик в игре: окно прячется, партия остаётся открытой и вернётся при следующем открытии.
function hide() {
  if (!root || !root.classList.contains('on')) return;
  if (!cur) { close(); return; }
  cur.hide(); root.classList.remove('on'); syncDock();
}

// ── плавающий значок в чате: тап — открыть, перетаскивание — переложить ──
var DOCK = 50, dockEl = null;
// геймпад с кошачьими ушками
var DOCK_SVG = '<svg viewBox="0 0 64 64" width="32" height="32"><defs><linearGradient id="pgdk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb3d1"/><stop offset="1" stop-color="#ff5f9e"/></linearGradient></defs>' +
  '<path d="M17 21l3-12 9 8z M47 21l-3-12-9 8z" fill="url(#pgdk)" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/>' +
  '<path d="M20 18h24c9 0 13 6 15 15l3 11c1.5 6-2 10-7 10-3.5 0-6-2.5-8-6l-2-4H19l-2 4c-2 3.5-4.5 6-8 6-5 0-8.5-4-7-10l3-11c2-9 6-15 15-15z" fill="url(#pgdk)" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/>' +
  '<path d="M19 30v10M14 35h10" stroke="#fff" stroke-width="3.2" stroke-linecap="round"/><circle cx="43" cy="32" r="2.8" fill="#fff"/><circle cx="49" cy="38" r="2.8" fill="#fff"/>' +
  '<ellipse cx="26" cy="24" rx="5" ry="2.2" fill="#fff" opacity=".55" transform="rotate(-12 26 24)"/></svg>';
function cssInset(name) { try { var v = parseFloat(getComputedStyle(pdoc.documentElement).getPropertyValue(name)); return isFinite(v) ? v : 0; } catch (e) { return 0; } }
function insets() {
  if (platform === 'st') return sillyTavernInsets();
  var z = { topBar: 0, topSafe: 0, bottomInput: 0, bottomSafe: 0 };
  try { if (typeof tavo !== 'undefined' && tavo.ui && typeof tavo.ui.getInsets === 'function') { var i = tavo.ui.getInsets() || {}; ['topBar', 'topSafe', 'bottomInput', 'bottomSafe'].forEach(function (k) { if (+i[k] > 0) z[k] = +i[k]; }); } } catch (e) {}
  if (!z.topBar) z.topBar = cssInset('--tavo-inset-top-bar');
  if (!z.topSafe) z.topSafe = cssInset('--tavo-inset-top-safe');
  if (!z.bottomInput) z.bottomInput = cssInset('--tavo-inset-bottom-input');
  if (!z.bottomSafe) z.bottomSafe = cssInset('--tavo-inset-bottom-safe');
  return z;
}
function dockClamp(x, y) {
  var W = pwin.innerWidth || 360, H = pwin.innerHeight || 640, ins = insets();
  var top = Math.max(ins.topBar, ins.topSafe) + 6, bottom = Math.max(top, H - Math.max(ins.bottomInput, ins.bottomSafe) - DOCK - 12);
  return { x: Math.max(4, Math.min(Math.max(4, W - DOCK - 4), x)), y: Math.max(top, Math.min(bottom, y)) };
}
function placeDock() {
  if (!dockEl) return;
  var p = DB.set.dockPos, W = pwin.innerWidth || 360, H = pwin.innerHeight || 640;
  var q = p && p.x != null ? dockClamp(+p.x, +p.y) : dockClamp(W - DOCK - 10, H - 260);
  dockEl.style.left = q.x + 'px'; dockEl.style.top = q.y + 'px';
}
function syncDock() {
  if (!dockEl) return;
  dockEl.style.display = DB.set.dock !== false && !(root && root.classList.contains('on')) ? 'flex' : 'none';
}
function ensureDock() {
  dockEl = pdoc.getElementById('pg-dock');
  if (!dockEl) {
    dockEl = el('div'); dockEl.id = 'pg-dock'; dockEl.innerHTML = DOCK_SVG;
    dockEl.setAttribute('role', 'button'); dockEl.setAttribute('aria-label', 'PUSYA GAMES');
    (platform === 'st' ? pdoc.documentElement : (pdoc.body || pdoc.documentElement)).appendChild(dockEl);
    var drag = false, moved = false, sx = 0, sy = 0, ox = 0, oy = 0;
    var down = function (e) { drag = true; moved = false; var p = e.touches ? e.touches[0] : e, r = dockEl.getBoundingClientRect(); ox = r.left; oy = r.top; sx = p.clientX; sy = p.clientY; };
    var move = function (e) {
      if (!drag) return;
      var p = e.touches ? e.touches[0] : e, dx = p.clientX - sx, dy = p.clientY - sy;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) moved = true;
      if (moved) { var q = dockClamp(ox + dx, oy + dy); dockEl.style.left = q.x + 'px'; dockEl.style.top = q.y + 'px'; }
      if (e.cancelable) e.preventDefault();
    };
    var up = function (e) {
      if (!drag) return; drag = false;
      if (e && e.type === 'touchend' && e.cancelable) e.preventDefault();
      if (moved) { var r = dockEl.getBoundingClientRect(); DB.set.dockPos = { x: Math.round(r.left), y: Math.round(r.top) }; saveDB(); }
      else open();
    };
    dockEl.addEventListener('touchstart', down, { passive: true });
    dockEl.addEventListener('touchmove', move, { passive: false });
    dockEl.addEventListener('touchend', up);
    dockEl.addEventListener('mousedown', function (e) { down(e); });
    onWin('mousemove', move); onWin('mouseup', up);
    onWin('resize', placeDock);
    try { if (typeof tavo !== 'undefined' && tavo.ui && typeof tavo.ui.onInsetsChanged === 'function') { var off = tavo.ui.onInsetsChanged(function () { placeDock(); }); if (typeof off === 'function') offs.push(off); } } catch (e) {}
  }
  placeDock(); syncDock();
}

function hub() {
  cur = null;
  backBtn.innerHTML = IC.close;
  setTitle('PUSYA <i>GAMES</i> <small style="font-size:11px;font-weight:500;letter-spacing:0;text-shadow:none;color:var(--mu)">v' + VERSION + '</small>', true, null);
  setTools([{ ic: IC.gear, title: L('settings'), fn: settings }]);
  statsEl.innerHTML = '';
  bodyEl.innerHTML = '';
  var h = el('div', 'pg-hub');
  h.innerHTML = '<div class="pg-grid">' + GAMES.map(function (g) {
    var bt = g.bestText ? g.bestText() : '';
    var sv = DB.saves[g.id] ? '<em>' + L('resume') + '</em>' : '';
    return '<div class="pg-card" data-g="' + g.id + '" style="--c:' + g.color + '"><div class="ic">' + g.icon() + '</div><div class="nm">' + tr(g.name) + '</div><div class="bs">' + [sv, bt].filter(Boolean).join(' · ') + '</div></div>';
  }).join('') + '</div>' + (SOON.length ? '<div class="pg-soon"><div class="hd">' + L('soon') + '</div>' + SOON.map(function (s) { return '<span>' + L('soon.' + s) + '</span>'; }).join('') + '</div>' : '');
  h.addEventListener('click', function (e) { var c = e.target.closest('.pg-card'); if (c) openGame(c.dataset.g); });
  bodyEl.appendChild(h);
  h.scrollTop = hubScroll;
}

function settings() {
  var skins = [['classic', L('styleClassic')], ['faces', L('styleFaces')], ['neon', L('styleNeon')]];
  var themes = [['light', L('themeLight'), 'background:linear-gradient(135deg,#fff 50%,#ff4f9a 50%)'], ['dark', L('themeDark'), 'background:linear-gradient(135deg,#221e29 50%,#ff6aa8 50%)'], ['neon', L('themeNeon'), 'background:#0b0812;box-shadow:inset 0 0 0 2px #ff6ad5,0 0 8px #ff6ad5']];
  var languages = [['auto', L('autoLanguage')], ['ru', 'Русский'], ['en', 'English'], ['zh-CN', '中文']];
  var html = '<div class="pg-opt"><div class="lb">' + L('language') + '</div><div class="pg-seg" data-k="lang">' +
    languages.map(function (v) { return '<button type="button" data-v="' + v[0] + '" class="' + ((DB.set.lang || 'auto') === v[0] ? 'on' : '') + '">' + v[1] + '</button>'; }).join('') +
    '</div><div class="lb">' + L('theme') + '</div><div class="pg-seg" data-k="theme">' +
    themes.map(function (s) { return '<button data-v="' + s[0] + '" class="' + (TH() === s[0] ? 'on' : '') + '"><span class="sw" style="' + s[2] + '"></span>' + s[1] + '</button>'; }).join('') +
    '</div><div class="lb">' + L('style') + '</div><div class="pg-seg sty" data-k="style">' +
    skins.map(function (s) { return '<button data-v="' + s[0] + '" class="' + (STYLE_DEF() === s[0] ? 'on' : '') + (s[0] === 'neon' ? ' dk' : '') + '">' + styleIcon(s[0]) + s[1] + '</button>'; }).join('') +
    '</div><div class="lb">' + L('dockSet') + '</div><div class="pg-seg" data-k="dock"><button data-v="1" class="' + (DB.set.dock !== false ? 'on' : '') + '">' + L('on') + '</button><button data-v="0" class="' + (DB.set.dock === false ? 'on' : '') + '">' + L('off') + '</button></div><div class="lb">' + L('vibration') + '</div><div class="pg-seg" data-k="vib"><button data-v="1" class="' + (DB.set.vib ? 'on' : '') + '">' + L('on') + '</button><button data-v="0" class="' + (!DB.set.vib ? 'on' : '') + '">' + L('off') + '</button></div></div>';
  modal({ title: L('settings'), html: html, buttons: [
    { label: L('done'), primary: true },
    { label: L('resetRecords'), fn: function () {
      modal({ title: L('resetRecords'), text: L('resetConfirm'), buttons: [
        { label: L('yes'), primary: true, c: 'var(--rd)', fn: function () { DB.best = {}; saveDB(); hub(); toast(L('done')); } },
        { label: L('cancel') }] });
    } }] });
  dlgEl.querySelectorAll('.pg-seg').forEach(function (seg) {
    seg.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      seg.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); });
      var k = seg.dataset.k; DB.set[k] = (k === 'vib' || k === 'dock') ? b.dataset.v === '1' : b.dataset.v; saveDB();
      if (k === 'lang') { LANG = languageOf(DB.set.lang); refreshGameWindow(); hub(); settings(); return; }
      if (k === 'vib' && DB.set.vib) vib(20);
      if (k === 'theme') { applyTheme(); hub(); }
      if (k === 'style') hub();
    });
  });
}

function styleIcon(k) { return skDisc(-1, false, k); }
function pickStyle(g) {
  var mine = DB.set.styles[g.id], opts = [['', L('styleGlobal', { s: L('style' + STYLE_DEF().charAt(0).toUpperCase() + STYLE_DEF().slice(1)) })], ['classic', L('styleClassic')], ['faces', L('styleFaces')], ['neon', L('styleNeon')]];
  modal({ title: L('styleTitle'), text: L('styleText'), html: '<div class="pg-seg sty col">' + opts.map(function (o) {
    return '<button data-v="' + o[0] + '" class="' + ((mine || '') === o[0] ? 'on' : '') + (o[0] === 'neon' ? ' dk' : '') + '">' + (o[0] ? styleIcon(o[0]) : '') + '<span>' + o[1] + '</span></button>';
  }).join('') + '</div>', buttons: [{ label: L('cancel') }] });
  dlgEl.querySelectorAll('.pg-seg button').forEach(function (b) {
    b.onclick = function () {
      if (b.dataset.v) DB.set.styles[g.id] = b.dataset.v; else delete DB.set.styles[g.id];
      saveDB(); closeModal();
      // перезапуск игры: партии сохраняются, поэтому продолжится с того же места
      leaveGame(); openGame(g.id);
    };
  });
}

// ── окно-диалог и подсказка ──
function modal(o) {
  dlgEl.innerHTML = '<h3>' + o.title + '</h3>' + (o.text ? '<p>' + o.text + '</p>' : '') + (o.html || '') + '<div class="bt"></div>';
  var bt = dlgEl.querySelector('.bt');
  (o.buttons || []).forEach(function (b) {
    var x = el('button', 'pg-btn' + (b.primary ? '' : ' sec'), b.label);
    if (b.c) x.style.setProperty('--c', b.c);
    x.onclick = function () { closeModal(); if (b.fn) b.fn(); };
    bt.appendChild(x);
  });
  if (o.lock) modalEl.dataset.lock = '1'; else delete modalEl.dataset.lock;
  modalEl.classList.add('on');
}
function closeModal() { if (modalEl) { modalEl.classList.remove('on'); delete modalEl.dataset.lock; } }
var toastT = 0;
function toast(msg) {
  toastEl.textContent = msg; toastEl.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.remove('on'); }, 1600);
}

// ── запуск игры: игра получает ctx и через него всё делает ──
function openGame(id) {
  var g = GAMES.find(function (x) { return x.id === id; }); if (!g) return;
  closeModal();
  backBtn.innerHTML = IC.back;
  var hubEl = bodyEl.querySelector('.pg-hub'); if (hubEl) hubScroll = hubEl.scrollTop;
  bodyEl.innerHTML = ''; statsEl.innerHTML = '';
  setTitle(tr(g.name) + ' <span class="pg-info">' + IC.info + '</span>', false, function () { if (!modalEl.classList.contains('on')) showHelp(g); }); setTools([]);
  GAME_STYLE = g.styles ? (DB.set.styles[id] || STYLE_DEF()) : null;
  var live = true, leaves = [], resizers = [], keys = [], hides = [], hiddenAt = 0, hiddenTotal = 0;
  var ctx = {
    id: id, body: bodyEl,
    alive: function () { return live && alive(); },
    stats: function (list) {
      var h0 = statsEl.offsetHeight;
      statsEl.innerHTML = list.map(function (s) { return '<div class="pg-stat">' + s[0] + '<b>' + s[1] + '</b></div>'; }).join('');
      // строка счёта появилась или сменила высоту — поле игры стало другого размера
      if (statsEl.offsetHeight !== h0) requestAnimationFrame(function () { if (live) resizers.forEach(function (f) { try { f(); } catch (e) {} }); });
      return statsEl;
    },
    tools: function (list) { return setTools(g.styles ? [{ ic: IC.palette, fn: function () { pickStyle(g); } }].concat(list || []) : list); },
    style: ST,
    save: function (st) { DB.saves[id] = st; saveDB(); },
    load: function () { return DB.saves[id] || null; },
    clear: function () { if (DB.saves[id]) { delete DB.saves[id]; saveDB(); } },
    best: function (k) { return DB.best[k]; },
    setBest: function (k, v, lower) { var o = DB.best[k]; if (o == null || (lower ? v < o : v > o)) { DB.best[k] = v; saveDB(); return true; } return false; },
    modal: modal, toast: toast, vib: vib, set: DB.set,
    onLeave: function (f) { leaves.push(f); },
    onResize: function (f) { resizers.push(f); },
    onKey: function (f) { keys.push(f); },
    // окно закрыли крестиком, игра ждёт: часы стоят, игры в реальном времени ставятся на паузу
    onHide: function (f) { hides.push(f); },
    now: function () { var t = Date.now(); return t - hiddenTotal - (hiddenAt ? t - hiddenAt : 0); },
    // Касания вместо pointer-событий: на iPhone лента чата перехватывает жест
    // как прокрутку и обрывает перетаскивание. Касания с preventDefault — нет.
    ptr: function (target, type, fn) {
      var rec = target.__pgPtr;
      if (!rec) {
        rec = target.__pgPtr = { pointerdown: [], pointermove: [], pointerup: [], pointercancel: [], touchId: null, mouse: false };
        var fire = function (t, x, y, tg) { var ev = { type: t, target: tg || target, clientX: x, clientY: y, pointerId: 1, button: 0, preventDefault: function () {} }; rec[t].forEach(function (f) { try { f(ev); } catch (e) { console.error('[PUSYA GAMES]', e); } }); };
        function activeTouch(list) {
          for (var i = 0; i < list.length; i++) {
            var t = list[i]; if (t.identifier === rec.touchId) return t;
          }
        }
        target.addEventListener('touchstart', function (e) {
          if (e.cancelable) e.preventDefault();
          var t = e.changedTouches[0]; if (!t || rec.mouse) return;
          if (rec.touchId !== null) {
            if (activeTouch(e.touches) && !activeTouch(e.changedTouches)) return;
            // Перерисовка могла удалить цель старого касания до получения touchend.
            rec.touchId = null;
            fire('pointercancel', 0, 0);
          }
          rec.touchId = t.identifier; fire('pointerdown', t.clientX, t.clientY, e.target);
        }, { passive: false });
        target.addEventListener('touchmove', function (e) {
          if (rec.touchId === null) return;
          if (e.cancelable) e.preventDefault();
          var t = activeTouch(e.changedTouches); if (t) fire('pointermove', t.clientX, t.clientY);
        }, { passive: false });
        target.addEventListener('touchend', function (e) {
          var t = activeTouch(e.changedTouches); if (!t) return;
          rec.touchId = null; fire('pointerup', t.clientX, t.clientY, e.target);
        });
        target.addEventListener('touchcancel', function (e) {
          if (!activeTouch(e.changedTouches)) return;
          rec.touchId = null; fire('pointercancel', 0, 0);
        });
        target.addEventListener('mousedown', function (e) { if (e.button || rec.mouse || rec.touchId !== null) return; rec.mouse = true; fire('pointerdown', e.clientX, e.clientY, e.target); });
        var mm = function (e) { if (rec.mouse) fire('pointermove', e.clientX, e.clientY); };
        var mu = function (e) { if (rec.mouse && !e.button) { rec.mouse = false; fire('pointerup', e.clientX, e.clientY, e.target); } };
        var blur = function () {
          if (!rec.mouse && rec.touchId === null) return;
          rec.mouse = false; rec.touchId = null; fire('pointercancel', 0, 0);
        };
        pwin.addEventListener('mousemove', mm); pwin.addEventListener('mouseup', mu); pwin.addEventListener('blur', blur);
        leaves.push(function () { pwin.removeEventListener('mousemove', mm); pwin.removeEventListener('mouseup', mu); pwin.removeEventListener('blur', blur); });
      }
      rec[type].push(fn);
    },
    every: function (fn, ms) { var t = setInterval(function () { if (!ctx.alive()) { clearInterval(t); return; } fn(); }, ms); leaves.push(function () { clearInterval(t); }); return t; }
  };
  cur = { g: g, ctx: ctx, leaves: leaves, resizers: resizers, keys: keys, kill: function () { live = false; },
    hide: function () { if (hiddenAt) return; hiddenAt = Date.now(); hides.forEach(function (f) { try { f(); } catch (e) {} }); },
    show: function () { if (!hiddenAt) return; hiddenTotal += Date.now() - hiddenAt; hiddenAt = 0; } };
  root.classList.add('pg-ingame');
  applyTheme();
  if (g.styles) ctx.tools([]);
  var mount = function () { try { g.mount(ctx); } catch (e) { console.error('[PUSYA GAMES]', e); toast('error: ' + e.message); } };
  // при первом запуске игры — сначала «как играть»
  DB.set.helpSeen = DB.set.helpSeen || {};
  if (!DB.set.helpSeen[id]) { DB.set.helpSeen[id] = 1; saveDB(); showHelp(g, function () { if (live) mount(); }); }
  else mount();
}

// Короткое касание выбирает клетку, движение до другой клетки переносит фишку.
function boardInput(ctx, board, selector, tap, drop) {
  var held = null, x = 0, y = 0, moved = false;
  function item(target) {
    var cell = target && target.closest(selector);
    return cell && board.contains(cell) ? cell : null;
  }
  function movedFar(e) { return Math.max(Math.abs(e.clientX - x), Math.abs(e.clientY - y)) >= 8; }
  function clear() { if (held) held.classList.remove('pg-held'); held = null; }
  ctx.ptr(board, 'pointerdown', function (e) {
    held = item(e.target); if (!held) return;
    x = e.clientX; y = e.clientY; moved = false;
    held.classList.add('pg-held');
  });
  ctx.ptr(board, 'pointermove', function (e) { if (held && movedFar(e)) moved = true; });
  ctx.ptr(board, 'pointerup', function (e) {
    if (!held) return;
    var from = +held.dataset.i;
    clear();
    if (!moved && !movedFar(e)) { tap(from); return; }
    // У touchend целью остаётся место начала жеста. Ищем клетку под пальцем.
    var to = item(pdoc.elementFromPoint(e.clientX, e.clientY));
    if (to && +to.dataset.i !== from) drop(from, +to.dataset.i);
  });
  ctx.ptr(board, 'pointercancel', clear);
}

function swipeInput(ctx, board, threshold, turn, tap) {
  var start = null;
  function swipe(e) {
    if (!start) return;
    var dx = e.clientX - start.x, dy = e.clientY - start.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < threshold) return;
    start = null;
    if (Math.abs(dx) > Math.abs(dy)) turn(Math.sign(dx), 0);
    else turn(0, Math.sign(dy));
  }
  ctx.ptr(board, 'pointerdown', function (e) { start = { x: e.clientX, y: e.clientY }; });
  ctx.ptr(board, 'pointermove', swipe);
  ctx.ptr(board, 'pointerup', function (e) {
    swipe(e);
    if (!start) return;
    start = null;
    if (tap) tap();
  });
  ctx.ptr(board, 'pointercancel', function () { start = null; });
}
function leaveGame() {
  if (!cur) return;
  var c = cur; cur = null; GAME_STYLE = null;
  if (root) root.classList.remove('pg-ingame');
  c.kill(); applyTheme();
  c.leaves.forEach(function (f) { try { f(); } catch (e) {} });
  closeModal();
}

var resizeT = 0;
onWin('resize', function () {
  clearTimeout(resizeT);
  resizeT = setTimeout(function () { if (cur && root && root.classList.contains('on')) cur.resizers.forEach(function (f) { try { f(); } catch (e) {} }); }, 60);
});
onWin('keydown', function (e) {
  if (!root || !root.classList.contains('on')) return;
  if (e.key === 'Escape') {
    if (platform === 'st') { e.preventDefault(); e.stopImmediatePropagation(); }
    if (modalEl.classList.contains('on')) { if (!modalEl.dataset.lock) closeModal(); } else back();
    return;
  }
  if (cur && !modalEl.classList.contains('on')) cur.keys.forEach(function (f) { f(e); });
  if (platform === 'st' && e.defaultPrevented) e.stopImmediatePropagation();
}, platform === 'st');

function boot() {
  loadDB(); migrateStyle();
  build();
  ensureDock();
  onPlug('pusya-games:open', function () { open(); });
  if (platform === 'st') mountSillyTavern();
}

// ── window.js ──
// Desktop window controls and the compact scroll indicator shared by both hosts.
var disposeWindow = function () {};
var refreshGameWindow = function () {};
var forceGameRelayout = function () {};

function setupGameWindow() {
  var panel = root.querySelector('.pg-scr'), expand = root.querySelector('.pg-expand');
  var font = root.querySelector('.pg-font'), grip = root.querySelector('.pg-resize-grip');
  var indicator = root.querySelector('.pg-mobile-scroll'), thumb = indicator.firstElementChild;
  var media = pwin.matchMedia('(min-width: 560px) and (hover: hover) and (pointer: fine)');
  var phone = /Android|iPhone|iPod/i.test(pwin.navigator.userAgent) ||
    (pwin.navigator.platform === 'MacIntel' && pwin.navigator.maxTouchPoints > 1);
  var frame = 0, pendingLayout = 0, drag = null, scrolled = null, observed = [];
  var scrollers = '.pg-hub,.pg-color-gallery,.pg-color,.pg-dp,.pg-clu,.pg-dlg,.pg-help';
  var layoutObserver = typeof pwin.ResizeObserver === 'function' ? new pwin.ResizeObserver(scheduleScrollbar) : null;
  // После шторки уведомлений и смены отступов Tavo окно меняет высоту без события resize.
  // Следим за самим полем игры и пересчитываем раскладку, как только его размер стал другим.
  var bodySize = '', bodyFrame = 0, wakeTimers = [];
  function relayoutGame() {
    bodyFrame = 0;
    if (!root || !root.classList.contains('on')) { bodySize = ''; return; }
    var r = bodyEl.getBoundingClientRect();
    if (!r.width || !r.height) return;
    var k = Math.round(r.width) + 'x' + Math.round(r.height);
    if (k === bodySize) return;
    bodySize = k;
    if (cur) cur.resizers.forEach(function (f) { try { f(); } catch (e) {} });
  }
  function queueRelayout() { if (!bodyFrame) bodyFrame = pwin.requestAnimationFrame(relayoutGame); }
  forceGameRelayout = function () { bodySize = ''; queueRelayout(); };
  function wakeRelayout() {
    if (pdoc.visibilityState === 'hidden') return;
    wakeTimers.forEach(clearTimeout);
    wakeTimers = [150, 600].map(function (ms) { return setTimeout(function () { bodySize = ''; relayoutGame(); }, ms); });
  }
  var bodyObserver = typeof pwin.ResizeObserver === 'function' ? new pwin.ResizeObserver(queueRelayout) : null;
  if (bodyObserver) bodyObserver.observe(bodyEl);
  pdoc.addEventListener('visibilitychange', wakeRelayout);
  pwin.addEventListener('pageshow', wakeRelayout);
  pwin.addEventListener('focus', wakeRelayout);
  if (pwin.visualViewport) pwin.visualViewport.addEventListener('resize', queueRelayout);

  function desktop() { return media.matches && !phone; }

  // Свободное окно на телефоне: полоска сверху и заголовок двигают окно, уголок справа снизу
  // меняет размер. Пока окно уменьшено, чат под ним листается и принимает касания.
  var MIN_FW = 280, MIN_FH = 250, freeDrag = null, freeClick = 0;
  var grabEl = root.querySelector('.pg-grab'), topEl = root.querySelector('.pg-top');
  function freeBox() {
    var ins = insets(), vw = root.clientWidth || pwin.innerWidth || 360, vh = root.clientHeight || pwin.innerHeight || 640;
    return { vw: vw, vh: vh, top: Math.max(ins.topBar, ins.topSafe) + 6, bot: Math.max(ins.bottomInput, ins.bottomSafe) + 6 };
  }
  function clampFree(g) {
    var a = freeBox(), maxW = Math.max(200, a.vw - 8), maxH = Math.max(160, a.vh - a.top - a.bot);
    var w = Math.max(Math.min(MIN_FW, maxW), Math.min(+g.w || maxW, maxW));
    var h = Math.max(Math.min(MIN_FH, maxH), Math.min(+g.h || maxH, maxH));
    var x = Math.max(4, Math.min(+g.x || 0, a.vw - w - 4)), y = Math.max(a.top, Math.min(+g.y || 0, a.vh - h - a.bot));
    return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
  }
  function isFree() { var g = DB.set.mobileWin; return !desktop() && !!(g && g.w); }
  function defaultFree() {
    var a = freeBox(), w = Math.min(560, a.vw - 16), h = Math.round((a.vh - a.top - a.bot) * .62);
    return clampFree({ x: (a.vw - w) / 2, y: a.vh - a.bot - h, w: w, h: h });
  }
  function applyFree() {
    var free = isFree();
    root.classList.toggle('pg-free', free);
    if (!free) return;
    var g = clampFree(DB.set.mobileWin);
    root.style.setProperty('--pg-fx', g.x + 'px');
    root.style.setProperty('--pg-fy', g.y + 'px');
    root.style.setProperty('--pg-fw', g.w + 'px');
    root.style.setProperty('--pg-fh', g.h + 'px');
  }
  function pointOf(e) { var t = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]) || e; return { x: t.clientX, y: t.clientY }; }
  function freeDown(kind) {
    return function (e) {
      if (desktop() || (e.type === 'mousedown' && e.button)) return;
      if (kind === 'move' && e.target.closest && e.target.closest('button,a,select,input')) return;
      var p = pointOf(e), r = panel.getBoundingClientRect(), o = root.getBoundingClientRect();
      freeDrag = { kind: kind, sx: p.x, sy: p.y, x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height, moved: false };
      if (kind === 'size' && e.cancelable) e.preventDefault();
    };
  }
  function freeMove(e) {
    if (!freeDrag) return;
    var d = freeDrag, p = pointOf(e), dx = p.x - d.sx, dy = p.y - d.sy;
    if (!d.moved && Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
    if (e.cancelable) e.preventDefault();
    d.moved = true; root.classList.add('pg-win-drag');
    DB.set.mobileWin = clampFree(d.kind === 'move' ? { x: d.x + dx, y: d.y + dy, w: d.w, h: d.h } : { x: d.x, y: d.y, w: d.w + dx, h: d.h + dy });
    applyFree();
  }
  function freeUp() {
    if (!freeDrag) return;
    var d = freeDrag; freeDrag = null; root.classList.remove('pg-win-drag');
    if (!d.moved) return;
    freeClick = Date.now(); DB.set.mobileWinLast = DB.set.mobileWin;
    applyWindow(); saveDB();
  }
  var moveDown = freeDown('move'), sizeDown = freeDown('size');
  [grabEl, topEl].forEach(function (node) { node.addEventListener('touchstart', moveDown, { passive: true }); node.addEventListener('mousedown', moveDown); });
  grip.addEventListener('touchstart', sizeDown, { passive: false }); grip.addEventListener('mousedown', sizeDown);
  pwin.addEventListener('touchmove', freeMove, { passive: false }); pwin.addEventListener('mousemove', freeMove);
  pwin.addEventListener('touchend', freeUp); pwin.addEventListener('touchcancel', freeUp); pwin.addEventListener('mouseup', freeUp);
  // после перетаскивания за заголовок не открываем справку игры
  topEl.addEventListener('click', function (e) { if (Date.now() - freeClick < 450) { e.stopPropagation(); e.preventDefault(); } }, true);
  function disposeFree() {
    pwin.removeEventListener('touchmove', freeMove); pwin.removeEventListener('mousemove', freeMove);
    pwin.removeEventListener('touchend', freeUp); pwin.removeEventListener('touchcancel', freeUp); pwin.removeEventListener('mouseup', freeUp);
  }

  function applyWindow() {
    var full = desktop() && !!DB.set.windowWide, size = DB.set.windowSize;
    root.classList.toggle('pg-desktop', desktop());
    root.classList.toggle('pg-expanded', full);
    root.classList.toggle('pg-sized', desktop() && !full && !!size);
    applyFree();
    if (size) {
      panel.style.setProperty('--pg-custom-width', Math.max(420, Number(size.width) || 560) + 'px');
      panel.style.setProperty('--pg-custom-height', Math.max(360, Number(size.height) || 530) + 'px');
    }
    var scale = Number(DB.set.fontScale);
    root.style.setProperty('--pg-text-scale', desktop() && [1, 1.15, 1.3].indexOf(scale) >= 0 ? scale : 1);
    var big = desktop() ? full : !isFree();
    expand.innerHTML = big ? IC.shrink : IC.expand;
    root.lang = LANG;
    var closeButton = root.querySelector('.pg-x');
    closeButton.title = L('closeKeep');
    closeButton.setAttribute('aria-label', closeButton.title);
    font.title = L('textSize');
    font.setAttribute('aria-label', font.title);
    grip.title = L('resizeWindow');
    grip.setAttribute('aria-label', grip.title);
    expand.title = desktop() ? L(full ? 'compactWindow' : 'expandWindow') : L(big ? 'shrinkWindow' : 'growWindow');
    expand.setAttribute('aria-label', expand.title);
    expand.setAttribute('aria-pressed', String(desktop() && full));
    scheduleScrollbar();
    if (!pendingLayout) pendingLayout = pwin.requestAnimationFrame(function () {
      pendingLayout = 0;
      if (cur && root.classList.contains('on')) cur.resizers.forEach(function (f) { try { f(); } catch (e) {} });
    });
  }

  expand.onclick = function () {
    if (desktop()) DB.set.windowWide = !DB.set.windowWide;
    else if (isFree()) { DB.set.mobileWinLast = DB.set.mobileWin; DB.set.mobileWin = null; }
    else DB.set.mobileWin = DB.set.mobileWinLast && DB.set.mobileWinLast.w ? clampFree(DB.set.mobileWinLast) : defaultFree();
    applyWindow();
    saveDB();
  };

  font.onclick = function () {
    modal({
      title: L('textSize'),
      html: '<div class="pg-seg">' + [1, 1.15, 1.3].map(function (scale) {
        return '<button type="button" class="' + ((Number(DB.set.fontScale) || 1) === scale ? 'on' : '') +
          '" data-pg-font="' + scale + '">' + Math.round(scale * 100) + '%</button>';
      }).join('') + '</div>',
      buttons: [{ label: L('done'), primary: true }]
    });
    dlgEl.querySelectorAll('[data-pg-font]').forEach(function (button) {
      button.onclick = function () {
        DB.set.fontScale = Number(button.dataset.pgFont);
        dlgEl.querySelectorAll('[data-pg-font]').forEach(function (choice) { choice.classList.toggle('on', choice === button); });
        applyWindow(); saveDB();
      };
    });
  };
  grip.addEventListener('pointerdown', function (e) {
    if (e.button !== 0 || !desktop() || DB.set.windowWide) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, width: panel.offsetWidth, height: panel.offsetHeight };
    grip.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  grip.addEventListener('pointermove', function (e) {
    if (!drag || drag.id !== e.pointerId) return;
    var limit = root.clientHeight - panel.offsetTop - 10;
    DB.set.windowSize = {
      width: Math.max(420, Math.min(root.clientWidth - 20, drag.width + 2 * (e.clientX - drag.x))),
      height: Math.max(360, Math.min(limit, drag.height + e.clientY - drag.y))
    };
    applyWindow();
  });
  function endResize(e) {
    if (!drag || drag.id !== e.pointerId) return;
    drag = null;
    saveDB();
  }
  ['pointerup','pointercancel','lostpointercapture'].forEach(function (name) { grip.addEventListener(name, endResize); });
  function resetSize() { delete DB.set.windowSize; applyWindow(); saveDB(); }
  grip.ondblclick = resetSize;
  grip.onclick = function (e) { if (!e.detail) resetSize(); };

  function activeScroller(node) { return node && node.isConnected && node.clientHeight > 0 && node.scrollHeight - node.clientHeight > 2; }
  function scheduleScrollbar() {
    if (frame) return;
    frame = pwin.requestAnimationFrame(function () {
      frame = 0;
      var modalOpen = modalEl.classList.contains('on');
      var scope = modalOpen ? modalEl : panel;
      var target = !desktop() && root.classList.contains('on') &&
        (scope.contains(scrolled) && activeScroller(scrolled) ? scrolled :
          Array.from(scope.querySelectorAll(scrollers)).find(activeScroller));
      indicator.hidden = !target;
      if (!target) return;
      var rect = target.getBoundingClientRect(), outer = root.getBoundingClientRect();
      var track = Math.max(1, target.clientHeight - 8);
      var length = Math.min(track, Math.max(20, track * target.clientHeight / target.scrollHeight));
      indicator.style.left = rect.right - outer.left - 5 + 'px';
      indicator.style.top = rect.top - outer.top + 4 + 'px';
      indicator.style.height = track + 'px';
      thumb.style.height = length + 'px';
      thumb.style.transform = 'translateY(' + (track - length) *
        (Math.max(0, target.scrollTop) / (target.scrollHeight - target.clientHeight)) + 'px)';
    });
  }
  function observeScrollers() {
    var nodes = Array.from(root.querySelectorAll(scrollers));
    if (layoutObserver) {
      observed.forEach(function (node) { if (nodes.indexOf(node) < 0) layoutObserver.unobserve(node); });
      nodes.forEach(function (node) { if (observed.indexOf(node) < 0) layoutObserver.observe(node); });
    }
    observed = nodes;
    scheduleScrollbar();
  }
  root.addEventListener('scroll', function (e) {
    if (e.target.matches && e.target.matches(scrollers)) { scrolled = e.target; scheduleScrollbar(); }
  }, true);
  var content = new pwin.MutationObserver(observeScrollers);
  content.observe(bodyEl, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  content.observe(modalEl, { attributes: true, attributeFilter: ['class'], childList: true, subtree: true });
  content.observe(root, { attributes: true, attributeFilter: ['class'] });
  pwin.addEventListener('resize', applyWindow);
  if (media.addEventListener) media.addEventListener('change', applyWindow);
  else media.addListener(applyWindow);
  refreshGameWindow = applyWindow;
  applyWindow();
  disposeWindow = function () {
    content.disconnect();
    disposeFree();
    if (bodyObserver) bodyObserver.disconnect();
    if (bodyFrame) pwin.cancelAnimationFrame(bodyFrame);
    wakeTimers.forEach(clearTimeout);
    pdoc.removeEventListener('visibilitychange', wakeRelayout);
    pwin.removeEventListener('pageshow', wakeRelayout);
    pwin.removeEventListener('focus', wakeRelayout);
    if (pwin.visualViewport) pwin.visualViewport.removeEventListener('resize', queueRelayout);
    if (layoutObserver) layoutObserver.disconnect();
    pwin.removeEventListener('resize', applyWindow);
    if (media.removeEventListener) media.removeEventListener('change', applyWindow);
    else media.removeListener(applyWindow);
    if (frame) pwin.cancelAnimationFrame(frame);
    if (pendingLayout) pwin.cancelAnimationFrame(pendingLayout);
  };
}

// ── sillytavern.js ──
// SillyTavern's app page hosts the same game panel and browser-local saves.
function sillyTavernInsets() {
  var top = pdoc.getElementById('top-bar');
  var composer = pdoc.getElementById('form_sheld');
  var topBar = top ? top.getBoundingClientRect().bottom : 0;
  var bottomInput = composer && composer.offsetHeight ? pwin.innerHeight - composer.getBoundingClientRect().top : 0;
  return { topBar: Math.max(42, topBar), topSafe: 0,
    bottomInput: Math.max(60, Math.min(bottomInput, pwin.innerHeight * .35)), bottomSafe: 0 };
}

function mountSillyTavern() {
  var menuButton = el('button', 'list-group-item flex-container flexGap5');
  menuButton.id = 'pg-st-wand';
  menuButton.type = 'button';
  var icon = el('span', 'fa-fw fa-solid fa-gamepad extensionsMenuExtensionButton');
  icon.setAttribute('aria-hidden', 'true');
  menuButton.append(icon, el('span', '', 'PUSYA GAMES'));
  menuButton.onclick = open;

  var settingsButton = el('button', 'menu_button', '🎮 PUSYA GAMES');
  settingsButton.id = 'pg-st-settings';
  settingsButton.type = 'button';
  settingsButton.onclick = open;
  function addLaunchers() {
    var menu = pdoc.getElementById('extensionsMenu');
    var settings = pdoc.getElementById('extensions_settings2') || pdoc.getElementById('extensions_settings');
    if (menu && menuButton.parentNode !== menu) menu.appendChild(menuButton);
    if (settings && settingsButton.parentNode !== settings) settings.appendChild(settingsButton);
    return menuButton.isConnected && settingsButton.isConnected;
  }
  var watcher;
  if (!addLaunchers()) {
    watcher = new pwin.MutationObserver(function () { if (addLaunchers()) watcher.disconnect(); });
    watcher.observe(pdoc.body, { childList: true, subtree: true });
  }
  offs.push(function () {
    if (watcher) watcher.disconnect();
    menuButton.remove(); settingsButton.remove();
  });

  function place() {
    if (!root || !root.isConnected) return;
    var spacing = sillyTavernInsets();
    root.style.setProperty('--pg-st-top', spacing.topBar + 'px');
    root.style.setProperty('--pg-st-bottom', spacing.bottomInput + 'px');
    placeDock();
  }
  onWin('resize', place);
  if (typeof pwin.ResizeObserver === 'function') {
    var size = new pwin.ResizeObserver(place);
    ['top-bar', 'form_sheld'].forEach(function (id) { var node = pdoc.getElementById(id); if (node) size.observe(node); });
    offs.push(function () { size.disconnect(); });
  }
  place();
}

// ── strings.js ──
// Строки интерфейса. Ключи в ru и en обязаны совпадать — это проверяет сборка.
var STR = {
  ru: {
    "coloringProgress": "Закрашено",
    "coloringDone": "Раскраска готова!",
    "coloringZoomIn": "Увеличить рисунок",
    "coloringZoomOut": "Уменьшить рисунок",
    "coloringZoomReset": "Вернуть исходный масштаб",
    "coloringGallery": "Галерея",
    "coloringHint": "Подсказка",
    "coloringAll": "Все",
    "coloringStarted": "Начатые",
    "coloringFinished": "Готовые",
    "coloringCategory": "Категория",
    "coloringAllCategories": "Все категории",
    "coloringRegions": "{n} участков",
    "coloringEmpty": "Здесь пока нет рисунков",
    "coloringLoading": "Загружаем раскраски…",
    "coloringLoadError": "Раскраски не загрузились. Проверь интернет и попробуй ещё раз.",
    "coloringOriginal": "Оригинал",
    "coloringEarlier": "старая версия",
    "textSize": "Размер текста",
    "expandWindow": "Расширить окно",
    "compactWindow": "Вернуть компактное окно",
    "resizeWindow": "Размер окна. Двойной щелчок сбрасывает размер",
    "shrinkWindow": "Уменьшить окно, чтобы видеть чат",
    "closeKeep": "Закрыть, игра подождёт",
    "growWindow": "Развернуть окно",
    "coloringOffline": "Нет связи с каталогом. Подключись к интернету и снова открой раскраски.",
    "coloringPictureLoading": "Загружаем рисунок…",
    "coloringPictureError": "Рисунок не загрузился. Проверь интернет и попробуй ещё раз",
    "coloringSavedVariants": "Другие сохранения",
    "helpOk": "Понятно, играть",
    "fcTooMany": "Столько карт сразу не перенести: сейчас можно до {n}. Освободите ячейку или столбец",
    "dockSet": "Значок в чате",
    "mlTitle": "Мельница",
    "mlText": "Ставь фишки, потом ходи ими. Три в линию — «мельница»: снимаешь фишку соперника. Вы ходите светлыми.",
    "mlInHand": "в руке",
    "mlMill": "Мельница!",
    "mlRemove": "Выберите фишку соперника",
    "goTitle": "Го 9×9",
    "goText": "Окружай камни соперника, захватывай территорию. Два паса подряд — конец, у белых коми 6,5. Вы играете чёрными.",
    "goBlack": "Чёрные",
    "goWhite": "Белые",
    "goBlackTurn": "Ходят чёрные",
    "goWhiteTurn": "Ходят белые",
    "goBlackWin": "Чёрные победили!",
    "goWhiteWin": "Белые победили!",
    "goYour": "Ваш ход",
    "goPass": "Пас",
    "goPassed": "пас",
    "goCaps": "взято {n}",
    "goEst": "Сейчас",
    "goIllegal": "Сюда нельзя",
    "goScoreT": "Камни плюс окружённая пустота, у белых +6,5.",
    "ngCross": "Крестик",
    "ngFill": "Закраска",
    "ngPic": "Картинка",
    "ngWas": "Это был(а): {p}",
    "ngNext": "Следующая картинка",
    "ngRandom15": "Случайный 15×15",
    "ngPicture": "Картинка 10×10",
    "ng.heart": "сердце",
    "ng.cat": "котик",
    "ng.star": "звезда",
    "ng.moon": "луна",
    "ng.paw": "лапка",
    "ng.fish": "рыбка",
    "ng.tree": "ёлочка",
    "ng.mushroom": "гриб",
    "ng.note": "ноты",
    "ng.cup": "чашка",
    "ng.umbrella": "зонтик",
    "ng.bow": "бантик",
    "ng.house": "домик",
    "ng.ghost": "призрак",
    "srDone": "Уровень {n} пройден!",
    "srExtra": "Добавлена пустая пробирка",
    "srExtraUsed": "Дополнительная пробирка уже взята",
    "snLen": "Длина",
    "snTap": "Свайпни, чтобы поползти",
    "snSwipe": "Свайпы — поворот",
    "style": "Стиль фигур",
    "styleClassic": "Классика",
    "styleFaces": "С мордашками",
    "styleNeon": "Неон",
    "styleGlobal": "Как в настройках ({s})",
    "styleTitle": "Стиль этой игры",
    "styleText": "Выбор запомнится только для этой игры. Общий стиль меняется в настройках меню.",
    "rvTitle": "Реверси",
    "rvText": "Зажимай фишки соперника между своими — они переворачиваются. Вы ходите тёмными, первыми.",
    "rvPass": "Ходов нет — пропуск",
    "c4Title": "Четыре в ряд",
    "c4Text": "Бросай фишки в столбцы. Четыре подряд в любую сторону — победа. Вы ходите первым.",
    "c4Red": "Красные",
    "c4Yellow": "Жёлтые",
    "c4RedTurn": "Ходят красные",
    "c4YellowTurn": "Ходят жёлтые",
    "c4RedWin": "Красные победили!",
    "c4YellowWin": "Жёлтые победили!",
    "bsTitle": "Морской бой",
    "bsText": "Ваш флот расставлен случайно: 1×4, 2×3, 3×2, 4×1. Можно перемешать. Попал — стреляешь ещё.",
    "bsGo": "В бой!",
    "bsShuffle": "Перемешать",
    "bsSetup": "Расстановка",
    "bsYourShot": "Ваш выстрел",
    "bsEnemy": "Противник",
    "bsYours": "Ваш флот",
    "bsLeft": "кораблей: {n}",
    "bsSunk": "Потоплен!",
    "mjLeft": "Кости",
    "mjPairs": "Пары",
    "mjStuck": "Свободных пар нет",
    "mjShuffle": "Перемешать",
    "ckCoins": "мурок",
    "clRate": "{s}/с · {t} за тап",
    "clTap": "за тап",
    "clSec": "/с",
    "clAll": "ко всему",
    "clHave": "есть {n}",
    "clAway": "Пока вас не было: +{n} мурок",
    "clBoost": "Золотое сердечко! ×7 на 30 секунд",
    "clReset": "Начать сначала?",
    "clResetT": "Все мурки и покупки обнулятся.",
    "cl.paw": "Мягкая лапка",
    "cl.yarn": "Клубок",
    "cl.kitten": "Котёнок",
    "cl.cream": "Миска сливок",
    "cl.post": "Когтеточка",
    "cl.cafe": "Кошачье кафе",
    "cl.moon": "Лунный кот",
    "cl.gold": "Золотой бантик",
    "soon.mill": "Мельница",
    "soon.go": "Го 9×9",
    "dkTitle": "Дурак",
    "dkText": "Подкидной дурак на 36 карт. Нажми карту, чтобы походить, отбиться или подкинуть.",
    "dk1": "Против одного бота",
    "dk2": "Против двух ботов",
    "dkDeck": "в колоде",
    "dkLoss": "Дурак",
    "dkFirst": "Первым ходит {p}",
    "dkYouAttack": "Ваш ход",
    "dkYouDefend": "Отбивайтесь",
    "dkBotsTurn": "{a} ходит под {d}",
    "dkTake": "Беру",
    "dkBito": "Бито",
    "dkEnough": "Хватит",
    "dkTakes": "{p} берёт",
    "dkYouFool": "Вы остались дураком",
    "dkBotFool": "{p} — дурак!",
    "tpStock": "Колода",
    "tpPeak": "Вершина! +15",
    "flPipes": "Трубы",
    "flFill": "Поле",
    "flSolved": "Решено",
    "flFillAll": "Все соединены — теперь заполни всё поле",
    "flDone": "Готово!",
    "flNext": "Следующий уровень",
    "bsDown": "Потолок опускается!",
    "bsClear": "Уровень пройден!",
    "bsNext": "Дальше",
    "gmTitle": "Гомоку",
    "gmText": "Пять камней в ряд — по горизонтали, вертикали или диагонали. Вы ходите первым.",
    "hrBot3": "Пушок",
    "hrLeft": "влево",
    "hrRight": "вправо",
    "hrAcross": "напротив",
    "hrNone": "без передачи",
    "hrPassTo": "выберите 3 карты: {d}",
    "hrPassBtn": "Передать {d}",
    "hrBroken": "Червы сломаны",
    "hrMine": "у вас {n}",
    "hrMoon": "{p} стреляет в луну!",
    "hrHandEnd": "Раздача окончена",
    "hrTitle": "Червы",
    "hrText": "Избегайте черв (1 очко) и дамы пик (13). Кто наберёт 100, тот закончит игру — выигрывает меньший счёт.",
    "lnNext": "Следующие:",
    "lnNoPath": "Туда не пройти",
    "pyPass": "Колода",
    "pyStuck": "Ходов больше нет",
    "pyStuckT": "Колода пройдена трижды, пар не осталось.",
    "memPairs": "Пары",
    "memMovesShort": "ход.",
    "dpReroll": "Перебросить ({n})",
    "dpBonus": "Бонус за верх",
    "dpTotal": "Итого",
    "dpRound": "Раунд",
    "dpSolo": "Одна игра на рекорд",
    "dpVsAI": "Против компьютера",
    "dpTitle": "Покер на костях",
    "dpText": "До трёх бросков за ход; нажми на кубик, чтобы его оставить. Потом впиши результат в одну из строк.",
    "dpAIPick": "Компьютер: {k} — {n}",
    "dp.n1": "Единицы",
    "dp.n2": "Двойки",
    "dp.n3": "Тройки",
    "dp.n4": "Четвёрки",
    "dp.n5": "Пятёрки",
    "dp.n6": "Шестёрки",
    "dp.three": "Три одинаковых",
    "dp.four": "Каре",
    "dp.full": "Фулл-хаус",
    "dp.small": "Малый стрит",
    "dp.large": "Большой стрит",
    "dp.five": "Покер",
    "dp.chance": "Шанс",
    "khBottom": "Нижний",
    "khTop": "Верхний",
    "khBottomTurn": "Ходит нижний",
    "khTopTurn": "Ходит верхний",
    "khBottomWin": "Нижний победил!",
    "khTopWin": "Верхний победил!",
    "khCapture": "Захват!",
    "khAgain": "Ещё ход!",
    "khTitle": "Калах",
    "khText": "Сей камни по лункам против часовой стрелки. Последний в своём калахе — ещё ход; в свою пустую лунку — забираешь камни соперника напротив.",
    "thBot1": "Мурка",
    "thBot2": "Барсик",
    "thBid": "Заказ",
    "thTrump": "козырь",
    "thTarget": "Игра до",
    "thPass": "Пас",
    "thForced": "{p} начинает со 100",
    "thGiveTo": "Нажми карту для: {p}",
    "thKeep": "Играть {n}",
    "thRaised": "{p} поднимает до {n}",
    "thMarriage": "{p}: марьяж +{n}",
    "thTook": "Набрано",
    "thMade": "{p} сыграл заказ", "thMadeYou": "Вы сыграли заказ", "thFailedYou": "Вы не добрали",
    "thFailed": "{p} не добрал",
    "thNext": "Следующий кон",
    "thBotWin": "Победил(а) {p}",
    "thTo1000": "До 1000",
    "thTo500": "Быстрая, до 500",
    "thTitle": "Тысяча",
    "thText": "Вы против Мурки и Барсика. Торгуйтесь за прикуп, объявляйте марьяжи и набирайте заказ.",
    sets: 'Масти', setDone: 'Масть собрана!', fillEmpty: 'Сначала займи пустые стопки', suits1: 'Одна масть', suits2: 'Две масти', suits4: 'Четыре масти', spTitle: 'Паук', spText: 'Собирай масти от короля до туза. Переносить можно цепочку одной масти.',
    chMove: 'Ход', chMat: 'Материал', chCheck: 'Шах!', chTitle: 'Шахматы', chText: 'Вы играете белыми. Ход можно отменить.', chPromo: 'Превращение', chQ: 'Ферзь', chR: 'Ладья', chB: 'Слон', chN: 'Конь',
    'ch.mate': 'Мат.', 'ch.stalemate': 'Пат — ходить некуда, но шаха нет.', 'ch.fifty': '50 ходов без взятий и ходов пешкой.', 'ch.repeat': 'Позиция повторилась трижды.', 'ch.material': 'Не хватает фигур, чтобы поставить мат.',
    'bg.long': 'Длинные', 'bg.short': 'Короткие', bgRoll: 'Бросить', bgOff: 'Выбросить', bgReset: 'Переходить', bgYouFirst: 'Вы ходите первым', bgAIFirst: 'Первым ходит компьютер', bgNoMoves: 'Ходов нет', bgMars: 'Марс! Соперник не успел выбросить ни одной фишки.', bgTitle: 'Нарды', bgText: 'Длинные: бить нельзя, идёте по кругу в одну сторону. Короткие: навстречу друг другу, одиночные фишки бьются.', bgVsAI: 'с компьютером', bgCant: 'Эта фишка сейчас не ходит',
    undo1: 'Отменить', erase: 'Стереть', notes: 'Заметки', hintW: 'Подсказка', mistakes: 'Ошибки', suTitle: 'Судоку', streak: 'Серия',
    resume: 'продолжить', theme: 'Тема', themeLight: 'Светлая', themeDark: 'Тёмная', themeNeon: 'Неон',
    ckWhite: 'Белые', ckBlack: 'Чёрные', ckWhiteTurn: 'Ходят белые', ckBlackTurn: 'Ходят чёрные', ckWhiteWin: 'Белые победили!', ckBlackWin: 'Чёрные победили!', soon: 'Скоро', settings: 'Настройки', skin: 'Фишки в «Три в ряд»',
    skinNeon: 'Неон', skinGems: 'Кристаллы', skinFaces: 'С мордашками', vibration: 'Вибрация', on: 'Вкл', off: 'Выкл',
    done: 'Готово', resetRecords: 'Сбросить рекорды', resetConfirm: 'Все рекорды и счётчики побед обнулятся. Сохранённые партии останутся.',
    yes: 'Да', cancel: 'Отмена',
    'soon.spider': 'Паук', 'soon.chess': 'Шахматы', 'soon.backgammon': 'Нарды', 'soon.sudoku': 'Судоку', 'soon.blocks': 'Блокбласт',
    'soon.clicker': 'Кликер', 'soon.freecell': 'Свободная ячейка', 'soon.mahjong': 'Маджонг', 'soon.reversi': 'Реверси', 'soon.four': 'Четыре в ряд',
    'soon.battleship': 'Морской бой', 'soon.durak': 'Дурак', 'soon.nonogram': 'Нонограммы', 'soon.sort': 'Сортировка шариков', 'soon.snake': 'Змейка', 'soon.wordle': 'Вордли',
    best: 'Рекорд', score: 'Очки', movesLeft: 'Ходов', mode: 'Режим', moves: 'Ходы', time: 'Время', mines: 'Мины', wins: 'Побед',
    combo: 'Комбо ×{n}!', shuffle: 'Ходов нет — перемешиваю', gameOver: 'Конец игры', newRecord: '★ Новый рекорд ★',
    playAgain: 'Ещё раз', chooseMode: 'Другой режим', newGameQ: 'Начать заново?', newGame: 'Новая игра',
    youWin: 'Победа!', youLose: 'Бум!', undo: 'Отменить ход',
    match3: 'Три в ряд', modeText: '4 в линию — молния, уголок — бомба, 5 в линию — радужная бомба. Поменяй два бонуса местами, и они сработают вместе.',
    modeMoves: '{n} ходов', modeRelax: 'Без ограничений',
    g2048win: 'Есть 2048!', keepGoing: 'Играть дальше',
    minesLose: 'Мина. Попробуешь ещё?', level: 'Уровень', lvE: 'Лёгкий', lvM: 'Средний', lvH: 'Сложный',
    flagOn: 'Нажатие ставит флажок', flagOff: 'Нажатие открывает клетку',
    autoFinish: 'Собрать всё', kDraw1: 'По одной карте', kDraw3: 'По три карты', kTitle: 'Новая раздача',
    ckYou: 'Вы', ckAI: 'Компьютер', ckCyan: 'Голубые', ckPink: 'Розовые',
    'ck.ai1': 'Лёгкий', 'ck.ai2': 'Средний', 'ck.ai3': 'Сложный', 'ck.pvp': 'Вдвоём',
    ckYourTurn: 'Ваш ход', ckThinking: 'Компьютер думает…', ckCyanTurn: 'Ходят голубые', ckPinkTurn: 'Ходят розовые',
    ckDraw: 'Ничья', ckAIWin: 'Компьютер победил', ckCyanWin: 'Голубые победили!', ckPinkWin: 'Розовые победили!',
    ckTitle: 'Шашки', ckText: 'Русские правила: бить обязательно, дамка ходит далеко. Вы играете светлыми, снизу.', ckMust: 'Нужно бить'
  },
  en: {
    "coloringProgress": "Colored",
    "coloringDone": "Picture complete!",
    "coloringZoomIn": "Zoom in",
    "coloringZoomOut": "Zoom out",
    "coloringZoomReset": "Reset zoom",
    "coloringGallery": "Gallery",
    "coloringHint": "Hint",
    "coloringAll": "All",
    "coloringStarted": "In progress",
    "coloringFinished": "Finished",
    "coloringCategory": "Category",
    "coloringAllCategories": "All categories",
    "coloringRegions": "{n} areas",
    "coloringEmpty": "No pictures here yet",
    "coloringLoading": "Loading coloring pictures…",
    "coloringLoadError": "Couldn't load the pictures. Check your connection and try again.",
    "coloringOriginal": "Original artwork",
    "coloringEarlier": "earlier version",
    "textSize": "Text size",
    "expandWindow": "Expand window",
    "compactWindow": "Return to compact window",
    "resizeWindow": "Resize window. Double-click to reset",
    "shrinkWindow": "Shrink the window to see the chat",
    "closeKeep": "Close; the game will wait",
    "growWindow": "Expand window",
    "coloringOffline": "Connect to the internet and reopen the coloring gallery.",
    "coloringPictureLoading": "Loading the picture…",
    "coloringPictureError": "The picture didn't load. Check your connection and try again",
    "coloringSavedVariants": "Other saved versions",
    "helpOk": "Got it, play",
    "fcTooMany": "Too many cards to move at once: up to {n} right now. Free a cell or a column",
    "dockSet": "Floating chat button",
    "mlTitle": "Mill",
    "mlText": "Place your pieces, then move them. Three in a line is a mill: remove an opponent piece. You play light.",
    "mlInHand": "in hand",
    "mlMill": "Mill!",
    "mlRemove": "Pick an opponent piece",
    "goTitle": "Go 9×9",
    "goText": "Surround stones and territory. Two passes in a row end the game; white gets 6.5 komi. You play black.",
    "goBlack": "Black",
    "goWhite": "White",
    "goBlackTurn": "Black to move",
    "goWhiteTurn": "White to move",
    "goBlackWin": "Black wins!",
    "goWhiteWin": "White wins!",
    "goYour": "Your move",
    "goPass": "Pass",
    "goPassed": "pass",
    "goCaps": "{n} captured",
    "goEst": "Now",
    "goIllegal": "Not allowed here",
    "goScoreT": "Stones plus surrounded empty points, white +6.5.",
    "ngCross": "Cross",
    "ngFill": "Fill",
    "ngPic": "Picture",
    "ngWas": "It was: {p}",
    "ngNext": "Next picture",
    "ngRandom15": "Random 15×15",
    "ngPicture": "Picture 10×10",
    "ng.heart": "heart",
    "ng.cat": "cat",
    "ng.star": "star",
    "ng.moon": "moon",
    "ng.paw": "paw",
    "ng.fish": "fish",
    "ng.tree": "tree",
    "ng.mushroom": "mushroom",
    "ng.note": "notes",
    "ng.cup": "cup",
    "ng.umbrella": "umbrella",
    "ng.bow": "bow",
    "ng.house": "house",
    "ng.ghost": "ghost",
    "srDone": "Level {n} cleared!",
    "srExtra": "Extra empty tube added",
    "srExtraUsed": "Extra tube already used",
    "snLen": "Length",
    "snTap": "Swipe to start",
    "snSwipe": "Swipe to turn",
    "style": "Piece style",
    "styleClassic": "Classic",
    "styleFaces": "With faces",
    "styleNeon": "Neon",
    "styleGlobal": "Same as settings ({s})",
    "styleTitle": "Style for this game",
    "styleText": "Saved for this game only. The default style is in the menu settings.",
    "rvTitle": "Reversi",
    "rvText": "Trap opponent discs between yours to flip them. You play dark and move first.",
    "rvPass": "No moves — pass",
    "c4Title": "Connect Four",
    "c4Text": "Drop discs into columns. Four in a row in any direction wins. You move first.",
    "c4Red": "Red",
    "c4Yellow": "Yellow",
    "c4RedTurn": "Red to move",
    "c4YellowTurn": "Yellow to move",
    "c4RedWin": "Red wins!",
    "c4YellowWin": "Yellow wins!",
    "bsTitle": "Battleship",
    "bsText": "Your fleet is placed at random: 1×4, 2×3, 3×2, 4×1. You can reshuffle. A hit gives you another shot.",
    "bsGo": "Battle!",
    "bsShuffle": "Reshuffle",
    "bsSetup": "Setup",
    "bsYourShot": "Your shot",
    "bsEnemy": "Enemy",
    "bsYours": "Your fleet",
    "bsLeft": "ships: {n}",
    "bsSunk": "Sunk!",
    "mjLeft": "Tiles",
    "mjPairs": "Pairs",
    "mjStuck": "No free pairs",
    "mjShuffle": "Shuffle",
    "ckCoins": "purrs",
    "clRate": "{s}/s · {t} per tap",
    "clTap": "per tap",
    "clSec": "/s",
    "clAll": "to all",
    "clHave": "own {n}",
    "clAway": "While you were away: +{n} purrs",
    "clBoost": "Golden heart! ×7 for 30 seconds",
    "clReset": "Start over?",
    "clResetT": "All purrs and upgrades will be reset.",
    "cl.paw": "Soft paw",
    "cl.yarn": "Yarn ball",
    "cl.kitten": "Kitten",
    "cl.cream": "Bowl of cream",
    "cl.post": "Scratching post",
    "cl.cafe": "Cat café",
    "cl.moon": "Moon cat",
    "cl.gold": "Golden bow",
    "soon.mill": "Mill",
    "soon.go": "Go 9×9",
    "dkTitle": "Durak",
    "dkText": "Throw-in Durak with 36 cards. Tap a card to attack, defend or throw in.",
    "dk1": "Against one bot",
    "dk2": "Against two bots",
    "dkDeck": "in deck",
    "dkLoss": "Fool",
    "dkFirst": "{p} goes first",
    "dkYouAttack": "Your attack",
    "dkYouDefend": "Defend",
    "dkBotsTurn": "{a} attacks {d}",
    "dkTake": "Take",
    "dkBito": "Done",
    "dkEnough": "Enough",
    "dkTakes": "{p} takes",
    "dkYouFool": "You are the fool",
    "dkBotFool": "{p} is the fool!",
    "tpStock": "Stock",
    "tpPeak": "Peak! +15",
    "flPipes": "Pipes",
    "flFill": "Board",
    "flSolved": "Solved",
    "flFillAll": "All connected — now fill the whole board",
    "flDone": "Done!",
    "flNext": "Next level",
    "bsDown": "The ceiling drops!",
    "bsClear": "Level cleared!",
    "bsNext": "Next",
    "gmTitle": "Gomoku",
    "gmText": "Five stones in a row — horizontally, vertically or diagonally. You move first.",
    "hrBot3": "Fluffy",
    "hrLeft": "left",
    "hrRight": "right",
    "hrAcross": "across",
    "hrNone": "no pass",
    "hrPassTo": "pick 3 cards to pass {d}",
    "hrPassBtn": "Pass {d}",
    "hrBroken": "Hearts broken",
    "hrMine": "you have {n}",
    "hrMoon": "{p} shot the moon!",
    "hrHandEnd": "Hand over",
    "hrTitle": "Hearts",
    "hrText": "Avoid hearts (1 point) and the queen of spades (13). The game ends when someone reaches 100 — lowest score wins.",
    "lnNext": "Next:",
    "lnNoPath": "No path there",
    "pyPass": "Pass",
    "pyStuck": "No more moves",
    "pyStuckT": "The deck has been used three times and no pairs are left.",
    "memPairs": "Pairs",
    "memMovesShort": "moves",
    "dpReroll": "Reroll ({n})",
    "dpBonus": "Upper bonus",
    "dpTotal": "Total",
    "dpRound": "Round",
    "dpSolo": "Solo for a record",
    "dpVsAI": "Against the computer",
    "dpTitle": "Dice Poker",
    "dpText": "Up to three rolls per turn; tap a die to keep it. Then write the result into one of the rows.",
    "dpAIPick": "Computer: {k} — {n}",
    "dp.n1": "Ones",
    "dp.n2": "Twos",
    "dp.n3": "Threes",
    "dp.n4": "Fours",
    "dp.n5": "Fives",
    "dp.n6": "Sixes",
    "dp.three": "Three of a kind",
    "dp.four": "Four of a kind",
    "dp.full": "Full house",
    "dp.small": "Small straight",
    "dp.large": "Large straight",
    "dp.five": "Five of a kind",
    "dp.chance": "Chance",
    "khBottom": "Bottom",
    "khTop": "Top",
    "khBottomTurn": "Bottom to move",
    "khTopTurn": "Top to move",
    "khBottomWin": "Bottom wins!",
    "khTopWin": "Top wins!",
    "khCapture": "Capture!",
    "khAgain": "Go again!",
    "khTitle": "Kalah",
    "khText": "Sow stones counter-clockwise. Last stone in your store: move again. In your own empty pit: take the stones opposite.",
    "thBot1": "Kitty",
    "thBot2": "Tom",
    "thBid": "Bid",
    "thTrump": "trump",
    "thTarget": "Play to",
    "thPass": "Pass",
    "thForced": "{p} starts at 100",
    "thGiveTo": "Tap a card for: {p}",
    "thKeep": "Play {n}",
    "thRaised": "{p} raises to {n}",
    "thMarriage": "{p}: marriage +{n}",
    "thTook": "Took",
    "thMade": "{p} made the bid", "thMadeYou": "You made your bid", "thFailedYou": "You fell short",
    "thFailed": "{p} fell short",
    "thNext": "Next deal",
    "thBotWin": "{p} wins",
    "thTo1000": "To 1000",
    "thTo500": "Quick, to 500",
    "thTitle": "Thousand",
    "thText": "You against Kitty and Tom. Bid for the widow, declare marriages and make your bid.",
    sets: 'Suits', setDone: 'Suit completed!', fillEmpty: 'Fill the empty columns first', suits1: 'One suit', suits2: 'Two suits', suits4: 'Four suits', spTitle: 'Spider', spText: 'Build suits from King down to Ace. You can move a run of one suit.',
    chMove: 'Move', chMat: 'Material', chCheck: 'Check!', chTitle: 'Chess', chText: 'You play white. Moves can be undone.', chPromo: 'Promotion', chQ: 'Queen', chR: 'Rook', chB: 'Bishop', chN: 'Knight',
    'ch.mate': 'Checkmate.', 'ch.stalemate': 'Stalemate — no legal moves, but no check.', 'ch.fifty': '50 moves without a capture or pawn move.', 'ch.repeat': 'The same position occurred three times.', 'ch.material': 'Not enough material to checkmate.',
    'bg.long': 'Long', 'bg.short': 'Short', bgRoll: 'Roll', bgOff: 'Bear off', bgReset: 'Redo turn', bgYouFirst: 'You move first', bgAIFirst: 'Computer moves first', bgNoMoves: 'No moves', bgMars: 'Gammon! The opponent bore off no checkers.', bgTitle: 'Backgammon', bgText: 'Long (Narde): no hitting, both sides travel the same way round. Short (classic): you move towards each other and single checkers can be hit.', bgVsAI: 'vs computer', bgCant: 'That checker can’t move now',
    undo1: 'Undo', erase: 'Erase', notes: 'Notes', hintW: 'Hint', mistakes: 'Mistakes', suTitle: 'Sudoku', streak: 'Streak',
    resume: 'continue', theme: 'Theme', themeLight: 'Light', themeDark: 'Dark', themeNeon: 'Neon',
    ckWhite: 'White', ckBlack: 'Black', ckWhiteTurn: 'White to move', ckBlackTurn: 'Black to move', ckWhiteWin: 'White wins!', ckBlackWin: 'Black wins!', soon: 'Coming soon', settings: 'Settings', skin: 'Match 3 pieces',
    skinNeon: 'Neon', skinGems: 'Crystals', skinFaces: 'With faces', vibration: 'Vibration', on: 'On', off: 'Off',
    done: 'Done', resetRecords: 'Reset records', resetConfirm: 'All records and win counters will be cleared. Saved games stay.',
    yes: 'Yes', cancel: 'Cancel',
    'soon.spider': 'Spider', 'soon.chess': 'Chess', 'soon.backgammon': 'Backgammon', 'soon.sudoku': 'Sudoku', 'soon.blocks': 'Block Blast',
    'soon.clicker': 'Clicker', 'soon.freecell': 'FreeCell', 'soon.mahjong': 'Mahjong', 'soon.reversi': 'Reversi', 'soon.four': 'Connect Four',
    'soon.battleship': 'Battleship', 'soon.durak': 'Durak', 'soon.nonogram': 'Nonograms', 'soon.sort': 'Ball Sort', 'soon.snake': 'Snake', 'soon.wordle': 'Wordle',
    best: 'Best', score: 'Score', movesLeft: 'Moves', mode: 'Mode', moves: 'Moves', time: 'Time', mines: 'Mines', wins: 'Wins',
    combo: 'Combo ×{n}!', shuffle: 'No moves — shuffling', gameOver: 'Game over', newRecord: '★ New record ★',
    playAgain: 'Play again', chooseMode: 'Other mode', newGameQ: 'Start over?', newGame: 'New game',
    youWin: 'You win!', youLose: 'Boom!', undo: 'Undo move',
    match3: 'Match 3', modeText: '4 in a line makes lightning, a corner makes a bomb, 5 in a line makes a rainbow bomb. Swap two power-ups to fire them together.',
    modeMoves: '{n} moves', modeRelax: 'Endless',
    g2048win: 'You made 2048!', keepGoing: 'Keep going',
    minesLose: 'A mine. Try again?', level: 'Level', lvE: 'Easy', lvM: 'Medium', lvH: 'Hard',
    flagOn: 'Tap places a flag', flagOff: 'Tap opens a cell',
    autoFinish: 'Finish', kDraw1: 'Draw one', kDraw3: 'Draw three', kTitle: 'New deal',
    ckYou: 'You', ckAI: 'Computer', ckCyan: 'Cyan', ckPink: 'Pink',
    'ck.ai1': 'Easy', 'ck.ai2': 'Medium', 'ck.ai3': 'Hard', 'ck.pvp': 'Two players',
    ckYourTurn: 'Your move', ckThinking: 'Computer is thinking…', ckCyanTurn: 'Cyan to move', ckPinkTurn: 'Pink to move',
    ckDraw: 'Draw', ckAIWin: 'Computer wins', ckCyanWin: 'Cyan wins!', ckPinkWin: 'Pink wins!',
    ckTitle: 'Checkers', ckText: 'Russian rules: capturing is mandatory, kings fly. You play the light pieces, at the bottom.', ckMust: 'You must capture'
  }
};

STR.ru.language = 'Язык'; STR.ru.autoLanguage = 'Авто';
STR.en.language = 'Language'; STR.en.autoLanguage = 'Auto';

// ── help.js ──
// «Как играть»: строка — абзац. Показывается при первом запуске игры и по нажатию на название.
var HELP = {
  ru: {
    match3: 'Меняй местами две соседние фишки — свайпом или двумя нажатиями.\nТри одинаковые в ряд или столбец исчезают, сверху падают новые.\n4 в ряд — молния (чистит ряд или столбец), уголок или крест — бомба 3×3, 5 в ряд — радужная бомба (убирает все фишки одного цвета).\nПоменяй два бонуса местами — сработают вместе.\nВ режиме «30 ходов» набери как можно больше очков.',
    clicker: 'Нажимай на кошку — она приносит мурки.\nНа мурки покупай улучшения: одни дают больше за нажатие, другие копят мурки сами каждую секунду.\nИногда пролетает золотое сердечко — поймай его, и 30 секунд всё приносит ×7.\nПока игра закрыта, кошка копит сама (вполовину, до 8 часов).',
    blocks: 'Перетаскивай фигуры из лотка внизу на поле 8×8. Хватать можно за любое место в ячейке лотка.\nПолностью заполненная строка или столбец исчезает.\nКогда все три фигуры поставлены, приходят новые.\nОчистка нескольких линий сразу и подряд даёт множитель.\nИгра кончается, когда ни одна фигура никуда не помещается.',
    lines: 'Нажми на шарик — он начнёт подпрыгивать. Затем нажми на пустую клетку или перетащи туда шарик. Он покатится туда, если есть свободный путь (только вверх-вниз-влево-вправо, не по диагонали и не сквозь другие шарики).\nСобери 5 или больше шариков одного цвета в линию — по горизонтали, вертикали или диагонали — они исчезнут и дадут очки.\nЕсли после хода линия не собралась, на поле появляются 3 новых шарика. Их цвета показаны над полем.\nИгра кончается, когда поле заполнено.',
    bubbles: 'Коснись поля и веди пальцем — пунктир показывает, куда полетит шарик. Отпусти — выстрел. От стенок шарик отскакивает.\nТри и больше шариков одного цвета вместе лопаются, а шарики, которые остались без опоры, падают — за них больше очков.\nНажми на маленький шарик справа, чтобы поменять текущий и следующий.\nПромахи опускают потолок новым рядом. Не дай шарикам дойти до пунктирной линии внизу.',
    sort: 'Нажми на пробирку — верхний шарик приподнимется. Затем нажми на другую пробирку или проведи пальцем от одной пробирки к другой.\nПереливать можно в пустую пробирку или на шарик того же цвета, если есть место (в пробирке 4 места).\nЦель — чтобы в каждой пробирке был один цвет.\nЗастрял — отмени ход или возьми лишнюю пустую пробирку (кнопка с пробиркой, один раз за уровень).',
    g2048: 'Свайпай в любую сторону — все плитки сдвигаются до упора.\nДве одинаковые плитки при столкновении складываются: 2+2=4, 4+4=8…\nПосле каждого хода появляется новая плитка.\nЦель — собрать 2048 (можно играть и дальше). Конец — когда ходить некуда. Один ход можно отменить.',
    flow: 'На поле пары одинаковых точек. Веди пальцем от точки, чтобы протянуть трубу, и доведи её до точки того же цвета.\nТрубы не могут пересекаться. Если протянуть трубу через чужую, чужая обрежется.\nЧтобы пройти уровень, соедини все пары и заполни трубами всё поле, без пустых клеток.',
    snake: 'Свайпни, чтобы змейка поползла; свайпами же поворачивай. На компьютере — стрелки.\nЕшь еду — змейка растёт и ускоряется.\nВрезался в стену или в свой хвост — конец игры. Пауза — кнопка сверху.',
    mahjong: 'Снимай пары одинаковых костей. Снять можно только свободную кость: на ней ничего не лежит, и свободен её левый или правый край.\nНажми на одну кость, потом на такую же — пара исчезнет. Затемнённые кости пока закрыты.\nЦель — разобрать всё. Раздача всегда решаемая.\nЗастрял — подсказка (лампочка), отмена или перемешать.',
    klondike: 'Собери все карты по мастям в четыре «дома» сверху справа, от туза до короля.\nВ столбцах карты кладутся по убыванию с чередованием цвета (красная на чёрную). В пустой столбец — только король.\nНажми на колоду, чтобы открыть карты (по одной или по три).\nНажатие на карту само отправляет её в подходящее место; можно и перетаскивать. Ход отменяется.',
    spider: 'Собери полные масти от короля до туза прямо в столбцах — собранная масть уходит в «дом». Нужно собрать 8 мастей.\nКласть можно на карту на единицу старше любой масти, а переносить — только цепочку одной масти.\nНажми на колоду справа сверху, чтобы раздать по карте в каждый столбец (пустых столбцов при этом быть не должно).\nНажатие на карту само ищет место; можно перетаскивать.',
    freecell: 'Все карты открыты. Собери их по мастям в четыре «дома» (справа сверху) от туза до короля.\nВ столбцах — по убыванию с чередованием цвета. Слева сверху 4 свободные ячейки, в каждую можно положить одну любую карту.\nЦепочку можно переносить целиком, но не любой длины: пустые ячейки + 1, и вдвое больше за каждый пустой столбец (кроме того, куда кладёте). Например, 3 пустые ячейки — до 4 карт. Длинная цепочка вернётся на место, и игра подскажет, сколько можно.\nНажатие на карту само ищет место; ненужные карты сами уходят в «дом».',
    pyramid: 'Убирай пары открытых карт, которые в сумме дают 13: туз = 1, валет = 11, дама = 12. Король (13) убирается один.\nОткрыта карта, которую не накрывают две карты ряда ниже. Закрытые затемнены.\nВерхнюю карту отбоя внизу можно брать в пару. Нажми на колоду, чтобы открыть следующую; колоду можно пройти три раза.\nЦель — разобрать всю пирамиду.',
    tripeaks: 'Снимай открытую карту, если она на единицу старше или младше верхней карты отбоя внизу (после короля — туз и наоборот).\nЧем длиннее серия снятых карт подряд, тем больше очков. Открыл вершину пика — бонус.\nНечего снять — нажми на колоду.\nЦель — убрать все три пика.',
    durak: 'У каждого 6 карт, козырь — нижняя карта колоды. Ходящий кладёт карту, тот, под кого ходят, отбивает её старшей картой той же масти или козырем.\nПодкидывать можно карты тех же достоинств, что уже на столе.\nНе можешь или не хочешь отбиваться — «Беру», и все карты со стола уходят тебе. Отбился — «Бито», и ход переходит к тебе.\nПосле круга все добирают до 6. Кто остался с картами последним — дурак.\nНажимай на свою карту, чтобы походить, отбиться или подкинуть.',
    thousand: 'Играешь против двух ботов, 24 карты. Очки карт: туз 11, десятка 10, король 4, дама 3, валет 2.\nСначала торговля: кто больше «закажет» очков, берёт прикуп (3 карты), отдаёт по карте соперникам и может поднять заказ.\nХодить надо в масть; нет масти — козырем, если он есть.\nКороль и дама одной масти — марьяж: объяви его своим ходом (зайди королём или дамой) — получишь очки (♥100, ♦80, ♣60, ♠40), и масть станет козырем.\nНабрал заказ — он прибавляется, нет — вычитается. Играем до 1000 (или 500).',
    hearts: 'Четверо игроков, у каждого 13 карт. Цель — набрать как можно меньше очков.\nКаждая черва — 1 очко, дама пик — 13. Кто берёт взятку с ними, получает эти очки.\nПеред раздачей передаёшь 3 карты (влево, вправо, напротив, иногда без передачи) — выбери нажатиями и нажми «Передать».\nХоди в масть. Червы нельзя заходить, пока ими не сбросили. Взял все очки — «луна»: остальным по 26.\nИгра до 100 очков у кого-то, побеждает меньший счёт.',
    coloring: 'Выбери рисунок в галерее, затем цвет внизу. Незакрашенные участки с его номером подсветятся серой клеточкой. Кнопка «Подсказка» приблизит один из них.\nНа телефоне разводи или своди два пальца. На ПК наведи курсор на рисунок, зажми Shift и прокрути колесо. Увеличенный рисунок можно перетащить, а кнопка с текущим масштабом покажет его целиком.\nКогда все участки этим цветом закрашены, автоматически выбирается следующий. Прогресс каждого рисунка сохраняется.',
    sudoku: 'Заполни поле цифрами 1–9 так, чтобы в каждой строке, каждом столбце и каждом квадрате 3×3 все цифры были разными.\nНажми на клетку, потом на цифру внизу. Неверная цифра станет красной.\n«Заметки» — ставь маленькие цифры-варианты. Есть отмена, стирание и подсказка.',
    nonogram: 'Нужно закрасить клетки так, чтобы получилась картинка.\nЧисла слева от строки — длины закрашенных отрезков в этой строке по порядку. Например «2 3»: сначала 2 закрашенные клетки подряд, потом хотя бы одна пустая, потом 3 подряд. Числа над столбцом — то же для столбца.\nНажми на клетку, чтобы закрасить; веди пальцем по строке, чтобы закрасить несколько. Кнопка внизу переключает на крестики — ими отмечай клетки, которые точно пустые.\nВыполненное число бледнеет. Совпали все числа — картинка готова.',
    memory: 'Все карточки лежат рубашкой вверх; в начале на секунду покажутся все.\nОткрывай по две. Одинаковые остаются открытыми, разные закрываются обратно.\nНайди все пары за как можно меньше ходов.',
    mines: 'Открой все клетки без мин. Первое нажатие всегда безопасное.\nЦифра показывает, сколько мин в 8 соседних клетках.\nДолгое нажатие (или режим флажков кнопкой сверху) ставит флажок туда, где мина.\nНажатие на цифру, вокруг которой уже стоит нужное число флажков, открывает остальных соседей.',
    battleship: 'Твой флот расставлен случайно (внизу), его можно перемешать до начала боя.\nСтреляй по верхнему полю, нажимая на клетки. Попал — стреляешь ещё, промах — ходит компьютер.\nВокруг потопленного корабля клетки отмечаются сами. Корабли не касаются друг друга даже углами.\nПотопи весь флот противника первым.',
    dicepoker: 'У тебя 5 кубиков и до трёх бросков за ход. После броска нажми на кубики, которые хочешь оставить, и бросай остальные.\nПотом выбери строку в таблице — подсвечено, сколько она даст. Каждую строку можно заполнить один раз.\nВерх (единицы…шестёрки) — сумма нужных кубиков; набрал там 63 — бонус +35. Низ — комбинации: три и четыре одинаковых, фулл-хаус (3+2), стриты (4 и 5 подряд), покер (5 одинаковых), шанс (любая сумма).\n13 раундов, побеждает больший итог.',
    checkers: 'Русские шашки. Нажми на свою шашку, потом на подсвеченное поле.\nПростые ходят вперёд по диагонали, а бить могут и назад. Бить обязательно, за ход можно сбить несколько.\nДошла до последнего ряда — дамка: ходит и бьёт на любое расстояние.\nПобеждает тот, у кого у соперника не осталось шашек или ходов.',
    chess: 'Классические шахматы, вы играете белыми. Нажми на фигуру — точками покажутся её ходы.\nЕсть рокировка, взятие на проходе и превращение пешки (выберешь фигуру).\nМат — победа; пат, троекратное повторение и 50 ходов без взятий — ничья. Ход можно отменить.',
    backgammon: 'Нажми «Бросить», потом выбери свою фишку и подсвеченный пункт — фишка пройдёт на число одного кубика. Дубль — 4 хода.\nДлинные: все фишки начинают с «головы» и идут по кругу в одну сторону; бить нельзя, на пункт с чужой фишкой вставать нельзя, с головы — одна фишка за ход.\nКороткие: идёте навстречу, одиночную чужую фишку можно сбить — она уходит на бар и входит заново.\nКогда все фишки дома, выбрасывай их кнопкой «Выбросить». Кто первым выбросил все 15 — победил.',
    reversi: 'Ставь фишку так, чтобы между ней и другой твоей фишкой оказался ряд фишек соперника (по прямой или диагонали) — они перевернутся в твой цвет.\nДоступные клетки подсвечены. Нет хода — пропуск.\nКогда поле заполнено или ходов ни у кого нет, побеждает тот, чьих фишек больше. Углы особенно ценные.',
    four: 'Нажми на столбец — фишка упадёт на самый низ свободного места.\nСобери 4 своих фишки подряд по горизонтали, вертикали или диагонали раньше соперника.',
    gomoku: 'Ставь камни на пересечения. Первым собери 5 своих камней подряд — по горизонтали, вертикали или диагонали.\nСледи за линиями соперника: открытую тройку и четвёрку нужно закрывать. Два хода можно отменить.',
    go: 'Ставь камни на пересечения. Камни своего цвета, стоящие рядом, — одна группа.\nЕсли группу со всех сторон окружили камни соперника (нет ни одного свободного соседнего пункта), она снимается с доски.\nНельзя ставить камень туда, где его сразу съедят (самоубийство), и нельзя сразу отбивать одиночный камень обратно (правило ко).\nКогда ходить больше незачем — «Пас». Два паса подряд — конец. Счёт: твои камни плюс окружённая тобой пустота; у белых +6,5.',
    mill: 'Сначала по очереди ставьте фишки на свободные точки (по 9 у каждого), потом двигайте их к соседней точке по линии.\nТри свои фишки на одной линии — «мельница»: снимаешь любую фишку соперника (не из его мельницы, если можно).\nКогда у игрока остаётся 3 фишки, он может перелетать на любую свободную точку.\nПроигрывает тот, у кого меньше трёх фишек или нет хода.',
    kalah: 'Нажми на свою лунку (нижний ряд) — все камни из неё разложатся по одному в следующие лунки против часовой стрелки, включая твой калах справа.\nПоследний камень попал в твой калах — ходишь ещё раз. Попал в твою пустую лунку — забираешь его и все камни из лунки напротив.\nКогда у кого-то кончились камни в лунках, остальное забирает хозяин. Побеждает тот, у кого больше камней в калахе.'
  },
  en: {
    match3: 'Swap two neighbouring pieces with a swipe or two taps.\nThree of a kind in a row or column disappear and new pieces fall in.\n4 in a row makes lightning (clears a row or column), a corner or cross makes a 3×3 bomb, 5 in a row makes a rainbow bomb (removes one colour).\nSwap two power-ups to fire them together.\nIn the 30-move mode, score as much as you can.',
    clicker: 'Tap the cat to earn purrs.\nSpend purrs on upgrades: some give more per tap, others earn purrs every second.\nSometimes a golden heart flies by — catch it for ×7 for 30 seconds.\nWhile the game is closed the cat keeps earning (at half speed, up to 8 hours).',
    blocks: 'Drag pieces from the tray onto the 8×8 board. You can grab anywhere in the tray slot.\nA full row or column disappears.\nWhen all three pieces are placed, new ones arrive.\nClearing several lines at once or in a row gives a multiplier.\nThe game ends when no piece fits anywhere.',
    lines: 'Tap a ball — it starts bouncing. Then tap an empty cell or drag the ball to it. The ball rolls there if there is a free path (up/down/left/right only, not diagonally, not through other balls).\nLine up 5 or more balls of one colour — horizontally, vertically or diagonally — and they disappear for points.\nIf no line is made, 3 new balls appear. Their colours are shown above the board.\nThe game ends when the board is full.',
    bubbles: 'Touch the board and drag — the dotted line shows where the bubble will go. Release to shoot. Bubbles bounce off the walls.\nThree or more of one colour pop, and bubbles left hanging fall for extra points.\nTap the small bubble on the right to swap the current and next one.\nMisses lower the ceiling. Don\'t let bubbles reach the dashed line at the bottom.',
    sort: 'Tap a tube — its top ball lifts. Then tap another tube, or drag from one tube to the other.\nYou can pour into an empty tube or onto the same colour if there is room (4 per tube).\nGoal: one colour per tube.\nStuck? Undo, or take one extra empty tube per level (tube button).',
    g2048: 'Swipe in any direction — all tiles slide as far as they can.\nTwo equal tiles merge: 2+2=4, 4+4=8…\nA new tile appears after every move.\nGoal: make 2048 (you can keep going). Game over when no moves are left. You can undo one move.',
    flow: 'The board has pairs of matching dots. Drag from a dot to draw a pipe to the dot of the same colour.\nPipes can\'t cross. Drawing through another pipe cuts it.\nTo clear the level, connect every pair and fill the whole board with pipes.',
    snake: 'Swipe to start and to turn; arrow keys on a computer.\nEat food to grow and speed up.\nHitting a wall or your own tail ends the game. Pause with the top button.',
    mahjong: 'Remove pairs of matching tiles. Only free tiles can be taken: nothing on top, and the left or right side open.\nTap a tile, then its twin — the pair disappears. Darkened tiles are blocked.\nGoal: clear the board. Every deal is solvable.\nStuck? Use the hint (bulb), undo or shuffle.',
    klondike: 'Build all cards up by suit on the four foundations (top right), Ace to King.\nIn the columns cards go down in alternating colours. Only a King goes into an empty column.\nTap the stock to turn cards (one or three).\nTapping a card sends it to the best place; you can also drag. Moves can be undone.',
    spider: 'Build full suits King to Ace inside the columns — a finished suit is removed. Complete 8 suits.\nYou can place a card on any card one rank higher, but only move runs of a single suit.\nTap the stock (top right) to deal one card to every column (no column may be empty).\nTapping a card finds it a place; dragging works too.',
    freecell: 'All cards are face up. Build them by suit on the four foundations (top right), Ace to King.\nColumns go down in alternating colours. The 4 free cells (top left) hold one card each.\nWhole runs can move, but not of any length: empty free cells + 1, doubled for each empty column (other than the target). E.g. 3 empty cells — up to 4 cards. A longer run snaps back and the game tells you the limit.\nTapping a card finds it a place; safe cards go home automatically.',
    pyramid: 'Remove pairs of open cards that add up to 13: Ace = 1, Jack = 11, Queen = 12. A King (13) goes alone.\nA card is open when no two cards in the row below cover it. Blocked cards are darkened.\nThe top waste card can be paired too. Tap the stock to turn the next card; you get three passes.\nGoal: clear the pyramid.',
    tripeaks: 'Take an open card that is one rank higher or lower than the top waste card (King and Ace wrap).\nLonger streaks score more. Uncovering a peak gives a bonus.\nNothing to take? Tap the stock.\nGoal: clear all three peaks.',
    durak: 'Everyone has 6 cards; the bottom card of the deck sets trumps. The attacker plays a card, the defender beats it with a higher card of the same suit or with a trump.\nYou may throw in cards of ranks already on the table.\nCan\'t or won\'t defend — "Take", and all table cards go to you. Defended — "Done", and you attack next.\nAfter each round everyone draws back to 6. The last player holding cards is the fool.\nTap your card to attack, defend or throw in.',
    thousand: 'You against two bots, 24 cards. Card points: Ace 11, Ten 10, King 4, Queen 3, Jack 2.\nFirst comes bidding: the highest bidder takes the 3-card widow, gives one card to each opponent and may raise the bid.\nFollow suit; with no card of the suit you must trump if trumps are set.\nKing and Queen of one suit are a marriage: declare it on your lead (lead the King or Queen) for points (♥100, ♦80, ♣60, ♠40) and that suit becomes trumps.\nMake your bid to add it, fail to lose it. Play to 1000 (or 500).',
    hearts: 'Four players, 13 cards each. Goal: take as few points as possible.\nEach heart is 1 point, the queen of spades is 13. Whoever takes the trick takes the points.\nBefore each hand pass 3 cards (left, right, across, sometimes no pass) — tap to pick, then "Pass".\nFollow suit. Hearts can\'t be led until broken. Take all points to "shoot the moon": everyone else gets 26.\nThe game ends when someone reaches 100; lowest score wins.',
    coloring: 'Choose a picture from the gallery, then pick a color below. Uncolored areas with that number show a gray checkerboard. The Hint button zooms in on one of them.\nPinch to zoom on a phone. On desktop, hover over the picture, hold Shift, and scroll the wheel. Drag to move around and tap the current zoom level to fit the picture again.\nWhen you finish a color, the next one is selected automatically. Each picture keeps its own progress.',
    sudoku: 'Fill the grid with 1–9 so every row, column and 3×3 box has all different digits.\nTap a cell, then a digit below. A wrong digit turns red.\n"Notes" lets you pencil in candidates. Undo, erase and hint are there too.',
    nonogram: 'Fill cells to reveal a picture.\nNumbers left of a row are the lengths of filled runs in that row, in order. E.g. "2 3": 2 filled cells in a row, at least one gap, then 3 in a row. Numbers above a column mean the same for the column.\nTap a cell to fill it; drag along a line to fill several. The bottom button switches to crosses for cells you know are empty.\nSatisfied numbers fade. When all numbers match, the picture is done.',
    memory: 'All cards are face down; they all flash open for a second at the start.\nFlip two at a time. Matching cards stay open, others flip back.\nFind all pairs in as few moves as possible.',
    mines: 'Open every cell without a mine. The first tap is always safe.\nA number shows how many mines touch that cell.\nLong-press (or flag mode with the top button) to place a flag on a mine.\nTapping a number with the right count of flags around opens its other neighbours.',
    battleship: 'Your fleet is placed at random (bottom board) and can be reshuffled before the battle.\nShoot by tapping the top board. A hit gives you another shot; a miss passes the turn.\nCells around a sunk ship are marked automatically. Ships never touch, not even at corners.\nSink the whole enemy fleet first.',
    dicepoker: 'You have 5 dice and up to three rolls per turn. After a roll, tap the dice you want to keep and roll the rest.\nThen pick a row in the table — the highlighted number is what it scores. Each row is used once.\nUpper rows (ones…sixes) sum matching dice; 63 there gives +35. Lower rows are combos: three/four of a kind, full house (3+2), straights (4 and 5 in a row), five of a kind, chance (any sum).\n13 rounds; highest total wins.',
    checkers: 'Russian checkers. Tap your piece, then a highlighted square.\nMen move diagonally forward and may capture backwards. Capturing is mandatory, several in one move.\nReaching the last row makes a king, which moves and captures at any distance.\nYou win when the opponent has no pieces or no moves.',
    chess: 'Classic chess; you play white. Tap a piece — dots show its moves.\nCastling, en passant and promotion (you choose the piece) are supported.\nCheckmate wins; stalemate, threefold repetition and the 50-move rule are draws. Moves can be undone.',
    backgammon: 'Tap "Roll", then pick your checker and a highlighted point — it moves by one die. Doubles give 4 moves.\nLong (Narde): all checkers start on the head and travel round the same way; no hitting, you can\'t land on an opponent checker, one checker off the head per turn.\nShort (classic): you move towards each other; a single opponent checker can be hit to the bar and must re-enter.\nWhen all your checkers are home, bear them off with the button. First to bear off all 15 wins.',
    reversi: 'Place a disc so that a line of opponent discs is trapped between it and another of yours (straight or diagonal) — they flip to your colour.\nAvailable cells are marked. No move means a pass.\nWhen the board is full or nobody can move, the player with more discs wins. Corners are valuable.',
    four: 'Tap a column — the disc drops to the lowest free spot.\nGet 4 of your discs in a row horizontally, vertically or diagonally before your opponent.',
    gomoku: 'Place stones on the intersections. First to get 5 in a row — horizontally, vertically or diagonally — wins.\nWatch your opponent: open threes and fours must be blocked. You can undo two moves.',
    go: 'Place stones on the intersections. Adjacent stones of one colour form a group.\nA group fully surrounded by the opponent (no free adjacent point) is captured.\nYou can\'t play where your stone would be captured at once (suicide), nor retake a single stone immediately (ko).\nWhen there is nothing more to gain, "Pass". Two passes end the game. Score: your stones plus empty points you surround; white gets +6.5.',
    mill: 'First take turns placing pieces on free points (9 each), then move them along the lines to a neighbouring point.\nThree of yours on one line is a mill: remove any opponent piece (not from a mill if possible).\nWith only 3 pieces left a player may fly to any free point.\nYou lose with fewer than three pieces or no legal move.',
    kalah: 'Tap one of your pits (bottom row): its stones are sown one by one counter-clockwise, including your store on the right.\nLast stone in your store — move again. Last stone in your own empty pit — capture it and the stones opposite.\nWhen one side runs out of stones, the rest go to their owner. Most stones in the store wins.'
  }
};
function helpHTML(id) {
  var t = (HELP[LANG] && HELP[LANG][id]) || HELP.ru[id] || '';
  return '<div class="pg-help">' + t.split('\n').map(function (p) { return '<p>' + p + '</p>'; }).join('') + '</div>';
}

// ── zh-CN.js ──
STR['zh-CN'] = {
  "coloringProgress": "已上色",
  "coloringDone": "作品完成！",
  "coloringZoomIn": "放大画面",
  "coloringZoomOut": "缩小画面",
  "coloringZoomReset": "重置缩放",
  "coloringGallery": "画廊",
  "coloringHint": "提示",
  "coloringAll": "全部",
  "coloringStarted": "进行中",
  "coloringFinished": "已完成",
  "coloringCategory": "类别",
  "coloringAllCategories": "全部类别",
  "coloringRegions": "{n} 个区域",
  "coloringEmpty": "这里还没有作品",
  "coloringLoading": "正在加载画廊…",
  "coloringLoadError": "无法加载作品，请检查网络后重试。",
  "coloringOriginal": "查看原作",
  "coloringEarlier": "旧版",
  "textSize": "文字大小",
  "expandWindow": "展开窗口",
  "compactWindow": "恢复小窗",
  "resizeWindow": "调整窗口大小，双击重置",
  "shrinkWindow": "缩小窗口以查看聊天",
  "closeKeep": "隐藏窗口并保留游戏进度",
  "growWindow": "展开窗口",
  "coloringOffline": "请联网后重新打开画廊。",
  "coloringPictureLoading": "正在加载画作…",
  "coloringPictureError": "画作加载失败，请检查网络后重试",
  "coloringSavedVariants": "其他已保存的版本",
  "helpOk": "知道了，开始游戏",
  "fcTooMany": "一次最多可移动 {n} 张牌。请腾出一个空位或一列",
  "dockSet": "聊天悬浮按钮",
  "mlTitle": "九子棋",
  "mlText": "先放棋子，再移动棋子。三子连线即可移除对方一子。你执浅色。",
  "mlInHand": "手中",
  "mlMill": "三子连线！",
  "mlRemove": "请选择一枚对方棋子",
  "goTitle": "围棋 9×9",
  "goText": "围地吃子，双方连续停一手即终局。白贴 6.5 目。你执黑。",
  "goBlack": "黑方",
  "goWhite": "白方",
  "goBlackTurn": "黑方走",
  "goWhiteTurn": "白方走",
  "goBlackWin": "黑方胜！",
  "goWhiteWin": "白方胜！",
  "goYour": "轮到你了",
  "goPass": "停一手",
  "goPassed": "停一手",
  "goCaps": "已提 {n} 子",
  "goEst": "当前",
  "goIllegal": "此处不能落子",
  "goScoreT": "棋子数加围住的空点数，白方加 6.5。",
  "ngCross": "打叉",
  "ngFill": "填色",
  "ngPic": "图案",
  "ngWas": "答案是：{p}",
  "ngNext": "下一幅",
  "ngRandom15": "随机 15×15",
  "ngPicture": "图案 10×10",
  "ng.heart": "爱心",
  "ng.cat": "猫咪",
  "ng.star": "星星",
  "ng.moon": "月亮",
  "ng.paw": "猫爪",
  "ng.fish": "鱼",
  "ng.tree": "树",
  "ng.mushroom": "蘑菇",
  "ng.note": "音符",
  "ng.cup": "杯子",
  "ng.umbrella": "雨伞",
  "ng.bow": "蝴蝶结",
  "ng.house": "房子",
  "ng.ghost": "幽灵",
  "srDone": "第 {n} 关通过！",
  "srExtra": "已增加一个空管",
  "srExtraUsed": "已使用额外空管",
  "snLen": "长度",
  "snTap": "滑动开始",
  "snSwipe": "滑动转向",
  "style": "棋子样式",
  "styleClassic": "经典",
  "styleFaces": "萌脸",
  "styleNeon": "霓虹",
  "styleGlobal": "跟随设置（{s}）",
  "styleTitle": "本局游戏的样式",
  "styleText": "只对这款游戏生效。默认样式可在主菜单设置中更改。",
  "rvTitle": "黑白棋",
  "rvText": "用己方棋子夹住对方的棋子即可翻转。你执黑先行。",
  "rvPass": "无棋可走，跳过",
  "c4Title": "四子棋",
  "c4Text": "将棋子投入任意列，横、竖或斜向连成四子即获胜。你先走。",
  "c4Red": "红方",
  "c4Yellow": "黄方",
  "c4RedTurn": "红方走",
  "c4YellowTurn": "黄方走",
  "c4RedWin": "红方胜！",
  "c4YellowWin": "黄方胜！",
  "bsTitle": "海战",
  "bsText": "舰队随机部署：4 格舰 1 艘、3 格舰 2 艘、2 格舰 3 艘、1 格舰 4 艘。可重新部署，命中后可继续射击。",
  "bsGo": "开战！",
  "bsShuffle": "重新部署",
  "bsSetup": "部署",
  "bsYourShot": "轮到你射击",
  "bsEnemy": "敌方",
  "bsYours": "你的舰队",
  "bsLeft": "舰船：{n}",
  "bsSunk": "击沉！",
  "mjLeft": "牌数",
  "mjPairs": "配对",
  "mjStuck": "没有可消除的对子",
  "mjShuffle": "洗牌",
  "ckCoins": "呼噜币",
  "clRate": "每秒 {s} · 每次点击 {t}",
  "clTap": "每次点击",
  "clSec": "/秒",
  "clAll": "全部收益",
  "clHave": "拥有 {n}",
  "clAway": "离线获得 {n} 呼噜币",
  "clBoost": "金色爱心！30 秒内收益 ×7",
  "clReset": "重新开始？",
  "clResetT": "所有呼噜币和升级都将重置。",
  "cl.paw": "软软猫爪",
  "cl.yarn": "毛线球",
  "cl.kitten": "小猫",
  "cl.cream": "一碗奶油",
  "cl.post": "猫抓板",
  "cl.cafe": "猫咪咖啡馆",
  "cl.moon": "月亮猫",
  "cl.gold": "金色蝴蝶结",
  "soon.mill": "九子棋",
  "soon.go": "围棋 9×9",
  "dkTitle": "杜拉克",
  "dkText": "36 张牌的添牌玩法。点击纸牌进攻、防守或添牌。",
  "dk1": "对战一名电脑玩家",
  "dk2": "对战两名电脑玩家",
  "dkDeck": "牌堆剩余",
  "dkLoss": "傻瓜",
  "dkFirst": "{p} 先出牌",
  "dkYouAttack": "请进攻",
  "dkYouDefend": "请防守",
  "dkBotsTurn": "{a} 向 {d} 进攻",
  "dkTake": "收牌",
  "dkBito": "结束",
  "dkEnough": "不再添牌",
  "dkTakes": "{p} 收牌",
  "dkYouFool": "你是最后的傻瓜",
  "dkBotFool": "{p} 是最后的傻瓜！",
  "tpStock": "牌堆",
  "tpPeak": "清空山峰！+15",
  "flPipes": "管道",
  "flFill": "棋盘",
  "flSolved": "已解开",
  "flFillAll": "已全部连接，请填满棋盘",
  "flDone": "完成！",
  "flNext": "下一关",
  "bsDown": "顶部下降了！",
  "bsClear": "过关！",
  "bsNext": "继续",
  "gmTitle": "五子棋",
  "gmText": "横、竖或斜向连成五子即获胜。你先走。",
  "hrBot3": "毛毛",
  "hrLeft": "左边",
  "hrRight": "右边",
  "hrAcross": "对面",
  "hrNone": "不传牌",
  "hrPassTo": "选 3 张牌传给{d}",
  "hrPassBtn": "传给{d}",
  "hrBroken": "红心已破",
  "hrMine": "你有 {n}",
  "hrMoon": "{p} 全收！",
  "hrHandEnd": "本轮结束",
  "hrTitle": "红心大战",
  "hrText": "避开红心（每张 1 分）和黑桃 Q（13 分）。有人达到 100 分时结束，最低分获胜。",
  "lnNext": "接下来",
  "lnNoPath": "没有可走的路径",
  "pyPass": "跳过",
  "pyStuck": "无牌可走",
  "pyStuckT": "牌堆已翻完三次，且没有可配对的牌。",
  "memPairs": "对子",
  "memMovesShort": "步数",
  "dpReroll": "重掷（{n}）",
  "dpBonus": "上区奖励",
  "dpTotal": "总分",
  "dpRound": "轮次",
  "dpSolo": "单人挑战纪录",
  "dpVsAI": "对战电脑",
  "dpTitle": "骰子扑克",
  "dpText": "每轮最多掷三次。点击骰子保留点数，然后选择一行计分。",
  "dpAIPick": "电脑：{k} — {n}",
  "dp.n1": "一点",
  "dp.n2": "二点",
  "dp.n3": "三点",
  "dp.n4": "四点",
  "dp.n5": "五点",
  "dp.n6": "六点",
  "dp.three": "三条",
  "dp.four": "四条",
  "dp.full": "葫芦",
  "dp.small": "小顺子",
  "dp.large": "大顺子",
  "dp.five": "五条",
  "dp.chance": "机会",
  "khBottom": "下方",
  "khTop": "上方",
  "khBottomTurn": "下方走",
  "khTopTurn": "上方走",
  "khBottomWin": "下方胜！",
  "khTopWin": "上方胜！",
  "khCapture": "吃子！",
  "khAgain": "再走一次！",
  "khTitle": "播棋",
  "khText": "逆时针播种，最后一子落入己方储石槽可再走一次，落入己方空坑可吃掉对面的石子。",
  "thBot1": "咪咪",
  "thBot2": "汤姆",
  "thBid": "叫分",
  "thTrump": "王牌",
  "thTarget": "目标分数",
  "thPass": "不叫",
  "thForced": "{p} 起叫 100 分",
  "thGiveTo": "点击要交给 {p} 的牌",
  "thKeep": "打 {n} 分",
  "thRaised": "{p} 加叫到 {n} 分",
  "thMarriage": "{p}：婚配 +{n}",
  "thTook": "已得",
  "thMade": "{p} 完成定约",
  "thMadeYou": "你完成了定约",
  "thFailedYou": "你未完成定约",
  "thFailed": "{p} 未完成定约",
  "thNext": "下一局",
  "thBotWin": "{p} 获胜",
  "thTo1000": "目标 1000 分",
  "thTo500": "快速局，500 分",
  "thTitle": "千分牌",
  "thText": "与咪咪和汤姆对战。叫分争夺底牌，宣布婚配，完成定约。",
  "sets": "花色",
  "setDone": "完成一套！",
  "fillEmpty": "请先填满空列",
  "suits1": "单色",
  "suits2": "双色",
  "suits4": "四色",
  "spTitle": "蜘蛛纸牌",
  "spText": "按同一花色从 K 排到 A。可以整组移动同花色的连续牌。",
  "chMove": "步数",
  "chMat": "子力",
  "chCheck": "将军！",
  "chTitle": "国际象棋",
  "chText": "你执白，可以悔棋。",
  "chPromo": "升变",
  "chQ": "后",
  "chR": "车",
  "chB": "象",
  "chN": "马",
  "ch.mate": "将死。",
  "ch.stalemate": "无子可动且未被将军，和棋。",
  "ch.fifty": "连续 50 回合无吃子或兵的移动。",
  "ch.repeat": "相同局面出现三次。",
  "ch.material": "子力不足，无法将死。",
  "bg.long": "长棋",
  "bg.short": "短棋",
  "bgRoll": "掷骰子",
  "bgOff": "收子",
  "bgReset": "重走本轮",
  "bgYouFirst": "你先走",
  "bgAIFirst": "电脑先走",
  "bgNoMoves": "无棋可走",
  "bgMars": "加倍胜！对手还未收走任何棋子。",
  "bgTitle": "双陆棋",
  "bgText": "长棋：双方同向前进，不能击打。短棋：双方相向前进，单子可被击打。",
  "bgVsAI": "对战电脑",
  "bgCant": "这枚棋子现在不能移动",
  "undo1": "撤销",
  "erase": "擦除",
  "notes": "笔记",
  "hintW": "提示",
  "mistakes": "错误",
  "suTitle": "数独",
  "streak": "连胜",
  "resume": "继续",
  "theme": "主题",
  "themeLight": "浅色",
  "themeDark": "深色",
  "themeNeon": "霓虹",
  "ckWhite": "白方",
  "ckBlack": "黑方",
  "ckWhiteTurn": "白方走",
  "ckBlackTurn": "黑方走",
  "ckWhiteWin": "白方胜！",
  "ckBlackWin": "黑方胜！",
  "soon": "即将推出",
  "settings": "设置",
  "skin": "三消棋子",
  "skinNeon": "霓虹",
  "skinGems": "水晶",
  "skinFaces": "萌脸",
  "vibration": "振动",
  "on": "开",
  "off": "关",
  "done": "完成",
  "resetRecords": "重置纪录",
  "resetConfirm": "所有纪录和胜场数都将清零，游戏存档会保留。",
  "yes": "是",
  "cancel": "取消",
  "soon.spider": "蜘蛛纸牌",
  "soon.chess": "国际象棋",
  "soon.backgammon": "双陆棋",
  "soon.sudoku": "数独",
  "soon.blocks": "方块消除",
  "soon.clicker": "点击游戏",
  "soon.freecell": "空当接龙",
  "soon.mahjong": "麻将连连看",
  "soon.reversi": "黑白棋",
  "soon.four": "四子棋",
  "soon.battleship": "海战",
  "soon.durak": "杜拉克",
  "soon.nonogram": "数织",
  "soon.sort": "彩球分类",
  "soon.snake": "贪吃蛇",
  "soon.wordle": "猜单词",
  "best": "最高分",
  "score": "得分",
  "movesLeft": "步数",
  "mode": "模式",
  "moves": "步数",
  "time": "时间",
  "mines": "地雷",
  "wins": "胜场",
  "combo": "连击 ×{n}！",
  "shuffle": "无可用走法，正在洗牌",
  "gameOver": "游戏结束",
  "newRecord": "★ 新纪录 ★",
  "playAgain": "再玩一次",
  "chooseMode": "其他模式",
  "newGameQ": "重新开始？",
  "newGame": "新游戏",
  "youWin": "你赢了！",
  "youLose": "爆炸！",
  "undo": "撤销上一步",
  "match3": "三消",
  "modeText": "四连生成闪电，拐角生成炸弹，五连生成彩虹炸弹。交换两个道具可同时触发。",
  "modeMoves": "{n} 步",
  "modeRelax": "无尽",
  "g2048win": "你合成了 2048！",
  "keepGoing": "继续",
  "minesLose": "踩到地雷了，再来一次？",
  "level": "关卡",
  "lvE": "简单",
  "lvM": "中等",
  "lvH": "困难",
  "flagOn": "点击插旗",
  "flagOff": "点击翻开",
  "autoFinish": "结束",
  "kDraw1": "翻一张",
  "kDraw3": "翻三张",
  "kTitle": "重新发牌",
  "ckYou": "你",
  "ckAI": "电脑",
  "ckCyan": "青方",
  "ckPink": "粉方",
  "ck.ai1": "简单",
  "ck.ai2": "中等",
  "ck.ai3": "困难",
  "ck.pvp": "双人",
  "ckYourTurn": "轮到你了",
  "ckThinking": "电脑思考中…",
  "ckCyanTurn": "青方走",
  "ckPinkTurn": "粉方走",
  "ckDraw": "平局",
  "ckAIWin": "电脑获胜",
  "ckCyanWin": "青方胜！",
  "ckPinkWin": "粉方胜！",
  "ckTitle": "俄式跳棋",
  "ckText": "俄式规则：有子必吃，王棋可以远跳。你执下方浅色棋子。",
  "ckMust": "必须吃子",
  "language": "语言",
  "autoLanguage": "自动"
};
HELP['zh-CN'] = {
  "match3": "交换相邻的两枚棋子，可以滑动，也可以依次点击。横向或纵向连成三枚相同棋子即可消除。\n四连生成闪电，可清除一行或一列。拐角或十字生成 3×3 炸弹，五连生成能清除一种颜色的彩虹炸弹。交换两个道具可同时触发。\n在限步模式下，用 30 步尽量多得分。",
  "clicker": "点击猫咪获得呼噜币，用来升级点击收益或自动收益。\n抓住飞过的金色爱心，30 秒内收益变为 7 倍。离线时以一半速度累积，最多 8 小时。",
  "blocks": "把下方的方块拖到 8×8 棋盘上，填满一行或一列即可消除。三块都放完才会出现新方块。\n同时或连续消除多条线可获得加成。无处可放时游戏结束。",
  "lines": "选中彩球，再点击空格或直接拖动。只有上下左右有空路时才能移动。\n横、竖或斜向连成至少五个同色球即可消除。若没有消除，会增加三个球，颜色显示在上方。棋盘填满时结束。",
  "bubbles": "按住并拖动瞄准，松开发射。泡泡可以在墙壁上反弹。至少三个同色泡泡相连即可消除，悬空的泡泡掉落可额外得分。\n点右边的小泡泡交换当前和下一个泡泡。未消除时顶部会逐渐下降，别让泡泡碰到底部虚线。",
  "sort": "依次点击两个管子或直接拖动，将最上面的球移到空管或顶部同色的管子里。每管最多四个球。\n让每个管子里的球颜色一致。卡住时可撤销，每关还可增加一个空管。",
  "g2048": "上下左右滑动，让所有数字一起移动。相同数字碰撞会合并，合成 2048 后还可以继续挑战。\n棋盘已满且无法合并时游戏结束。",
  "flow": "拖动连线，连接每对同色端点。线不能交叉，所有格子都要填满。\n从端点重新拖动可修改路线。",
  "snake": "滑动开始，再滑动改变方向。吃到食物会变长，避免撞墙或撞到自己。",
  "mahjong": "点击两张相同的牌即可消除。只有上面没有其他牌，且左侧或右侧空着的牌可以选。被挡住的牌会变暗。\n清空牌面即可获胜。卡住时可用提示、撤销或洗牌。",
  "klondike": "将纸牌按花色从 A 到 K 放入右上方的四个基础堆。下方各列按红黑交替、点数递减排列，空列只能放 K。\n点击牌堆翻一张或三张牌。点击纸牌可自动移动，也可拖动或撤销。",
  "spider": "按点数递减叠牌，同花色的连续牌可以整组移动。同一花色从 K 到 A 排齐即可移走。\n先填满空列，再从牌堆发牌。清空所有牌即可获胜。",
  "freecell": "按红黑交替、点数递减排列纸牌。左上方的空位可各存一张牌。空位和空列越多，一次可移动的牌越多。\n按花色从 A 到 K 收齐全部纸牌即可获胜。",
  "pyramid": "选择两张未被遮挡且点数相加为 13 的牌。A 算 1，J 算 11，Q 算 12，K 可单独移除。\n也可以使用弃牌堆顶的牌。点击牌堆翻牌，最多翻三轮。清空金字塔即可获胜。",
  "tripeaks": "选择比弃牌堆顶大一点或小一点的明牌，K 和 A 相连。连续消除和清空山峰都有奖励。\n无牌可接时点击牌堆。清空三座山峰即可获胜。",
  "durak": "使用 36 张牌。用同花色更大的牌或王牌防守，王牌只能用更大的王牌压住。\n添牌必须与桌上某张牌的点数相同。无法防守就收牌。牌堆用尽后，最后手里还有牌的人输。",
  "thousand": "三人用 24 张牌。A、10、K、Q、J 分别值 11、10、4、3、2 分。叫分最高者拿三张底牌，再给对手各一张，可继续加叫。\n必须跟花色，没有时必须出王牌。同花色 K 和 Q 组成婚配，领出其中一张可宣布王牌并得分（♥100、♦80、♣60、♠40）。\n完成定约加叫分，否则扣叫分。目标为 1000 或 500 分。",
  "hearts": "按提示选三张牌传给对手。必须跟花色，没有时才能出其他花色。每墩由领出花色中点数最大者收走。\n每张红心计 1 分，黑桃 Q 计 13 分。全收则其他人各加 26 分。有人达到 100 分时，得分最低者获胜。",
  "coloring": "选择画作，再选下方的颜色，点击对应编号的区域上色。灰色格纹表示当前颜色。\n双指缩放，放大后拖动画面。电脑上也可按住 Shift 滚动滚轮。找不到区域时点击提示。进度会自动保存。",
  "sudoku": "在空格中填入 1 到 9。每行、每列和每个 3×3 宫内的数字不能重复。\n选中格子后点击数字，可用笔记记录候选数字，也可擦除或撤销。",
  "nonogram": "根据行列提示填格子。数字表示连续填色的格数，例如 2 3 表示先填两格，至少空一格，再填三格。\n点击或沿直线拖动填色，切换到打叉模式可标记空格。满足所有提示即可完成图案。",
  "memory": "每次翻开两张牌，图案相同即可配对。记住牌的位置，用尽量少的步数找出所有对子。",
  "mines": "翻开所有没有地雷的格子。数字表示周围八格中的地雷数量。\n切换到插旗模式，标出怀疑有地雷的位置。踩到地雷即失败。",
  "battleship": "舰队随机部署，开战前可以重新排列。点击敌方海域射击，命中后可继续射击。\n先击沉对方所有舰船的一方获胜。",
  "dicepoker": "每轮有五枚骰子，最多掷三次。点击要保留的骰子，然后重掷其余骰子。选择一行计分，每行只能用一次。\n上区按对应点数求和，达到 63 分奖励 35 分。下区有三条、四条、葫芦、顺子、五条和机会。共 13 轮，总分最高者胜。",
  "checkers": "你执下方浅色棋子。沿斜线前进，跳过对方棋子即可吃子。有子必吃，能连跳就必须继续。\n到达底线后升为王棋，可沿斜线远走。吃光对手棋子或让对手无路可走即可获胜。",
  "chess": "你执白先行。点击棋子再选择目标格。王每次走一格，后走直线和斜线，车走直线，象走斜线，马走日字。\n兵直走斜吃，到达底线可升变。被将军时必须解围。将死对方的王即可获胜，可悔棋。",
  "backgammon": "掷骰子后按两个点数移动棋子，双骰相同可走四次。将全部棋子移入本垒后即可收子，先收完者胜。\n长棋双方同向前进，不能击打。短棋双方相向前进，可以击打落单的棋子，被击打的棋子必须先重新入场。",
  "reversi": "你执黑先行。落子后必须沿横、竖或斜线夹住对方的棋子，被夹住的棋子全部翻转。\n无处可下时跳过。双方都不能落子时，棋子多的一方获胜。",
  "four": "点击一列让棋子落到最下方的空位。先横向、纵向或斜向连成四子的一方获胜。",
  "gomoku": "在交叉点上落子，先横、竖或斜向连成五子即获胜。注意防守对方的活三和四连。",
  "go": "在交叉点落子，上下左右相连的同色棋子组成一块。没有气的棋子会被提走。禁止自杀和立即回提劫子。\n双方连续停一手即终局。按己方棋子和围住的空点计分，白方加 6.5。",
  "mill": "双方轮流放置各九枚棋子，放完后沿线移到相邻空点。三子连线可移除对方一子，优先选择未连成线的棋子。\n只剩三枚时可以飞到任意空点。少于三枚或无路可走即失败。",
  "kalah": "点击下排的坑，将石子逆时针逐个播入各坑和右侧己方储石槽。最后一子落入储石槽可再走一次。\n最后一子落入己方空坑，可收走它和对面的石子。一方无子时，另一方收走剩余石子，储石槽内石子多者获胜。"
};
var ZH_NAMES = {
  "2048": "2048",
  "Match 3": "三消",
  "Purr Clicker": "猫咪点击",
  "Block Blast": "方块消除",
  "Color Lines": "彩球连线",
  "Bubble Shooter": "泡泡龙",
  "Ball Sort": "彩球分类",
  "Museum": "博物馆",
  "Nature": "自然",
  "Animals": "动物",
  "Modern Art": "现代艺术",
  "Cities": "城市",
  "Night Sky": "夜空",
  "Portraits": "肖像",
  "Still Life": "静物",
  "Scenes": "生活场景",
  "Color by Number": "数字填色",
  "Connect Colors": "彩色连线",
  "Snake": "贪吃蛇",
  "Mahjong": "麻将消除",
  "Klondike": "经典接龙",
  "Spider": "蜘蛛纸牌",
  "FreeCell": "空当接龙",
  "Pyramid": "金字塔纸牌",
  "TriPeaks": "三峰纸牌",
  "Durak": "杜拉克",
  "Thousand": "千分牌",
  "Hearts": "红心大战",
  "Sudoku": "数独",
  "Nonograms": "数织",
  "Memory": "记忆翻牌",
  "Minesweeper": "扫雷",
  "Battleship": "海战",
  "Dice Poker": "骰子扑克",
  "Checkers": "俄式跳棋",
  "Chess": "国际象棋",
  "Backgammon": "双陆棋",
  "Reversi": "黑白棋",
  "Connect Four": "四子棋",
  "Gomoku": "五子棋",
  "Go 9×9": "围棋 9×9",
  "Mill": "九子棋",
  "Kalah": "播棋",
  "Political Drama": "政治戏剧",
  "Murnau": "穆尔瑙",
  "Baby (Cradle)": "婴儿（摇篮）",
  "Dance Hall Bellevue [obverse]": "贝尔维尤舞厅（正面）",
  "The Visit - Couple and Newcomer": "来访者：一对情侣与新来者",
  "People by the Blue Lake": "蓝湖边的人们",
  "Still Life with Bottles and Fruit": "静物：瓶子与水果",
  "Red Path, St. Prex": "圣普雷的红色小径",
  "Frosty Day": "霜日",
  "Weasels at Play": "嬉戏的鼬鼠",
  "Siberian Dogs in the Snow": "雪中的西伯利亚犬",
  "Woman with a Cat": "抱猫的女子",
  "Cat and Kittens": "猫和小猫",
  "Head of a Dog": "狗的头像",
  "The Artist's Dog Flèche": "画家的爱犬弗莱什",
  "The Cat": "猫",
  "Tama, the Japanese Dog": "日本犬玉",
  "Tiger and Snake": "虎与蛇",
  "The White Horse": "白马",
  "The Square of Saint Mark's, Venice": "威尼斯圣马可广场",
  "Snow in New York": "纽约的雪",
  "The Houses of Parliament, Sunset": "日落时的国会大厦",
  "Paris, rue du Havre": "巴黎勒阿弗尔街",
  "Pont Neuf, Paris": "巴黎新桥",
  "Waterloo Bridge, London, at Dusk": "暮色中的伦敦滑铁卢桥",
  "Notre Dame de Paris": "巴黎圣母院",
  "Lake Albano, Sunset": "阿尔巴诺湖日落",
  "Sunset in the Woods": "林中日落",
  "Sunset on the River": "河上日落",
  "Sunset at Scheveningen:  A Fleet of Fishing Vessels at Anchor": "斯海弗宁恩的落日：停泊的渔船",
  "Keelmen Heaving in Coals by Moonlight": "月光下装煤的船工",
  "Moonlit Landscape with Bridge": "月光下的桥与风景",
  "Harvest Moon": "丰收之月",
  "The Haystack and the Moon": "干草堆与月亮",
  "The Japanese Footbridge": "日本桥",
  "Hillside Cottage": "山坡上的小屋",
  "Flowers in an Urn": "瓶花",
  "Entrance to the Grand Canal from the Molo, Venice": "从威尼斯码头望向大运河入口",
  "Girl with the Red Hat": "戴红帽的女孩",
  "American Flamingo": "美洲红鹳",
  "Roses": "玫瑰",
  "Arctic Hare": "北极兔",
  "Sudden Shower over Shin-Ōhashi Bridge and Atake": "大桥安宅骤雨",
  "Wheat Field with Cypresses": "有柏树的麦田",
  "By the Seashore": "海滨",
  "Still Life with Apples and a Pot of Primroses": "静物：苹果与一盆报春花",
  "Young Woman with a Water Pitcher": "持水壶的年轻女子",
  "Irises": "鸢尾花",
  "Boating": "泛舟",
  "The Love Song": "情歌",
  "Self-Portrait with a Straw Hat": "戴草帽的自画像",
  "Basket of Flowers": "花篮",
  "The Monet Family in Their Garden at Argenteuil": "阿让特伊花园里的莫奈一家",
  "Self-Portrait": "自画像",
  "Sunflowers": "向日葵",
  "A Woman Seated beside a Vase of Flowers": "坐在花瓶旁的女子",
  "Self-Portrait with Two Pupils": "与两名学生的自画像",
  "Shoes": "鞋子",
  "Study of a Young Woman": "年轻女子习作",
  "The Third-Class Carriage": "三等车厢",
  "Woman in a Riding Habit": "穿骑装的女子",
  "Young Lady in 1866": "1866 年的少女",
  "The Death of Socrates": "苏格拉底之死",
  "Under the Wave off Kanagawa": "神奈川冲浪里",
  "Four Seasons in One Head": "四季合一的头像",
  "Robert Delaunay": "罗伯特·德劳内",
  "Alexej von Jawlensky": "阿列克谢·冯·雅夫连斯基",
  "Gustav Klimt": "古斯塔夫·克林姆特",
  "Ernst Ludwig Kirchner": "恩斯特·路德维希·基希纳",
  "August Macke": "奥古斯特·马克",
  "Franz Marc": "弗朗茨·马尔克",
  "Auguste Renoir": "奥古斯特·雷诺阿",
  "American 19th Century": "19 世纪美国画家",
  "Henri de Toulouse-Lautrec": "亨利·德·图卢兹-洛特雷克",
  "Edouard Manet": "爱德华·马奈",
  "Eugène Delacroix": "欧仁·德拉克洛瓦",
  "John Constable": "约翰·康斯特布尔",
  "Canaletto": "卡纳莱托",
  "Robert Henri": "罗伯特·亨利",
  "Claude Monet": "克劳德·莫奈",
  "Jean Béraud": "让·贝罗",
  "Robert William Vonnoh": "罗伯特·威廉·沃诺",
  "George Inness": "乔治·英尼斯",
  "Charles-François Daubigny": "夏尔-弗朗索瓦·多比尼",
  "Hendrik Willem Mesdag": "亨德里克·威廉·梅斯达赫",
  "Joseph Mallord William Turner": "约瑟夫·马洛德·威廉·特纳",
  "Aert van der Neer": "阿尔特·范德内尔",
  "Jean-Charles Cazin": "让-夏尔·卡赞",
  "Helen Allingham": "海伦·阿林厄姆",
  "Jan van Huysum": "扬·范·海瑟姆",
  "Johannes Vermeer": "约翰内斯·维米尔",
  "Robert Havell, Jr., after John James Audubon": "小罗伯特·哈维尔，依约翰·詹姆斯·奥杜邦原作",
  "Vincent van Gogh": "文森特·梵高",
  "John James Audubon": "约翰·詹姆斯·奥杜邦",
  "Utagawa Hiroshige": "歌川广重",
  "Paul Cézanne": "保罗·塞尚",
  "Édouard Manet": "爱德华·马奈",
  "Edward Burne-Jones": "爱德华·伯恩-琼斯",
  "Rembrandt van Rijn": "伦勃朗·范·莱因",
  "Edgar Degas": "埃德加·德加",
  "Adélaïde Labille-Guiard": "阿德莱德·拉比耶-吉亚尔",
  "Honoré Daumier": "奥诺雷·杜米埃",
  "Gustave Courbet": "居斯塔夫·库尔贝",
  "Jacques Louis David": "雅克-路易·大卫",
  "Katsushika Hokusai": "葛饰北斋",
  "Giuseppe Arcimboldo": "朱塞佩·阿尔钦博托"
};

// ── neon.js ──
// Фишки и неоновые значки. Всё — SVG-строки; градиенты кристаллов лежат один раз
// в скрытом <svg> корня (SHARED_DEFS), поэтому строки можно кэшировать.
var NEON = { pk: '#ff6ad5', rd: '#ff3b5c', vi: '#b07cff', yl: '#ffd84a', mn: '#35f0b0', cy: '#4cc3ff', or: '#ff9a3c', wh: '#f4eefc' };
var PCOL = ['#ff6ad5', '#ff3b5c', '#b07cff', '#ffd84a', '#35f0b0', '#4cc3ff'];

function shade(hex, a) {
  var n = parseInt(hex.slice(1), 16), r = n >> 16, g = n >> 8 & 255, b = n & 255;
  var f = a < 0 ? 0 : 255, t = Math.abs(a);
  r = Math.round(r + (f - r) * t); g = Math.round(g + (f - g) * t); b = Math.round(b + (f - b) * t);
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}
function pts(P) { return P.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' '); }
function polyN(n, r, a0, cy) {
  var out = [];
  for (var i = 0; i < n; i++) { var a = (a0 + 360 * i / n) * Math.PI / 180; out.push([32 + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return out;
}
// Линия в духе темы. Неон: широкий полупрозрачный ореол, яркая линия, белая
// сердцевина. Светлая и тёмная: чистая линия с лёгкой заливкой (в светлой цвет
// чуть темнее, чтобы не терялся на белом).
function glow(m, c, w, fillOp, mode) {
  w = w || 2.3;
  mode = mode || TH();
  if (mode !== 'neon') {
    var cc = (mode === 'light' && c.charAt(0) === '#') ? shade(c, -.14) : c;
    return '<g fill="' + (fillOp ? cc : 'none') + '" fill-opacity="' + Math.min(1, (fillOp || 0) * 3.5).toFixed(2) + '" stroke="' + cc + '" stroke-width="' + (w * 1.1).toFixed(2) + '">' + m + '</g>';
  }
  return '<g fill="' + (fillOp ? c : 'none') + '" fill-opacity="' + (fillOp || 0) + '" stroke="' + c + '" stroke-opacity=".22" stroke-width="' + (w * 2.6) + '">' + m + '</g>' +
    '<g fill="none" stroke="' + c + '" stroke-width="' + w + '">' + m + '</g>' +
    '<g fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="' + (w * .3) + '">' + m + '</g>';
}
function svg64(inner, extra) { return '<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" stroke-linecap="round" stroke-linejoin="round"' + (extra || '') + '>' + inner + '</svg>'; }

// ── неон PUSYA: бантик, сердце, кошка, полумесяц, цветок, лапка ──
var BOWT = 'translate(32 33) scale(1.14) translate(-32 -34)';
var GEO = [
  [['body', '<path d="M31 30C23 17 6 15 6 28 7 41 22 40 31 34Z"/><path d="M33 30C41 17 58 15 58 28 57 41 42 40 33 34Z"/><path d="M29 34 20 55 26.5 52 30 57 33 38Z"/><path d="M35 34 44 55 37.5 52 34 57 31 38Z"/>'],
   ['line', '<path d="M11 26C16 23 23 26 28 31M53 26C48 23 41 26 36 31"/>'],
   ['acc', '<rect x="26.5" y="25.5" width="11" height="12" rx="4"/>']],
  [['body', '<path d="M32 56C14 44 5 34 6 23 7 13 15 8 22 9 27 10 30 13 32 17 34 13 37 10 42 9 49 8 57 13 58 23 59 34 50 44 32 56Z"/>']],
  [['body', '<path d="M10 43C8 33 10 24 14 18L13 5 25 13C29 12 35 12 39 13L51 5 50 18C54 24 56 33 54 43 50 54 41 58 32 58 23 58 14 54 10 43Z"/>'],
   ['acc2', '<path d="M16 16 16.5 9 22 13.5Z M48 16 47.5 9 42 13.5Z"/>'],
   ['acc', '<path d="M17 36C19 31 25 31 27 35 25 39 19 40 17 36Z M47 36C45 31 39 31 37 35 39 39 45 40 47 36Z"/>'],
   ['acc2', '<path d="M30.3 43.5h3.4L32 45.6Z"/>']],
  [['body', '<path d="M37 5.5A27 27 0 1 0 59 37 20 20 0 1 1 37 5.5Z"/>'],
   ['acc', '<path d="M47 13l1.6 4.4 4.4 1.6-4.4 1.6-1.6 4.4-1.6-4.4-4.4-1.6 4.4-1.6z"/>']],
  [['body', [0, 1, 2, 3, 4].map(function (i) { return '<ellipse cx="32" cy="17" rx="10" ry="14" transform="rotate(' + (i * 72) + ' 32 33)"/>'; }).join('')],
   ['line', [0, 1, 2, 3, 4].map(function (i) { return '<path d="M32 25V11" transform="rotate(' + (i * 72) + ' 32 33)"/>'; }).join('')],
   ['acc', '<circle cx="32" cy="33" r="7"/>']],
  [['body', [[15, 27], [25, 16], [39, 16], [49, 27]].map(function (p) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="7.5"/>'; }).join('') + '<path d="M32 30c11 0 19 9 19 18 0 7-6 10-11 9-4-1-6-3-8-3s-4 2-8 3c-5 1-11-2-11-9 0-9 8-18 19-18z"/>'],
   ['acc', [[15, 28], [25, 17], [39, 17], [49, 28]].map(function (p) { return '<ellipse cx="' + p[0] + '" cy="' + p[1] + '" rx="3.4" ry="3.9"/>'; }).join('') + '<path d="M32 38c6 0 10 5 10 9 0 3-3 5-6 4-2-1-3-2-4-2s-2 1-4 2c-3 1-6-1-6-4 0-4 4-9 10-9z"/>']]
];
var NACC = { 2: '#ffe14d', 4: '#ffe14d' };
function neonPiece(t) {
  var c = PCOL[t], out = '';
  GEO[t].forEach(function (l) {
    var r = l[0], m = l[1], main = r === 'body';
    var col = r === 'acc' ? (NACC[t] || c) : c;
    out += '<g fill="' + (main ? col : 'none') + '" fill-opacity=".12" stroke="' + col + '" stroke-opacity=".22" stroke-width="' + (main ? 6 : 4) + '">' + m + '</g>';
    out += '<g fill="none" stroke="' + col + '" stroke-width="' + (main ? 2.3 : 1.6) + '">' + m + '</g>';
    if (main) out += '<g fill="none" stroke="#fff" stroke-opacity=".7" stroke-width=".7">' + m + '</g>';
  });
  return svg64(t === 0 ? '<g transform="' + BOWT + '">' + out + '</g>' : out);
}

// ── кристаллы ──
var GEMS = [
  { c: '#ef3b55', pts: [[18, 5], [46, 5], [57, 16], [57, 48], [46, 59], [18, 59], [7, 48], [7, 16]] },
  { c: '#2f80ff', pts: polyN(12, 27, -75, 32) },
  { c: '#1fc27a', pts: polyN(6, 28, -90, 32) },
  { c: '#ffbb1a', pts: [[32, 4], [61, 56], [3, 56]] },
  { c: '#a64ff2', pts: [[32, 3], [59, 32], [32, 61], [5, 32]] },
  { c: '#2fcfe6', pts: polyN(5, 29, -90, 34) }
];
var GEM_COL = GEMS.map(function (g) { return g.c; });
function SHARED_DEFS() {
  return ['#ef4054', '#f7a325', '#f2d23a', '#2fbf71', '#2fc6d6', '#3b82f6', '#a259f0'].map(function (c, i) { return '<radialGradient id="pgBall' + i + '" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="' + shade(c, .55) + '"/><stop offset=".55" stop-color="' + c + '"/><stop offset="1" stop-color="' + shade(c, -.35) + '"/></radialGradient>'; }).join('') + '<radialGradient id="pgSB" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#6a6470"/><stop offset=".5" stop-color="#2a2530"/><stop offset="1" stop-color="#0d0a10"/></radialGradient><radialGradient id="pgSW" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset=".7" stop-color="#efebe6"/><stop offset="1" stop-color="#cfc7bd"/></radialGradient>' + '<radialGradient id="pgDW" cx=".4" cy=".32" r=".75"><stop offset="0" stop-color="#ffffff"/><stop offset=".7" stop-color="#f3ebe3"/><stop offset="1" stop-color="#dccdbf"/></radialGradient>' +
    '<radialGradient id="pgDB" cx=".4" cy=".32" r=".75"><stop offset="0" stop-color="#6e5566"/><stop offset=".6" stop-color="#3d2b38"/><stop offset="1" stop-color="#241822"/></radialGradient>' +
    GEMS.map(function (g, t) {
    return '<linearGradient id="pgG' + t + 'b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + shade(g.c, .25) + '"/><stop offset="1" stop-color="' + shade(g.c, -.4) + '"/></linearGradient>' +
      '<linearGradient id="pgG' + t + 't" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + shade(g.c, .6) + '"/><stop offset=".6" stop-color="' + shade(g.c, .15) + '"/><stop offset="1" stop-color="' + g.c + '"/></linearGradient>';
  }).join('');
}
function face(x, y, k, ink) {
  return '<g transform="translate(' + x + ' ' + y + ') scale(' + k + ')">' +
    '<ellipse cx="-7" cy="0" rx="2.7" ry="3.3" fill="' + ink + '"/><ellipse cx="7" cy="0" rx="2.7" ry="3.3" fill="' + ink + '"/>' +
    '<circle cx="-6.1" cy="-1.3" r="1" fill="#fff"/><circle cx="7.9" cy="-1.3" r="1" fill="#fff"/>' +
    '<ellipse cx="-12" cy="5" rx="3.6" ry="2.1" fill="#ff5f95" opacity=".5"/><ellipse cx="12" cy="5" rx="3.6" ry="2.1" fill="#ff5f95" opacity=".5"/>' +
    '<path d="M-3 4q1.5 2 3 0q1.5 2 3 0" stroke="' + ink + '" stroke-width="1.6" fill="none" stroke-linecap="round"/></g>';
}
function gemPiece(t, withFace) {
  var g = GEMS[t], P = g.pts, n = P.length;
  var cx = 0, cy = 0; P.forEach(function (p) { cx += p[0]; cy += p[1]; }); cx /= n; cy /= n;
  var T = P.map(function (p) { return [cx + (p[0] - cx) * .52, cy + (p[1] - cy) * .52]; });
  var s = '<polygon points="' + pts(P) + '" fill="url(#pgG' + t + 'b)"/>';
  for (var i = 0; i < n; i++) {
    var j = (i + 1) % n, mx = (P[i][0] + P[j][0]) / 2 - cx, my = (P[i][1] + P[j][1]) / 2 - cy;
    var a = Math.atan2(my, mx), d = Math.cos(a) * -.6 + Math.sin(a) * -.8;
    var fill = d > 0 ? 'rgba(255,255,255,' + (.5 * d).toFixed(2) + ')' : 'rgba(0,0,0,' + (.32 * -d).toFixed(2) + ')';
    s += '<polygon points="' + pts([P[i], P[j], T[j], T[i]]) + '" fill="' + fill + '" stroke="rgba(255,255,255,.18)" stroke-width=".6"/>';
  }
  s += '<polygon points="' + pts(P) + '" fill="none" stroke="' + shade(g.c, -.55) + '" stroke-width="1.6" stroke-linejoin="round"/>';
  s += '<polygon points="' + pts(T) + '" fill="url(#pgG' + t + 't)" stroke="rgba(255,255,255,.55)" stroke-width=".8" stroke-linejoin="round"/>';
  s += '<ellipse cx="' + (cx - 6) + '" cy="' + (cy - 6) + '" rx="6" ry="2.6" transform="rotate(-35 ' + (cx - 6) + ' ' + (cy - 6) + ')" fill="#fff" opacity=".75"/>';
  s += '<path d="M' + (cx + 9) + ' ' + (cy - 12) + 'l1.2 3.3 3.3 1.2-3.3 1.2-1.2 3.3-1.2-3.3-3.3-1.2 3.3-1.2z" fill="#fff" opacity=".9"/>';
  if (withFace) s += face(cx, cy + 3, .62, '#241526');
  return svg64(s);
}
var PCACHE = {};
function pieceSVG(skin, t) {
  var k = skin + t;
  if (!PCACHE[k]) PCACHE[k] = skin === 'gems' ? gemPiece(t) : skin === 'faces' ? gemPiece(t, true) : neonPiece(t);
  return PCACHE[k];
}
function pieceColor(skin, t) { return t < 0 ? '#ffffff' : (skin === 'neon' ? PCOL[t] : GEM_COL[t]); }

// ── бонусы три в ряд ──
var CBOMB = (function () {
  var s = '';
  for (var i = 0; i < 6; i++) {
    var a1 = (i * 60 - 90) * Math.PI / 180, a2 = (i * 60 - 40) * Math.PI / 180;
    var m = '<path d="M' + (32 + 24 * Math.cos(a1)).toFixed(1) + ' ' + (32 + 24 * Math.sin(a1)).toFixed(1) + 'A24 24 0 0 1 ' + (32 + 24 * Math.cos(a2)).toFixed(1) + ' ' + (32 + 24 * Math.sin(a2)).toFixed(1) + '"/>';
    s += glow(m, PCOL[i], 2.6, 0, 'neon');
  }
  s += glow('<path d="M32 18l3.5 10.5L46 32l-10.5 3.5L32 46l-3.5-10.5L18 32l10.5-3.5z"/>', '#ffffff', 2, .25, 'neon');
  return svg64('<g class="pg-spin" style="transform-origin:32px 32px">' + s + '</g>');
})();
function specialSVG(sp, c) {
  if (sp === 'h' || sp === 'v') {
    var m = '<path d="M5 32h54M11 26l-6 6 6 6M53 26l6 6-6 6"/>';
    var g = glow(m, c || '#fff', 4, 0, 'neon') + '<g fill="none" stroke="#fff" stroke-width="2">' + m + '</g>';
    return '<svg class="pg-sp" viewBox="0 0 64 64" stroke-linecap="round" stroke-linejoin="round">' + (sp === 'v' ? '<g transform="rotate(90 32 32)">' + g + '</g>' : g) + '</svg>';
  }
  if (sp === 'b') return '<svg class="pg-sp" viewBox="0 0 64 64"><g class="pg-spin" style="transform-origin:32px 32px">' + glow('<circle cx="32" cy="32" r="29" stroke-dasharray="9 7"/>', c || '#fff', 2.2, 0, 'neon') + '</g></svg>';
  return '';
}

// ── шашка/фишка для шашек и нард ──
// side 1 — светлые (в неоне голубые), side -1 — тёмные (в неоне розовые)
function discSVG(side, king) { return skDisc(side, king, ST()); }
function discSVGold(side, king) {
  if (TH() === 'neon') {
    var c = side > 0 ? NEON.cy : NEON.pk;
    return svg64(glow('<circle cx="32" cy="32" r="23"/>', c, 2.6, .14, 'neon') + (king ? glow('<path d="M20 39l-2-15 8 6 6-10 6 10 8-6-2 15z"/>', NEON.yl, 1.8, .2, 'neon') : glow('<circle cx="32" cy="32" r="13"/>', c, 1.5, 0, 'neon')));
  }
  var w = side > 0, ring = w ? 'rgba(120,90,70,.22)' : 'rgba(255,255,255,.13)';
  return svg64('<circle cx="32" cy="34" r="27" fill="rgba(0,0,0,.22)"/><circle cx="32" cy="31" r="27" fill="url(#' + (w ? 'pgDW' : 'pgDB') + ')" stroke="' + (w ? '#b9a898' : '#160f15') + '" stroke-width="1.5"/>' +
    '<circle cx="32" cy="31" r="19" fill="none" stroke="' + ring + '" stroke-width="2"/><circle cx="32" cy="31" r="11" fill="none" stroke="' + ring + '" stroke-width="2"/>' +
    (king ? '<path d="M19 39l-2-15 8 6 7-11 7 11 8-6-2 15z" fill="#f2b33d" stroke="#b47a12" stroke-width="1.5" stroke-linejoin="round"/>' : ''));
}

// ── шахматные фигуры (рамка 45×45) ──
var CHESS_PATH = {
  p: '<path d="M22.5 9a4.5 4.5 0 0 0-2.7 8.1C17.6 18.4 16 20.6 16 23c0 1.6.7 3 1.8 4C15.4 28.6 13 32.5 12.5 36h20c-.5-3.5-2.9-7.4-5.3-9 1.1-1 1.8-2.4 1.8-4 0-2.4-1.6-4.6-3.8-5.9A4.5 4.5 0 0 0 22.5 9z"/><path d="M11 36h23v3.5H11z"/>',
  r: '<path d="M11 39.5h23V36H11z"/><path d="M13.5 36l1.5-4h15l1.5 4z"/><path d="M15.5 32l1-13h12l1 13z"/><path d="M13 19l-.5-7h4v2.5h3.5V12h5v2.5h3.5V12h4l-.5 7z"/>',
  n: '<path d="M14 39.5h20c0-7-1.8-11.5-3.4-14.6 2-2.3 3-4.6 2.5-8C32.5 11 27.5 7.5 21.5 8l-1.8-2.5-1.6 3.3c-2.2 1-3.7 3-4.7 5.7-.9 2.4-3 4.1-3.6 6.2-.4 2 1.4 3.3 3 2.7l3.2-1.6c1.6-.6 3.1-1.1 4.2-2.2-.6 4.5-4.4 6.6-6 10.4-.8 2-1 4.4-.2 9.5z"/><path d="M12 39.5h24"/>',
  b: '<path d="M22.5 8.5c-5 4-8 8.5-8 13 0 3 1.6 5 4 6l-1 3.5h10l-1-3.5c2.4-1 4-3 4-6 0-4.5-3-9-8-13z"/><circle cx="22.5" cy="6.8" r="2.2"/><path d="M14 35h17l1 4.5H13z"/><path d="M22.5 15v6.5M19.3 18.2h6.4"/>',
  q: '<path d="M12 39.5h21l-1-4H13z"/><path d="M13 35.5h19l2.5-17-6 8.5-2.5-11-3.5 10.5-3.5-10.5-2.5 11-6-8.5z"/><circle cx="10.5" cy="17" r="2.2"/><circle cx="17" cy="13.5" r="2.2"/><circle cx="22.5" cy="12.3" r="2.2"/><circle cx="28" cy="13.5" r="2.2"/><circle cx="34.5" cy="17" r="2.2"/>',
  k: '<path d="M21 4.5h3v3h3v3h-3v4h-3v-4h-3v-3h3z"/><path d="M22.5 17c-2-2.5-5-4-8-3-3.5 1-4.5 5-3 8.5 1.5 3.5 4 6 4.5 10.5h13c.5-4.5 3-7 4.5-10.5 1.5-3.5.5-7.5-3-8.5-3-1-6 .5-8 3z"/><path d="M13 33h19v2.5H13zM11 36h23v3.5H11z"/>'
};
function chessSVG(type, white) { return skChess(type, white, ST()); }
function chessSVGold(type, white) {
  var p = CHESS_PATH[type];
  if (TH() === 'neon') return '<svg viewBox="-2 -2 49 49" stroke-linecap="round" stroke-linejoin="round">' + glow(p, white ? NEON.cy : NEON.pk, 1.5, .12, 'neon') + '</svg>';
  return '<svg viewBox="-2 -2 49 49" stroke-linecap="round" stroke-linejoin="round"><g transform="translate(0 1.2)" fill="rgba(0,0,0,.18)">' + p + '</g>' +
    '<g fill="' + (white ? '#fffdf9' : '#33283a') + '" stroke="' + (white ? '#3a2e40' : '#140e17') + '" stroke-width="1.5">' + p + '</g></svg>';
}

// ── значки игр для меню ──
function nest(svg, x, y, s) { return svg.replace('<svg ', '<svg x="' + x + '" y="' + y + '" width="' + s + '" height="' + s + '" '); }
function iconPiece(t) { return TH() === 'neon' ? neonPiece(t) : gemPiece(t); }
var GAME_ICONS = {
  match3: function () { return svg64(nest(iconPiece(1), 2, 2, 30) + nest(iconPiece(2), 32, 2, 30) + nest(iconPiece(3), 2, 32, 30) + nest(iconPiece(5), 32, 32, 30), ' style="overflow:visible"'); },
  g2048: function () {
    var neon = TH() === 'neon';
    return svg64(glow('<rect x="5" y="9" width="54" height="46" rx="10"/>', NEON.yl, 2.2, neon ? 0 : .3) +
      '<text x="32" y="39" text-anchor="middle" font-size="19" font-weight="900" font-family="-apple-system,Segoe UI,sans-serif" fill="' + (neon ? NEON.yl : '#fff') + '"' + (neon ? ' stroke="' + NEON.yl + '" stroke-opacity=".3" stroke-width="4" paint-order="stroke"' : '') + '>2048</text>');
  },
  mines: function () {
    return svg64(glow('<circle cx="30" cy="36" r="17"/><path d="M42 24l6-6M47 13v-3M53 19h3M51 14l2-2"/><path d="M22 32a8 8 0 0 1 6-6"/>', NEON.cy, 2.4, .1) +
      glow('<path d="M48 16l1.2 1.2"/>', NEON.yl, 3));
  },
  klondike: function () {
    return svg64('<g transform="rotate(-12 26 36)">' + glow('<rect x="8" y="14" width="28" height="40" rx="5"/>', NEON.cy, 2, .05) + glow(SUIT_PATH[0], NEON.cy, 1.6, .15).replace(/<g /g, '<g transform="translate(13 25) scale(.75)" ') + '</g>' +
      '<g transform="rotate(10 40 34)">' + glow('<rect x="28" y="12" width="28" height="40" rx="5"/>', NEON.pk, 2, .05) + glow(SUIT_PATH[1], NEON.pk, 1.6, .15).replace(/<g /g, '<g transform="translate(33 23) scale(.75)" ') + '</g>');
  },
  checkers: function () {
    return svg64(glow('<ellipse cx="24" cy="40" rx="17" ry="7"/><path d="M7 40v-6M41 40v-6"/><ellipse cx="24" cy="34" rx="17" ry="7"/>', NEON.mn, 2.2, .1) +
      glow('<ellipse cx="42" cy="26" rx="16" ry="6.5"/><path d="M26 26v-6M58 26v-6"/><ellipse cx="42" cy="20" rx="16" ry="6.5"/>', NEON.pk, 2.2, .1) +
      glow('<path d="M36 19l2-4 4 3 4-3 2 4"/>', NEON.yl, 1.6));
  },
  lines: function () {
    var b = function (x, y, c) { return glow('<circle cx="' + x + '" cy="' + y + '" r="7.5"/>', c, 2, .45); };
    return svg64(glow('<rect x="5" y="5" width="54" height="54" rx="8"/><path d="M23 5v54M41 5v54M5 23h54M5 41h54"/>', NEON.vi, 1.2, .03) + b(14, 50, NEON.rd) + b(32, 32, NEON.yl) + b(50, 14, NEON.mn) + b(14, 14, NEON.cy) + b(50, 50, NEON.pk));
  },
  pyramid: function () {
    var c = function (x, y, col) { return glow('<rect x="' + x + '" y="' + y + '" width="14" height="19" rx="3"/>', col, 1.6, .12); };
    return svg64(c(25, 6, NEON.yl) + c(17, 22, NEON.pk) + c(33, 22, NEON.cy) + c(9, 38, NEON.cy) + c(25, 38, NEON.yl) + c(41, 38, NEON.pk));
  },
  memory: function () {
    return svg64('<g transform="rotate(-10 22 34)">' + glow('<rect x="6" y="14" width="30" height="38" rx="5"/>', NEON.pk, 2, .08) + glow('<path d="M21 41c-6-4.5-8.5-7.5-8.5-11a4.3 4.3 0 0 1 8.5-1 4.3 4.3 0 0 1 8.5 1c0 3.5-2.5 6.5-8.5 11z"/>', NEON.rd, 1.6, .35) + '</g>' +
      '<g transform="rotate(10 44 30)">' + glow('<rect x="30" y="10" width="30" height="38" rx="5"/>', NEON.vi, 2, .2) + glow('<path d="M40 24a5 5 0 1 1 7 4.5c-1.5.7-2 1.7-2 3.5M45 37h.1"/>', NEON.vi, 2) + '</g>');
  },
  dicepoker: function () {
    var d = function (x, y, r, col, pips) { return '<g transform="rotate(' + r + ' ' + (x + 13) + ' ' + (y + 13) + ')">' + glow('<rect x="' + x + '" y="' + y + '" width="26" height="26" rx="6"/>', col, 2, .08) + glow(pips.map(function (p) { return '<path d="M' + (x + p[0]) + ' ' + (y + p[1]) + 'h.1"/>'; }).join(''), col, 3.4) + '</g>'; };
    return svg64(d(6, 26, -14, NEON.rd, [[7, 7], [13, 13], [19, 19]]) + d(32, 12, 12, NEON.cy, [[7, 7], [19, 7], [7, 19], [19, 19], [13, 13]]));
  },
  kalah: function () {
    var pits = ''; for (var i = 0; i < 4; i++) pits += '<circle cx="' + (20 + i * 8) + '" cy="26" r="3"/><circle cx="' + (20 + i * 8) + '" cy="38" r="3"/>';
    return svg64(glow('<rect x="4" y="16" width="56" height="32" rx="16"/><rect x="8" y="21" width="7" height="22" rx="3.5"/><rect x="49" y="21" width="7" height="22" rx="3.5"/>', NEON.mn, 2, .06) + glow(pits, NEON.yl, 1.6, .4));
  },
  thousand: function () {
    var c = function (r, col, s) { return '<g transform="rotate(' + r + ' 32 54)">' + glow('<rect x="20" y="12" width="24" height="34" rx="4"/>', col, 1.8, .06) + glow(SUIT_PATH[s], col, 1.3, .3).replace(/<g /g, '<g transform="translate(24 16) scale(.65)" ') + '</g>'; };
    return svg64(c(-22, NEON.cy, 0) + c(0, NEON.rd, 1) + c(22, NEON.yl, 3));
  },
  durak: function () {
    var c = function (x, r, col, s) { return '<g transform="rotate(' + r + ' ' + (x + 12) + ' 50)">' + glow('<rect x="' + x + '" y="14" width="24" height="34" rx="4"/>', col, 1.8, .06) + glow(SUIT_PATH[s], col, 1.3, .3).replace(/<g /g, '<g transform="translate(' + (x + 4) + ' 19) scale(.65)" ') + '</g>'; };
    return svg64(c(10, -12, NEON.cy, 3) + c(28, 10, NEON.rd, 2) + glow('<path d="M44 12l6-4M46 18l7 1"/>', NEON.yl, 2));
  },
  tripeaks: function () {
    var c = function (x, y, col) { return glow('<rect x="' + x + '" y="' + y + '" width="11" height="15" rx="2.5"/>', col, 1.5, .12); };
    return svg64(c(6, 8, NEON.mn) + c(26.5, 8, NEON.mn) + c(47, 8, NEON.mn) + c(1, 26, NEON.cy) + c(13, 26, NEON.cy) + c(26.5, 26, NEON.cy) + c(40, 26, NEON.cy) + c(52, 26, NEON.cy) + c(26.5, 46, NEON.yl));
  },
  flow: function () {
    return svg64(glow('<rect x="5" y="5" width="54" height="54" rx="8"/>', NEON.vi, 1.2, .03) +
      glow('<path d="M14 14H50V30"/>', NEON.rd, 4.5) + glow('<path d="M14 32V50H46"/>', NEON.cy, 4.5) +
      glow('<circle cx="14" cy="14" r="5"/><circle cx="50" cy="30" r="5"/>', NEON.rd, 1.5, .3) + glow('<circle cx="14" cy="32" r="5"/><circle cx="46" cy="50" r="5"/>', NEON.cy, 1.5, .3));
  },
  bubbles: function () {
    var b = function (x, y, c) { return glow('<circle cx="' + x + '" cy="' + y + '" r="7"/>', c, 1.8, .4); };
    return svg64(b(12, 12, NEON.rd) + b(27, 12, NEON.yl) + b(42, 12, NEON.mn) + b(19.5, 25, NEON.cy) + b(34.5, 25, NEON.rd) + b(49.5, 25, NEON.vi) + glow('<path d="M32 58l0-14"/><path d="M32 44l-3 4M32 44l3 4"/>', NEON.pk, 2) + b(32, 51, NEON.pk));
  },
  gomoku: function () {
    var lines = ''; for (var k = 0; k < 5; k++) lines += '<path d="M' + (10 + k * 11) + ' 8V56M8 ' + (10 + k * 11) + 'H56"/>';
    var st = function (x, y, c) { return glow('<circle cx="' + x + '" cy="' + y + '" r="4.6"/>', c, 1.6, .5); };
    return svg64(glow(lines, NEON.cy, .8) + st(10, 54, NEON.pk) + st(21, 43, NEON.pk) + st(32, 32, NEON.pk) + st(43, 21, NEON.pk) + st(54, 10, NEON.pk) + st(21, 21, NEON.cy) + st(43, 43, NEON.cy));
  },
  hearts: function () {
    return svg64(glow('<path d="M32 54C16 43 8 35 8 25 8 17 14 12 21 12c5 0 9 3 11 7 2-4 6-7 11-7 7 0 13 5 13 13 0 10-8 18-24 29z"/>', NEON.rd, 2.4, .15) + glow(SUIT_PATH[0], NEON.vi, 1.4, .3).replace(/<g /g, '<g transform="translate(22 20) scale(.85)" '));
  },
  freecell: function () {
    var c = function (x, col, s) { return glow('<rect x="' + x + '" y="20" width="16" height="23" rx="3"/>', col, 1.6, .06) + glow(SUIT_PATH[s], col, 1.1, .3).replace(/<g /g, '<g transform="translate(' + (x + 3) + ' 25) scale(.42)" '); };
    return svg64(glow('<rect x="6" y="6" width="22" height="10" rx="3"/><rect x="36" y="6" width="22" height="10" rx="3"/>', NEON.mn, 1.6, .05) + c(6, NEON.cy, 0) + c(24, NEON.rd, 1) + c(42, NEON.cy, 3) + glow('<path d="M14 48v8M32 48v8M50 48v8"/>', NEON.vi, 2));
  },
  mahjong: function () {
    var t = function (x, y, inner, col) { return glow('<rect x="' + x + '" y="' + y + '" width="20" height="26" rx="4"/>', NEON.yl, 1.6, .06) + glow(inner, col, 1.6, .35); };
    return svg64(t(8, 20, '<circle cx="18" cy="33" r="5"/>', NEON.cy) + t(36, 20, '<path d="M46 26v14"/>', NEON.mn) + t(22, 8, '<rect x="27" y="14" width="10" height="14" rx="2"/>', NEON.rd));
  },
  reversi: function () {
    var d = function (x, y, c) { return glow('<circle cx="' + x + '" cy="' + y + '" r="10"/>', c, 2, .45); };
    return svg64(glow('<rect x="5" y="5" width="54" height="54" rx="6"/><path d="M32 5v54M5 32h54"/>', NEON.mn, 1.2, .04) + d(18.5, 18.5, NEON.pk) + d(45.5, 45.5, NEON.pk) + d(45.5, 18.5, NEON.cy) + d(18.5, 45.5, NEON.cy));
  },
  four: function () {
    var h = ''; for (var r = 0; r < 3; r++) for (var c = 0; c < 4; c++) h += '<circle cx="' + (14 + c * 12) + '" cy="' + (22 + r * 12) + '" r="4.5"/>';
    return svg64(glow('<rect x="5" y="12" width="54" height="40" rx="6"/>', NEON.vi, 1.8, .08) + glow(h, NEON.vi, 1) + glow('<circle cx="14" cy="46" r="4.5"/><circle cx="26" cy="34" r="4.5"/><circle cx="38" cy="22" r="4.5"/>', NEON.yl, 1.6, .7) + glow('<circle cx="26" cy="46" r="4.5"/><circle cx="38" cy="46" r="4.5"/>', NEON.rd, 1.6, .7));
  },
  battleship: function () {
    return svg64(glow('<path d="M8 38h48l-8 12H16z"/><path d="M20 38V28h20v10M28 28v-8h8v8"/><path d="M44 30l6-10"/>', NEON.cy, 2, .12) + glow('<path d="M6 56c5-3 9 3 13 0s9 3 13 0 9 3 13 0 9 3 13 0"/>', NEON.vi, 1.8) + glow('<circle cx="52" cy="14" r="4"/><path d="M52 6v3M52 19v3M44 14h3M57 14h3"/>', NEON.rd, 1.6, .4));
  },
  clicker: function () {
    var out = ''; GEO[2].forEach(function (l) { out += glow(l[1], l[0] === 'acc' ? NEON.yl : NEON.pk, l[0] === 'body' ? 2.4 : 1.6, l[0] === 'body' ? .15 : .5); });
    return svg64('<g transform="translate(6 6) scale(.82)">' + out + '</g>' + glow('<path d="M50 44l2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.5z"/>', NEON.yl, 1.4, .6));
  },
  mill: function () {
    return svg64(glow('<rect x="6" y="6" width="52" height="52"/><rect x="16" y="16" width="32" height="32"/><rect x="26" y="26" width="12" height="12"/><path d="M32 6v20M32 38v20M6 32h20M38 32h20"/>', NEON.or, 1.6, 0) +
      glow('<circle cx="6" cy="6" r="4.5"/><circle cx="32" cy="6" r="4.5"/><circle cx="58" cy="6" r="4.5"/>', NEON.pk, 1.6, .7) + glow('<circle cx="16" cy="48" r="4.5"/><circle cx="48" cy="48" r="4.5"/>', NEON.cy, 1.6, .7));
  },
  go: function () {
    var l = ''; for (var k = 0; k < 5; k++) l += '<path d="M' + (10 + k * 11) + ' 8V56M8 ' + (10 + k * 11) + 'H56"/>';
    var s = function (x, y, c) { return glow('<circle cx="' + x + '" cy="' + y + '" r="5"/>', c, 1.6, .7); };
    return svg64(glow(l, NEON.vi, .8) + s(21, 21, NEON.pk) + s(32, 21, NEON.pk) + s(21, 32, NEON.pk) + s(32, 32, NEON.cy) + s(43, 32, NEON.cy) + s(32, 43, NEON.cy));
  },
  coloring: function () {
    return svg64(glow('<path d="M32 9C19 9 10 18 10 32s11 23 24 23c6 0 7-5 5-9s1-8 7-8h4c5 0 5-5 4-10C52 16 43 9 32 9Z"/>', NEON.pk, 2.4, .11) +
      '<circle cx="23" cy="27" r="3" fill="' + NEON.cy + '"/><circle cx="32" cy="20" r="3" fill="' + NEON.yl + '"/><circle cx="42" cy="24" r="3" fill="' + NEON.mn + '"/>');
  },
  nonogram: function () {
    var sq = ''; [[2, 1], [3, 1], [1, 2], [2, 2], [3, 2], [4, 2], [2, 3], [3, 3]].forEach(function (p) { sq += '<rect x="' + (14 + p[0] * 10) + '" y="' + (14 + p[1] * 10) + '" width="8" height="8" rx="1.5"/>'; });
    return svg64(glow('<rect x="14" y="14" width="46" height="46" rx="4"/>', NEON.mn, 1.4, .03) + glow(sq, NEON.mn, 1.2, .8) +
      '<g font-family="-apple-system,Segoe UI,sans-serif" font-weight="800" font-size="8" fill="' + (TH() === 'neon' ? NEON.yl : shade(NEON.yl, -.3)) + '"><text x="4" y="31">2</text><text x="4" y="41">4</text><text x="34" y="10">3</text><text x="44" y="10">3</text></g>');
  },
  sort: function () {
    var t = function (x, cols) { return glow('<path d="M' + x + ' 8v40a7 7 0 0 0 14 0V8"/>', NEON.cy, 1.6, .03) + cols.map(function (c, i) { return glow('<circle cx="' + (x + 7) + '" cy="' + (48 - i * 12) + '" r="5"/>', c, 1.4, .7); }).join(''); };
    return svg64(t(6, [NEON.rd, NEON.yl, NEON.rd]) + t(25, [NEON.yl, NEON.mn]) + t(44, [NEON.mn, NEON.rd, NEON.yl]));
  },
  snake: function () {
    return svg64(glow('<path d="M10 50c0-10 12-10 14-2s14 8 14-2-12-12-12-22 12-12 20-8"/>', NEON.mn, 6, 0) + glow('<circle cx="47" cy="16" r="1.5"/>', '#ffffff', 2) + glow('<circle cx="52" cy="44" r="4.5"/>', NEON.rd, 1.6, .7));
  },
  spider: function () {
    return svg64(glow('<rect x="10" y="10" width="34" height="46" rx="5"/>', NEON.vi, 2, .05) +
      glow('<circle cx="40" cy="27" r="5"/><ellipse cx="40" cy="39" rx="7" ry="8"/><path d="M33 33l-8-5-3-7M33 38l-9 1-4 6M34 44l-6 6-1 6M47 33l8-5 3-7M47 38l9 1 4 6M46 44l6 6 1 6"/>', NEON.pk, 2, .25));
  },
  chess: function () {
    return svg64('<g transform="translate(2 8) scale(1.05)">' + glow(CHESS_PATH.n, NEON.cy, 1.7, .12) + '</g><g transform="translate(26 18) scale(.85)">' + glow(CHESS_PATH.p, NEON.pk, 1.7, .12) + '</g>');
  },
  backgammon: function () {
    return svg64(glow('<rect x="5" y="9" width="54" height="46" rx="5"/><path d="M32 9v46"/>', NEON.or, 2, .04) +
      glow('<path d="M9 12l3 15 3-15M17 12l3 15 3-15M41 12l3 15 3-15M49 12l3 15 3-15"/>', NEON.pk, 1.6) +
      glow('<path d="M9 52l3-15 3 15M17 52l3-15 3 15M41 52l3-15 3 15M49 52l3-15 3 15"/>', NEON.cy, 1.6) +
      glow('<rect x="24" y="24" width="16" height="16" rx="4"/>', NEON.yl, 2, .2) + glow('<path d="M29 29h.1M35 35h.1M32 32h.1"/>', NEON.yl, 2.6));
  },
  sudoku: function () {
    var neon = TH() === 'neon', c = neon ? NEON.mn : shade(NEON.mn, -.25);
    return svg64(glow('<rect x="6" y="6" width="52" height="52" rx="6"/><path d="M23.3 6v52M40.6 6v52M6 23.3h52M6 40.6h52"/>', NEON.mn, 2, .05) +
      '<g font-family="-apple-system,Segoe UI,sans-serif" font-weight="900" font-size="13" text-anchor="middle" fill="' + c + '"><text x="14.7" y="19.5">5</text><text x="32" y="37">3</text><text x="49.3" y="54">8</text><text x="49.3" y="19.5">1</text></g>');
  },
  blocks: function () {
    var sq = function (x, y, c) { return glow('<rect x="' + x + '" y="' + y + '" width="15" height="15" rx="3.5"/>', c, 1.8, .3); };
    return svg64(sq(8, 8, NEON.cy) + sq(25, 8, NEON.cy) + sq(25, 25, NEON.cy) + sq(42, 25, NEON.mn) + sq(42, 42, NEON.mn) + sq(8, 42, NEON.pk) + sq(25, 42, NEON.pk));
  }
};
// масти: пики, червы, бубны, трефы (рамка 24×24)
var SUIT_PATH = [
  '<path d="M12 2.5C9 7 3.5 9.8 3.5 14.2a4.3 4.3 0 0 0 7.6 2.7L10 21.5h4l-1.1-4.6a4.3 4.3 0 0 0 7.6-2.7C20.5 9.8 15 7 12 2.5z"/>',
  '<path d="M12 20.5C5.5 15.3 2.5 12 2.5 8.3a4.8 4.8 0 0 1 9.5-1 4.8 4.8 0 0 1 9.5 1c0 3.7-3 7-9.5 12.2z"/>',
  '<path d="M12 2.5l7.5 9.5-7.5 9.5-7.5-9.5z"/>',
  '<path d="M12 3a4 4 0 0 1 3.7 5.6A4 4 0 1 1 13.2 16l1 5.5h-4.4l1-5.5a4 4 0 1 1-2.5-7.4A4 4 0 0 1 12 3z"/>'
];

// ── skins.js ──
// Стили фигур: 'classic' — классика, 'faces' — с мордашками, 'neon' — неон.
// Каждая функция возвращает SVG/HTML для одной фигуры; фон под неон должен быть тёмным.
var SKINS = ['classic', 'faces', 'neon'];
var SK_INK = '#3a2433';
function skFace(x, y, k, ink) { return face(x, y, k, ink || SK_INK); }

// ── блок (Блокбласт) ──
function skBlock(c, skin) {
  if (skin === 'neon') return svg64(glow('<rect x="7" y="7" width="50" height="50" rx="12"/>', c, 3, .2, 'neon') + glow('<path d="M16 18h14"/>', '#fff', 1.6, 0, 'neon'));
  var s = '<rect x="3" y="6" width="58" height="55" rx="13" fill="' + shade(c, -.3) + '"/><rect x="3" y="3" width="58" height="53" rx="13" fill="' + c + '"/>' +
    '<rect x="9" y="7" width="46" height="13" rx="6.5" fill="#fff" opacity=".3"/>';
  if (skin === 'faces') s += skFace(32, 34, 1.3);
  return svg64(s);
}

// ── плитка 2048 ──
function skTile(v, skin, bg, fg) {
  var d = String(v).length, fs = d < 3 ? 30 : d < 4 ? 25 : d < 5 ? 19 : 15;
  if (skin === 'neon') return svg64(glow('<rect x="5" y="5" width="54" height="54" rx="11"/>', bg, 2.6, .12, 'neon') +
    '<text x="32" y="' + (32 + fs * .36) + '" text-anchor="middle" font-size="' + fs + '" font-weight="900" font-family="-apple-system,Segoe UI,sans-serif" fill="' + bg + '" stroke="' + bg + '" stroke-opacity=".3" stroke-width="3" paint-order="stroke">' + v + '</text>');
  var s = '';
  if (skin === 'faces') s += '<path d="M8 22L10 2 26 12Z M56 22L54 2 38 12Z" fill="' + bg + '" stroke="' + shade(bg, -.18) + '" stroke-width="1.5" stroke-linejoin="round"/><path d="M12 15l1-8 7 5zM52 15l-1-8-7 5z" fill="#ff8fb7" opacity=".55"/>';
  s += '<rect x="3" y="' + (skin === 'faces' ? 9 : 3) + '" width="58" height="' + (skin === 'faces' ? 52 : 58) + '" rx="12" fill="' + bg + '"/>';
  if (skin === 'faces') s += '<ellipse cx="13" cy="46" rx="5" ry="3" fill="#ff5f95" opacity=".35"/><ellipse cx="51" cy="46" rx="5" ry="3" fill="#ff5f95" opacity=".35"/>';
  s += '<text x="32" y="' + ((skin === 'faces' ? 36 : 32) + fs * .36) + '" text-anchor="middle" font-size="' + fs + '" font-weight="900" font-family="-apple-system,Segoe UI,sans-serif" fill="' + fg + '">' + v + '</text>';
  if (skin === 'faces') s += '<path d="M28 53q2 2 4 0q2 2 4 0" stroke="' + fg + '" stroke-width="1.8" fill="none" stroke-linecap="round" opacity=".7"/>';
  return svg64(s);
}

// ── шарик (Цветные линии, Пузыри) ──
function skBall(c, skin) {
  if (skin === 'neon') return svg64(glow('<circle cx="32" cy="32" r="22"/>', c, 3, .25, 'neon') + '<circle cx="25" cy="25" r="4.5" fill="#fff" opacity=".7"/>');
  var id = 'skb' + c.slice(1);
  var s = '<defs><radialGradient id="' + id + '" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="' + shade(c, .55) + '"/><stop offset=".55" stop-color="' + c + '"/><stop offset="1" stop-color="' + shade(c, -.35) + '"/></radialGradient></defs>' +
    '<circle cx="32" cy="35" r="25" fill="rgba(0,0,0,.16)"/><circle cx="32" cy="32" r="25" fill="url(#' + id + ')"/><ellipse cx="23" cy="20" rx="8.5" ry="5.5" transform="rotate(-30 23 20)" fill="#fff" opacity=".6"/>';
  if (skin === 'faces') s += skFace(32, 35, 1.15);
  return svg64(s);
}

// ── шашка / фишка (шашки, нарды, реверси, калах-лунки не трогаем) ──
function skDisc(side, king, skin) {
  if (skin === 'neon') {
    var c = side > 0 ? NEON.cy : NEON.pk;
    return svg64(glow('<circle cx="32" cy="32" r="23"/>', c, 2.6, .14, 'neon') + (king ? glow('<path d="M20 39l-2-15 8 6 6-10 6 10 8-6-2 15z"/>', NEON.yl, 1.8, .2, 'neon') : glow('<circle cx="32" cy="32" r="13"/>', c, 1.5, 0, 'neon')));
  }
  var w = side > 0;
  if (skin === 'faces') {
    var body = w ? '#fff1f5' : '#6b4a72', edge = w ? '#e8b9c8' : '#3e2843', ink = w ? SK_INK : '#fff6fb';
    var s = '<circle cx="32" cy="34" r="27" fill="rgba(0,0,0,.2)"/><circle cx="32" cy="31" r="27" fill="' + body + '" stroke="' + edge + '" stroke-width="2"/>' +
      '<ellipse cx="22" cy="17" rx="8" ry="4.5" transform="rotate(-25 22 17)" fill="#fff" opacity="' + (w ? .8 : .25) + '"/>' + skFace(32, 33, .95, ink);
    if (king) s += '<path d="M19 14l-1-10 7 5 7-8 7 8 7-5-1 10z" fill="#f2b33d" stroke="#b47a12" stroke-width="1.5" stroke-linejoin="round"/>';
    return svg64(s);
  }
  var ring = w ? 'rgba(120,90,70,.22)' : 'rgba(255,255,255,.13)';
  return svg64('<circle cx="32" cy="34" r="27" fill="rgba(0,0,0,.22)"/><circle cx="32" cy="31" r="27" fill="url(#' + (w ? 'pgDW' : 'pgDB') + ')" stroke="' + (w ? '#b9a898' : '#160f15') + '" stroke-width="1.5"/>' +
    '<circle cx="32" cy="31" r="19" fill="none" stroke="' + ring + '" stroke-width="2"/><circle cx="32" cy="31" r="11" fill="none" stroke="' + ring + '" stroke-width="2"/>' +
    (king ? '<path d="M19 39l-2-15 8 6 7-11 7 11 8-6-2 15z" fill="#f2b33d" stroke="#b47a12" stroke-width="1.5" stroke-linejoin="round"/>' : ''));
}

// ── камень го: 1 — чёрный, 2 — белый ──
function skStone(who, skin) {
  if (skin === 'neon') { var c = who === 1 ? NEON.pk : NEON.cy; return svg64(glow('<circle cx="32" cy="32" r="25"/>', c, 3, .2, 'neon')); }
  var dark = who === 1;
  if (skin === 'faces') {
    return svg64('<circle cx="32" cy="35" r="28" fill="rgba(0,0,0,.2)"/><circle cx="32" cy="32" r="28" fill="' + (dark ? '#6b4a72' : '#ffe8f0') + '" stroke="' + (dark ? '#3e2843' : '#d6a3b8') + '" stroke-width="2"/>' +
      '<ellipse cx="22" cy="18" rx="8" ry="4.5" transform="rotate(-25 22 18)" fill="#fff" opacity="' + (dark ? .25 : .85) + '"/>' + skFace(32, 34, 1, dark ? '#fff6fb' : SK_INK));
  }
  return svg64('<circle cx="32" cy="35" r="28" fill="rgba(0,0,0,.22)"/><circle cx="32" cy="32" r="28" fill="url(#' + (dark ? 'pgSB' : 'pgSW') + ')" stroke="' + (dark ? '#000' : '#bdb3a8') + '" stroke-width="1"/>');
}

// ── шахматы ──
var SK_CHFACE = { p: [22.5, 14.5, .38], r: [22.5, 25, .46], b: [22.5, 21.5, .4], q: [22.5, 28, .46], k: [22.5, 26, .46], n: [20.5, 17, .34] };
function skChess(type, white, skin) {
  var p = CHESS_PATH[type];
  if (skin === 'neon') return '<svg viewBox="-2 -2 49 49" stroke-linecap="round" stroke-linejoin="round">' + glow(p, white ? NEON.cy : NEON.pk, 1.5, .12, 'neon') + '</svg>';
  var fill = skin === 'faces' ? (white ? '#ffe4ee' : '#6b4a72') : (white ? '#fffdf9' : '#33283a');
  var line = skin === 'faces' ? (white ? '#a85c80' : '#3e2843') : (white ? '#3a2e40' : '#140e17');
  var s = '<g transform="translate(0 1.2)" fill="rgba(0,0,0,.18)">' + p + '</g><g fill="' + fill + '" stroke="' + line + '" stroke-width="1.5">' + p + '</g>';
  if (skin === 'faces') { var f = SK_CHFACE[type]; s += skFace(f[0], f[1], f[2], white ? SK_INK : '#fff6fb'); }
  return '<svg viewBox="-2 -2 49 49" stroke-linecap="round" stroke-linejoin="round">' + s + '</svg>';
}

// ── карты: лицо и рубашка ──
var SK_RANKS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
function skSuitFace(s, cute) {
  var su = '<g fill="currentColor">' + SUIT_PATH[s] + '</g>';
  if (!cute) return su;
  var fy = s === 0 ? 13.5 : s === 3 ? 12.5 : s === 1 ? 11 : 12;
  return su + face(12, fy, .42, '#fff');
}
function skCardBack(skin) {
  if (skin === 'neon' || skin === 'classic') return '';
  // лапки по рубашке
  var paw = function (x, y) { return '<g transform="translate(' + x + ' ' + y + ') scale(.16)" fill="#fff" opacity=".45"><circle cx="15" cy="27" r="7.5"/><circle cx="25" cy="16" r="7.5"/><circle cx="39" cy="16" r="7.5"/><circle cx="49" cy="27" r="7.5"/><path d="M32 30c11 0 19 9 19 18 0 7-6 10-11 9-4-1-6-3-8-3s-4 2-8 3c-5 1-11-2-11-9 0-9 8-18 19-18z"/></g>'; };
  var h = ''; for (var y = 0; y < 5; y++) for (var x = 0; x < 3; x++) h += paw(4 + x * 13 + (y % 2) * 6, 4 + y * 13);
  return '<svg viewBox="0 0 50 70" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%">' + h + '</svg>';
}
function skCard(s, r, skin) {
  var c = (s === 1 || s === 2) ? '#ff5f8f' : '#4cc3ff';
  if (skin === 'neon') {
    return '<div class="in"><div class="fa"><div class="rk">' + SK_RANKS[r] + '</div>' +
      '<svg class="s1" viewBox="0 0 24 24" stroke-linejoin="round">' + glow(SUIT_PATH[s], c, 1.5, .2, 'neon') + '</svg>' +
      '<svg class="s2" viewBox="0 0 24 24" stroke-linejoin="round">' + glow(SUIT_PATH[s], c, 1.1, .14, 'neon') + '</svg></div><div class="bk"></div></div>';
  }
  var cute = skin === 'faces', hat = '';
  if (cute && r >= 11) hat = '<svg class="s3" viewBox="0 0 24 12">' + (r === 13 ? '<path d="M3 11l-1-8 5 4 5-6 5 6 5-4-1 8z" fill="#f2b33d" stroke="#b47a12" stroke-width=".8" stroke-linejoin="round"/>' : r === 12 ? '<path d="M11 6C8 1 2 1 2 5s6 4 9 2zM13 6c3-5 9-5 9-1s-6 4-9 2z" fill="#ff7eb3"/><rect x="10" y="4" width="4" height="4" rx="1.5" fill="#e8458b"/>' : '<path d="M4 11q8-14 16 0z" fill="#7c6bd6"/><circle cx="12" cy="2.5" r="2" fill="#fff"/>') + '</svg>';
  return '<div class="in"><div class="fa"><div class="rk">' + SK_RANKS[r] + '</div><svg class="s1" viewBox="0 0 24 24">' + skSuitFace(s, false) + '</svg>' +
    hat + '<svg class="s2" viewBox="0 0 24 24">' + skSuitFace(s, cute) + '</svg></div><div class="bk">' + skCardBack(skin) + '</div></div>';
}

// ── маджонг ──
function skMahjong(f, skin) {
  var neon = skin === 'neon', cute = skin === 'faces', mode = neon ? 'neon' : 'light', s = '';
  var B = neon ? NEON.cy : '#2f6fd6', R = neon ? NEON.pk : '#d8343f', G = neon ? NEON.mn : '#1f9a5a', Y = neon ? NEON.yl : '#e8a21a';
  var g = function (m, c, w, f2) { return glow(m, c, w, f2, mode); };
  if (f < 9) {
    var n = f + 1, cols = [B, R, G], P = { 1: [[32, 40]], 2: [[32, 26], [32, 54]], 3: [[20, 22], [32, 40], [44, 58]], 4: [[21, 26], [43, 26], [21, 54], [43, 54]], 5: [[21, 24], [43, 24], [32, 40], [21, 56], [43, 56]], 6: [[21, 20], [43, 20], [21, 40], [43, 40], [21, 60], [43, 60]], 7: [[18, 16], [32, 23], [46, 30], [21, 46], [43, 46], [21, 62], [43, 62]], 8: [[21, 14], [43, 14], [21, 30], [43, 30], [21, 46], [43, 46], [21, 62], [43, 62]], 9: [[17, 18], [32, 18], [47, 18], [17, 40], [32, 40], [47, 40], [17, 62], [32, 62], [47, 62]] }[n];
    var rr = n > 6 ? 6 : n > 3 ? 7.5 : n > 1 ? 9 : 13;
    P.forEach(function (p, i) { s += g('<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + rr + '"/>', cols[i % 3], 1.8, cute ? .7 : .3); if (cute) s += face(p[0], p[1] + rr * .1, rr / 14, '#fff'); });
  } else if (f < 18) {
    var m = f - 8, P2 = [], rows = m <= 3 ? [m] : m <= 6 ? [Math.ceil(m / 2), Math.floor(m / 2)] : [3, m - 6, 3];
    rows.forEach(function (cnt, ri) { for (var c = 0; c < cnt; c++) P2.push([32 + (c - (cnt - 1) / 2) * 15, rows.length === 1 ? 40 : 18 + ri * (rows.length === 2 ? 40 : 22)]); });
    P2.forEach(function (p, i) { s += g('<path d="M' + p[0] + ' ' + (p[1] - 9) + 'V' + (p[1] + 9) + 'M' + (p[0] - 3) + ' ' + p[1] + 'h6"/>', [G, G, R][i % 3], 3, 0); if (cute && i === 0) s += g('<path d="M' + (p[0] + 2) + ' ' + (p[1] - 9) + 'q6-4 8 0q-4 3-8 0z"/>', G, 1, .8); });
  } else if (f < 27) {
    s = '<text x="32" y="38" text-anchor="middle" font-size="30" font-weight="900" font-family="Georgia,serif" fill="' + R + '">' + (f - 17) + '</text>' + g(cute ? '<path d="M24 50q8 8 16 0"/>' : '<path d="M18 54h28M24 48l8 10 8-10"/>', neon ? NEON.vi : '#2a2230', 2);
  } else if (f < 31) {
    s = '<text x="32" y="50" text-anchor="middle" font-size="38" font-weight="900" font-family="Georgia,serif" fill="' + (neon ? NEON.cy : '#1f2a5a') + '">' + (LANG === 'ru' ? ['С', 'В', 'Ю', 'З'] : ['N', 'E', 'S', 'W'])[f - 27] + '</text>';
  } else if (f < 34) {
    var dc = [R, G, B][f - 31];
    s = g('<rect x="14" y="16" width="36" height="48" rx="6"/><rect x="22" y="24" width="20" height="32" rx="3"/>', dc, 3, cute ? .3 : .12) + (cute ? face(32, 42, .6) : '');
  } else if (f === 34) {
    s = g('<path d="M32 22c4-8 14-6 12 2 8-2 10 8 2 12 8 4 4 14-4 10 0 8-10 10-12 2-6 6-16 0-10-8-8-2-6-12 2-12-4-8 6-12 10-6z"/>', R, 2, .3) + (cute ? face(32, 40, .45) : g('<circle cx="32" cy="40" r="5"/>', Y, 2, .6));
  } else {
    s = g('<path d="M40 16a20 20 0 1 0 12 30 16 16 0 1 1-12-30z"/>', Y, 2.4, .4) + (cute ? face(28, 44, .45) : '');
  }
  return '<svg viewBox="0 0 64 80" stroke-linecap="round" stroke-linejoin="round">' + s + '</svg>';
}

// ── coloring-online.js ──
var COLORING_BASES = ['https://raw.githubusercontent.com/pusyagirrrl/pusya-games-coloring/main/',
  'https://cdn.jsdelivr.net/gh/pusyagirrrl/pusya-games-coloring@main/'];
// Раскраски лежат в репозитории pusya-games-coloring: каталог, миниатюры и по файлу на рисунок.
// Каталог запоминается в localStorage, файлы рисунков (их имена меняются вместе с содержимым) — в Cache Storage.
var COLORING_CATALOG_KEY = 'pusya_games_coloring_catalog_v1', COLORING_CACHE = 'pusya-games-coloring-v1';
function coloringFetch(path, ms) {
  var i = 0;
  function attempt() {
    var ctl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, ms);
    return fetch(COLORING_BASES[i] + path, ctl ? { signal: ctl.signal } : {}).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text();
    }).then(function (text) { clearTimeout(timer); return text; }, function (error) {
      clearTimeout(timer);
      if (++i < COLORING_BASES.length) return attempt();
      throw error;
    });
  }
  return attempt();
}
function coloringStorage() {
  try { return typeof caches !== 'undefined' && caches && typeof caches.open === 'function' ? caches : null; } catch (e) { return null; }
}
function loadColoringFile(path) {
  var store = coloringStorage(), key = COLORING_BASES[0] + path;
  function download(cache) {
    return coloringFetch(path, 45000).then(function (text) {
      var data = JSON.parse(text);
      if (cache) { try { cache.put(key, new Response(text, { headers: { 'Content-Type': 'application/json' } })).catch(function () {}); } catch (e) {} }
      return data;
    });
  }
  if (!store) return download(null);
  return Promise.resolve().then(function () { return store.open(COLORING_CACHE); }).then(function (cache) {
    return cache.match(key).then(function (hit) { return hit ? hit.json() : download(cache); }, function () { return download(cache); });
  }, function () { return download(null); });
}
function loadColoringCatalog() {
  return coloringFetch('catalog.json', 9000).then(function (text) {
    var data = JSON.parse(text);
    if (!data || !Array.isArray(data.pictures)) throw new Error('catalog');
    try { pwin.localStorage.setItem(COLORING_CATALOG_KEY, text); } catch (e) {}
    return data;
  }).catch(function (error) {
    var cached = null;
    try { cached = JSON.parse(pwin.localStorage.getItem(COLORING_CATALOG_KEY)); } catch (e) {}
    if (cached && Array.isArray(cached.pictures)) return cached;
    throw error;
  });
}

function coloringPath(value) {
  return typeof value === 'string' && /^[MmZzLlHhVvCcSsQqTtAa0-9eE+.,\s-]*$/.test(value);
}

function coloringPair(value) {
  return Array.isArray(value) && value.length === 2 && value.every(Number.isFinite);
}

function validColoringArtwork(item, id, count) {
  if (!Array.isArray(item) || item[0] !== id || !Array.isArray(item[3]) ||
      !item[3].every(function (color) { return typeof color === 'string' && /^#[a-f0-9]{6}$/i.test(color); }) ||
      !Array.isArray(item[4]) || item[4].length !== count ||
      (item[7] && !coloringPath(item[7]))) return false;
  if (!item[4].every(function (r) {
    return Array.isArray(r) && Number.isInteger(r[0]) && r[0] >= 0 && r[0] < item[3].length &&
      Number.isFinite(r[1]) && Number.isFinite(r[2]) && coloringPath(r[3]) &&
      (r[4] == null || typeof r[4] === 'string' && /^[a-z0-9 ]{0,16}$/i.test(r[4])) &&
      (r[5] == null || Number.isFinite(r[5]));
  })) return false;
  var credit = item[5];
  if (!credit) return true;
  if (!coloringPair(credit.viewBox) || !credit.viewBox.every(function (n) { return n > 0; })) return false;
  var art = credit.refined;
  return !art || coloringPair(art.sourceSize) && art.sourceSize.every(function (n) { return n > 0; }) &&
    (!art.sourceOrigin || coloringPair(art.sourceOrigin)) &&
    Array.isArray(art.lines) && art.lines.every(coloringPath) &&
    Array.isArray(art.underdrawing) && art.underdrawing.every(coloringPath);
}


// ── games/match3.js ──
// ── Три в ряд ──
// Бонусы: 4 в линию → молния (чистит ряд или столбец), уголок/крест → бомба 3×3,
// 5 в линию → радужная бомба (все фишки одного цвета). Два бонуса, поменянные
// местами, срабатывают вместе.
reg({
  id: 'match3', styles: true, color: NEON.pk, name: { ru: 'Три в ряд', en: 'Match 3' },
  icon: GAME_ICONS.match3,
  bestText: function () { var b = DB.best.match3; return b ? L('best') + ' ' + b : ''; },
  mount: function (ctx) {
    var N = 8, TYPES = 6, MOVES = 30;
    var wrap = el('div', 'pg-center'), B = el('div', 'pg-m3');
    wrap.appendChild(B); ctx.body.appendChild(wrap);
    var S = 0, grid = [], busy = false, sel = null, score = 0, moves = 0, mode = 'moves', combo = 0, hintT = 0, down = null, over = false;
    var skin = function () { return ST() === 'neon' ? 'neon' : ST() === 'faces' ? 'faces' : 'gems'; };
    var bgs = [];
    for (var i = 0; i < N * N; i++) { var d = el('div', 'pg-cbg' + (((i % N) + (i / N | 0)) % 2 ? ' alt' : '')); B.appendChild(d); bgs.push(d); }

    function each(fn) { for (var x = 0; x < N; x++) for (var y = 0; y < N; y++) if (grid[x] && grid[x][y]) fn(grid[x][y]); }
    function place(o) { o.el.style.width = o.el.style.height = S + 'px'; o.el.style.transform = 'translate(' + (o.x * S) + 'px,' + (o.y * S) + 'px)'; }
    function layout() {
      var r = ctx.body.getBoundingClientRect();
      var s = Math.floor(Math.min(r.width - 16, r.height - 16, 560));
      B.style.width = B.style.height = s + 'px'; S = s / N;
      B.classList.toggle('nb', skin() === 'neon');
      bgs.forEach(function (d, i) { Object.assign(d.style, { left: (i % N) * S + 'px', top: (i / N | 0) * S + 'px', width: S + 'px', height: S + 'px' }); });
      each(place);
    }
    function paint(o) {
      o.el.firstChild.innerHTML = o.sp === 'c' ? CBOMB : pieceSVG(skin(), o.t) + (o.sp ? specialSVG(o.sp, pieceColor(skin(), o.t)) : '');
      o.el.classList.toggle('spc', !!o.sp);
      if (o.sp) o.el.style.setProperty('--c', pieceColor(skin(), o.t));
    }
    function mk(t, sp, x, y) {
      var e = el('div', 'pg-t', '<div class="in" style="animation-delay:' + (-Math.random() * 3).toFixed(2) + 's"></div>');
      var o = { t: t, sp: sp || null, x: x, y: y, el: e };
      paint(o); B.appendChild(e); place(o); return o;
    }
    function stats() {
      ctx.stats([[L('score'), score], [mode === 'moves' ? L('movesLeft') : L('mode'), mode === 'moves' ? moves : '∞'], [L('best'), DB.best.match3 || 0]]);
    }
    function persist() {
      if (over) return;
      ctx.save({ mode: mode, score: score, moves: moves, cells: grid.map(function (c) { return c.map(function (o) { return [o.t, o.sp || 0]; }); }) });
    }

    // ── поиск совпадений ──
    function runs() {
      var out = [], x, y, s;
      for (y = 0; y < N; y++) {
        s = 0;
        for (x = 1; x <= N; x++) {
          if (x < N && grid[x][y].t >= 0 && grid[x][y].t === grid[s][y].t) continue;
          if (x - s >= 3 && grid[s][y].t >= 0) { var c = []; for (var k = s; k < x; k++) c.push(grid[k][y]); out.push({ dir: 'h', cells: c }); }
          s = x;
        }
      }
      for (x = 0; x < N; x++) {
        s = 0;
        for (y = 1; y <= N; y++) {
          if (y < N && grid[x][y].t >= 0 && grid[x][y].t === grid[x][s].t) continue;
          if (y - s >= 3 && grid[x][s].t >= 0) { var c2 = []; for (var k2 = s; k2 < y; k2++) c2.push(grid[x][k2]); out.push({ dir: 'v', cells: c2 }); }
          s = y;
        }
      }
      return out;
    }
    function anyMove() {
      for (var x = 0; x < N; x++) for (var y = 0; y < N; y++) {
        var dirs = [[1, 0], [0, 1]];
        for (var q = 0; q < 2; q++) {
          var nx = x + dirs[q][0], ny = y + dirs[q][1]; if (nx >= N || ny >= N) continue;
          var a = grid[x][y], b = grid[nx][ny];
          if (a.sp === 'c' || b.sp === 'c' || (a.sp && b.sp)) return [a, b];
          var t = a.t; a.t = b.t; b.t = t;
          var ok = runs().length > 0;
          t = a.t; a.t = b.t; b.t = t;
          if (ok) return [a, b];
        }
      }
      return null;
    }
    // какие фишки уходят и какие бонусы рождаются
    function analyze(rs, swapped) {
      var remove = new Set(), create = [], used = new Set(), taken = new Set();
      var inH = new Map(), inV = new Map();
      rs.forEach(function (r) { r.cells.forEach(function (c) { (r.dir === 'h' ? inH : inV).set(c, r); remove.add(c); }); });
      function pick(r) {
        for (var i = 0; i < swapped.length; i++) if (swapped[i] && r.cells.indexOf(swapped[i]) >= 0 && !taken.has(swapped[i])) return swapped[i];
        var mid = r.cells[r.cells.length >> 1]; if (!taken.has(mid)) return mid;
        return r.cells.find(function (c) { return !taken.has(c); });
      }
      function add(o, sp, t) { if (!o) return; taken.add(o); create.push({ o: o, sp: sp, t: t }); }
      rs.forEach(function (r) { if (r.cells.length >= 5) { add(pick(r), 'c', -1); used.add(r); } });
      inH.forEach(function (rh, c) { var rv = inV.get(c); if (rv && !used.has(rh) && !used.has(rv) && !taken.has(c)) { add(c, 'b', c.t); used.add(rh); used.add(rv); } });
      rs.forEach(function (r) { if (r.cells.length === 4 && !used.has(r)) { var o = pick(r); add(o, r.dir, o && o.t); used.add(r); } });
      return { remove: remove, create: create };
    }
    function mostCommon() {
      var cnt = [0, 0, 0, 0, 0, 0]; each(function (o) { if (o.t >= 0) cnt[o.t]++; });
      return cnt.indexOf(Math.max.apply(null, cnt));
    }
    function areaOf(o) {
      var a = [], x, y;
      if (o.sp === 'h') for (x = 0; x < N; x++) a.push(grid[x][o.y]);
      else if (o.sp === 'v') for (y = 0; y < N; y++) a.push(grid[o.x][y]);
      else if (o.sp === 'b') { for (x = o.x - 1; x <= o.x + 1; x++) for (y = o.y - 1; y <= o.y + 1; y++) if (x >= 0 && y >= 0 && x < N && y < N) a.push(grid[x][y]); }
      else if (o.sp === 'c') { var col = mostCommon(); each(function (p) { if (p.t === col) a.push(p); }); colorBeams(o, a); }
      return a.filter(Boolean);
    }
    // бонус в зоне взрыва тоже срабатывает — цепочкой
    function expand(remove, fired, prot) {
      var q = []; remove.forEach(function (o) { if (o.sp && !fired.has(o) && !prot.has(o)) q.push(o); });
      while (q.length) {
        var o = q.shift(); if (fired.has(o)) continue;
        fired.add(o); fx(o);
        areaOf(o).forEach(function (c) { if (!remove.has(c) && !prot.has(c)) { remove.add(c); if (c.sp) q.push(c); } });
      }
    }

    // ── эффекты ──
    function burst(o) {
      var c = pieceColor(skin(), o.t), cx = (o.x + .5) * S, cy = (o.y + .5) * S, neon = skin() === 'neon';
      for (var i = 0; i < 9; i++) {
        var p = el('div', 'pg-part'), a = Math.random() * 6.283, dist = S * (.6 + Math.random() * .9);
        if (neon) Object.assign(p.style, { width: '3px', height: (6 + Math.random() * 8) + 'px', background: c, boxShadow: '0 0 6px ' + c + ',0 0 12px ' + c, borderRadius: '3px' });
        else { var s = 5 + Math.random() * 6; Object.assign(p.style, { width: s + 'px', height: s + 'px', background: 'linear-gradient(135deg,#fff,' + c + ' 60%)', clipPath: 'polygon(50% 0,100% 50%,50% 100%,0 50%)' }); }
        B.appendChild(p);
        var rot = (a * 180 / Math.PI + 90) | 0;
        p.animate([{ transform: 'translate(' + cx + 'px,' + cy + 'px) translate(-50%,-50%) rotate(' + rot + 'deg) scale(1)', opacity: 1 },
          { transform: 'translate(' + (cx + Math.cos(a) * dist) + 'px,' + (cy + Math.sin(a) * dist + S * .25) + 'px) translate(-50%,-50%) rotate(' + rot + 'deg) scale(.4)', opacity: 0 }],
          { duration: 500 + Math.random() * 250, easing: 'cubic-bezier(.2,.7,.4,1)' }).onfinish = (function (p) { return function () { p.remove(); }; })(p);
      }
      ring(cx, cy, c, 1.45);
    }
    function ring(cx, cy, c, k) {
      var r = el('div', 'pg-part');
      Object.assign(r.style, { width: S + 'px', height: S + 'px', borderRadius: '50%', border: '2.5px solid ' + c, boxShadow: '0 0 12px ' + c + ',inset 0 0 8px ' + c });
      B.appendChild(r);
      r.animate([{ transform: 'translate(' + cx + 'px,' + cy + 'px) translate(-50%,-50%) scale(.3)', opacity: .9 }, { transform: 'translate(' + cx + 'px,' + cy + 'px) translate(-50%,-50%) scale(' + k + ')', opacity: 0 }], { duration: 420 }).onfinish = function () { r.remove(); };
    }
    function beam(kind, o) {
      var c = pieceColor(skin(), o.t), d = el('div', 'pg-beam' + (kind === 'v' ? ' v' : ''));
      d.style.setProperty('--c', c);
      if (kind === 'h') Object.assign(d.style, { left: 0, top: ((o.y + .5) * S - 4) + 'px', width: '100%', height: '8px', transformOrigin: ((o.x + .5) * S) + 'px 50%' });
      else Object.assign(d.style, { top: 0, left: ((o.x + .5) * S - 4) + 'px', height: '100%', width: '8px', transformOrigin: '50% ' + ((o.y + .5) * S) + 'px' });
      B.appendChild(d);
      var from = kind === 'h' ? 'scaleX(0)' : 'scaleY(0)';
      d.animate([{ transform: from, opacity: 1 }, { transform: 'scale(1)', opacity: 1, offset: .35 }, { transform: 'scale(1)', opacity: 0 }], { duration: 520, easing: 'ease-out' }).onfinish = function () { d.remove(); };
    }
    function fx(o) {
      if (o.sp === 'h' || o.sp === 'v') beam(o.sp, o);
      else if (o.sp === 'b') { var c = pieceColor(skin(), o.t); ring((o.x + .5) * S, (o.y + .5) * S, c, 3.4); shake(); }
    }
    function colorBeams(from, targets) {
      var ns = 'http://www.w3.org/2000/svg', sv = pdoc.createElementNS(ns, 'svg');
      sv.setAttribute('class', 'pg-part'); sv.setAttribute('width', N * S); sv.setAttribute('height', N * S);
      var fx0 = (from.x + .5) * S, fy0 = (from.y + .5) * S, h = '';
      targets.forEach(function (t) {
        var c = pieceColor(skin(), t.t);
        h += '<line x1="' + fx0 + '" y1="' + fy0 + '" x2="' + ((t.x + .5) * S) + '" y2="' + ((t.y + .5) * S) + '" stroke="' + c + '" stroke-width="6" stroke-opacity=".25" stroke-linecap="round"/>' +
          '<line x1="' + fx0 + '" y1="' + fy0 + '" x2="' + ((t.x + .5) * S) + '" y2="' + ((t.y + .5) * S) + '" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>';
        t.el.classList.add('zap');
      });
      sv.innerHTML = h; B.appendChild(sv);
      sv.animate([{ opacity: 0 }, { opacity: 1, offset: .3 }, { opacity: 0 }], { duration: 600 }).onfinish = function () { sv.remove(); };
    }
    function shake() { B.classList.remove('pg-shake'); void B.offsetWidth; B.classList.add('pg-shake'); }
    function showCombo(n) {
      var d = el('div', 'pg-combo', L('combo', { n: n })); B.appendChild(d);
      d.animate([{ transform: 'translate(-50%,-50%) scale(.3)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1.15)', opacity: 1, offset: .25 },
        { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: .6 }, { transform: 'translate(-50%,-120%) scale(1)', opacity: 0 }], { duration: 900, easing: 'ease-out' }).onfinish = function () { d.remove(); };
    }

    // ── ход и каскады ──
    function swapCells(a, b) {
      grid[a.x][a.y] = b; grid[b.x][b.y] = a;
      var t = a.x; a.x = b.x; b.x = t; t = a.y; a.y = b.y; b.y = t;
      place(a); place(b);
    }
    async function clearSet(remove, fired, create) {
      var prot = new Set(create.map(function (c) { return c.o; }));
      expand(remove, fired, prot);
      prot.forEach(function (o) { remove.delete(o); });
      combo++;
      score += remove.size * 10 * combo + fired.size * 40;
      remove.forEach(function (o) { o.el.classList.add('pop'); burst(o); grid[o.x][o.y] = null; });
      create.forEach(function (c) { c.o.sp = c.sp; c.o.t = c.t; paint(c.o); c.o.el.classList.remove('forge'); void c.o.el.offsetWidth; c.o.el.classList.add('forge'); });
      if (combo > 1) showCombo(combo);
      stats(); vib(remove.size > 6 ? 30 : 12);
      await wait(300);
      remove.forEach(function (o) { o.el.remove(); });
      for (var x = 0; x < N; x++) {
        var w = N - 1;
        for (var y = N - 1; y >= 0; y--) { var o = grid[x][y]; if (o) { if (y !== w) { grid[x][w] = o; grid[x][y] = null; o.y = w; place(o); } w--; } }
        for (var y2 = w; y2 >= 0; y2--) { var n = mk(rnd(TYPES), null, x, y2 - (w + 1)); grid[x][y2] = n; n.y = y2; void n.el.offsetWidth; place(n); }
      }
      await wait(380);
    }
    async function cascade(swapped) {
      for (var first = true; ctx.alive(); first = false) {
        var rs = runs(); if (!rs.length) break;
        var an = analyze(rs, first ? swapped : []);
        await clearSet(an.remove, new Set(), an.create);
      }
    }
    async function doSwap(a, b) {
      if (busy || over) return;
      busy = true; stopHint(); combo = 0;
      swapCells(a, b); await wait(230);
      var ok = true;
      if (a.sp === 'c' || b.sp === 'c') {
        var bomb = a.sp === 'c' ? a : b, other = bomb === a ? b : a;
        var remove = new Set([bomb]), fired = new Set([bomb]);
        if (other.sp === 'c') { each(function (o) { remove.add(o); }); fired.add(other); colorBeams(bomb, (function () { var l = []; each(function (o) { l.push(o); }); return l; })()); }
        else {
          var col = other.t, targets = [];
          each(function (o) { if (o.t === col) targets.push(o); });
          if (other.sp) targets.forEach(function (o) { if (!o.sp) { o.sp = other.sp === 'b' ? 'b' : (Math.random() < .5 ? 'h' : 'v'); paint(o); } });
          colorBeams(bomb, targets); vib(20);
          await wait(other.sp ? 420 : 260);
          targets.forEach(function (o) { remove.add(o); });
        }
        useMove(); await clearSet(remove, fired, []);
      } else if (a.sp && b.sp) {
        var area = new Set([a, b]), cx = b.x, cy = b.y, sps = [a.sp, b.sp], hasB = sps.indexOf('b') >= 0;
        var addRow = function (y) { if (y >= 0 && y < N) for (var x = 0; x < N; x++) area.add(grid[x][y]); };
        var addCol = function (x) { if (x >= 0 && x < N) for (var y = 0; y < N; y++) area.add(grid[x][y]); };
        if (hasB && sps[0] === sps[1]) { for (var x = cx - 2; x <= cx + 2; x++) for (var y = cy - 2; y <= cy + 2; y++) if (x >= 0 && y >= 0 && x < N && y < N) area.add(grid[x][y]); ring((cx + .5) * S, (cy + .5) * S, pieceColor(skin(), b.t), 5.5); }
        else if (hasB) { for (var dd = -1; dd <= 1; dd++) { addRow(cy + dd); addCol(cx + dd); if (cy + dd >= 0 && cy + dd < N) beam('h', grid[cx][cy + dd]); if (cx + dd >= 0 && cx + dd < N) beam('v', grid[cx + dd][cy]); } }
        else { addRow(cy); addCol(cx); beam('h', b); beam('v', b); }
        shake(); useMove();
        await clearSet(area, new Set([a, b]), []);
      } else if (runs().length) { useMove(); await cascade([a, b]); }
      else ok = false;
      if (!ok) { swapCells(a, b); await wait(230); busy = false; idle(); return; }
      await cascade([]);
      if (!ctx.alive()) return;
      combo = 0;
      if (!anyMove()) await reshuffle();
      busy = false;
      persist();
      if (mode === 'moves' && moves <= 0) return finish();
      idle();
    }
    function useMove() { if (mode === 'moves') moves--; stats(); }
    async function reshuffle() {
      ctx.toast(L('shuffle'));
      var all = []; each(function (o) { all.push(o); });
      for (var tries = 0; tries < 300; tries++) {
        shuffleArr(all);
        all.forEach(function (o, i) { o.x = i % N; o.y = i / N | 0; grid[o.x][o.y] = o; });
        if (!runs().length && anyMove()) break;
      }
      all.forEach(place);
      await wait(450);
    }

    // ── начало и конец ──
    function fresh() {
      B.querySelectorAll('.pg-t,.pg-part,.pg-combo,.pg-beam').forEach(function (e) { e.remove(); });
      grid = []; for (var x = 0; x < N; x++) grid.push([]);
      for (var y = 0; y < N; y++) for (var x2 = 0; x2 < N; x2++) {
        var t; do { t = rnd(TYPES); } while ((x2 > 1 && grid[x2 - 1][y].t === t && grid[x2 - 2][y].t === t) || (y > 1 && grid[x2][y - 1].t === t && grid[x2][y - 2].t === t));
        grid[x2][y] = mk(t, null, x2, y);
      }
      if (!anyMove()) return fresh();
    }
    function start(m) {
      mode = m; score = 0; moves = MOVES; over = false; busy = false; sel = null;
      fresh(); stats(); persist(); idle();
    }
    function restore(sv) {
      mode = sv.mode; score = sv.score; moves = sv.moves; over = false;
      grid = sv.cells.map(function (col, x) { return col.map(function (c, y) { return mk(c[0], c[1] || null, x, y); }); });
      stats(); idle();
    }
    function finish() {
      over = true; ctx.clear(); stopHint();
      var rec = ctx.setBest('match3', score);
      vib(60);
      ctx.modal({ title: L('gameOver'), lock: true,
        html: '<div class="big">' + score + '</div>' + (rec ? '<div class="rec">' + L('newRecord') + '</div>' : '<p>' + L('best') + ': <b>' + (DB.best.match3 || 0) + '</b></p>'),
        buttons: [{ label: L('playAgain'), primary: true, fn: function () { start('moves'); } }, { label: L('chooseMode'), fn: pickMode }] });
    }
    function pickMode() {
      ctx.modal({ title: L('match3'), text: L('modeText'), lock: !grid.length, buttons: [
        { label: L('modeMoves', { n: MOVES }), primary: true, fn: function () { start('moves'); } },
        { label: L('modeRelax'), primary: true, c: 'var(--cy)', fn: function () { start('relax'); } }] });
    }

    // ── подсказка ──
    function stopHint() { clearTimeout(hintT); B.querySelectorAll('.hint').forEach(function (e) { e.classList.remove('hint'); }); }
    function idle() {
      stopHint();
      hintT = setTimeout(function () {
        if (!ctx.alive() || busy || over) return;
        var m = anyMove(); if (m) m.forEach(function (o) { o.el.classList.remove('hint'); void o.el.offsetWidth; o.el.classList.add('hint'); });
        idle();
      }, 5000);
    }
    ctx.onLeave(function () { clearTimeout(hintT); });

    // ── ввод: свайп или два нажатия ──
    function clearSel() { if (sel) sel.el.classList.remove('sel'); sel = null; }
    function cellAt(e) { var r = B.getBoundingClientRect(); var x = Math.floor((e.clientX - r.left) / S), y = Math.floor((e.clientY - r.top) / S); return (x >= 0 && y >= 0 && x < N && y < N) ? [x, y] : null; }
    function tryPair(x1, y1, x2, y2) { if (x2 < 0 || y2 < 0 || x2 >= N || y2 >= N) return; doSwap(grid[x1][y1], grid[x2][y2]); }
    ctx.ptr(B, 'pointerdown', function (e) {
      if (busy || over) return; var c = cellAt(e); if (!c) return;
      try { B.setPointerCapture(e.pointerId); } catch (_) {}
      down = { x: c[0], y: c[1], cx: e.clientX, cy: e.clientY, moved: false };
    });
    function swipe(e) {
      if (!down || down.moved || busy) return;
      var dx = e.clientX - down.cx, dy = e.clientY - down.cy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < Math.max(8, Math.min(12, S * .25))) return;
      down.moved = true; clearSel();
      if (Math.abs(dx) > Math.abs(dy)) tryPair(down.x, down.y, down.x + Math.sign(dx), down.y);
      else tryPair(down.x, down.y, down.x, down.y + Math.sign(dy));
    }
    ctx.ptr(B, 'pointermove', swipe);
    ctx.ptr(B, 'pointerup', function (e) {
      swipe(e);
      var d = down; down = null; if (!d || d.moved || busy || over) return;
      var o = grid[d.x][d.y];
      if (sel && Math.abs(sel.x - d.x) + Math.abs(sel.y - d.y) === 1) { var s = sel; clearSel(); doSwap(s, o); }
      else if (sel === o) clearSel();
      else { clearSel(); sel = o; o.el.classList.add('sel'); }
    });
    ctx.ptr(B, 'pointercancel', function () { down = null; });

    ctx.tools([
      { ic: IC.hint, fn: function () { if (busy || over) return; var m = anyMove(); if (m) m.forEach(function (o) { o.el.classList.remove('hint'); void o.el.offsetWidth; o.el.classList.add('hint'); }); } },
      { ic: IC.restart, fn: function () { if (busy) return; ctx.modal({ title: L('newGameQ'), buttons: [{ label: L('newGame'), primary: true, fn: pickMode }, { label: L('cancel') }] }); } }
    ]);
    ctx.onResize(layout);
    layout();
    var sv = ctx.load();
    if (sv && sv.cells && sv.cells.length === N) restore(sv);
    else { grid = []; over = true; stats(); pickMode(); }
  }
});

// ── games/clicker.js ──
// ── Кликер «Мурчалка» ──
// Тапаешь по кошке — копишь «мурки». Покупки дают мурки за тап и в секунду.
// Иногда пролетает золотое сердечко: поймаешь — 30 секунд всё ×7.
// Пока плагин закрыт, кошка копит сама (до 8 часов, вполовину скорости).
var CK_UP = [
  { id: 'paw', tap: 1, cost: 15, k: 1.15, g: 5 },
  { id: 'yarn', ps: .5, cost: 40, k: 1.15, g: 0 },
  { id: 'kitten', ps: 3, cost: 300, k: 1.15, g: 'cat' },
  { id: 'cream', ps: 16, cost: 2500, k: 1.15, g: 1 },
  { id: 'post', ps: 90, cost: 22000, k: 1.15, g: 4 },
  { id: 'cafe', ps: 500, cost: 200000, k: 1.15, g: 2 },
  { id: 'moon', ps: 3000, cost: 2e6, k: 1.15, g: 3 },
  { id: 'gold', mul: 2, cost: 5000, k: 9, g: 1 }
];
function ckFmt(n) {
  if (n < 1000) return (Math.round(n * 10) / 10).toString().replace(/\.0$/, '');
  var u = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi'], i = 0;
  while (n >= 1000 && i < u.length - 1) { n /= 1000; i++; }
  return (n < 10 ? n.toFixed(2) : n < 100 ? n.toFixed(1) : Math.round(n)) + u[i];
}
reg({
  id: 'clicker', color: NEON.pk, name: { ru: 'Мурчалка', en: 'Purr Clicker' },
  icon: GAME_ICONS.clicker,
  bestText: function () { var s = DB.saves.clicker; return s ? ckFmt(s.c) + ' ' + L('ckCoins') : ''; },
  mount: function (ctx) {
    var wrap = el('div', 'pg-cl'); ctx.body.appendChild(wrap);
    var st = ctx.load() || { c: 0, tot: 0, n: {}, ts: Date.now(), taps: 0 };
    var boostUntil = 0, goldT = 0;
    function lvl(u) { return st.n[u.id] || 0; }
    function price(u) { return Math.ceil(u.cost * Math.pow(u.k, lvl(u))); }
    function mul() { var m = 1; CK_UP.forEach(function (u) { if (u.mul) m *= Math.pow(u.mul, lvl(u)); }); return m * (Date.now() < boostUntil ? 7 : 1); }
    function perTap() { var t = 1; CK_UP.forEach(function (u) { if (u.tap) t += u.tap * lvl(u); }); return t * mul(); }
    function perSec() { var s = 0; CK_UP.forEach(function (u) { if (u.ps) s += u.ps * lvl(u); }); return s * mul(); }
    // пока закрыто — вполовину, не больше 8 часов
    var away = Math.min(8 * 3600, (Date.now() - (st.ts || Date.now())) / 1000);
    if (away > 60) {
      var base = 0; CK_UP.forEach(function (u) { if (u.ps) base += u.ps * lvl(u); });
      var mm = 1; CK_UP.forEach(function (u) { if (u.mul) mm *= Math.pow(u.mul, lvl(u)); });
      var gain = base * mm * away * .5;
      if (gain >= 1) { st.c += gain; st.tot += gain; setTimeout(function () { ctx.toast(L('clAway', { n: ckFmt(gain) })); }, 400); }
    }
    var catSvg = function () {
      var c = NEON.pk, out = '';
      GEO[2].forEach(function (l) { out += glow(l[1], l[0] === 'acc' ? '#ffe14d' : c, l[0] === 'body' ? 2.6 : 1.8, l[0] === 'body' ? (TH() === 'neon' ? .18 : .07) : .5); });
      return svg64('<g stroke-linecap="round" stroke-linejoin="round">' + out + '</g>');
    };
    var upIcon = function (u) { return u.id === 'gold' ? gemPiece(3) : u.g === 'cat' ? '<svg viewBox="0 0 64 64">' + glow(GEO[2][0][1], NEON.vi, 2.4, .15) + '</svg>' : '<svg viewBox="0 0 64 64" stroke-linecap="round" stroke-linejoin="round">' + GEO[u.g].map(function (l) { return glow(l[1], PCOL[u.g], 2.2, l[0] === 'body' ? .12 : 0); }).join('') + '</svg>'; };
    wrap.innerHTML = '<div class="pg-clt"><div class="pg-clc"></div><div class="pg-cls"></div></div><div class="pg-clcat">' + catSvg() + '</div><div class="pg-clgold"></div><div class="pg-clu"></div>';
    var coinsEl = wrap.querySelector('.pg-clc'), rateEl = wrap.querySelector('.pg-cls'), cat = wrap.querySelector('.pg-clcat'), list = wrap.querySelector('.pg-clu'), goldEl = wrap.querySelector('.pg-clgold');
    list.innerHTML = CK_UP.map(function (u, i) { return '<button data-u="' + i + '"><i>' + upIcon(u) + '</i><span><b>' + L('cl.' + u.id) + '</b><small></small></span><em></em></button>'; }).join('');
    var btns = list.querySelectorAll('button');
    function draw() {
      coinsEl.textContent = ckFmt(st.c) + ' ' + L('ckCoins');
      rateEl.textContent = L('clRate', { s: ckFmt(perSec()), t: ckFmt(perTap()) }) + (Date.now() < boostUntil ? ' · ×7!' : '');
      CK_UP.forEach(function (u, i) {
        var b = btns[i], p = price(u);
        b.disabled = st.c < p;
        b.querySelector('small').textContent = (u.tap ? '+' + u.tap + ' ' + L('clTap') : u.ps ? '+' + ckFmt(u.ps) + L('clSec') : '×' + u.mul + ' ' + L('clAll')) + ' · ' + L('clHave', { n: lvl(u) });
        b.querySelector('em').textContent = ckFmt(p);
      });
    }
    function persist() { st.ts = Date.now(); ctx.save(st); }
    function puff(x, y, txt) {
      var p = el('div', 'pg-clp', txt); p.style.left = x + 'px'; p.style.top = y + 'px'; wrap.appendChild(p);
      p.animate([{ transform: 'translate(-50%,-50%)', opacity: 1 }, { transform: 'translate(-50%,-260%)', opacity: 0 }], { duration: 800, easing: 'ease-out' }).onfinish = function () { p.remove(); };
    }
    cat.addEventListener('pointerdown', function (e) {
      var g = perTap(); st.c += g; st.tot += g; st.taps++;
      var r = wrap.getBoundingClientRect(); puff(e.clientX - r.left, e.clientY - r.top, '+' + ckFmt(g));
      cat.classList.remove('tap'); void cat.offsetWidth; cat.classList.add('tap'); vib(4);
      draw();
    });
    list.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || b.disabled) return;
      var u = CK_UP[+b.dataset.u], p = price(u); if (st.c < p) return;
      st.c -= p; st.n[u.id] = lvl(u) + 1; vib(15); draw(); persist();
    });
    goldEl.addEventListener('pointerdown', function () {
      goldEl.classList.remove('on'); boostUntil = Date.now() + 30000; vib(40); ctx.toast(L('clBoost')); draw();
    });
    function spawnGold() {
      goldT = setTimeout(function () {
        if (!ctx.alive()) return;
        goldEl.innerHTML = svg64(glow('<path d="M32 54C16 43 8 35 8 25 8 17 14 12 21 12c5 0 9 3 11 7 2-4 6-7 11-7 7 0 13 5 13 13 0 10-8 18-24 29z"/>', NEON.yl, 2.6, .5));
        goldEl.style.left = (10 + Math.random() * 70) + '%'; goldEl.style.top = (20 + Math.random() * 30) + '%';
        goldEl.classList.add('on');
        setTimeout(function () { goldEl.classList.remove('on'); }, 7000);
        spawnGold();
      }, 45000 + Math.random() * 60000);
    }
    spawnGold();
    ctx.onLeave(function () { clearTimeout(goldT); persist(); });
    var lastT = Date.now();
    ctx.every(function () {
      var now = Date.now(), dt = (now - lastT) / 1000; lastT = now;
      var g = perSec() * dt; st.c += g; st.tot += g; draw();
    }, 250);
    ctx.every(persist, 5000);
    ctx.stats([]);
    ctx.tools([{ ic: IC.restart, fn: function () { ctx.modal({ title: L('clReset'), text: L('clResetT'), buttons: [{ label: L('yes'), primary: true, c: 'var(--rd)', fn: function () { st = { c: 0, tot: 0, n: {}, ts: Date.now(), taps: 0 }; persist(); draw(); } }, { label: L('cancel') }] }); } }]);
    draw(); persist();
  }
});

// ── games/blocks.js ──
// ── Блокбласт ──
// Поле 8×8, три фигуры за раунд. Перетаскиваешь фигуру на поле; заполненные ряды и
// столбцы исчезают. Серия очисток подряд даёт множитель. Конец — когда ни одна
// из оставшихся фигур никуда не помещается.
var BB_SHAPES = (function () {
  var base = [
    [[0, 0]], [[0, 0], [0, 1]], [[0, 0], [0, 1], [0, 2]], [[0, 0], [0, 1], [0, 2], [0, 3]], [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]],
    [[0, 0], [0, 1], [1, 0], [1, 1]], [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2]],
    [[0, 0], [1, 0], [1, 1]], [[0, 0], [1, 0], [2, 0], [2, 1]], [[0, 0], [0, 1], [0, 2], [1, 1]], [[0, 1], [0, 2], [1, 0], [1, 1]],
    [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]], [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]]
  ];
  var seen = {}, out = [];
  function norm(s) {
    var mr = Math.min.apply(null, s.map(function (p) { return p[0]; })), mc = Math.min.apply(null, s.map(function (p) { return p[1]; }));
    return s.map(function (p) { return [p[0] - mr, p[1] - mc]; }).sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
  }
  base.forEach(function (s, bi) {
    var cur = s;
    for (var f = 0; f < 2; f++) {
      for (var r = 0; r < 4; r++) {
        var n = norm(cur), k = JSON.stringify(n);
        if (!seen[k]) { seen[k] = 1; out.push({ cells: n, w: bi }); }
        cur = cur.map(function (p) { return [p[1], -p[0]]; });
      }
      cur = s.map(function (p) { return [p[0], -p[1]]; });
    }
  });
  return out;
})();
var BB_COLORS = ['#ff6aa8', '#ffb938', '#4ea3ff', '#34c98f', '#a78bfa', '#ff7a5c', '#3fd0dc'];

reg({
  id: 'blocks', styles: true, color: NEON.cy, name: { ru: 'Блокбласт', en: 'Block Blast' },
  icon: GAME_ICONS.blocks,
  bestText: function () { var b = DB.best.blocks; return b ? L('best') + ' ' + b : ''; },
  mount: function (ctx) {
    var N = 8;
    var wrap = el('div', 'pg-center'), BB = el('div', 'pg-bb'), tray = el('div', 'pg-tray');
    wrap.appendChild(BB); wrap.appendChild(tray); ctx.body.appendChild(wrap);
    var S = 0, grid = new Array(N * N).fill(null), pieces = [], score = 0, streak = 0, over = false, drag = null, blocks = {};
    var bgs = [];
    for (var i = 0; i < N * N; i++) { var d = el('div', 'pg-bbc'); BB.appendChild(d); bgs.push(d); }
    function layout() {
      var rc = ctx.body.getBoundingClientRect();
      var s = Math.floor(Math.min(rc.width - 24, rc.height - 150, 480));
      BB.style.width = BB.style.height = s + 'px'; S = s / N;
      var g = S * .06;
      bgs.forEach(function (d, i) { Object.assign(d.style, { left: ((i % N) * S + g) + 'px', top: ((i / N | 0) * S + g) + 'px', width: (S - 2 * g) + 'px', height: (S - 2 * g) + 'px' }); });
      tray.style.width = s + 'px';
      drawGrid(); drawTray();
    }
    function blockEl(color, x, y, size, cls) {
      var e = el('div', 'pg-blk' + (cls ? ' ' + cls : ''), ST() === 'faces' && cls !== 'ghost' ? '<svg viewBox="0 0 64 64">' + skFace(32, 36, 1.35) + '</svg>' : ''), g = size * .06;
      e.style.setProperty('--c', color);
      Object.assign(e.style, { left: (x + g) + 'px', top: (y + g) + 'px', width: (size - 2 * g) + 'px', height: (size - 2 * g) + 'px' });
      return e;
    }
    function drawGrid() {
      for (var k in blocks) blocks[k].remove(); blocks = {}; if (typeof hideGhost === 'function') hideGhost();
      grid.forEach(function (c, i) { if (c) { var e = blockEl(c, (i % N) * S, (i / N | 0) * S, S); BB.appendChild(e); blocks[i] = e; } });
    }
    function pieceBox(p, cell) {
      var w = 0, h = 0; p.cells.forEach(function (q) { w = Math.max(w, q[1] + 1); h = Math.max(h, q[0] + 1); });
      var box = el('div', 'pg-pcs'); box.style.width = w * cell + 'px'; box.style.height = h * cell + 'px';
      p.cells.forEach(function (q) { box.appendChild(blockEl(p.color, q[1] * cell, q[0] * cell, cell)); });
      return box;
    }
    function drawTray() {
      tray.innerHTML = '';
      pieces.forEach(function (p, k) {
        // хватать можно за всю ячейку лотка, а не только за саму фигуру
        var slot = el('div', 'pg-slotb'); slot.dataset.k = k;
        if (p) { var b = pieceBox(p, Math.min(S * .6, 26)); if (!fitsAnywhere(p)) b.classList.add('off'); slot.appendChild(b); }
        tray.appendChild(slot);
      });
    }
    function stats() { ctx.stats([[L('score'), score], [L('streak'), streak > 1 ? '×' + streak : '—'], [L('best'), Math.max(DB.best.blocks || 0, score)]]); }
    function fits(p, r0, c0) {
      for (var i = 0; i < p.cells.length; i++) {
        var r = r0 + p.cells[i][0], c = c0 + p.cells[i][1];
        if (r < 0 || c < 0 || r >= N || c >= N || grid[r * N + c]) return false;
      }
      return true;
    }
    function fitsAnywhere(p) { for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) if (fits(p, r, c)) return true; return false; }
    function randPiece() {
      // крупные и сложные фигуры чуть реже
      var sh;
      do { sh = BB_SHAPES[rnd(BB_SHAPES.length)]; } while (sh.cells.length >= 6 && Math.random() < .5);
      return { cells: sh.cells, color: BB_COLORS[rnd(BB_COLORS.length)] };
    }
    function newRound() {
      for (var t = 0; t < 30; t++) {
        pieces = [randPiece(), randPiece(), randPiece()];
        if (pieces.some(fitsAnywhere)) break;
      }
      drawTray();
    }
    function persist() { if (!over) ctx.save({ g: grid, p: pieces, s: score, k: streak }); }
    function start() {
      grid = new Array(N * N).fill(null); score = 0; streak = 0; over = false;
      drawGrid(); newRound(); stats(); persist();
    }
    async function place(k, r0, c0) {
      var p = pieces[k];
      p.cells.forEach(function (q) { grid[(r0 + q[0]) * N + c0 + q[1]] = p.color; });
      pieces[k] = null;
      score += p.cells.length; vib(10);
      drawGrid();
      p.cells.forEach(function (q) { var e = blocks[(r0 + q[0]) * N + c0 + q[1]]; if (e) e.animate([{ transform: 'scale(.6)' }, { transform: 'scale(1.08)' }, { transform: 'scale(1)' }], { duration: 220 }); });
      var rows = [], cols = [];
      for (var r = 0; r < N; r++) { var full = true; for (var c = 0; c < N; c++) if (!grid[r * N + c]) { full = false; break; } if (full) rows.push(r); }
      for (var c2 = 0; c2 < N; c2++) { var fullc = true; for (var r2 = 0; r2 < N; r2++) if (!grid[r2 * N + c2]) { fullc = false; break; } if (fullc) cols.push(c2); }
      var lines = rows.length + cols.length;
      if (lines) {
        streak++;
        var gain = lines * 10 * lines * Math.max(1, streak);
        score += gain;
        var clear = {};
        rows.forEach(function (r) { for (var c = 0; c < N; c++) clear[r * N + c] = 1; });
        cols.forEach(function (c) { for (var r = 0; r < N; r++) clear[r * N + c] = 1; });
        Object.keys(clear).forEach(function (i, j) { var e = blocks[i]; if (e) { e.style.animationDelay = (j * 8) + 'ms'; e.classList.add('clr'); } });
        vib(lines > 1 ? 40 : 20);
        floatText('+' + gain + (streak > 1 ? '  ×' + streak : ''));
        await wait(420);
        if (!ctx.alive()) return;
        Object.keys(clear).forEach(function (i) { grid[i] = null; });
        drawGrid();
      } else streak = 0;
      ctx.setBest('blocks', score);
      if (pieces.every(function (x) { return !x; })) newRound(); else drawTray();
      stats(); persist();
      if (!pieces.some(function (x) { return x && fitsAnywhere(x); })) lose();
    }
    function floatText(t) {
      var d = el('div', 'pg-combo', t); d.style.fontSize = '30px'; BB.appendChild(d);
      d.animate([{ transform: 'translate(-50%,-50%) scale(.4)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1.1)', opacity: 1, offset: .25 }, { transform: 'translate(-50%,-140%) scale(1)', opacity: 0 }], { duration: 900, easing: 'ease-out' }).onfinish = function () { d.remove(); };
    }
    function lose() {
      over = true; ctx.clear(); vib(60);
      var rec = score > 0 && score >= (DB.best.blocks || 0);
      setTimeout(function () {
        if (!ctx.alive()) return;
        ctx.modal({ title: L('gameOver'), lock: true, html: '<div class="big">' + score + '</div>' + (rec ? '<div class="rec">' + L('newRecord') + '</div>' : '<p>' + L('best') + ': <b>' + (DB.best.blocks || 0) + '</b></p>'), buttons: [{ label: L('playAgain'), primary: true, fn: start }] });
      }, 600);
    }

    // перетаскивание: фигура висит над пальцем, на поле — тень, куда встанет.
    // Размеры поля меряем один раз при захвате; двигаем transform'ом в кадре
    // анимации; тень — из готовых блоков, только переставляем их.
    var ghostPool = [], raf = 0, lastEv = null;
    for (var gi = 0; gi < 9; gi++) { var gEl = el('div', 'pg-blk ghost'); gEl.style.display = 'none'; ghostPool.push(gEl); }
    function hideGhost() { ghostPool.forEach(function (g) { g.style.display = 'none'; }); }
    function showGhost(p, r0, c0) {
      var g = S * .06;
      ghostPool.forEach(function (e, i) {
        var q = p.cells[i];
        if (!q) { e.style.display = 'none'; return; }
        if (!e.isConnected) BB.appendChild(e);
        e.style.setProperty('--c', p.color);
        Object.assign(e.style, { display: '', left: ((c0 + q[1]) * S + g) + 'px', top: ((r0 + q[0]) * S + g) + 'px', width: (S - 2 * g) + 'px', height: (S - 2 * g) + 'px' });
      });
    }
    function cellOf(cx, cy) {
      var x = cx - drag.ox, y = cy - drag.oy - drag.lift;
      return { r: Math.round((y - drag.rb.top) / S), c: Math.round((x - drag.rb.left) / S), x: x - drag.rbody.left, y: y - drag.rbody.top };
    }
    function frame() {
      raf = 0; if (!drag || !lastEv) return;
      var t = cellOf(lastEv.x, lastEv.y), p = pieces[drag.k];
      drag.el.style.transform = 'translate(' + t.x + 'px,' + t.y + 'px)';
      var key = t.r + ':' + t.c;
      if (key !== drag.key) {
        drag.key = key;
        drag.ok = fits(p, t.r, t.c);
        if (drag.ok) showGhost(p, t.r, t.c); else hideGhost();
        drag.r = t.r; drag.c = t.c;
      }
    }
    ctx.ptr(tray, 'pointerdown', function (e) {
      var slot = e.target.closest('.pg-slotb'); if (!slot || over || drag) return;
      var k = +slot.dataset.k, p = pieces[k]; if (!p) return;
      e.preventDefault();
      var big = pieceBox(p, S); big.classList.add('drag'); ctx.body.appendChild(big);
      var w = parseFloat(big.style.width), h = parseFloat(big.style.height);
      drag = { k: k, el: big, src: slot.firstChild, ox: w / 2, oy: h / 2, lift: Math.max(56, S * 1.4), rb: BB.getBoundingClientRect(), rbody: ctx.body.getBoundingClientRect(), key: '' };
      if (drag.src) drag.src.style.opacity = .2;
      try { tray.setPointerCapture(e.pointerId); } catch (_) {}
      lastEv = { x: e.clientX, y: e.clientY }; frame();
      vib(6);
    });
    ctx.ptr(tray, 'pointermove', function (e) {
      if (!drag) return;
      lastEv = { x: e.clientX, y: e.clientY };
      if (!raf) raf = requestAnimationFrame(frame);
    });
    function end(cancel) {
      if (!drag) return;
      if (raf) { cancelAnimationFrame(raf); raf = 0; frame(); }
      var d = drag; drag = null; hideGhost(); d.el.remove(); if (d.src) d.src.style.opacity = '';
      if (!cancel && d.ok) place(d.k, d.r, d.c);
    }
    ctx.ptr(tray, 'pointerup', function () { end(false); });
    ctx.ptr(tray, 'pointercancel', function () { end(true); });
    ctx.onLeave(function () { if (raf) cancelAnimationFrame(raf); });

    ctx.tools([{ ic: IC.restart, fn: function () { ctx.modal({ title: L('newGameQ'), buttons: [{ label: L('newGame'), primary: true, fn: start }, { label: L('cancel') }] }); } }]);
    ctx.onResize(layout);
    var sv = ctx.load();
    if (sv && sv.g) { grid = sv.g; pieces = sv.p; score = sv.s; streak = sv.k || 0; layout(); stats(); if (!pieces.some(function (x) { return x && fitsAnywhere(x); })) lose(); }
    else { layout(); start(); }
  }
});

// ── games/lines.js ──
// ── Цветные линии ──
// Поле 9×9. Шарик переходит в пустую клетку, если к ней есть путь. Пять и больше
// в ряд по горизонтали, вертикали или диагонали исчезают; если ничего не собрано,
// появляются три новых шарика (их цвета видны заранее).
var LN_COL = ['#ef4054', '#f7a325', '#f2d23a', '#2fbf71', '#2fc6d6', '#3b82f6', '#a259f0'];
function lineBall(i) { return skBall(LN_COL[i], ST()); }
function lineBallOld(i) {
  var c = LN_COL[i];
  if (TH() === 'neon') return svg64(glow('<circle cx="32" cy="32" r="22"/>', c, 3, .25, 'neon') + '<circle cx="25" cy="25" r="5" fill="#fff" opacity=".7"/>');
  return svg64('<circle cx="32" cy="35" r="25" fill="rgba(0,0,0,.18)"/><circle cx="32" cy="32" r="25" fill="url(#pgBall' + i + ')"/><ellipse cx="24" cy="21" rx="9" ry="6" transform="rotate(-30 24 21)" fill="#fff" opacity=".65"/>');
}
reg({
  id: 'lines', styles: true, color: NEON.vi, name: { ru: 'Цветные линии', en: 'Color Lines' },
  icon: GAME_ICONS.lines,
  bestText: function () { var b = DB.best.lines; return b ? L('best') + ' ' + b : ''; },
  mount: function (ctx) {
    var N = 9;
    var wrap = el('div', 'pg-center'), nextEl = el('div', 'pg-lnext'), B = el('div', 'pg-ln');
    wrap.appendChild(nextEl); wrap.appendChild(B); ctx.body.appendChild(wrap);
    var S = 0, grid = new Array(N * N).fill(-1), next = [], score = 0, sel = -1, busy = false, over = false, balls = {}, prev = null;
    for (var i = 0; i < N * N; i++) { var c = el('div', 'pg-lc'); c.dataset.i = i; B.appendChild(c); }
    var cells = B.querySelectorAll('.pg-lc');
    function layout() {
      var r = ctx.body.getBoundingClientRect();
      var s = Math.floor(Math.min(r.width - 20, r.height - 70, 520));
      B.style.width = B.style.height = s + 'px'; S = s / N;
      cells.forEach(function (c, i) { Object.assign(c.style, { left: (i % N) * S + 'px', top: (i / N | 0) * S + 'px', width: S + 'px', height: S + 'px' }); });
      for (var k in balls) place(balls[k], +k);
    }
    function place(e, i) { e.style.width = e.style.height = S + 'px'; e.style.padding = (S * .1) + 'px'; e.style.transform = 'translate(' + ((i % N) * S) + 'px,' + ((i / N | 0) * S) + 'px)'; }
    function ballEl(col, i, cls) { var e = el('div', 'pg-lb' + (cls ? ' ' + cls : ''), lineBall(col)); place(e, i); B.appendChild(e); return e; }
    function draw() {
      for (var k in balls) balls[k].remove(); balls = {};
      grid.forEach(function (v, i) { if (v >= 0) balls[i] = ballEl(v, i); });
      if (sel >= 0 && balls[sel]) balls[sel].classList.add('sel');
      nextEl.innerHTML = '<span>' + L('lnNext') + '</span>' + next.map(function (v) { return '<i>' + lineBall(v) + '</i>'; }).join('');
    }
    function stats() { ctx.stats([[L('score'), score], [L('best'), Math.max(DB.best.lines || 0, score)]]); }
    function empties() { var e = []; grid.forEach(function (v, i) { if (v < 0) e.push(i); }); return e; }
    function newNext() { next = [rnd(7), rnd(7), rnd(7)]; }
    function path(a, b) {
      var prevMap = {}, q = [a]; prevMap[a] = -1;
      while (q.length) {
        var x = q.shift(); if (x === b) break;
        var r = x / N | 0, c = x % N;
        [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].forEach(function (p) {
          if (p[0] < 0 || p[1] < 0 || p[0] >= N || p[1] >= N) return;
          var y = p[0] * N + p[1]; if (y in prevMap || grid[y] >= 0) return;
          prevMap[y] = x; q.push(y);
        });
      }
      if (!(b in prevMap)) return null;
      var out = []; for (var z = b; z !== -1; z = prevMap[z]) out.unshift(z);
      return out;
    }
    function linesAt(i) {
      var v = grid[i], r0 = i / N | 0, c0 = i % N, out = new Set();
      [[0, 1], [1, 0], [1, 1], [1, -1]].forEach(function (d) {
        var run = [i];
        for (var s = -1; s <= 1; s += 2) {
          var r = r0 + d[0] * s, c = c0 + d[1] * s;
          while (r >= 0 && c >= 0 && r < N && c < N && grid[r * N + c] === v) { run.push(r * N + c); r += d[0] * s; c += d[1] * s; }
        }
        if (run.length >= 5) run.forEach(function (x) { out.add(x); });
      });
      return out;
    }
    async function clear(set) {
      var n = set.size; if (!n) return false;
      set.forEach(function (i) { if (balls[i]) balls[i].classList.add('pop'); });
      score += n * 2 * (n - 4); vib(25);
      await wait(320);
      set.forEach(function (i) { grid[i] = -1; });
      draw(); stats();
      return true;
    }
    async function spawn() {
      var placed = [];
      for (var k = 0; k < 3; k++) {
        var e = empties(); if (!e.length) break;
        var i = e[rnd(e.length)]; grid[i] = next[k]; placed.push(i);
      }
      newNext(); draw();
      placed.forEach(function (i) { if (balls[i]) balls[i].classList.add('new'); });
      var all = new Set(); placed.forEach(function (i) { linesAt(i).forEach(function (x) { all.add(x); }); });
      if (all.size) { await wait(250); await clear(all); }
      if (!empties().length) finish();
    }
    function persist() { if (!over) ctx.save({ g: grid, n: next, s: score }); }
    function snapshot() { return { g: grid.slice(), n: next.slice(), s: score }; }
    async function moveTo(to) {
      var pth = path(sel, to);
      if (!pth) { ctx.toast(L('lnNoPath')); if (balls[sel]) { balls[sel].classList.remove('no'); void balls[sel].offsetWidth; balls[sel].classList.add('no'); } return; }
      busy = true; prev = snapshot(); tools.u.disabled = false;
      var e = balls[sel], from = sel; e.classList.remove('sel'); e.classList.add('run');
      for (var k = 1; k < pth.length; k++) { place(e, pth[k]); await wait(45); }
      grid[to] = grid[from]; grid[from] = -1; sel = -1;
      delete balls[from]; balls[to] = e; e.classList.remove('run');
      vib(8);
      var got = await clear(linesAt(to));
      if (!got) await spawn();
      stats(); persist(); busy = false;
    }
    function finish() {
      over = true; ctx.clear(); vib(60);
      var rec = ctx.setBest('lines', score);
      ctx.modal({ title: L('gameOver'), lock: true, html: '<div class="big">' + score + '</div>' + (rec ? '<div class="rec">' + L('newRecord') + '</div>' : '<p>' + L('best') + ': <b>' + (DB.best.lines || 0) + '</b></p>'), buttons: [{ label: L('playAgain'), primary: true, fn: start }] });
    }
    function start() {
      grid = new Array(N * N).fill(-1); score = 0; sel = -1; over = false; prev = null; tools.u.disabled = true;
      for (var k = 0; k < 5; k++) { var e = empties(); grid[e[rnd(e.length)]] = rnd(7); }
      newNext(); draw(); stats(); persist();
    }
    function select(i) {
      if (balls[sel]) balls[sel].classList.remove('sel');
      sel = i; balls[i].classList.add('sel'); vib(5);
    }
    boardInput(ctx, B, '.pg-lc', function (i) {
      if (busy || over) return;
      if (grid[i] >= 0) select(i);
      else if (sel >= 0) moveTo(i);
    }, function (from, to) {
      if (busy || over || grid[from] < 0 || grid[to] >= 0) return;
      select(from); moveTo(to);
    });
    var tools = ctx.tools([
      { id: 'u', ic: IC.undo, fn: function () { if (!prev || busy) return; grid = prev.g; next = prev.n; score = prev.s; prev = null; sel = -1; over = false; tools.u.disabled = true; draw(); stats(); persist(); } },
      { ic: IC.restart, fn: function () { ctx.modal({ title: L('newGameQ'), buttons: [{ label: L('newGame'), primary: true, fn: start }, { label: L('cancel') }] }); } }
    ]);
    ctx.onResize(layout);
    layout();
    var sv = ctx.load();
    if (sv && sv.g) { grid = sv.g; next = sv.n; score = sv.s; tools.u.disabled = true; draw(); stats(); } else start();
  }
});

// ── games/bubbles.js ──
// ── Bubble shooter ──
// Соты по 10 шариков (через ряд — 9 со сдвигом). Целишься пальцем, отпускаешь —
// выстрел, от стенок отскакивает. Три и больше одного цвета лопаются, оторвавшиеся
// от потолка падают. Промахи опускают потолок новым рядом.
var BS_COL = ['#ef4054', '#f7c325', '#2fbf71', '#2f80ff', '#a259f0', '#ff6aa8', '#2fc6d6'];
reg({
  id: 'bubbles', styles: true, color: NEON.pk, name: { ru: 'Пузыри', en: 'Bubble Shooter' },
  icon: GAME_ICONS.bubbles,
  bestText: function () { var b = DB.best.bubbles; return b ? L('best') + ' ' + b : ''; },
  mount: function (ctx) {
    var COLS = 10;
    var wrap = el('div', 'pg-center'), box = el('div', 'pg-bs'), cv = el('canvas');
    box.appendChild(cv); wrap.appendChild(box); ctx.body.appendChild(wrap);
    var g = cv.getContext('2d'), dpr = Math.min(2, pwin.devicePixelRatio || 1);
    var W = 0, H = 0, R = 0, RH = 0, maxRow = 0, grid = {}, parity = 0, score = 0, level = 1, misses = 0, cur = 0, nxt = 0, colorsN = 5;
    var aim = null, shot = null, fx = [], raf = 0, over = false, sprites = {};

    function key(r, c) { return r * COLS + c; }
    function shifted(r) { return ((r + parity) & 1) === 1; }
    function rowLen(r) { return shifted(r) ? COLS - 1 : COLS; }
    function cx(r, c) { return R + c * 2 * R + (shifted(r) ? R : 0); }
    function cy(r) { return R + r * RH; }
    function nbrs(r, c) {
      var s = shifted(r), out = [[r, c - 1], [r, c + 1]];
      [-1, 1].forEach(function (d) { if (s) { out.push([r + d, c]); out.push([r + d, c + 1]); } else { out.push([r + d, c - 1]); out.push([r + d, c]); } });
      return out.filter(function (p) { return p[0] >= 0 && p[1] >= 0 && p[1] < rowLen(p[0]); });
    }
    function sprite(col) {
      var k = col + TH() + ST() + R;
      if (sprites[k]) return sprites[k];
      var s = el('canvas'), size = Math.ceil((R * 2 + 8) * dpr); s.width = s.height = size;
      var q = s.getContext('2d'); q.scale(dpr, dpr);
      var m = R + 4, c = BS_COL[col];
      if (TH() === 'neon') {
        q.shadowColor = c; q.shadowBlur = 8; q.strokeStyle = c; q.lineWidth = 2.4;
        q.fillStyle = 'rgba(0,0,0,.35)'; q.beginPath(); q.arc(m, m, R - 2.5, 0, 6.283); q.fill(); q.stroke();
        q.shadowBlur = 0; q.fillStyle = c; q.globalAlpha = .25; q.beginPath(); q.arc(m, m, R - 5, 0, 6.283); q.fill();
        q.globalAlpha = .8; q.fillStyle = '#fff'; q.beginPath(); q.arc(m - R * .35, m - R * .35, R * .16, 0, 6.283); q.fill();
      } else {
        var gr = q.createRadialGradient(m - R * .35, m - R * .4, R * .1, m, m, R);
        gr.addColorStop(0, shade(c, .6)); gr.addColorStop(.5, c); gr.addColorStop(1, shade(c, -.35));
        q.fillStyle = gr; q.beginPath(); q.arc(m, m, R - 1, 0, 6.283); q.fill();
        q.fillStyle = 'rgba(255,255,255,.55)'; q.beginPath(); q.ellipse(m - R * .32, m - R * .42, R * .3, R * .18, -.6, 0, 6.283); q.fill();
        if (ST() === 'faces') {
          var u = R / 26;
          q.fillStyle = '#3a2433'; [-1, 1].forEach(function (sx) { q.beginPath(); q.ellipse(m + sx * 7 * u, m + 2 * u, 2.8 * u, 3.4 * u, 0, 0, 6.283); q.fill(); });
          q.fillStyle = 'rgba(255,95,149,.5)'; [-1, 1].forEach(function (sx) { q.beginPath(); q.ellipse(m + sx * 12.5 * u, m + 7 * u, 3.6 * u, 2.1 * u, 0, 0, 6.283); q.fill(); });
          q.strokeStyle = '#3a2433'; q.lineWidth = 1.5 * u; q.lineCap = 'round'; q.beginPath(); q.moveTo(m - 3 * u, m + 6 * u); q.quadraticCurveTo(m - 1.5 * u, m + 8 * u, m, m + 6 * u); q.quadraticCurveTo(m + 1.5 * u, m + 8 * u, m + 3 * u, m + 6 * u); q.stroke();
        }
      }
      return (sprites[k] = s);
    }
    function ball(col, x, y, sc, a) {
      var s = sprite(col), d = (R * 2 + 8) * (sc || 1);
      g.globalAlpha = a == null ? 1 : a; g.drawImage(s, x - d / 2, y - d / 2, d, d); g.globalAlpha = 1;
    }
    function layout() {
      var rc = ctx.body.getBoundingClientRect();
      // в низком окне поле сужается, чтобы пушка и запас рядов оставались видны
      W = Math.floor(Math.min(rc.width - 16, 460, (rc.height - 12) / 1.3)); H = Math.floor(Math.min(rc.height - 12, W * 1.55));
      R = W / (COLS * 2); RH = R * Math.sqrt(3);
      maxRow = Math.floor((H - R * 5) / RH);
      cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
      g.setTransform(dpr, 0, 0, dpr, 0, 0); sprites = {};
      need();
    }
    var SX = function () { return W / 2; }, SY = function () { return H - R * 2.2; };
    function render() {
      raf = 0; g.clearRect(0, 0, W, H);
      // линия проигрыша
      g.strokeStyle = TH() === 'neon' ? 'rgba(255,59,92,.4)' : 'rgba(239,64,84,.3)'; g.setLineDash([6, 6]); g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(0, cy(maxRow) - R); g.lineTo(W, cy(maxRow) - R); g.stroke(); g.setLineDash([]);
      for (var k in grid) { var r = k / COLS | 0, c = k % COLS; ball(grid[k], cx(r, c), cy(r)); }
      // прицел с одним отскоком
      if (aim && !shot && !over) {
        var x = SX(), y = SY(), vx = Math.cos(aim), vy = -Math.sin(aim);
        g.fillStyle = TH() === 'neon' ? BS_COL[cur] : 'rgba(80,60,100,.45)';
        for (var s = 0, bounced = 0; s < 60; s++) {
          x += vx * R * .9; y += vy * R * .9;
          if (x < R || x > W - R) { vx = -vx; bounced++; if (bounced > 1) break; }
          if (y < R) break;
          g.beginPath(); g.arc(x, y, Math.max(1.5, R * .14), 0, 6.283); g.fill();
        }
      }
      if (shot) ball(shot.col, shot.x, shot.y);
      else if (!over) ball(cur, SX(), SY());
      if (!over) ball(nxt, SX() + R * 3.2, SY() + R * .6, .7);
      fx = fx.filter(function (f) { return f.t < f.life; });
      fx.forEach(function (f) {
        f.t++; var p = f.t / f.life;
        if (f.kind === 'pop') ball(f.col, f.x, f.y, 1 + p * .5, 1 - p);
        else { f.vy += .5; f.x += f.vx; f.y += f.vy; ball(f.col, f.x, f.y, 1, 1 - p * .6); }
      });
      if (shot) step();
      if (shot || fx.length) need();
    }
    function need() { if (!raf && ctx.alive()) raf = requestAnimationFrame(render); }
    ctx.onLeave(function () { if (raf) cancelAnimationFrame(raf); });

    // ── полёт и прилипание ──
    function step() {
      var sp = R * .55;
      for (var k = 0; k < 4 && shot; k++) {
        shot.x += shot.vx * sp; shot.y += shot.vy * sp;
        if (shot.x < R) { shot.x = R; shot.vx = -shot.vx; }
        if (shot.x > W - R) { shot.x = W - R; shot.vx = -shot.vx; }
        if (shot.y <= R) return stick();
        for (var key2 in grid) {
          var r = key2 / COLS | 0, c = key2 % COLS, dx = cx(r, c) - shot.x, dy = cy(r) - shot.y;
          if (dx * dx + dy * dy < (R * 1.7) * (R * 1.7)) return stick();
        }
      }
    }
    function stick() {
      var r = Math.max(0, Math.round((shot.y - R) / RH)), c = Math.round((shot.x - R - (shifted(r) ? R : 0)) / (2 * R));
      c = Math.max(0, Math.min(rowLen(r) - 1, c));
      if (grid[key(r, c)] != null) {
        var best = null, bd = 1e9;
        [[r, c]].concat(nbrs(r, c)).forEach(function (p) {
          nbrs(p[0], p[1]).concat([p]).forEach(function (q) {
            if (grid[key(q[0], q[1])] != null) return;
            var d = Math.pow(cx(q[0], q[1]) - shot.x, 2) + Math.pow(cy(q[0]) - shot.y, 2);
            if (d < bd) { bd = d; best = q; }
          });
        });
        r = best[0]; c = best[1];
      }
      grid[key(r, c)] = shot.col; var col = shot.col; shot = null; vib(8);
      resolve(r, c, col);
    }
    function resolve(r, c, col) {
      // одинаковые рядом
      var seen = {}, q = [[r, c]], group = []; seen[key(r, c)] = 1;
      while (q.length) {
        var p = q.pop(); group.push(p);
        nbrs(p[0], p[1]).forEach(function (n) { var k = key(n[0], n[1]); if (!seen[k] && grid[k] === col) { seen[k] = 1; q.push(n); } });
      }
      var popped = 0, dropped = 0;
      if (group.length >= 3) {
        group.forEach(function (p, i) { var k = key(p[0], p[1]); delete grid[k]; fx.push({ kind: 'pop', col: col, x: cx(p[0], p[1]), y: cy(p[0]), t: -i, life: 14 }); });
        popped = group.length;
        // висящие без опоры падают
        var hold = {}, st = [];
        for (var c0 = 0; c0 < rowLen(0); c0++) if (grid[key(0, c0)] != null) { hold[key(0, c0)] = 1; st.push([0, c0]); }
        while (st.length) { var p2 = st.pop(); nbrs(p2[0], p2[1]).forEach(function (n) { var k = key(n[0], n[1]); if (grid[k] != null && !hold[k]) { hold[k] = 1; st.push(n); } }); }
        for (var k2 in grid) if (!hold[k2]) { var rr = k2 / COLS | 0, cc = k2 % COLS; fx.push({ kind: 'drop', col: grid[k2], x: cx(rr, cc), y: cy(rr), vx: (Math.random() - .5) * 3, vy: -2 - Math.random() * 2, t: 0, life: 40 }); delete grid[k2]; dropped++; }
        score += popped * 10 + dropped * 20 + (dropped > 4 ? dropped * 10 : 0);
        vib(popped + dropped > 6 ? 35 : 18);
      } else {
        misses++;
        if (misses >= Math.max(3, 7 - level)) { misses = 0; addRow(); }
      }
      cur = nxt; nxt = pick();
      if (!Object.keys(grid).length) return levelUp();
      for (var k3 in grid) if ((k3 / COLS | 0) >= maxRow) return lose();
      stats(); persist(); need();
    }
    function addRow() {
      var n = {}; parity ^= 1;
      for (var k in grid) { var r = k / COLS | 0, c = k % COLS; n[key(r + 1, c)] = grid[k]; }
      grid = n;
      for (var c2 = 0; c2 < rowLen(0); c2++) grid[key(0, c2)] = rnd(colorsN);
      ctx.toast(L('bsDown'));
    }
    function present() { var s = {}; for (var k in grid) s[grid[k]] = 1; var a = Object.keys(s).map(Number); return a.length ? a : [rnd(colorsN)]; }
    function pick() { var a = present(); return a[rnd(a.length)]; }
    function fill(rows) {
      grid = {}; parity = 0;
      for (var r = 0; r < rows; r++) for (var c = 0; c < rowLen(r); c++) grid[key(r, c)] = rnd(colorsN);
    }
    function stats() { ctx.stats([[L('score'), score], [L('level'), level], [L('best'), Math.max(DB.best.bubbles || 0, score)]]); }
    function persist() { if (!over) ctx.save({ g: grid, p: parity, s: score, l: level, m: misses, c: cur, n: nxt }); }
    function levelUp() {
      score += 200 + level * 50; level++; vib(60); stats();
      ctx.modal({ title: L('bsClear'), html: '<div class="big">' + score + '</div>', buttons: [{ label: L('bsNext'), primary: true, fn: function () { startLevel(); } }] });
    }
    function lose() {
      over = true; ctx.clear(); need(); vib(70);
      var rec = ctx.setBest('bubbles', score);
      ctx.modal({ title: L('gameOver'), lock: true, html: '<div class="big">' + score + '</div>' + (rec ? '<div class="rec">' + L('newRecord') + '</div>' : ''), buttons: [{ label: L('playAgain'), primary: true, fn: start }] });
    }
    function startLevel() {
      colorsN = Math.min(BS_COL.length, 4 + Math.ceil(level / 2)); misses = 0; over = false;
      fill(Math.min(maxRow - 3, 4 + level)); cur = pick(); nxt = pick(); stats(); persist(); need();
    }
    function start() { score = 0; level = 1; startLevel(); }

    // ── прицеливание ──
    function setAim(e) {
      var rc = cv.getBoundingClientRect(), x = e.clientX - rc.left, y = e.clientY - rc.top;
      var a = Math.atan2(SY() - y, x - SX());
      aim = Math.max(.14, Math.min(Math.PI - .14, a)); need();
    }
    ctx.ptr(cv, 'pointerdown', function (e) {
      if (over || shot) return;
      var rc = cv.getBoundingClientRect(), x = e.clientX - rc.left, y = e.clientY - rc.top;
      if (Math.hypot(x - (SX() + R * 3.2), y - (SY() + R * .6)) < R * 1.4) { var t = cur; cur = nxt; nxt = t; vib(5); need(); return; }
      try { cv.setPointerCapture(e.pointerId); } catch (_) {}
      setAim(e);
    });
    ctx.ptr(cv, 'pointermove', function (e) { if (aim != null && !shot && !over) setAim(e); });
    ctx.ptr(cv, 'pointerup', function () {
      if (aim == null || shot || over) return;
      shot = { col: cur, x: SX(), y: SY(), vx: Math.cos(aim), vy: -Math.sin(aim) };
      aim = null; vib(6); need();
    });
    ctx.ptr(cv, 'pointercancel', function () { aim = null; need(); });

    ctx.tools([{ ic: IC.restart, fn: function () { ctx.modal({ title: L('newGameQ'), buttons: [{ label: L('newGame'), primary: true, fn: start }, { label: L('cancel') }] }); } }]);
    ctx.onResize(layout);
    layout();
    var sv = ctx.load();
    if (sv && sv.g) { grid = sv.g; parity = sv.p; score = sv.s; level = sv.l; misses = sv.m; cur = sv.c; nxt = sv.n; colorsN = Math.min(BS_COL.length, 4 + Math.ceil(level / 2)); stats(); need(); }
    else start();
  }
});

// ── games/sort.js ──
// ── Сортировка шариков ──
// Пробирки по 4 шарика. Переливаешь верхние шарики одного цвета в пустую пробирку
// или на такой же цвет. Победа — в каждой пробирке один цвет.
var SR_COL = ['#ef4054', '#f7a325', '#f2d23a', '#2fbf71', '#2fc6d6', '#3b82f6', '#a259f0', '#ff6aa8', '#8b5a2b', '#9aa6b2', '#1e3a8a', '#7cc242'];
reg({
  id: 'sort', styles: true, color: NEON.cy, name: { ru: 'Сортировка шариков', en: 'Ball Sort' },
  icon: GAME_ICONS.sort,
  bestText: function () { var l = DB.best['sort.l'] || 0; return l ? L('level') + ' ' + l : ''; },
  mount: function (ctx) {
    var CAP = 4;
    var wrap = el('div', 'pg-center'), B = el('div', 'pg-sr'); wrap.appendChild(B); ctx.body.appendChild(wrap);
    var tubes = [], level = 1, sel = -1, moves = 0, hist = [], extra = false, done = false, lay = {};
    function layout() {
      var r = ctx.body.getBoundingClientRect(), n = tubes.length, perRow = n <= 6 ? n : Math.ceil(n / 2), rows = Math.ceil(n / perRow);
      var tw = Math.min((r.width - 20) / perRow, 70), bs = tw * .74, th = bs * CAP + bs * .9;
      if (th * rows + 20 * rows > r.height - 40) { var k = (r.height - 40) / (th * rows + 20 * rows); tw *= k; bs *= k; th *= k; }
      lay = { tw: tw, bs: bs, th: th, perRow: perRow };
      B.style.width = (tw * perRow) + 'px'; B.style.height = (th + 20) * rows + 'px';
      draw();
    }
    function draw() {
      var skin = ST();
      while (B.children.length > tubes.length) B.lastElementChild.remove();
      tubes.forEach(function (t, i) {
        var row = i / lay.perRow | 0, col = i % lay.perRow, rowN = Math.min(lay.perRow, tubes.length - row * lay.perRow);
        var x = (col + (lay.perRow - rowN) / 2) * lay.tw, y = row * (lay.th + 20);
        var slot = B.children[i];
        if (!slot) { slot = el('div', 'sr-slot'); slot.dataset.i = i; B.appendChild(slot); }
        Object.assign(slot.style, { left: x + 'px', top: (y - 8) + 'px', width: lay.tw + 'px', height: (lay.th + 16) + 'px' });
        var solved = t.length === CAP && t.every(function (c) { return c === t[0]; });
        var h = '<div class="srt' + (i === sel ? ' sel' : '') + (solved ? ' ok' : '') + '">';
        t.forEach(function (c, k) {
          var lift = i === sel && k === t.length - 1 ? -lay.bs * .9 : 0;
          h += '<i style="left:' + lay.bs * .09 + 'px;bottom:' + (lay.bs * .12 + k * lay.bs - lift) + 'px;width:' + lay.bs + 'px;height:' + lay.bs + 'px">' + skBall(SR_COL[c], skin) + '</i>';
        });
        slot.innerHTML = h + '</div>';
      });
    }
    function stats() { ctx.stats([[L('level'), level], [L('moves'), moves], [L('best'), DB.best['sort.l'] || 0]]); }
    function persist() { if (!done) ctx.save({ t: tubes, l: level, m: moves, e: extra }); }
    function gen(lv) {
      var colors = Math.min(SR_COL.length, 3 + lv), balls = [];
      for (var c = 0; c < colors; c++) for (var k = 0; k < CAP; k++) balls.push(c);
      var t;
      do {
        shuffleArr(balls); t = [];
        for (var i = 0; i < colors; i++) t.push(balls.slice(i * CAP, i * CAP + CAP));
      } while (t.some(function (x) { return x.every(function (c) { return c === x[0]; }); }));
      t.push([], []);
      return t;
    }
    function topRun(t) { var n = 0, c = t[t.length - 1]; for (var k = t.length - 1; k >= 0 && t[k] === c; k--) n++; return n; }
    function pour(a, b) {
      var A = tubes[a], Bt = tubes[b]; if (!A.length || Bt.length >= CAP) return false;
      var c = A[A.length - 1]; if (Bt.length && Bt[Bt.length - 1] !== c) return false;
      hist.push(JSON.stringify(tubes));
      var n = Math.min(topRun(A), CAP - Bt.length);
      for (var k = 0; k < n; k++) Bt.push(A.pop());
      return true;
    }
    function solved() { return tubes.every(function (t) { return !t.length || (t.length === CAP && t.every(function (c) { return c === t[0]; })); }); }
    function start(lv) {
      level = lv || level; tubes = gen(level); sel = -1; moves = 0; hist = []; extra = false; done = false;
      layout(); stats(); persist();
    }
    function transfer(from, to) {
      if (done || !pour(from, to)) return false;
      moves++; sel = -1; vib(10); draw(); stats(); persist();
      if (tubes[to].length === CAP && tubes[to].every(function (c) { return c === tubes[to][0]; })) vib(25);
      if (solved()) {
        done = true; ctx.setBest('sort.l', level); vib(70);
        setTimeout(function () { if (ctx.alive()) ctx.modal({ title: L('srDone', { n: level }), text: L('moves') + ': ' + moves, buttons: [{ label: L('flNext'), primary: true, fn: function () { start(level + 1); } }] }); }, 400);
      }
      return true;
    }
    boardInput(ctx, B, '.sr-slot', function (i) {
      if (done) return;
      if (sel >= 0 && sel !== i && transfer(sel, i)) return;
      if (sel < 0 && tubes[i].length) vib(5);
      sel = sel !== i && tubes[i].length ? i : -1;
      draw();
    }, transfer);
    ctx.tools([
      { ic: IC.undo, fn: function () { var h = hist.pop(); if (h && !done) { tubes = JSON.parse(h); sel = -1; draw(); persist(); } } },
      { ic: ico('<path d="M8 3v14a4 4 0 0 0 8 0V3"/><path d="M6 3h12M12 8v6M9 11h6"/>'), fn: function () { if (extra || done) return ctx.toast(L('srExtraUsed')); extra = true; tubes.push([]); layout(); persist(); ctx.toast(L('srExtra')); } },
      { ic: IC.restart, fn: function () { start(level); } }
    ]);
    ctx.onResize(layout);
    var sv = ctx.load();
    if (sv && sv.t) { tubes = sv.t; level = sv.l; moves = sv.m; extra = sv.e; layout(); stats(); } else start(1);
  }
});

// ── games/coloring.js ──
var COLORING_PICTURES = Object.create(null);
var COLORING_EARLIER = new Set();
var COLORING_REPLACEMENTS = new Map();
var COLORING_GROUPS = new Map(), coloringReady = false, coloringOffline = false, coloringLoading = null;
function coloringCount(picture) { return picture.regions ? picture.regions.length : picture.count || 0; }
function coloringCategory(name) { return COLORING_CATEGORIES[name] || { ru: name, en: name }; }
function prepareColoringCatalog(catalog) {
  Object.keys(COLORING_PICTURES).forEach(function (name) { delete COLORING_PICTURES[name]; });
  COLORING_EARLIER.clear(); COLORING_REPLACEMENTS.clear(); COLORING_GROUPS.clear();
  (catalog && Array.isArray(catalog.pictures) ? catalog.pictures : []).forEach(function (item) {
    if (!item || !/^museum-[a-z0-9-]+$/.test(item.id) || !item.author ||
        !/^pictures\/museum-[a-z0-9-]+\.json$/.test(item.data) ||
        !/^previews\/museum-[a-z0-9-]+\.webp$/.test(item.preview) ||
        !/^https:\/\/(?:www\.nga\.gov|api\.nga\.gov|www\.metmuseum\.org|www\.artgallery\.nsw\.gov\.au)\//.test(item.source)) return;
    COLORING_PICTURES[item.id] = {
      id: item.id, category: item.category, title: item.title, count: item.regionCount, colors: null, regions: null,
      credit: item.author ? { artist: item.author, year: item.year, museum: item.museum, url: item.source } : null,
      viewBox: '0 0 360 280', collection: item.collection || null, data: item.data, preview: item.preview
    };
    if (item.replaces) {
      COLORING_EARLIER.add(item.replaces);
      COLORING_REPLACEMENTS.set(item.replaces, item.id);
    }
  });
  Object.keys(COLORING_PICTURES).forEach(function (name) {
    var collection = COLORING_PICTURES[name].collection;
    var family = collection ? collection.family : COLORING_REPLACEMENTS.get(name) || name;
    if (!COLORING_GROUPS.has(family)) COLORING_GROUPS.set(family, { primary: name, variants: [] });
    var group = COLORING_GROUPS.get(family);
    if ((!collection && !COLORING_EARLIER.has(name)) || (collection && collection.featured)) group.primary = name;
    group.variants.push(name);
  });
  coloringReady = true;
}
function loadColoringPicture(picture) {
  if (picture.regions) return Promise.resolve(picture);
  if (!picture.loading) {
    picture.loading = loadColoringFile(picture.data).then(function (item) {
      if (!validColoringArtwork(item, picture.id, picture.count) || !item[5]) throw new Error('Invalid artwork');
      picture.colors = item[3]; picture.regions = item[4];
      if (item[5]) { picture.credit = Object.assign({}, item[5], { url: picture.credit.url }); picture.viewBox = '0 0 ' + item[5].viewBox.join(' '); }
      return picture;
    }).finally(function () { picture.loading = null; });
  }
  return picture.loading;
}

function openColoring(ctx) {
  if (coloringReady && !coloringOffline) { mountColoring(ctx); return; }
  if (!coloringLoading) {
    coloringLoading = loadColoringCatalog().then(function (catalog) {
      coloringOffline = false; prepareColoringCatalog(catalog);
    }, function () {
      coloringOffline = true; prepareColoringCatalog(null);
    }).then(function () { coloringLoading = null; });
  }
  var status = el('div', 'pg-center pg-color-loading', L('coloringLoading'));
  status.setAttribute('role', 'status');
  ctx.body.appendChild(status);
  coloringLoading.then(function () {
    if (!ctx.alive()) return;
    status.remove(); mountColoring(ctx);

  });
}

var COLORING_CATEGORIES = {
  museum: { ru: 'Музей', en: 'Museum' },
  nature: { ru: 'Природа', en: 'Nature' },
  animals: { ru: 'Животные', en: 'Animals' },
  abstract: { ru: 'Современное искусство', en: 'Modern Art' },
  city: { ru: 'Города', en: 'Cities' },
  space: { ru: 'Ночное небо', en: 'Night Sky' },
  portraits: { ru: 'Портреты', en: 'Portraits' },
  still: { ru: 'Натюрморты', en: 'Still Life' },
  scenes: { ru: 'Сюжеты', en: 'Scenes' }
};

function coloringPreview(picture) {
  var paths = picture.regions;
  if (!picture.lines) {
    var layers = picture.colors.map(function () { return []; });
    paths.forEach(function (region) { layers[region[0]].push(region[3]); });
    paths = layers.map(function (layer, i) { return [i, 0, 0, layer.join('')]; });
  }
  var svg = paths.filter(function (region) { return region[3]; }).map(function (region) {
    var color = picture.colors[region[0]];
    var width = picture.credit && picture.credit.refined ? 1 : .6;
    return '<path fill="' + color + '" stroke="' + color + '" stroke-width="' + width + '" d="' + region[3] + '"/>';
  }).join('');
  if (picture.lines) svg += '<path fill="none" stroke="#473650" stroke-width="2" d="' + picture.lines + '"/>';
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + picture.viewBox + '" aria-hidden="true">' + svg + '</svg>';
}

function coloringUnderdrawing(credit) {
  var art = credit.refined, box = credit.viewBox, source = art.sourceSize;
  var fade = '<linearGradient id="pg-color-edge-fade" x2="0" y2="1"><stop offset=".34" stop-color="#777"/>' +
    '<stop offset=".44" stop-color="white"/></linearGradient>';
  var mask = '<mask id="pg-color-edge-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="' + box[0] +
    '" height="' + box[1] + '"><rect width="' + box[0] + '" height="' + box[1] +
    '" fill="url(#pg-color-edge-fade)"/></mask>';
  function draw(paths) {
    return paths.map(function (d, i) { return '<path class="pg-color-edge-' + i + '" d="' + d + '"/>'; }).join('');
  }
  var automatic = art.fade === false ? '<g>' : '<defs>' + fade + mask + '</defs><g mask="url(#pg-color-edge-mask)">';
  var origin = art.sourceOrigin || [0, 0];
  return '<g class="pg-color-detail-lines">' + automatic + draw(art.lines) +
    '</g><g transform="scale(' + box[0] / source[0] + ' ' + box[1] / source[1] + ') translate(' + -origin[0] + ' ' + -origin[1] + ')">' +
    draw(art.underdrawing) + '</g></g>';
}

reg({
  id: 'coloring', color: NEON.pk, name: { ru: 'Раскраски', en: 'Color by Number' },
  icon: GAME_ICONS.coloring,
  mount: openColoring
});

function mountColoring(ctx) {
  var saved = ctx.load() || {}, filled = saved.filled || {};
  var key, picture, done, selected, hinted = -1, regionPaths, regionLabels, remainingCounts, progressText;
  var wrap = el('div', 'pg-color'), gallery = el('div', 'pg-color-gallery');
  var nav = el('div', 'pg-color-nav'), title = el('b', 'pg-color-title');
  var back = el('button', 'pg-btn sec sm pg-btn-ic', IC.back + '<span>' + L('coloringGallery') + '</span>');
  var hint = el('button', 'pg-btn sec sm pg-color-hint pg-btn-ic', IC.hint + '<span>' + L('coloringHint') + '</span>');
  back.type = hint.type = 'button';
  back.onclick = showGallery;
  hint.onclick = showHint;
  nav.append(back, title);
  var board = el('div', 'pg-color-board'), palette = el('div', 'pg-color-palette');
  var zoom = el('div', 'pg-color-zoom');
  var zoomOut = el('button', 'pg-btn sec sm pg-btn-ic', IC.minus);
  var zoomReset = el('button', 'pg-btn sec sm', '1×');
  var zoomIn = el('button', 'pg-btn sec sm pg-btn-ic', IC.plus);
  zoomOut.setAttribute('aria-label', L('coloringZoomOut'));
  zoomReset.setAttribute('aria-label', L('coloringZoomReset'));
  zoomIn.setAttribute('aria-label', L('coloringZoomIn'));
  [zoomOut, zoomReset, zoomIn].forEach(function (button) { button.type = 'button'; });
  zoom.append(zoomOut, zoomReset, zoomIn, hint);
  wrap.append(nav, board, zoom, palette); ctx.body.append(gallery, wrap);

  var filters = el('div', 'pg-color-filters'), categories = el('select', 'pg-color-categories');
  var cards = el('div', 'pg-color-cards'), state = 'all';
  var stateLabels = { all: L('coloringAll'), started: L('coloringStarted'), finished: L('coloringFinished') };
  var states = el('div', 'pg-color-states');
  var galleryScroll = 0, galleryFocus = null;
  categories.setAttribute('aria-label', L('coloringCategory'));
  Object.keys(stateLabels).forEach(function (value) {
    var btn = el('button', 'pg-btn sec sm', stateLabels[value]);
    btn.type = 'button';
    btn.dataset.filter = value;
    btn.onclick = function () { state = value; galleryScroll = 0; renderGallery(); };
    states.appendChild(btn);
  });
  var allCategories = el('option', '', L('coloringAllCategories'));
  allCategories.value = '';
  categories.appendChild(allCategories);
  var available = new Set(Object.values(COLORING_PICTURES).map(function (item) { return item.category; }));
  Object.keys(COLORING_CATEGORIES).forEach(function (name) {
    if (!available.has(name)) return;
    var option = el('option', '', tr(coloringCategory(name)));
    option.value = name;
    categories.appendChild(option);
  });
  categories.onchange = function () { galleryScroll = 0; renderGallery(); };
  filters.append(states, categories);
  gallery.append(filters, cards);

  function loadThumb(thumb) {
    var picture = COLORING_PICTURES[thumb.dataset.thumb];
    if (!picture.preview) { thumb.innerHTML = coloringPreview(picture); return; }
    var img = el('img'), base = 0;
    img.alt = '';
    img.decoding = 'async';
    img.onerror = function () {
      if (++base < COLORING_BASES.length) img.src = COLORING_BASES[base] + picture.preview;
      else if (picture.regions && img.parentNode === thumb) thumb.innerHTML = coloringPreview(picture);
    };
    img.src = COLORING_BASES[0] + picture.preview;
    thumb.appendChild(img);
  }
  var observer = pwin.IntersectionObserver ? new pwin.IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) { loadThumb(entry.target); observer.unobserve(entry.target); }
    });
  }, { root: gallery, rootMargin: '220px' }) : null;
  ctx.onLeave(function () { if (observer) observer.disconnect(); });

  function savedRegions(name, count) {
    return new Set((Array.isArray(filled[name]) ? filled[name] : []).filter(function (i) {
      return Number.isInteger(i) && i >= 0 && i < count;
    }));
  }

  function renderGallery() {
    if (observer) observer.disconnect();
    Array.from(states.children).forEach(function (btn) {
      btn.setAttribute('aria-pressed', String(btn.dataset.filter === state));
    });
    cards.textContent = '';
    var category = categories.value;
    var grids = {};
    COLORING_GROUPS.forEach(function (group) {
      var primary = COLORING_PICTURES[group.primary];
      if (category && primary.category !== category) return;
      var versions = group.variants.map(function (name) {
        var count = coloringCount(COLORING_PICTURES[name]);
        return { name: name, progress: savedRegions(name, count).size, count: count };
      });
      var main = versions.find(function (version) { return version.name === group.primary; });
      if (state === 'started') versions = versions.filter(function (version) { return version.progress > 0 && version.progress < version.count; });
      if (state === 'finished') versions = versions.filter(function (version) { return version.progress === version.count; });
      var visible = versions.includes(main) ? main : versions[0];
      if (!visible) return;
      var name = visible.name, count = visible.count, progress = visible.progress;
      var item = COLORING_PICTURES[name];
      var entry = el('div', 'pg-color-entry');
      var card = el('button', 'pg-color-card'), thumb = el('span', 'pg-color-thumb');
      var nameText = el('span', 'pg-color-card-title', pictureTitle(name, item));
      var detail = el('span', 'pg-color-card-detail', progress ? progress + ' / ' + count : L('coloringRegions', { n: count }));
      card.type = 'button';
      card.dataset.picture = name;
      thumb.dataset.thumb = name;
      card.append(thumb, nameText);
      if (item.credit) {
        var credit = el('span', 'pg-color-card-credit');
        credit.textContent = tr(item.credit.artist) + ' · ' + tr(item.credit.year);
        card.appendChild(credit);
      }
      card.appendChild(detail);
      entry.appendChild(card);
      if (item.credit) {
        var original = el('a', 'pg-color-source', L('coloringOriginal') + ' ↗');
        original.href = item.credit.url;
        original.target = '_blank';
        original.rel = 'noopener noreferrer';
        original.title = item.credit.museum;
        original.setAttribute('aria-label', L('coloringOriginal') + ' · ' + item.credit.museum + ' · ' + tr(item.title));
        entry.appendChild(original);
      }
      card.onclick = function () {
        galleryScroll = gallery.scrollTop; galleryFocus = name;
        openPicture(name);
      };
      var savedVersions = versions.filter(function (version) { return version.name !== name && version.progress > 0; });
      if (savedVersions.length) {
        var savedButton = el('button', 'pg-color-saves', L('coloringSavedVariants'));
        savedButton.type = 'button';
        savedButton.onclick = function () {
          var buttons = savedVersions.map(function (version) {
            return {
              label: pictureTitle(version.name, COLORING_PICTURES[version.name]) + ' · ' + version.progress + ' / ' + version.count,
              fn: function () { galleryScroll = gallery.scrollTop; galleryFocus = name; openPicture(version.name); }
            };
          });
          buttons.push({ label: L('cancel') });
          ctx.modal({ title: L('coloringSavedVariants'), buttons: buttons });
        };
        entry.appendChild(savedButton);
      }
      if (!grids[item.category]) {
        var section = el('section', 'pg-color-section');
        if (!category) section.appendChild(el('h3', '', tr(coloringCategory(item.category))));
        grids[item.category] = el('div', 'pg-color-grid');
        section.appendChild(grids[item.category]);
        cards.appendChild(section);
      }
      grids[item.category].appendChild(entry);
      if (observer) observer.observe(thumb);
      else loadThumb(thumb);
    });
    if (!cards.childElementCount) cards.appendChild(el('p', 'pg-color-empty', L(coloringOffline ? 'coloringOffline' : 'coloringEmpty')));
    gallery.scrollTop = galleryScroll;
  }

  function showGallery() {
    pictureToken++; pictureLoading.hidden = true;
    cancelView();
    wrap.hidden = true;
    gallery.hidden = false;
    ctx.stats([]);
    ctx.tools([]);
    renderGallery();
    if (galleryFocus) {
      var card = cards.querySelector('[data-picture="' + galleryFocus + '"]');
      if (card) card.focus({ preventScroll: true });
    }
  }

  var minScale = 1, maxScale = 6, scale = minScale, offsetX = 0, offsetY = 0;
  var pointers = new Map(), tapRegion = null, dragged = false;
  var viewFrame = 0;

  function cancelView() {
    if (viewFrame) pwin.cancelAnimationFrame(viewFrame);
    viewFrame = 0;
  }

  function scheduleView() {
    if (viewFrame) return;
    viewFrame = pwin.requestAnimationFrame(function () {
      viewFrame = 0;
      if (ctx.alive()) applyView();
    });
  }
  ctx.onLeave(cancelView);

  function pictureTitle(name, item) {
    return tr(item.title) + (COLORING_EARLIER.has(name) ? ' · ' + L('coloringEarlier') : '');
  }

  function applyView() {
    if (wrap.hidden) return;
    var svg = board.firstElementChild, width = board.clientWidth, height = board.clientHeight;
    var box = svg.viewBox.baseVal;
    var refined = picture.credit && picture.credit.refined;
    var artWidth = refined ? picture.credit.viewBox[0] : box.width;
    var artHeight = refined ? picture.credit.viewBox[1] : box.height;
    var fit = Math.min(width / artWidth, height / artHeight);
    if (!fit) return;
    var magnification = fit * scale;
    var limitX = Math.max(0, (artWidth * magnification - width) / 2);
    var limitY = Math.max(0, (artHeight * magnification - height) / 2);
    offsetX = Math.max(-limitX, Math.min(limitX, offsetX));
    offsetY = Math.max(-limitY, Math.min(limitY, offsetY));
    if (refined) {
      svg.setAttribute('viewBox', [
        artWidth / 2 - (width / 2 + offsetX) / magnification,
        artHeight / 2 - (height / 2 + offsetY) / magnification,
        width / magnification, height / magnification
      ].join(' '));
      var maxLabel = 12 / magnification + 'px';
      if (svg.style.getPropertyValue('--pg-label-max') !== maxLabel) svg.style.setProperty('--pg-label-max', maxLabel);
    } else {
      svg.style.transform = 'translate(' + offsetX + 'px,' + offsetY + 'px) scale(' + scale + ')';
    }
    zoomOut.disabled = zoomReset.disabled = scale === minScale;
    zoomIn.disabled = scale === maxScale;
    var zoomText = Math.round(scale * 100) / 100 + '×';
    if (zoomReset.textContent !== zoomText) zoomReset.textContent = zoomText;
  }

  function changeScale(next, fromX, fromY, toX, toY) {
    next = Math.max(minScale, Math.min(maxScale, next));
    var ratio = next / scale;
    offsetX = toX + (offsetX - fromX) * ratio;
    offsetY = toY + (offsetY - fromY) * ratio;
    scale = next;
    scheduleView();
  }

  zoomIn.onclick = function () { changeScale(scale * 1.5, 0, 0, 0, 0); };
  zoomOut.onclick = function () { changeScale(scale / 1.5, 0, 0, 0, 0); };
  zoomReset.onclick = function () { changeScale(minScale, 0, 0, 0, 0); };
  ctx.onResize(applyView);
  board.addEventListener('wheel', function (e) {
    if (!e.shiftKey || !root.classList.contains('pg-desktop')) return;
    var delta = e.deltaY || e.deltaX;
    if (!delta) return;
    e.preventDefault();
    var rect = board.getBoundingClientRect();
    var x = e.clientX - rect.left - rect.width / 2, y = e.clientY - rect.top - rect.height / 2;
    var pixels = delta * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? rect.height : 1);
    changeScale(scale * Math.exp(Math.max(-.55, Math.min(.55, -pixels * .002))), x, y, x, y);
  }, { passive: false });

  function persist() { ctx.save({ key: key, filled: filled }); }
  function updateRegion(i) {
    var painted = done.has(i), detail = picture.regions[i][4];
    regionPaths[i].classList.toggle('painted', painted);
    regionPaths[i].classList.toggle('match', !painted && picture.regions[i][0] === selected);
    regionPaths[i].classList.toggle('hint', !painted && i === hinted);
    regionPaths[i].setAttribute('aria-disabled', String(painted));
    regionLabels[i].classList.toggle('painted', painted && !detail);
    if (detail && painted) regionLabels[i].textContent = detail;
  }
  function selectColor(next) {
    if (next === selected) return;
    var previous = selected;
    selected = next;
    hinted = -1;
    picture.regions.forEach(function (region, i) {
      if (region[0] === previous || region[0] === next) updateRegion(i);
    });
  }

  function updatePalette() {
    Array.from(palette.children).forEach(function (button, index) {
      button.disabled = !remainingCounts[index];
      button.setAttribute('aria-pressed', String(index === selected));
    });
    var swatch = palette.children[selected];
    if (swatch) {
      var limits = palette.getBoundingClientRect(), bounds = swatch.getBoundingClientRect();
      if (bounds.left < limits.left) palette.scrollLeft += bounds.left - limits.left;
      if (bounds.right > limits.right) palette.scrollLeft += bounds.right - limits.right;
    }
    hint.disabled = selected === -1;
  }

  function updateProgress() {
    board.classList.toggle('finished', done.size === picture.regions.length);
    var value = done.size + ' / ' + picture.regions.length;
    if (progressText) progressText.textContent = value;
    else progressText = ctx.stats([[L('coloringProgress'), value]]).querySelector('b');
  }

  function showHint() {
    var regions = picture.regions, length = regions.length, previous = hinted;
    for (var step = 1; step <= length; step++) {
      var index = (hinted + step) % length;
      if (regions[index][0] === selected && !done.has(index)) {
        hinted = index;
        break;
      }
    }
    if (hinted < 0) return;
    var region = regions[hinted], box = board.firstElementChild.viewBox.baseVal;
    var refined = picture.credit && picture.credit.refined;
    var width = refined ? picture.credit.viewBox[0] : box.width;
    var height = refined ? picture.credit.viewBox[1] : box.height;
    var fit = Math.min(board.clientWidth / width, board.clientHeight / height);
    if (!picture.lines) scale = Math.min(maxScale, Math.max(scale, (refined ? 9 : 12) / ((region[5] || 12) * fit)));
    offsetX = (width / 2 - region[1]) * fit * scale;
    offsetY = (height / 2 - region[2]) * fit * scale;
    applyView();
    if (previous >= 0 && previous !== hinted) updateRegion(previous);
    updateRegion(hinted);
  }

  var pictureToken = 0, pictureLoading = el('div', 'pg-center pg-color-loading pg-color-wait');
  pictureLoading.hidden = true;
  pictureLoading.setAttribute('role', 'status');
  ctx.body.appendChild(pictureLoading);
  function openPicture(name) {
    var item = COLORING_PICTURES[name], token = ++pictureToken;
    if (!item) return;
    if (item.regions) { pictureLoading.hidden = true; showPicture(name); return; }
    pictureLoading.textContent = L('coloringPictureLoading');
    pictureLoading.hidden = false;
    loadColoringPicture(item).then(function () {
      if (!ctx.alive() || token !== pictureToken) return;
      pictureLoading.hidden = true; showPicture(name);
    }, function () {
      if (!ctx.alive() || token !== pictureToken) return;
      pictureLoading.hidden = true; ctx.toast(L('coloringPictureError'));
    });
  }
  function showPicture(name) {
    cancelView();
    if (observer) observer.disconnect();
    gallery.hidden = true;
    wrap.hidden = false;
    key = name; picture = COLORING_PICTURES[key];
    progressText = null;
    var regions = picture.regions;
    done = savedRegions(key, regions.length);
    hinted = -1;
    remainingCounts = picture.colors.map(function () { return 0; });
    regions.forEach(function (region, i) { if (!done.has(i)) remainingCounts[region[0]]++; });
    selected = remainingCounts.findIndex(function (count) { return count > 0; });
    maxScale = picture.credit ? 10 : 6;
    var refined = picture.credit && picture.credit.refined;
    title.textContent = pictureTitle(name, picture);
    board.classList.toggle('detailed', !picture.lines);
    board.classList.toggle('refined', !!refined);
    var paths = regions.map(function (r, i) {
      var painted = done.has(i), css = painted ? 'painted' : r[0] === selected ? 'match' : '';
      return '<path tabindex="0" role="button" class="' + css + '" aria-disabled="' + painted +
        '" aria-label="' + (r[0] + 1) + '" data-region="' + i +
        '" style="--region-color:' + picture.colors[r[0]] + '" d="' + r[3] + '"/>';
    }).join('');
    var labels = regions.map(function (r, i) {
      var size = r[5] ? ' style="' + (refined ? '--pg-label-size:' : 'font-size:') + r[5] + 'px"' : '';
      var painted = done.has(i), hidden = painted && !r[4] ? ' class="painted"' : '';
      return '<text data-number="' + i + '" x="' + r[1] + '" y="' + r[2] + '"' + size + hidden + '>' +
        (painted && r[4] ? r[4] : r[0] + 1) + '</text>';
    }).join('');
    var lines = picture.lines ? '<path class="pg-color-lines" d="' + picture.lines + '"/>' : '';
    if (refined) lines = coloringUnderdrawing(picture.credit);
    var pattern = '<defs><pattern id="pg-color-match" width="8" height="8" patternUnits="userSpaceOnUse">' +
      '<rect width="8" height="8" fill="#f3f2f1"/><path d="M0 0h4v4H0zM4 4h4v4H4z" fill="#d2d1d4"/>' +
      '</pattern></defs>';
    board.innerHTML = '<svg viewBox="' + picture.viewBox + '">' + pattern + paths + lines + labels + '</svg>';
    regionPaths = board.querySelectorAll('[data-region]');
    regionLabels = board.querySelectorAll('[data-number]');
    pointers.clear(); tapRegion = null;
    scale = minScale; offsetX = offsetY = 0;
    applyView();
    palette.innerHTML = picture.colors.map(function (color, i) {
      return '<button type="button" data-color="' + i + '" style="--swatch:' + color + '">' + (i + 1) + '</button>';
    }).join('');
    palette.scrollLeft = 0;
    ctx.tools([{ ic: IC.restart, fn: function () {
      ctx.modal({ title: L('newGameQ'), buttons: [
        { label: L('newGame'), primary: true, fn: function () { delete filled[key]; openPicture(key); } },
        { label: L('cancel') }
      ] });
    } }]);
    updatePalette(); updateProgress(); persist();
  }
  function paint(target) {
    var region = target.closest('[data-region]');
    if (!region) return;
    var i = Number(region.dataset.region);
    if (done.has(i) || picture.regions[i][0] !== selected) return;
    done.add(i); filled[key] = Array.from(done);
    if (hinted === i) hinted = -1;
    if (--remainingCounts[selected] === 0) {
      selectColor(remainingCounts.findIndex(function (count) { return count > 0; }));
      updatePalette();
    }
    updateRegion(i); updateProgress(); persist();
    if (done.size === picture.regions.length) ctx.toast(L('coloringDone'));
  }
  board.addEventListener('pointerdown', function (e) {
    if (e.button !== 0 || pointers.size >= 2) return;
    e.preventDefault();
    if (!pointers.size) {
      if (board.contains(pdoc.activeElement)) pdoc.activeElement.blur();
      tapRegion = e.target.closest('[data-region]');
      dragged = false;
    } else {
      dragged = true;
    }
    board.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  board.addEventListener('pointermove', function (e) {
    var previous = pointers.get(e.pointerId);
    if (!previous) return;
    var x = e.clientX, y = e.clientY;
    var dx = x - previous.x, dy = y - previous.y;
    if (!dragged && Math.hypot(dx, dy) < 6) return;
    dragged = true;
    if (pointers.size === 2) {
      var other;
      pointers.forEach(function (point, id) { if (id !== e.pointerId) other = point; });
      var oldDistance = Math.hypot(previous.x - other.x, previous.y - other.y);
      var newDistance = Math.hypot(x - other.x, y - other.y);
      var rect = board.getBoundingClientRect();
      var centerX = rect.left + rect.width / 2, centerY = rect.top + rect.height / 2;
      changeScale(scale * Math.max(1, newDistance) / Math.max(1, oldDistance),
        (previous.x + other.x) / 2 - centerX, (previous.y + other.y) / 2 - centerY,
        (x + other.x) / 2 - centerX, (y + other.y) / 2 - centerY);
    } else if (scale > minScale) {
      offsetX += dx; offsetY += dy;
      scheduleView();
    }
    previous.x = x; previous.y = y;
  });
  function finishPointer(e) {
    var point = pointers.get(e.pointerId);
    if (!pointers.delete(e.pointerId) || pointers.size) return;
    if (e.type === 'pointerup' && tapRegion && !dragged &&
        Math.hypot(e.clientX - point.x, e.clientY - point.y) < 6) {
      var hit = pdoc.elementFromPoint(e.clientX, e.clientY);
      if (hit && hit.closest('[data-region]') === tapRegion) paint(tapRegion);
    }
    tapRegion = null;
  }
  board.addEventListener('pointerup', finishPointer);
  board.addEventListener('pointercancel', finishPointer);
  board.addEventListener('lostpointercapture', finishPointer);
  board.addEventListener('click', function (e) { if (e.detail === 0) paint(e.target); });
  board.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); paint(e.target); }
  });
  palette.addEventListener('click', function (e) {
    var button = e.target.closest('button');
    if (button && !button.disabled) {
      selectColor(Number(button.dataset.color));
      updatePalette();
    }
  });
  showGallery();
}

// ── games/g2048.js ──
// ── 2048 ──
reg({
  id: 'g2048', styles: true, color: NEON.yl, name: { ru: '2048', en: '2048' },
  icon: GAME_ICONS.g2048,
  bestText: function () { var b = DB.best.g2048; return b ? L('best') + ' ' + b : ''; },
  mount: function (ctx) {
    var N = 4;
    var COL = { 2: '#4cc3ff', 4: '#35f0b0', 8: '#ffd84a', 16: '#ff9a3c', 32: '#ff6ad5', 64: '#ff3b5c', 128: '#b07cff', 256: '#6a8bff', 512: '#00e5ff', 1024: '#ff4fd8', 2048: '#ffe66d' };
    var wrap = el('div', 'pg-center'), B = el('div', 'pg-g2');
    wrap.appendChild(B); ctx.body.appendChild(wrap);
    var prevBest = DB.best.g2048 || 0;
    var size = 0, gap = 0, cell = 0, tiles = [], score = 0, prev = null, won = false, over = false, uidN = 0, moving = false;
    var bgs = [];
    for (var i = 0; i < N * N; i++) { var d = el('div', 'pg-g2c'); B.appendChild(d); bgs.push(d); }
    function pos(i) { return gap + i * (cell + gap); }
    function layout() {
      var r = ctx.body.getBoundingClientRect();
      size = Math.floor(Math.min(r.width - 24, r.height - 24, 480));
      gap = size * .03; cell = (size - gap * (N + 1)) / N;
      B.style.width = B.style.height = size + 'px';
      bgs.forEach(function (d, i) { Object.assign(d.style, { left: pos(i % N) + 'px', top: pos(i / N | 0) + 'px', width: cell + 'px', height: cell + 'px' }); });
      tiles.forEach(function (t) { style(t); place(t); });
    }
    var PAL = { 2: ['#f1e6ee', '#6b4a5e'], 4: ['#f6d4e4', '#6b4a5e'], 8: ['#ffb48a', '#fff'], 16: ['#ff9468', '#fff'], 32: ['#ff7385', '#fff'], 64: ['#ff4f7a', '#fff'], 128: ['#c58bff', '#fff'], 256: ['#a970ff', '#fff'], 512: ['#7f6bff', '#fff'], 1024: ['#4fa3ff', '#fff'], 2048: ['#ffc23c', '#fff'] };
    if (TH() === 'dark') { PAL[2] = ['#3d3546', '#e9e1f0']; PAL[4] = ['#523f5c', '#f2e8f7']; }
    function style(t) {
      var neon = TH() === 'neon', p = PAL[t.v] || ['#2a2235', '#fff'];
      var c = neon ? (COL[t.v] || '#ffffff') : p[0], digits = String(t.v).length;
      t.el.style.setProperty('--c', c); t.el.style.setProperty('--t', p[1]);
      t.el.style.width = t.el.style.height = cell + 'px';
      t.el.style.fontSize = (cell * (digits < 3 ? .42 : digits < 4 ? .34 : digits < 5 ? .27 : .22)) + 'px';
      t.el.classList.toggle('hot', t.v >= 128 && t.v < 2048);
      t.el.classList.toggle('max', t.v >= 2048);
      if (ST() === 'faces' && !neon) { t.el.classList.add('svgt'); t.el.innerHTML = skTile(t.v, 'faces', p[0], p[1]); }
      else t.el.firstChild.textContent = t.v;
    }
    function place(t) { t.el.style.transform = 'translate(' + pos(t.x) + 'px,' + pos(t.y) + 'px)'; }
    function mk(v, x, y, cls) {
      var t = { id: ++uidN, v: v, x: x, y: y, el: el('div', 'pg-g2t' + (cls ? ' ' + cls : ''), '<span class="v"></span>') };
      style(t); place(t); B.appendChild(t.el); tiles.push(t); return t;
    }
    function at(x, y) { for (var i = 0; i < tiles.length; i++) if (tiles[i].x === x && tiles[i].y === y && !tiles[i].dead) return tiles[i]; return null; }
    function spawn() {
      var free = [];
      for (var x = 0; x < N; x++) for (var y = 0; y < N; y++) if (!at(x, y)) free.push([x, y]);
      if (!free.length) return;
      var f = free[rnd(free.length)];
      mk(Math.random() < .9 ? 2 : 4, f[0], f[1], 'new');
    }
    function snapshot() { return { s: score, w: won, c: tiles.filter(function (t) { return !t.dead; }).map(function (t) { return [t.x, t.y, t.v]; }) }; }
    function load(st) {
      tiles.forEach(function (t) { t.el.remove(); }); tiles = [];
      score = st.s; won = st.w;
      st.c.forEach(function (c) { mk(c[2], c[0], c[1]); });
    }
    function stats() { ctx.stats([[L('score'), score], [L('best'), Math.max(DB.best.g2048 || 0, score)]]); }
    function canMove() {
      for (var x = 0; x < N; x++) for (var y = 0; y < N; y++) {
        var t = at(x, y); if (!t) return true;
        var r = at(x + 1, y), d = at(x, y + 1);
        if ((r && r.v === t.v) || (d && d.v === t.v)) return true;
      }
      return false;
    }
    function move(dir) {
      if (over || moving) return;
      var dx = dir === 'l' ? -1 : dir === 'r' ? 1 : 0, dy = dir === 'u' ? -1 : dir === 'd' ? 1 : 0;
      var before = snapshot(), moved = false, gained = 0, merges = [];
      var xs = [0, 1, 2, 3], ys = [0, 1, 2, 3];
      if (dx === 1) xs.reverse(); if (dy === 1) ys.reverse();
      var merged = {};
      xs.forEach(function (x) {
        ys.forEach(function (y) {
          var t = at(x, y); if (!t) return;
          var nx = x, ny = y;
          while (true) {
            var tx = nx + dx, ty = ny + dy;
            if (tx < 0 || ty < 0 || tx >= N || ty >= N) break;
            var o = at(tx, ty);
            if (!o) { nx = tx; ny = ty; continue; }
            if (o.v === t.v && !merged[o.id]) {
              nx = tx; ny = ty; merged[t.id] = 1; o.dead = true;
              merges.push({ a: t, b: o, v: t.v * 2 });
              gained += t.v * 2;
            }
            break;
          }
          if (nx !== x || ny !== y) { moved = true; t.x = nx; t.y = ny; place(t); }
        });
      });
      if (!moved) return;
      prev = before; moving = true;
      score += gained;
      setTimeout(function () {
        if (!ctx.alive()) return;
        merges.forEach(function (m) {
          m.b.el.remove();
          tiles = tiles.filter(function (t) { return t !== m.b; });
          m.a.v = m.v; style(m.a);
          m.a.el.classList.remove('mrg'); void m.a.el.offsetWidth; m.a.el.classList.add('mrg');
          if (m.v >= 2048 && !won) { won = true; setTimeout(win, 300); }
        });
        if (merges.length) vib(10);
        spawn(); stats(); moving = false;
        ctx.setBest('g2048', score);
        ctx.save(snapshot());
        if (!canMove()) lose();
      }, 125);
    }
    function win() {
      vib(60);
      ctx.modal({ title: L('g2048win'), html: '<div class="big">2048</div>', buttons: [{ label: L('keepGoing'), primary: true }, { label: L('newGame'), fn: start }] });
    }
    function lose() {
      over = true; ctx.clear(); vib(60);
      ctx.setBest('g2048', score);
      var rec = score > 0 && score >= (DB.best.g2048 || 0) && (prevBest || 0) < score;
      ctx.modal({ title: L('gameOver'), lock: true, html: '<div class="big">' + score + '</div>' + (rec ? '<div class="rec">' + L('newRecord') + '</div>' : '<p>' + L('best') + ': <b>' + (DB.best.g2048 || 0) + '</b></p>'),
        buttons: [{ label: L('playAgain'), primary: true, fn: start }, { label: L('undo'), fn: undo }] });
    }
    function undo() {
      if (!prev || moving) return;
      over = false; load(prev); prev = null; stats(); ctx.save(snapshot()); tools.u.disabled = true;
    }
    function start() {
      tiles.forEach(function (t) { t.el.remove(); }); tiles = [];
      score = 0; won = false; over = false; prev = null; prevBest = DB.best.g2048 || 0;
      spawn(); spawn(); stats(); ctx.save(snapshot());
    }
    var tools = ctx.tools([
      { id: 'u', ic: IC.undo, fn: undo },
      { ic: IC.restart, fn: function () { ctx.modal({ title: L('newGameQ'), buttons: [{ label: L('newGame'), primary: true, fn: start }, { label: L('cancel') }] }); } }
    ]);
    var origMove = move;
    move = function (d) { origMove(d); tools.u.disabled = !prev; };

    // свайп по всему полю игры и стрелки
    wrap.style.touchAction = 'none';
    swipeInput(ctx, wrap, 14, function (x, y) { move(x > 0 ? 'r' : x < 0 ? 'l' : y > 0 ? 'd' : 'u'); });
    ctx.onKey(function (e) {
      var m = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd', a: 'l', d: 'r', w: 'u', s: 'd' }[e.key];
      if (m) { e.preventDefault(); move(m); }
    });
    ctx.onResize(layout);
    layout();
    var sv = ctx.load();
    if (sv && sv.c) { load(sv); stats(); if (!canMove()) lose(); } else start();
    tools.u.disabled = true;
  }
});

// ── games/flow.js ──
// ── Соедини цвета ──
// Уровень: случайный путь через всё поле (змейка, перемешанная «перекусами»),
// разрезанный на отрезки — концы отрезков становятся парами точек. Решение
// засчитывается, когда все пары соединены и заполнена каждая клетка.
var FL_COL = ['#ef4054', '#2f80ff', '#2fbf71', '#f7c325', '#f97316', '#2fc6d6', '#a259f0', '#ff6aa8', '#8b5a2b', '#9aa6b2', '#1e3a8a', '#7cc242'];
function flGenerate(N) {
  for (var attempt = 0; attempt < 50; attempt++) {
    var path = [];
    for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) path.push(r * N + (r % 2 ? N - 1 - c : c));
    var nb = function (i) { var r = i / N | 0, c = i % N, o = []; if (r) o.push(i - N); if (r < N - 1) o.push(i + N); if (c) o.push(i - 1); if (c < N - 1) o.push(i + 1); return o; };
    // перекусы: конец пути соединяется с соседом, кусок до него разворачивается
    for (var k = 0; k < N * N * 12; k++) {
      if (Math.random() < .5) path.reverse();
      var e = path[0], opts = nb(e).filter(function (x) { return x !== path[1]; });
      var t = opts[rnd(opts.length)], i = path.indexOf(t);
      path = path.slice(0, i).reverse().concat(path.slice(i));
    }
    // режем на отрезки длиной от 3
    var segs = [], pos = 0, maxC = Math.min(FL_COL.length, N + 2), minC = Math.max(3, N - 1);
    var count = minC + rnd(maxC - minC + 1), total = N * N;
    var cuts = [], tries = 0;
    while (cuts.length < count - 1 && ++tries < 3000) { var x = 3 + rnd(total - 5); if (cuts.every(function (y) { return Math.abs(y - x) >= 3; }) && x >= 3 && total - x >= 3) cuts.push(x); }
    cuts.sort(function (a, b) { return a - b; }); cuts.push(total);
    cuts.forEach(function (cpos) { segs.push(path.slice(pos, cpos)); pos = cpos; });
    // концы-соседи — слишком просто, перегенерируем
    var bad = segs.some(function (s) { return s.length < 3 || nb(s[0]).indexOf(s[s.length - 1]) >= 0; });
    if (!bad) return { N: N, ends: segs.map(function (s) { return [s[0], s[s.length - 1]]; }), sol: segs };
  }
  return flGenerate(N);
}
reg({
  id: 'flow', styles: true, color: NEON.or, name: { ru: 'Соедини цвета', en: 'Connect Colors' },
  icon: GAME_ICONS.flow,
  bestText: function () { var w = DB.best['flow.n'] || 0; return w ? L('flSolved') + ' ' + w : ''; },
  mount: function (ctx) {
    var wrap = el('div', 'pg-center'), B = el('div', 'pg-fl');
    wrap.appendChild(B); ctx.body.appendChild(wrap);
    var ns = 'http://www.w3.org/2000/svg', SV = pdoc.createElementNS(ns, 'svg'); B.appendChild(SV);
    var lv = null, N = 5, S = 0, paths = [], owner = [], endAt = {}, drag = null, done = false, moves = 0;
    var size = DB.set.flN || 5;
    function layout() {
      var r = ctx.body.getBoundingClientRect(), s = Math.floor(Math.min(r.width - 20, r.height - 20, 520));
      B.style.width = B.style.height = s + 'px'; S = s / N; SV.setAttribute('viewBox', '0 0 ' + s + ' ' + s); SV.setAttribute('width', s); SV.setAttribute('height', s);
      draw();
    }
    function center(i) { return [(i % N + .5) * S, ((i / N | 0) + .5) * S]; }
    function rebuildOwner() { owner = new Array(N * N).fill(-1); paths.forEach(function (p, c) { p.forEach(function (i) { owner[i] = c; }); }); }
    function complete(c) { var p = paths[c]; return p.length > 1 && endAt[p[0]] === c && endAt[p[p.length - 1]] === c && p[0] !== p[p.length - 1]; }
    function draw() {
      if (!lv) return;
      var neon = TH() === 'neon', h = '';
      // сетка
      for (var k = 1; k < N; k++) h += '<path d="M' + k * S + ' 0V' + N * S + 'M0 ' + k * S + 'H' + N * S + '" stroke="' + (neon ? 'rgba(255,255,255,.08)' : 'var(--ln)') + '" stroke-width="1"/>';
      // заливка клеток
      paths.forEach(function (p, c) { p.forEach(function (i) { h += '<rect x="' + (i % N) * S + '" y="' + (i / N | 0) * S + '" width="' + S + '" height="' + S + '" fill="' + FL_COL[c] + '" opacity="' + (complete(c) ? .22 : .12) + '"/>'; }); });
      // трубы
      paths.forEach(function (p, c) {
        if (p.length < 2) return;
        var d = 'M' + p.map(function (i) { return center(i).join(' '); }).join('L');
        if (neon) h += '<path d="' + d + '" fill="none" stroke="' + FL_COL[c] + '" stroke-opacity=".3" stroke-width="' + S * .55 + '" stroke-linecap="round" stroke-linejoin="round"/>';
        h += '<path d="' + d + '" fill="none" stroke="' + FL_COL[c] + '" stroke-width="' + S * .34 + '" stroke-linecap="round" stroke-linejoin="round"/>';
        if (neon) h += '<path d="' + d + '" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="' + S * .08 + '" stroke-linecap="round" stroke-linejoin="round"/>';
      });
      // точки
      lv.ends.forEach(function (e, c) { e.forEach(function (i) { var p = center(i); h += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + S * .33 + '" fill="' + FL_COL[c] + '"' + (neon ? ' stroke="#fff" stroke-opacity=".7" stroke-width="2"' : ' stroke="rgba(0,0,0,.15)" stroke-width="1.5"') + '/>' + (ST() === 'faces' ? '<g transform="translate(' + p[0] + ' ' + (p[1] + S * .03) + ') scale(' + (S / 64) + ')">' + face(0, 0, 1, '#fff') + '</g>' : ''); }); });
      SV.innerHTML = h;
    }
    function stats() {
      var got = lv ? lv.ends.filter(function (e, c) { return complete(c); }).length : 0;
      var filled = owner.filter(function (x) { return x >= 0; }).length;
      ctx.stats([[L('flPipes'), got + '/' + (lv ? lv.ends.length : 0)], [L('flFill'), Math.round(filled / (N * N) * 100) + '%'], [L('moves'), moves], [L('flSolved'), DB.best['flow.n'] || 0]]);
    }
    function persist() { if (lv && !done) ctx.save({ lv: lv, p: paths, m: moves }); }
    function newLevel(n) {
      size = n || size; DB.set.flN = size; saveDB();
      N = size; lv = flGenerate(N); paths = lv.ends.map(function () { return []; }); endAt = {};
      lv.ends.forEach(function (e, c) { endAt[e[0]] = c; endAt[e[1]] = c; });
      moves = 0; done = false; rebuildOwner(); layout(); stats(); persist();
    }
    function cellAt(e) { var r = B.getBoundingClientRect(), x = Math.floor((e.clientX - r.left - B.clientLeft) / S), y = Math.floor((e.clientY - r.top - B.clientTop) / S); return (x >= 0 && y >= 0 && x < N && y < N) ? y * N + x : -1; }
    ctx.ptr(B, 'pointerdown', function (e) {
      if (done || !lv) return;
      var i = cellAt(e); if (i < 0) return;
      try { B.setPointerCapture(e.pointerId); } catch (_) {}
      var c;
      if (endAt[i] != null) { c = endAt[i]; paths[c] = [i]; }
      else if (owner[i] >= 0) { c = owner[i]; paths[c] = paths[c].slice(0, paths[c].indexOf(i) + 1); }
      else return;
      drag = { c: c, last: i }; rebuildOwner(); draw(); stats(); vib(5);
    });
    function extend(i) {
      var p = paths[drag.c], c = drag.c;
      var k = p.indexOf(i);
      if (k >= 0) { paths[c] = p.slice(0, k + 1); }                                 // назад по своей трубе
      else {
        if (complete(c) || (endAt[i] != null && endAt[i] !== c)) return false;
        if (owner[i] >= 0 && owner[i] !== c) { var o = owner[i]; paths[o] = paths[o].slice(0, paths[o].indexOf(i)); } // режем чужую
        p.push(i);
        if (endAt[i] === c) vib(12);
      }
      drag.last = i; rebuildOwner();
      return true;
    }
    function trace(e) {
      if (!drag) return;
      var i = cellAt(e), from = drag.last;
      if (i < 0 || i === from) return;
      var step;
      if (Math.floor(i / N) === Math.floor(from / N)) step = Math.sign(i - from);
      else if (i % N === from % N) step = Math.sign(i - from) * N;
      else return;
      // Быстрое движение может перескочить через клетки между двумя событиями.
      while (drag.last !== i && extend(drag.last + step)) {}
      if (drag.last !== from) { draw(); stats(); }
    }
    ctx.ptr(B, 'pointermove', trace);
    function end() {
      if (!drag) return; drag = null; moves++;
      stats(); persist();
      if (lv.ends.every(function (e, c) { return complete(c); }) && owner.every(function (x) { return x >= 0; })) win();
      else if (lv.ends.every(function (e, c) { return complete(c); })) ctx.toast(L('flFillAll'));
    }
    ctx.ptr(B, 'pointerup', function (e) { trace(e); end(); });
    ctx.ptr(B, 'pointercancel', end);
    function win() {
      done = true; ctx.clear(); vib(60);
      DB.best['flow.n'] = (DB.best['flow.n'] || 0) + 1; saveDB(); stats();
      B.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.03)' }, { transform: 'scale(1)' }], { duration: 400 });
      setTimeout(function () { if (ctx.alive()) ctx.modal({ title: L('flDone'), text: L('moves') + ': ' + moves, buttons: [{ label: L('flNext'), primary: true, fn: function () { newLevel(); } }, { label: L('level'), fn: pickSize }] }); }, 500);
    }
    function pickSize() {
      ctx.modal({ title: L('level'), buttons: [5, 6, 7, 8, 9].map(function (k, j) { return { label: k + ' × ' + k, primary: k === size, c: ['var(--mn)', 'var(--cy)', 'var(--yl)', 'var(--or)', 'var(--rd)'][j], fn: function () { newLevel(k); } }; }).concat([{ label: L('cancel') }]) });
    }
    ctx.tools([
      { ic: IC.restart, fn: function () { if (!lv) return; paths = lv.ends.map(function () { return []; }); moves = 0; done = false; rebuildOwner(); draw(); stats(); persist(); } },
      { ic: IC.level, fn: pickSize }
    ]);
    ctx.onResize(layout);
    var sv = ctx.load();
    if (sv && sv.lv) { lv = sv.lv; N = lv.N; size = N; paths = sv.p; moves = sv.m; endAt = {}; lv.ends.forEach(function (e, c) { endAt[e[0]] = c; endAt[e[1]] = c; }); rebuildOwner(); layout(); stats(); }
    else newLevel(size);
  }
});

// ── games/snake.js ──
// ── Змейка ──
// Поле 15×15, управление свайпами или стрелками. С каждой едой змейка длиннее
// и быстрее. Стена или свой хвост — конец.
reg({
  id: 'snake', styles: true, color: NEON.mn, name: { ru: 'Змейка', en: 'Snake' },
  icon: GAME_ICONS.snake,
  bestText: function () { var b = DB.best.snake; return b ? L('best') + ' ' + b : ''; },
  mount: function (ctx) {
    var N = 15;
    var wrap = el('div', 'pg-center'), box = el('div', 'pg-sn'), cv = el('canvas'), bar = el('div', 'pg-turn');
    box.appendChild(cv); wrap.appendChild(box); wrap.appendChild(bar); ctx.body.appendChild(wrap);
    var g = cv.getContext('2d'), dpr = Math.min(2, pwin.devicePixelRatio || 1);
    var S = 0, snake = [], dir = [1, 0], queue = [], food = null, score = 0, alive = false, paused = true, speed = 7, acc = 0, lastT = 0, raf = 0, eaten = 0;
    function layout() {
      var r = ctx.body.getBoundingClientRect(), s = Math.floor(Math.min(r.width - 20, r.height - 50, 520));
      S = s / N; cv.width = cv.height = s * dpr; cv.style.width = cv.style.height = s + 'px'; g.setTransform(dpr, 0, 0, dpr, 0, 0); render();
    }
    function place() { var free = []; for (var i = 0; i < N * N; i++) if (!snake.some(function (p) { return p[0] === i % N && p[1] === (i / N | 0); })) free.push(i); var f = free[rnd(free.length)]; food = [f % N, f / N | 0]; }
    function stats() { ctx.stats([[L('score'), score], [L('snLen'), snake.length], [L('best'), Math.max(DB.best.snake || 0, score)]]); bar.innerHTML = paused && alive ? '<b>' + L('snTap') + '</b>' : !alive ? '' : L('snSwipe'); }
    function start() { snake = [[4, 7], [3, 7], [2, 7]]; dir = [1, 0]; queue = []; score = 0; eaten = 0; speed = 7; alive = true; paused = true; place(); stats(); render(); }
    function turn(d) {
      var last = queue.length ? queue[queue.length - 1] : dir;
      var same = d[0] === last[0] && d[1] === last[1], back = d[0] === -last[0] && d[1] === -last[1];
      if (!same && !back && queue.length < 3) queue.push(d);
      if (paused && alive) { paused = false; lastT = 0; loop(); stats(); }
    }
    function step() {
      if (queue.length) dir = queue.shift();
      var h = snake[0], nh = [h[0] + dir[0], h[1] + dir[1]];
      var hitWall = nh[0] < 0 || nh[1] < 0 || nh[0] >= N || nh[1] >= N;
      var grow = food && nh[0] === food[0] && nh[1] === food[1];
      var body = grow ? snake : snake.slice(0, -1);
      if (hitWall || body.some(function (p) { return p[0] === nh[0] && p[1] === nh[1]; })) return die();
      snake.unshift(nh);
      if (grow) { score += 10 + eaten; eaten++; speed = Math.min(16, 7 + eaten * .3); vib(12); place(); stats(); }
      else snake.pop();
    }
    function die() {
      alive = false; vib([40, 30, 60]); render(); stats();
      var rec = ctx.setBest('snake', score);
      ctx.modal({ title: L('gameOver'), html: '<div class="big">' + score + '</div>' + (rec ? '<div class="rec">' + L('newRecord') + '</div>' : ''), buttons: [{ label: L('playAgain'), primary: true, fn: start }] });
    }
    function loop(t) {
      raf = 0; if (!ctx.alive() || !alive || paused) return;
      if (t) { if (!lastT) lastT = t; acc += (t - lastT) / 1000; lastT = t; }
      while (acc >= 1 / speed && alive) { acc -= 1 / speed; step(); }
      render();
      if (alive && !paused) raf = requestAnimationFrame(loop);
    }
    ctx.onLeave(function () { if (raf) cancelAnimationFrame(raf); });
    ctx.onHide(function () { if (alive && !paused) { paused = true; stats(); } });
    function render() {
      var W = S * N, st = ST(), neon = TH() === 'neon';
      g.clearRect(0, 0, W, W);
      for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) if ((x + y) % 2) { g.fillStyle = neon ? 'rgba(53,240,176,.04)' : 'rgba(120,80,150,.06)'; g.fillRect(x * S, y * S, S, S); }
      // еда
      if (food) {
        var fx = (food[0] + .5) * S, fy = (food[1] + .5) * S;
        if (neon) { g.shadowColor = NEON.pk; g.shadowBlur = 12; g.fillStyle = NEON.pk; g.beginPath(); g.arc(fx, fy, S * .28, 0, 6.283); g.fill(); g.shadowBlur = 0; }
        else if (st === 'faces') { g.fillStyle = '#ff5f95'; heart(fx, fy, S * .36); }
        else { g.fillStyle = '#ef4054'; g.beginPath(); g.arc(fx, fy + S * .04, S * .32, 0, 6.283); g.fill(); g.fillStyle = '#2fbf71'; g.beginPath(); g.ellipse(fx + S * .1, fy - S * .3, S * .12, S * .06, -.6, 0, 6.283); g.fill(); }
      }
      // тело
      for (var i = snake.length - 1; i >= 0; i--) {
        var p = snake[i], cx = (p[0] + .5) * S, cy = (p[1] + .5) * S, rr = S * (i ? .42 : .48);
        if (neon) { g.shadowColor = NEON.mn; g.shadowBlur = 10; g.fillStyle = i ? 'rgba(53,240,176,.25)' : 'rgba(53,240,176,.5)'; g.strokeStyle = NEON.mn; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, rr, 0, 6.283); g.fill(); g.stroke(); g.shadowBlur = 0; }
        else {
          var col = st === 'faces' ? (i % 2 ? '#ffb3cf' : '#c9b2ff') : (i % 2 ? '#3fb86a' : '#2fa05a');
          if (!i) col = st === 'faces' ? '#ff8fbb' : '#27924f';
          g.fillStyle = col; g.beginPath(); g.arc(cx, cy, rr, 0, 6.283); g.fill();
          g.fillStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.arc(cx - rr * .3, cy - rr * .35, rr * .3, 0, 6.283); g.fill();
        }
      }
      // голова: глаза по направлению
      if (snake.length) {
        var h = snake[0], hx = (h[0] + .5) * S, hy = (h[1] + .5) * S, px = -dir[1], py = dir[0];
        [-1, 1].forEach(function (s) {
          var ex = hx + dir[0] * S * .12 + px * s * S * .18, ey = hy + dir[1] * S * .12 + py * s * S * .18;
          g.fillStyle = neon ? '#fff' : '#fff'; g.beginPath(); g.arc(ex, ey, S * .11, 0, 6.283); g.fill();
          g.fillStyle = '#231a2c'; g.beginPath(); g.arc(ex + dir[0] * S * .03, ey + dir[1] * S * .03, S * .06, 0, 6.283); g.fill();
        });
        if (st === 'faces' && !neon) { g.fillStyle = 'rgba(255,95,149,.55)'; [-1, 1].forEach(function (s) { g.beginPath(); g.ellipse(hx - dir[0] * S * .08 + px * s * S * .3, hy - dir[1] * S * .08 + py * s * S * .3, S * .08, S * .05, 0, 0, 6.283); g.fill(); }); }
      }
    }
    function heart(x, y, r) { g.beginPath(); g.moveTo(x, y + r * .8); g.bezierCurveTo(x - r * 1.4, y - r * .2, x - r * .6, y - r * 1.1, x, y - r * .4); g.bezierCurveTo(x + r * .6, y - r * 1.1, x + r * 1.4, y - r * .2, x, y + r * .8); g.fill(); }
    // управление
    swipeInput(ctx, box, 12, function (x, y) { if (alive) turn([x, y]); }, function () { if (alive && paused) turn(dir); });
    ctx.onKey(function (e) {
      var m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1] }[e.key];
      if (m) { e.preventDefault(); turn(m); }
      if (e.key === ' ') { paused = !paused; if (!paused) { lastT = 0; loop(); } stats(); }
    });
    ctx.tools([{ ic: ico('<path d="M8 5v14M16 5v14"/>'), fn: function () { if (!alive) return; paused = true; stats(); } }, { ic: IC.restart, fn: start }]);
    ctx.onResize(layout);
    layout(); start();
  }
});

// ── games/mahjong.js ──
// ── Маджонг (пасьянс) ──
// Снимаются пары одинаковых свободных костей: сверху ничего не лежит и свободен
// левый или правый край. Раздача строится от конца: кости раскладываются парами
// в порядке, в котором их можно снимать, поэтому решение есть всегда.
var MJ_POS = [];
// слой 0 — 8 рядов (8/10/…/8), слой 1 — 6×6 начиная с x=4,y=2; слой 2 — 4×4 с x=6,y=4; слой 3 — 2×2 с x=8,y=6
(function () {
  var out = [], w0 = [8, 10, 10, 10, 10, 10, 10, 8];
  w0.forEach(function (w, row) { for (var k = 0; k < w; k++) out.push({ x: (10 - w) + k * 2, y: row * 2, z: 0 }); });
  [[6, 4, 2, 1], [4, 6, 4, 2], [2, 8, 6, 3]].forEach(function (L) { for (var r = 0; r < L[0]; r++) for (var c = 0; c < L[0]; c++) out.push({ x: L[1] + c * 2, y: L[2] + r * 2, z: L[3] }); });
  MJ_POS = out;
})();
function mjFree(pos, alive, k) {
  var p = pos[k];
  var leftBlocked = false, rightBlocked = false;
  for (var j = 0; j < pos.length; j++) {
    if (!alive[j] || j === k) continue;
    var q = pos[j];
    if (q.z === p.z + 1 && Math.abs(q.x - p.x) < 2 && Math.abs(q.y - p.y) < 2) return false;
    if (q.z === p.z && Math.abs(q.y - p.y) < 2) { if (q.x === p.x - 2) leftBlocked = true; if (q.x === p.x + 2) rightBlocked = true; }
  }
  return !(leftBlocked && rightBlocked);
}
// раскладка «от конца»: всегда есть порядок снятия
function mjDeal(alive) {
  var idx = []; alive.forEach(function (a, k) { if (a) idx.push(k); });
  for (var attempt = 0; attempt < 100; attempt++) {
    var faces = []; for (var f = 0; f < 36; f++) faces.push(f, f);
    shuffleArr(faces);
    var left = {}, ok = true, res = {}, n = 0;
    idx.forEach(function (k) { left[k] = true; });
    var alv = MJ_POS.map(function (_, k) { return !!left[k]; });
    while (n < idx.length / 2) {
      var fr = idx.filter(function (k) { return alv[k] && mjFree(MJ_POS, alv, k); });
      if (fr.length < 2) { ok = false; break; }
      var a = fr.splice(rnd(fr.length), 1)[0];
      alv[a] = false;
      var fr2 = idx.filter(function (k) { return alv[k] && mjFree(MJ_POS, alv, k); });
      if (!fr2.length) { ok = false; break; }
      var b = fr2[rnd(fr2.length)]; alv[b] = false;
      var face = faces[n % faces.length]; res[a] = res[b] = face; n++;
    }
    if (ok) return res;
  }
  return null;
}
var MJ_CACHE = {};
function mjFace(f) { var k = f + ST() + TH(); return MJ_CACHE[k] || (MJ_CACHE[k] = skMahjong(f, ST())); }
function mjFaceOld(f) {
  var k = f + TH(); if (MJ_CACHE[k]) return MJ_CACHE[k];
  var s = '', B = '#2f6fd6', R = '#d8343f', G = '#1f9a5a';
  if (f < 9) {   // круги
    var n = f + 1, cols = [B, R, G], P = { 1: [[32, 40]], 2: [[32, 26], [32, 54]], 3: [[20, 22], [32, 40], [44, 58]], 4: [[21, 26], [43, 26], [21, 54], [43, 54]], 5: [[21, 24], [43, 24], [32, 40], [21, 56], [43, 56]], 6: [[21, 20], [43, 20], [21, 40], [43, 40], [21, 60], [43, 60]], 7: [[18, 16], [32, 23], [46, 30], [21, 46], [43, 46], [21, 62], [43, 62]], 8: [[21, 14], [43, 14], [21, 30], [43, 30], [21, 46], [43, 46], [21, 62], [43, 62]], 9: [[17, 18], [32, 18], [47, 18], [17, 40], [32, 40], [47, 40], [17, 62], [32, 62], [47, 62]] }[n];
    var rr = n > 6 ? 6 : n > 3 ? 7.5 : n > 1 ? 9 : 13;
    P.forEach(function (p, i) { s += glow('<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + rr + '"/>', cols[i % 3], 1.8, .3); });
  } else if (f < 18) {  // палочки
    var m = f - 8, cols2 = [G, G, R], P2 = [];
    var rows = m <= 3 ? [m] : m <= 6 ? [Math.ceil(m / 2), Math.floor(m / 2)] : [3, m - 6, 3];
    rows.forEach(function (cnt, ri) { for (var c = 0; c < cnt; c++) P2.push([32 + (c - (cnt - 1) / 2) * 15, rows.length === 1 ? 40 : 18 + ri * (rows.length === 2 ? 40 : 22)]); });
    P2.forEach(function (p, i) { s += glow('<path d="M' + p[0] + ' ' + (p[1] - 9) + 'V' + (p[1] + 9) + 'M' + (p[0] - 3) + ' ' + p[1] + 'h6"/>', cols2[i % 3], 3, 0); });
  } else if (f < 27) {  // знаки
    var d = f - 17;
    s = '<text x="32" y="38" text-anchor="middle" font-size="30" font-weight="900" font-family="Georgia,serif" fill="' + (TH() === 'neon' ? NEON.pk : R) + '">' + d + '</text>' + glow('<path d="M18 54h28M24 48l8 10 8-10"/>', TH() === 'neon' ? NEON.vi : '#2a2230', 2);
  } else if (f < 31) {  // ветры
    var lt = (LANG === 'zh-CN' ? ['北', '东', '南', '西'] : LANG === 'ru' ? ['С', 'В', 'Ю', 'З'] : ['N', 'E', 'S', 'W'])[f - 27];
    s = '<text x="32" y="50" text-anchor="middle" font-size="38" font-weight="900" font-family="Georgia,serif" fill="' + (TH() === 'neon' ? NEON.cy : '#1f2a5a') + '">' + lt + '</text>';
  } else if (f < 34) {  // драконы
    var dc = [R, G, B][f - 31];
    s = glow('<rect x="14" y="16" width="36" height="48" rx="6"/><rect x="22" y="24" width="20" height="32" rx="3"/>', dc, 3, .12);
  } else if (f === 34) {
    s = glow('<path d="M32 22c4-8 14-6 12 2 8-2 10 8 2 12 8 4 4 14-4 10 0 8-10 10-12 2-6 6-16 0-10-8-8-2-6-12 2-12-4-8 6-12 10-6z"/>', R, 2, .3) + glow('<circle cx="32" cy="40" r="5"/>', '#e8a21a', 2, .6);
  } else {
    s = glow('<path d="M40 16a20 20 0 1 0 12 30 16 16 0 1 1-12-30z"/>', '#e8a21a', 2.4, .4);
  }
  return (MJ_CACHE[k] = '<svg viewBox="0 0 64 80" stroke-linecap="round" stroke-linejoin="round">' + s + '</svg>');
}
reg({
  id: 'mahjong', styles: true, color: NEON.rd, name: { ru: 'Маджонг', en: 'Mahjong' },
  icon: GAME_ICONS.mahjong,
  bestText: function () { var b = DB.best.mahjong; return b != null ? L('best') + ' ' + fmtTime(b) : ''; },
  mount: function (ctx) {
    var B = el('div', 'pg-mj'); ctx.body.appendChild(B);
    var faces = {}, alive = MJ_POS.map(function () { return true; }), els = [], sel = -1, hist = [], secs = 0, t0 = 0, started = false, done = false, tw = 0, th = 0, dep = 0;
    MJ_POS.forEach(function (p, k) { var e = el('div', 'pg-mjt'); e.dataset.k = k; B.appendChild(e); els.push(e); });
    function layout() {
      var r = ctx.body.getBoundingClientRect();
      tw = Math.min((r.width - 16) / 10.4, (r.height - 16) / (8 * 1.3 + .5)); th = tw * 1.3; dep = tw * .12;
      var W = tw * 10 + dep * 3, H = th * 8 + dep * 3;
      B.style.width = W + 'px'; B.style.height = H + 'px';
      B.style.left = (r.width - W) / 2 + 'px'; B.style.top = (r.height - H) / 2 + 'px';
      MJ_POS.forEach(function (p, k) {
        Object.assign(els[k].style, { width: tw + 'px', height: th + 'px', left: (p.x / 2 * tw + dep * (3 - p.z)) + 'px', top: (p.y / 2 * th + dep * (3 - p.z)) + 'px', zIndex: p.z * 1000 + p.y * 20 + (20 - p.x) });
        els[k].style.setProperty('--d', dep + 'px');
      });
      draw();
    }
    function freeList() { var o = []; for (var k = 0; k < MJ_POS.length; k++) if (alive[k] && mjFree(MJ_POS, alive, k)) o.push(k); return o; }
    function pairs() { var fl = freeList(), by = {}, n = 0; fl.forEach(function (k) { by[faces[k]] = (by[faces[k]] || 0) + 1; }); for (var f in by) n += by[f] >> 1; return n; }
    function draw() {
      var fl = freeList();
      els.forEach(function (e, k) {
        if (!alive[k]) { e.style.display = 'none'; return; }
        e.style.display = '';
        if (e.dataset.f !== String(faces[k]) || e.dataset.t !== TH()) { e.innerHTML = mjFace(faces[k]); e.dataset.f = faces[k]; e.dataset.t = TH(); }
        e.classList.toggle('free', fl.indexOf(k) >= 0);
        e.classList.toggle('sel', k === sel);
      });
      stats();
    }
    function stats() { var left = alive.filter(Boolean).length; ctx.stats([[L('mjLeft'), left], [L('mjPairs'), pairs()], [L('time'), fmtTime(secs)], [L('best'), DB.best.mahjong != null ? fmtTime(DB.best.mahjong) : '—']]); }
    function persist() { if (!done) ctx.save({ f: faces, a: alive, t: secs }); }
    function deal() {
      alive = MJ_POS.map(function () { return true; });
      faces = mjDeal(alive); sel = -1; hist = []; secs = 0; started = false; done = false;
      els.forEach(function (e) { e.dataset.f = ''; });
      draw(); persist();
      els.forEach(function (e, k) { e.animate([{ opacity: 0, transform: 'translateY(-20px)' }, { opacity: 1, transform: 'none' }], { duration: 300, delay: k * 4, fill: 'backwards' }); });
    }
    function tap(k) {
      if (done || !alive[k]) return;
      if (!mjFree(MJ_POS, alive, k)) { els[k].classList.remove('no'); void els[k].offsetWidth; els[k].classList.add('no'); return; }
      if (sel < 0 || sel === k) { sel = sel === k ? -1 : k; vib(5); draw(); return; }
      if (faces[sel] !== faces[k]) { sel = k; draw(); return; }
      if (!started) { started = true; t0 = ctx.now(); }
      var a = sel, b = k; hist.push([a, b]); sel = -1; vib(15);
      [a, b].forEach(function (x) { els[x].animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(1.2)', opacity: 0 }], { duration: 220 }); });
      setTimeout(function () {
        if (!ctx.alive()) return;
        alive[a] = alive[b] = false; draw(); persist();
        if (!alive.some(Boolean)) return win();
        if (!pairs()) ctx.modal({ title: L('mjStuck'), buttons: [{ label: L('mjShuffle'), primary: true, fn: reshuffle }, { label: L('undo'), fn: undo }] });
      }, 200);
    }
    function reshuffle() {
      var nf = mjDeal(alive); if (!nf) return;
      for (var k in nf) faces[k] = nf[k];
      sel = -1; draw(); persist(); vib(20);
    }
    function undo() { var p = hist.pop(); if (!p) return; alive[p[0]] = alive[p[1]] = true; sel = -1; draw(); persist(); }
    function hint() {
      var fl = freeList(), by = {};
      for (var i = 0; i < fl.length; i++) { var f = faces[fl[i]]; if (by[f] != null) { [by[f], fl[i]].forEach(function (x) { els[x].classList.remove('hint'); void els[x].offsetWidth; els[x].classList.add('hint'); }); return; } by[f] = fl[i]; }
      ctx.toast(L('mjStuck'));
    }
    function win() {
      done = true; ctx.clear(); vib(80);
      var rec = ctx.setBest('mahjong', secs, true);
      ctx.modal({ title: L('youWin'), lock: true, html: '<div class="big">' + fmtTime(secs) + '</div>' + (rec ? '<div class="rec">' + L('newRecord') + '</div>' : ''), buttons: [{ label: L('playAgain'), primary: true, fn: deal }] });
    }
    B.addEventListener('click', function (e) { var t = e.target.closest('.pg-mjt'); if (t) tap(+t.dataset.k); });
    ctx.tools([
      { ic: IC.hint, fn: hint },
      { ic: IC.undo, fn: undo },
      { ic: ico('<path d="M4 7h3l10 10h3M4 17h3l3-3M14 10l3-3h3"/><path d="M18 4l2 3-2 3M18 14l2 3-2 3"/>'), fn: reshuffle },
      { ic: IC.restart, fn: function () { ctx.modal({ title: L('newGameQ'), buttons: [{ label: L('newGame'), primary: true, fn: deal }, { label: L('cancel') }] }); } }
    ]);
    ctx.every(function () { if (started && !done) { secs = (ctx.now() - t0) / 1000 | 0; stats(); if (secs % 5 === 0) persist(); } }, 1000);
    ctx.onResize(layout);
    var sv = ctx.load();
    if (sv && sv.f) { faces = sv.f; alive = sv.a; secs = sv.t || 0; started = secs > 0; t0 = ctx.now() - secs * 1000; layout(); }
    else { layout(); deal(); }
  }
});

// ── games/klondike.js ──
// ── Косынка (Klondike) ──
// Нажатие на карту само ищет ей место (сначала «дом», потом стопки), можно и
// перетаскивать. Колода сдаёт по одной или по три карты.
var RANKS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
function cardFace(s, r) { return skCard(s, r, ST()); }
function cardFaceOld(s, r) {
  if (TH() !== 'neon') {
    var su = '<g fill="currentColor">' + SUIT_PATH[s] + '</g>';
    return '<div class="in"><div class="fa"><div class="rk">' + RANKS[r] + '</div><svg class="s1" viewBox="0 0 24 24">' + su + '</svg><svg class="s2" viewBox="0 0 24 24">' + su + '</svg></div><div class="bk"></div></div>';
  }
  var c = (s === 1 || s === 2) ? '#ff5f8f' : '#4cc3ff';
  return '<div class="in"><div class="fa"><div class="rk">' + RANKS[r] + '</div>' +
    '<svg class="s1" viewBox="0 0 24 24" stroke-linejoin="round">' + glow(SUIT_PATH[s], c, 1.5, .2, 'neon') + '</svg>' +
    '<svg class="s2" viewBox="0 0 24 24" stroke-linejoin="round">' + glow(SUIT_PATH[s], c, 1.1, .14, 'neon') + '</svg></div><div class="bk"></div></div>';
}
reg({
  id: 'klondike', styles: true, color: NEON.cy, name: { ru: 'Косынка', en: 'Klondike' },
  icon: GAME_ICONS.klondike,
  bestText: function () { var b = DB.best['klondike.1'], b3 = DB.best['klondike.3']; var x = b != null ? b : b3; return x != null ? L('best') + ' ' + fmtTime(x) : ''; },
  mount: function (ctx) {
    var K = el('div', 'pg-kl'); ctx.body.appendChild(K);
    var C = [], P = {}, draw = 1, moves = 0, secs = 0, t0 = 0, started = false, won = false, undoStack = [], lay = {}, busy = false;
    var KEYS = ['st', 'ws', 'f0', 'f1', 'f2', 'f3', 't0', 't1', 't2', 't3', 't4', 't5', 't6'];
    var slots = {};
    KEYS.forEach(function (k) {
      if (k === 'ws') return;
      var s = el('div', 'pg-slot' + (k === 'st' ? ' st' : ''), k === 'st' ? IC.restart : k[0] === 'f' ? '<span style="font-weight:900;font-size:1.3em">A</span>' : '<span style="font-weight:900;font-size:1.3em">K</span>');
      s.dataset.k = k; K.appendChild(s); slots[k] = s;
    });
    for (var s = 0; s < 4; s++) for (var r = 1; r <= 13; r++) {
      var id = C.length, e = el('div', 'pg-cd dn' + ((s === 1 || s === 2) ? ' red' : ''), cardFace(s, r));
      e.dataset.id = id; K.appendChild(e);
      C.push({ id: id, s: s, r: r, up: false, el: e, x: 0, y: 0 });
    }
    var red = function (c) { return c.s === 1 || c.s === 2; };
    function top(k) { var p = P[k]; return p.length ? C[p[p.length - 1]] : null; }
    function where(id) { for (var i = 0; i < KEYS.length; i++) { var k = KEYS[i], ix = P[k].indexOf(id); if (ix >= 0) return { k: k, i: ix }; } return null; }

    // ── раскладка ──
    function layout() {
      var r = ctx.body.getBoundingClientRect(), W = r.width, H = r.height;
      var pad = 6, g = Math.max(3, W * .012);
      var cw = Math.min((W - 2 * pad - 6 * g) / 7, 96, (H - 3 * pad) / 1.42 / 3.2);
      var ch = cw * 1.42, left = (W - (7 * cw + 6 * g)) / 2;
      lay = { W: W, H: H, pad: pad, g: g, cw: cw, ch: ch, left: left, topY: pad, tabY: pad + ch + g * 2.5 };
      K.style.setProperty('--cw', cw + 'px');
      C.forEach(function (c) { c.el.style.width = cw + 'px'; c.el.style.height = ch + 'px'; });
      KEYS.forEach(function (k) { if (slots[k]) { var p = slotPos(k); Object.assign(slots[k].style, { left: p[0] + 'px', top: p[1] + 'px', width: cw + 'px', height: ch + 'px' }); } });
      render();
    }
    function colX(i) { return lay.left + i * (lay.cw + lay.g); }
    function slotPos(k) {
      if (k === 'st') return [colX(0), lay.topY];
      if (k === 'ws') return [colX(1), lay.topY];
      if (k[0] === 'f') return [colX(3 + +k[1]), lay.topY];
      return [colX(+k[1]), lay.tabY];
    }
    function fanOf(k) {
      var p = P[k], fd = lay.ch * .11, fu = lay.ch * .27;
      var downs = 0, ups = 0;
      for (var i = 0; i < p.length - 1; i++) { if (C[p[i]].up) ups++; else downs++; }
      var avail = lay.H - lay.tabY - lay.pad;
      var need = lay.ch + downs * fd + ups * fu;
      if (need > avail && ups) fu = Math.max(lay.ch * .13, (avail - lay.ch - downs * fd) / ups);
      if (lay.ch + downs * fd + ups * fu > avail && downs) fd = Math.max(lay.ch * .05, (avail - lay.ch - ups * fu) / downs);
      return { fd: fd, fu: fu };
    }
    function setPos(c, x, y, z) {
      c.x = x; c.y = y;
      c.el.style.transform = 'translate(' + x + 'px,' + y + 'px)';
      c.el.style.zIndex = z;
      c.el.classList.toggle('dn', !c.up);
    }
    function render() {
      var z = 1;
      P.st.forEach(function (id) { var p = slotPos('st'); setPos(C[id], p[0], p[1], z++); });
      var ws = P.ws, base = slotPos('ws'), show = draw === 3 ? Math.min(3, ws.length) : 1;
      ws.forEach(function (id, i) {
        var off = i - (ws.length - show); off = off > 0 ? off : 0;
        setPos(C[id], base[0] + off * lay.cw * .3, base[1], z++);
      });
      for (var f = 0; f < 4; f++) P['f' + f].forEach(function (id) { var p = slotPos('f' + f); setPos(C[id], p[0], p[1], z++); });
      for (var t = 0; t < 7; t++) {
        var k = 't' + t, p0 = slotPos(k), fan = fanOf(k), y = p0[1];
        P[k].forEach(function (id) { var c = C[id]; setPos(c, p0[0], y, z++); y += c.up ? fan.fu : fan.fd; });
      }
      slots.st.style.opacity = P.st.length ? 0 : 1;
      autoBtn();
    }
    function stats() {
      var b = DB.best['klondike.' + draw];
      ctx.stats([[L('time'), fmtTime(secs)], [L('moves'), moves], [L('best'), b != null ? fmtTime(b) : '—']]);
    }

    // ── правила ──
    function canF(c, f) { var tp = top('f' + f); return tp ? (tp.s === c.s && c.r === tp.r + 1) : c.r === 1; }
    function canT(c, t) { var tp = top('t' + t); return tp ? (tp.up && red(tp) !== red(c) && c.r === tp.r - 1) : c.r === 13; }
    function snap() { return { P: JSON.parse(JSON.stringify(P)), up: C.map(function (c) { return c.up ? 1 : 0; }), m: moves }; }
    function restore(s) { P = JSON.parse(JSON.stringify(s.P)); s.up.forEach(function (u, i) { C[i].up = !!u; }); moves = s.m; }
    function persist() { if (won) return; var s = snap(); s.d = draw; s.t = secs; ctx.save(s); }
    function begin() { if (!started) { started = true; t0 = ctx.now() - secs * 1000; } }
    function after() {
      moves++; begin();
      for (var t = 0; t < 7; t++) { var tp = top('t' + t); if (tp && !tp.up) tp.up = true; }
      render(); stats(); persist(); tools.u.disabled = !undoStack.length;
      if (P.f0.length + P.f1.length + P.f2.length + P.f3.length === 52) winGame();
    }
    function moveCards(from, idx, to) {
      undoStack.push(snap()); if (undoStack.length > 300) undoStack.shift();
      var cards = P[from].splice(idx);
      P[to] = P[to].concat(cards);
      vib(8); after();
    }
    function drawCards() {
      if (busy || won) return;
      if (!P.st.length) {
        if (!P.ws.length) return;
        undoStack.push(snap());
        P.st = P.ws.reverse(); P.ws = [];
        P.st.forEach(function (id) { C[id].up = false; });
      } else {
        undoStack.push(snap());
        for (var i = 0; i < draw && P.st.length; i++) { var id = P.st.pop(); C[id].up = true; P.ws.push(id); }
      }
      after();
    }
    function nope(c) { c.el.classList.remove('no'); void c.el.offsetWidth; c.el.classList.add('no'); }
    function autoMove(id) {
      var w = where(id), c = C[id]; if (!w || !c.up) return;
      var isTop = w.i === P[w.k].length - 1;
      if (isTop && w.k[0] !== 'f') for (var f = 0; f < 4; f++) if (canF(c, f)) return moveCards(w.k, w.i, 'f' + f);
      var src = w.k[0] === 't' ? +w.k[1] : -1, empty = -1;
      for (var n = 1; n <= 7; n++) {
        var t = (Math.max(src, 0) + n) % 7; if (t === src) continue;
        if (!canT(c, t)) continue;
        if (P['t' + t].length) return moveCards(w.k, w.i, 't' + t);
        if (empty < 0 && !(w.k[0] === 't' && w.i === 0)) empty = t;
      }
      if (empty >= 0) return moveCards(w.k, w.i, 't' + empty);
      nope(c);
    }
    function undo() {
      if (!undoStack.length || busy || won) return;
      restore(undoStack.pop()); render(); stats(); persist();
      tools.u.disabled = !undoStack.length;
    }

    // ── собрать всё в «дом» ──
    function canAuto() {
      if (P.st.length || P.ws.length || won) return false;
      for (var t = 0; t < 7; t++) if (P['t' + t].some(function (id) { return !C[id].up; })) return false;
      return true;
    }
    var autoEl = el('button', 'pg-btn pg-auto', L('autoFinish'));
    autoEl.onclick = finishAll;
    // У поля свой обработчик касаний для карт. Кнопка живёт рядом с полем.
    function autoBtn() { var on = canAuto() && !busy; if (on && !autoEl.isConnected) ctx.body.appendChild(autoEl); if (!on && autoEl.isConnected) autoEl.remove(); }
    async function finishAll() {
      busy = true; autoEl.remove();
      while (ctx.alive() && !won) {
        var best = null, bt = -1, bf = -1;
        for (var t = 0; t < 7; t++) { var c = top('t' + t); if (!c) continue; for (var f = 0; f < 4; f++) if (canF(c, f) && (!best || c.r < best.r)) { best = c; bt = t; bf = f; } }
        if (!best) break;
        P['t' + bt].pop(); P['f' + bf].push(best.id); moves++;
        render(); stats();
        if (P.f0.length + P.f1.length + P.f2.length + P.f3.length === 52) { busy = false; winGame(); break; }
        await wait(90);
      }
      busy = false;
    }

    // ── победа ──
    function winGame() {
      won = true; ctx.clear(); vib(80);
      var rec = ctx.setBest('klondike.' + draw, secs, true);
      C.forEach(function (c, i) {
        var dx = (Math.random() - .5) * lay.W, dy = lay.H * (.6 + Math.random() * .6);
        c.el.animate([{ transform: 'translate(' + c.x + 'px,' + c.y + 'px) rotate(0)' }, { transform: 'translate(' + (c.x + dx) + 'px,' + (c.y + dy) + 'px) rotate(' + (Math.random() * 720 - 360) + 'deg)', opacity: 0 }],
          { duration: 1200, delay: i * 25, easing: 'cubic-bezier(.4,-0.3,.8,.6)', fill: 'forwards' });
      });
      setTimeout(function () {
        if (!ctx.alive()) return;
        ctx.modal({ title: L('youWin'), lock: true, html: '<div class="big">' + fmtTime(secs) + '</div><p>' + L('moves') + ': <b>' + moves + '</b></p>' + (rec ? '<div class="rec">' + L('newRecord') + '</div>' : ''),
          buttons: [{ label: L('kDraw1'), primary: true, fn: function () { deal(1); } }, { label: L('kDraw3'), primary: true, c: 'var(--pk)', fn: function () { deal(3); } }] });
      }, 1600);
    }

    // ── раздача ──
    function deal(d) {
      draw = d || draw; DB.set.klDraw = draw; saveDB();
      C.forEach(function (c) { c.el.getAnimations().forEach(function (a) { a.cancel(); }); c.up = false; });
      P = {}; KEYS.forEach(function (k) { P[k] = []; });
      var ids = shuffleArr(C.map(function (c) { return c.id; }));
      for (var t = 0; t < 7; t++) for (var i = 0; i <= t; i++) { var id = ids.pop(); P['t' + t].push(id); C[id].up = i === t; }
      P.st = ids;
      moves = 0; secs = 0; started = false; won = false; undoStack = []; busy = false;
      // карты вылетают из колоды по очереди
      var sp = slotPos('st');
      C.forEach(function (c) { c.el.style.transition = 'none'; setPos(c, sp[0], sp[1], 1); c.el.classList.add('dn'); });
      void K.offsetWidth;
      var order = [];
      for (var t2 = 0; t2 < 7; t2++) P['t' + t2].forEach(function (id) { order.push(id); });
      C.forEach(function (c) { c.el.style.transition = ''; });
      render();
      order.forEach(function (id, n) { var e = C[id].el; e.style.transitionDelay = (n * 28) + 'ms'; setTimeout(function () { e.style.transitionDelay = ''; }, n * 28 + 400); });
      stats(); persist(); tools.u.disabled = true;
    }
    function newGame() {
      ctx.modal({ title: L('kTitle'), buttons: [
        { label: L('kDraw1'), primary: true, fn: function () { deal(1); } },
        { label: L('kDraw3'), primary: true, c: 'var(--pk)', fn: function () { deal(3); } },
        { label: L('cancel') }] });
    }

    // ── ввод: нажатие или перетаскивание ──
    var drag = null;
    function pickable(id) {
      var w = where(id); if (!w) return null; var c = C[id];
      if (w.k === 'st') return { stock: true };
      if (!c.up) return null;
      if (w.k === 'ws' || w.k[0] === 'f') return w.i === P[w.k].length - 1 ? w : null;
      return w;
    }
    ctx.ptr(K, 'pointerdown', function (e) {
      if (busy || won) return;
      var ce = e.target.closest('.pg-cd'), se = e.target.closest('.pg-slot');
      if (!ce) { if (se && se.dataset.k === 'st') drawCards(); return; }
      var id = +ce.dataset.id, w = pickable(id); if (!w) return;
      if (w.stock) { drawCards(); return; }
      try { K.setPointerCapture(e.pointerId); } catch (_) {}
      var ids = P[w.k].slice(w.i);
      drag = { w: w, ids: ids, sx: e.clientX, sy: e.clientY, on: false };
    });
    ctx.ptr(K, 'pointermove', function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
      if (!drag.on) {
        if (Math.hypot(dx, dy) < 7) return;
        drag.on = true;
        drag.ids.forEach(function (id, i) { C[id].el.classList.add('drag'); C[id].el.style.zIndex = 1000 + i; });
      }
      drag.ids.forEach(function (id) { var c = C[id]; c.el.style.transform = 'translate(' + (c.x + dx) + 'px,' + (c.y + dy) + 'px)'; });
      drag.dx = dx; drag.dy = dy;
    });
    function rectOf(k) {
      var p = slotPos(k), x = p[0], y = p[1], h = lay.ch;
      if (k[0] === 't' && P[k].length) { var tp = top(k); y = tp.y; }
      return { x: x - lay.g / 2, y: y, w: lay.cw + lay.g, h: k[0] === 't' ? Math.max(h, lay.H - y) : h };
    }
    function endDrag(e, cancel) {
      var d = drag; drag = null; if (!d) return;
      d.ids.forEach(function (id) { C[id].el.classList.remove('drag'); });
      if (cancel) { render(); return; }
      if (!d.on) { autoMove(d.ids[0]); return; }
      var c = C[d.ids[0]], cx = c.x + d.dx, cy = c.y + d.dy, best = null, area = 0;
      var targets = [];
      if (d.ids.length === 1) for (var f = 0; f < 4; f++) if (canF(c, f)) targets.push('f' + f);
      for (var t = 0; t < 7; t++) if ('t' + t !== d.w.k && canT(c, t)) targets.push('t' + t);
      targets.forEach(function (k) {
        if (k === d.w.k) return;
        var r = rectOf(k);
        var ox = Math.max(0, Math.min(cx + lay.cw, r.x + r.w) - Math.max(cx, r.x));
        var oy = Math.max(0, Math.min(cy + lay.ch, r.y + r.h) - Math.max(cy, r.y));
        if (ox * oy > area) { area = ox * oy; best = k; }
      });
      if (best) moveCards(d.w.k, d.w.i, best); else render();
    }
    ctx.ptr(K, 'pointerup', function (e) { endDrag(e, false); });
    ctx.ptr(K, 'pointercancel', function (e) { endDrag(e, true); });

    var tools = ctx.tools([
      { id: 'u', ic: IC.undo, fn: undo },
      { ic: IC.cards, fn: newGame }
    ]);
    ctx.every(function () { if (started && !won) { secs = (ctx.now() - t0) / 1000 | 0; stats(); if (secs % 5 === 0) persist(); } }, 500);
    ctx.onResize(layout);

    var sv = ctx.load();
    KEYS.forEach(function (k) { P[k] = []; });
    layout();
    if (sv && sv.P) {
      draw = sv.d || 1; restore(sv); secs = sv.t || 0; started = moves > 0; if (started) t0 = ctx.now() - secs * 1000;
      render(); stats(); tools.u.disabled = true;
    } else { draw = DB.set.klDraw || 1; deal(draw); }
  }
});

// ── games/spider.js ──
// ── Паук ──
// 104 карты, 10 стопок. Переносить можно убывающую цепочку одной масти; класть —
// на карту на единицу старше любой масти или в пустую стопку. Собранная масть
// от короля до туза уходит в «дом». Колода раздаёт по карте в каждую стопку.
reg({
  id: 'spider', styles: true, color: NEON.vi, name: { ru: 'Паук', en: 'Spider' },
  icon: GAME_ICONS.spider,
  bestText: function () { var w = (DB.best['spider.w1'] || 0) + (DB.best['spider.w2'] || 0) + (DB.best['spider.w4'] || 0); return w ? L('wins') + ' ' + w : ''; },
  mount: function (ctx) {
    var K = el('div', 'pg-kl'); ctx.body.appendChild(K);
    var C = [], T = [], stock = [], done = [], suits = 1, moves = 0, secs = 0, t0 = 0, started = false, won = false, undoStack = [], lay = {}, busy = false;
    var stSlot = el('div', 'pg-slot st'); K.appendChild(stSlot);
    var colSlots = [];
    for (var i = 0; i < 10; i++) { var sl = el('div', 'pg-slot', 'K'); K.appendChild(sl); colSlots.push(sl); }
    var doneEls = [];
    function buildCards() {
      C.forEach(function (c) { c.el.remove(); }); C = [];
      var SU = suits === 1 ? [0] : suits === 2 ? [0, 1] : [0, 1, 2, 3];
      for (var d = 0; d < 104; d++) {
        var s = SU[(d / 13 | 0) % SU.length], r = d % 13 + 1;
        var e = el('div', 'pg-cd dn' + ((s === 1 || s === 2) ? ' red' : ''), cardFace(s, r));
        e.dataset.id = d; K.appendChild(e);
        C.push({ id: d, s: s, r: r, up: false, el: e, x: 0, y: 0 });
      }
    }
    function layout() {
      var r = ctx.body.getBoundingClientRect(), W = r.width, H = r.height, pad = 5, g = Math.max(2, W * .008);
      var cw = Math.min((W - 2 * pad - 9 * g) / 10, 80), ch = cw * 1.42, left = (W - (10 * cw + 9 * g)) / 2;
      lay = { W: W, H: H, pad: pad, g: g, cw: cw, ch: ch, left: left, topY: pad, tabY: pad + ch + g * 3 };
      K.style.setProperty('--cw', cw + 'px');
      C.forEach(function (c) { c.el.style.width = cw + 'px'; c.el.style.height = ch + 'px'; });
      Object.assign(stSlot.style, { left: (left + 9 * (cw + g)) + 'px', top: pad + 'px', width: cw + 'px', height: ch + 'px' });
      colSlots.forEach(function (s, i) { Object.assign(s.style, { left: colX(i) + 'px', top: lay.tabY + 'px', width: cw + 'px', height: ch + 'px' }); });
      render();
    }
    function colX(i) { return lay.left + i * (lay.cw + lay.g); }
    function fan(i) {
      var p = T[i], fd = lay.ch * .1, fu = lay.ch * .26, downs = 0, ups = 0;
      for (var k = 0; k < p.length - 1; k++) { if (C[p[k]].up) ups++; else downs++; }
      var avail = lay.H - lay.tabY - lay.pad;
      if (lay.ch + downs * fd + ups * fu > avail && ups) fu = Math.max(lay.ch * .12, (avail - lay.ch - downs * fd) / ups);
      if (lay.ch + downs * fd + ups * fu > avail && downs) fd = Math.max(lay.ch * .04, (avail - lay.ch - ups * fu) / downs);
      return { fd: fd, fu: fu };
    }
    function setPos(c, x, y, z) {
      c.x = x; c.y = y; c.el.style.transform = 'translate(' + x + 'px,' + y + 'px)'; c.el.style.zIndex = z;
      c.el.classList.toggle('dn', !c.up);
    }
    function render() {
      var z = 1, sx = lay.left + 9 * (lay.cw + lay.g);
      // колода: стопочками по 10, видно сколько раздач осталось
      stock.forEach(function (id, k) { setPos(C[id], sx - Math.floor(k / 10) * lay.cw * .18, lay.topY, z++); });
      // собранные масти — слева сверху
      done.forEach(function (set, k) { set.forEach(function (id) { setPos(C[id], lay.left + k * lay.cw * .3, lay.topY, z++); }); });
      for (var i = 0; i < 10; i++) {
        var f = fan(i), y = lay.tabY;
        T[i].forEach(function (id) { var c = C[id]; setPos(c, colX(i), y, z++); y += c.up ? f.fu : f.fd; });
      }
      stSlot.style.opacity = stock.length ? 0 : 1;
    }
    function stats() {
      var b = DB.best['spider.' + suits];
      ctx.stats([[L('time'), fmtTime(secs)], [L('moves'), moves], [L('sets'), done.length + '/8'], [L('best'), b != null ? fmtTime(b) : '—']]);
    }
    function snap() { return { T: JSON.parse(JSON.stringify(T)), st: stock.slice(), d: JSON.parse(JSON.stringify(done)), up: C.map(function (c) { return c.up ? 1 : 0; }), m: moves }; }
    function restore(s) { T = JSON.parse(JSON.stringify(s.T)); stock = s.st.slice(); done = JSON.parse(JSON.stringify(s.d)); s.up.forEach(function (u, i) { C[i].up = !!u; }); moves = s.m; }
    function persist() { if (won) return; var s = snap(); s.su = suits; s.t = secs; s.ids = C.map(function (c) { return [c.s, c.r]; }); ctx.save(s); }
    function where(id) { for (var i = 0; i < 10; i++) { var k = T[i].indexOf(id); if (k >= 0) return { i: i, k: k }; } return null; }
    // цепочка от карты k до конца стопки: открытые, по убыванию, одной масти
    function runFrom(i, k) {
      var p = T[i]; if (!C[p[k]].up) return false;
      for (var j = k + 1; j < p.length; j++) { var a = C[p[j - 1]], b = C[p[j]]; if (b.s !== a.s || b.r !== a.r - 1) return false; }
      return true;
    }
    function canPut(c, i) { var p = T[i]; if (!p.length) return true; var tp = C[p[p.length - 1]]; return tp.up && tp.r === c.r + 1; }
    function begin() { if (!started) { started = true; t0 = ctx.now() - secs * 1000; } }
    function collect() {
      // собранная масть K..A сверху стопки уходит в «дом»
      for (var i = 0; i < 10; i++) {
        var p = T[i]; if (p.length < 13) continue;
        var k = p.length - 13, ok = C[p[k]].r === 13 && runFrom(i, k) && C[p[p.length - 1]].r === 1;
        if (ok) { done.push(p.splice(k)); vib(30); ctx.toast(L('setDone')); }
      }
    }
    function after() {
      moves++; begin(); collect();
      for (var i = 0; i < 10; i++) { var p = T[i]; if (p.length && !C[p[p.length - 1]].up) C[p[p.length - 1]].up = true; }
      render(); stats(); persist(); tools.u.disabled = !undoStack.length;
      if (done.length === 8) winGame();
    }
    function moveRun(from, k, to) {
      undoStack.push(snap()); if (undoStack.length > 300) undoStack.shift();
      T[to] = T[to].concat(T[from].splice(k)); vib(8); after();
    }
    function deal() {
      if (busy || won || !stock.length) return;
      if (T.some(function (p) { return !p.length; })) { ctx.toast(L('fillEmpty')); return; }
      undoStack.push(snap());
      for (var i = 0; i < 10; i++) { var id = stock.pop(); C[id].up = true; T[i].push(id); }
      after();
    }
    function nope(c) { c.el.classList.remove('no'); void c.el.offsetWidth; c.el.classList.add('no'); }
    function autoMove(id) {
      var w = where(id); if (!w) return; var c = C[id];
      if (!runFrom(w.i, w.k)) return nope(c);
      var same = -1, any = -1, empty = -1;
      for (var n = 1; n < 10; n++) {
        var t = (w.i + n) % 10, p = T[t];
        if (!canPut(c, t)) continue;
        if (!p.length) { if (empty < 0 && w.k > 0) empty = t; continue; }
        if (C[p[p.length - 1]].s === c.s) { if (same < 0) same = t; } else if (any < 0) any = t;
      }
      var to = same >= 0 ? same : any >= 0 ? any : empty;
      if (to >= 0) moveRun(w.i, w.k, to); else nope(c);
    }
    function undo() { if (!undoStack.length || busy || won) return; restore(undoStack.pop()); render(); stats(); persist(); tools.u.disabled = !undoStack.length; }
    function winGame() {
      won = true; ctx.clear(); vib(80);
      var rec = ctx.setBest('spider.' + suits, secs, true);
      DB.best['spider.w' + suits] = (DB.best['spider.w' + suits] || 0) + 1; saveDB();
      setTimeout(function () {
        if (!ctx.alive()) return;
        ctx.modal({ title: L('youWin'), lock: true, html: '<div class="big">' + fmtTime(secs) + '</div><p>' + L('moves') + ': <b>' + moves + '</b></p>' + (rec ? '<div class="rec">' + L('newRecord') + '</div>' : ''), buttons: suitButtons() });
      }, 700);
    }
    function suitButtons() {
      return [{ label: L('suits1'), primary: true, c: 'var(--mn)', fn: function () { start(1); } },
        { label: L('suits2'), primary: true, c: 'var(--yl)', fn: function () { start(2); } },
        { label: L('suits4'), primary: true, c: 'var(--rd)', fn: function () { start(4); } }];
    }
    function start(s) {
      suits = s || suits; DB.set.spSuits = suits; saveDB();
      buildCards(); layout();
      var ids = shuffleArr(C.map(function (c) { return c.id; }));
      T = []; for (var i = 0; i < 10; i++) T.push([]);
      for (var k = 0; k < 54; k++) T[k % 10].push(ids.pop());
      T.forEach(function (p) { C[p[p.length - 1]].up = true; });
      stock = ids; done = [];
      moves = 0; secs = 0; started = false; won = false; undoStack = [];
      var sx = lay.left + 9 * (lay.cw + lay.g);
      C.forEach(function (c) { c.el.style.transition = 'none'; setPos(c, sx, lay.topY, 1); c.el.classList.add('dn'); });
      void K.offsetWidth;
      C.forEach(function (c) { c.el.style.transition = ''; });
      render();
      var n = 0; T.forEach(function (p) { p.forEach(function (id) { var e = C[id].el, d = (n++ % 54) * 18; e.style.transitionDelay = d + 'ms'; setTimeout(function () { e.style.transitionDelay = ''; }, d + 400); }); });
      stats(); persist(); tools.u.disabled = true;
    }

    // ввод
    var drag = null;
    ctx.ptr(K, 'pointerdown', function (e) {
      if (busy || won) return;
      var ce = e.target.closest('.pg-cd');
      if (!ce) { if (e.target.closest('.pg-slot.st')) deal(); return; }
      var id = +ce.dataset.id;
      if (stock.indexOf(id) >= 0) { deal(); return; }
      var w = where(id); if (!w || !C[id].up) return;
      try { K.setPointerCapture(e.pointerId); } catch (_) {}
      drag = { w: w, ids: T[w.i].slice(w.k), sx: e.clientX, sy: e.clientY, on: false, ok: runFrom(w.i, w.k) };
    });
    ctx.ptr(K, 'pointermove', function (e) {
      if (!drag || !drag.ok) return;
      var dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
      if (!drag.on) { if (Math.hypot(dx, dy) < 7) return; drag.on = true; drag.ids.forEach(function (id, i) { C[id].el.classList.add('drag'); C[id].el.style.zIndex = 1000 + i; }); }
      drag.ids.forEach(function (id) { var c = C[id]; c.el.style.transform = 'translate(' + (c.x + dx) + 'px,' + (c.y + dy) + 'px)'; });
      drag.dx = dx; drag.dy = dy;
    });
    function endDrag(cancel) {
      var d = drag; drag = null; if (!d) return;
      d.ids.forEach(function (id) { C[id].el.classList.remove('drag'); });
      if (cancel) return render();
      if (!d.on) return autoMove(d.ids[0]);
      var c = C[d.ids[0]], cx = c.x + d.dx, best = -1, area = 0;
      for (var t = 0; t < 10; t++) {
        if (t === d.w.i || !canPut(c, t)) continue;
        var x = colX(t), ox = Math.max(0, Math.min(cx + lay.cw, x + lay.cw) - Math.max(cx, x));
        if (ox > area) { area = ox; best = t; }
      }
      if (best >= 0) moveRun(d.w.i, d.w.k, best); else render();
    }
    ctx.ptr(K, 'pointerup', function () { endDrag(false); });
    ctx.ptr(K, 'pointercancel', function () { endDrag(true); });

    var tools = ctx.tools([
      { id: 'u', ic: IC.undo, fn: undo },
      { ic: IC.cards, fn: function () { ctx.modal({ title: L('newGame'), buttons: suitButtons().concat([{ label: L('cancel') }]) }); } }
    ]);
    ctx.every(function () { if (started && !won) { secs = (ctx.now() - t0) / 1000 | 0; stats(); if (secs % 5 === 0) persist(); } }, 500);
    ctx.onResize(layout);

    var sv = ctx.load();
    if (sv && sv.T && sv.ids) {
      suits = sv.su; buildCards();
      sv.ids.forEach(function (p, i) { C[i].s = p[0]; C[i].r = p[1]; C[i].el.innerHTML = cardFace(p[0], p[1]); C[i].el.classList.toggle('red', p[0] === 1 || p[0] === 2); });
      restore(sv); secs = sv.t || 0; started = moves > 0; if (started) t0 = ctx.now() - secs * 1000;
      layout(); stats(); tools.u.disabled = true;
    } else { T = []; for (var q = 0; q < 10; q++) T.push([]); layout(); stats(); ctx.modal({ title: L('spTitle'), text: L('spText'), lock: true, buttons: suitButtons() }); }
  }
});

// ── games/freecell.js ──
// ── Свободная ячейка ──
// Все 52 карты открыты в 8 стопках, 4 свободные ячейки и 4 «дома». Цепочку можно
// переносить, если хватает свободных ячеек и пустых стопок: (ячейки+1)·2^пустые.
reg({
  id: 'freecell', styles: true, color: NEON.cy, name: { ru: 'Свободная ячейка', en: 'FreeCell' },
  icon: GAME_ICONS.freecell,
  bestText: function () { var b = DB.best.freecell; return b != null ? L('best') + ' ' + fmtTime(b) : ''; },
  mount: function (ctx) {
    var K = el('div', 'pg-kl'); ctx.body.appendChild(K);
    var C = [], P = {}, moves = 0, secs = 0, t0 = 0, started = false, won = false, undoStack = [], lay = {};
    var KEYS = ['c0', 'c1', 'c2', 'c3', 'f0', 'f1', 'f2', 'f3', 't0', 't1', 't2', 't3', 't4', 't5', 't6', 't7'];
    var slots = {};
    KEYS.forEach(function (k) { if (k[0] === 't') return; var s = el('div', 'pg-slot', k[0] === 'f' ? 'A' : ''); K.appendChild(s); slots[k] = s; });
    for (var s = 0; s < 4; s++) for (var r = 1; r <= 13; r++) {
      var id = C.length, e = el('div', 'pg-cd' + ((s === 1 || s === 2) ? ' red' : ''), cardFace(s, r));
      e.dataset.id = id; K.appendChild(e); C.push({ id: id, s: s, r: r, el: e, x: 0, y: 0 });
    }
    var red = function (c) { return c.s === 1 || c.s === 2; };
    function top(k) { var p = P[k]; return p && p.length ? C[p[p.length - 1]] : null; }
    function where(id) { for (var i = 0; i < KEYS.length; i++) { var ix = P[KEYS[i]].indexOf(id); if (ix >= 0) return { k: KEYS[i], i: ix }; } return null; }
    function layout() {
      var rc = ctx.body.getBoundingClientRect(), W = rc.width, H = rc.height, g = Math.max(3, W * .012);
      var cw = Math.min((W - 10 - 7 * g) / 8, 80, (H - 20) / 1.42 / 3.4), ch = cw * 1.42, left = (W - (8 * cw + 7 * g)) / 2;
      lay = { W: W, H: H, g: g, cw: cw, ch: ch, left: left, topY: 6, tabY: 6 + ch + g * 3 };
      K.style.setProperty('--cw', cw + 'px');
      C.forEach(function (c) { c.el.style.width = cw + 'px'; c.el.style.height = ch + 'px'; });
      Object.keys(slots).forEach(function (k) { var p = slotPos(k); Object.assign(slots[k].style, { left: p[0] + 'px', top: p[1] + 'px', width: cw + 'px', height: ch + 'px' }); });
      render();
    }
    function colX(i) { return lay.left + i * (lay.cw + lay.g); }
    function slotPos(k) { var n = +k[1]; return k[0] === 'c' ? [colX(n), lay.topY] : k[0] === 'f' ? [colX(4 + n), lay.topY] : [colX(n), lay.tabY]; }
    function setPos(c, x, y, z) { c.x = x; c.y = y; c.el.style.transform = 'translate(' + x + 'px,' + y + 'px)'; c.el.style.zIndex = z; }
    function render() {
      var z = 1;
      KEYS.forEach(function (k) {
        var p0 = slotPos(k), p = P[k] || [];
        if (k[0] !== 't') { p.forEach(function (id) { setPos(C[id], p0[0], p0[1], z++); }); return; }
        var fu = lay.ch * .27, avail = lay.H - lay.tabY - 6;
        if (p.length > 1 && lay.ch + (p.length - 1) * fu > avail) fu = (avail - lay.ch) / (p.length - 1);
        p.forEach(function (id, i) { setPos(C[id], p0[0], p0[1] + i * fu, z++); });
      });
    }
    function stats() { var b = DB.best.freecell; ctx.stats([[L('time'), fmtTime(secs)], [L('moves'), moves], [L('best'), b != null ? fmtTime(b) : '—']]); }
    function snap() { return JSON.parse(JSON.stringify(P)); }
    function persist() { if (won) return; ctx.save({ P: P, m: moves, t: secs, ids: C.map(function (c) { return [c.s, c.r]; }) }); }
    function freeCells() { var n = 0; for (var i = 0; i < 4; i++) if (!P['c' + i].length) n++; return n; }
    function emptyCols(except) { var n = 0; for (var i = 0; i < 8; i++) if (!P['t' + i].length && 't' + i !== except) n++; return n; }
    function maxRun(toEmpty, to) { return (freeCells() + 1) * Math.pow(2, Math.max(0, emptyCols(to) - (toEmpty ? 0 : 0))); }
    function isRun(k, i) {
      var p = P[k]; for (var j = i + 1; j < p.length; j++) { var a = C[p[j - 1]], b = C[p[j]]; if (red(a) === red(b) || b.r !== a.r - 1) return false; } return true;
    }
    function canF(c, f) { var t = top('f' + f); return t ? t.s === c.s && c.r === t.r + 1 : c.r === 1; }
    function canT(c, t) { var tp = top('t' + t); return !tp || (red(tp) !== red(c) && c.r === tp.r - 1); }
    function begin() { if (!started) { started = true; t0 = ctx.now() - secs * 1000; } }
    function after() {
      moves++; begin(); autoHome();
      render(); stats(); persist(); tools.u.disabled = !undoStack.length;
      if (P.f0.length + P.f1.length + P.f2.length + P.f3.length === 52) winGame();
    }
    // безопасные карты сами уходят в «дом»
    function autoHome() {
      var moved = true;
      while (moved) {
        moved = false;
        var minOpp = function (c) { var m = 99; for (var f = 0; f < 4; f++) { var t = top('f' + f), s = t ? t.s : -1; } for (var s2 = 0; s2 < 4; s2++) { if ((s2 === 1 || s2 === 2) === red(c)) continue; var hv = 0; for (var f2 = 0; f2 < 4; f2++) { var t2 = top('f' + f2); if (t2 && t2.s === s2) hv = t2.r; } m = Math.min(m, hv); } return m; };
        var srcs = ['c0', 'c1', 'c2', 'c3', 't0', 't1', 't2', 't3', 't4', 't5', 't6', 't7'];
        for (var i = 0; i < srcs.length && !moved; i++) {
          var c = top(srcs[i]); if (!c) continue;
          if (c.r > 2 && c.r > minOpp(c) + 1) continue;
          for (var f = 0; f < 4; f++) if (canF(c, f)) { P[srcs[i]].pop(); P['f' + f].push(c.id); moved = true; break; }
        }
      }
    }
    function moveCards(from, idx, to) {
      undoStack.push(snap()); if (undoStack.length > 300) undoStack.shift();
      P[to] = P[to].concat(P[from].splice(idx)); vib(8); after();
    }
    // сколько карт можно перенести в столбец to за один раз
    function capTo(to) { return (freeCells() + 1) * Math.pow(2, emptyCols(P[to].length ? null : to)); }
    function legalTo(w, to) {
      var c = C[P[w.k][w.i]], n = P[w.k].length - w.i;
      if (to === w.k) return false;
      if (to[0] === 'f') return n === 1 && canF(c, +to[1]);
      if (to[0] === 'c') return n === 1 && !P[to].length;
      if (!canT(c, +to[1])) return false;
      return n <= capTo(to);
    }
    // цепочка подошла бы по масти и цвету, но она длиннее, чем можно перенести
    function tooMany(w, to) {
      var n = P[w.k].length - w.i;
      return to[0] === 't' && to !== w.k && n > 1 && canT(C[P[w.k][w.i]], +to[1]) && n > capTo(to);
    }
    function hintTooMany(to) { ctx.toast(L('fcTooMany', { n: capTo(to) })); }
    function nope(c) { c.el.classList.remove('no'); void c.el.offsetWidth; c.el.classList.add('no'); }
    function autoMove(id) {
      var w = where(id); if (!w || w.k[0] === 'f') return;
      if (!isRun(w.k, w.i)) return nope(C[id]);
      var order = ['f0', 'f1', 'f2', 'f3'];
      for (var t = 0; t < 8; t++) if (P['t' + t].length) order.push('t' + t);
      for (var t2 = 0; t2 < 8; t2++) if (!P['t' + t2].length) order.push('t' + t2);
      if (w.k[0] !== 'c') order.push('c0', 'c1', 'c2', 'c3');
      for (var k = 0; k < order.length; k++) {
        if (order[k][0] === 't' && !P[order[k]].length && w.k[0] === 't' && w.i === 0) continue;
        if (legalTo(w, order[k])) return moveCards(w.k, w.i, order[k]);
      }
      for (var k2 = 0; k2 < order.length; k2++) if (tooMany(w, order[k2])) { hintTooMany(order[k2]); break; }
      nope(C[id]);
    }
    function undo() { if (!undoStack.length || won) return; P = undoStack.pop(); render(); stats(); persist(); tools.u.disabled = !undoStack.length; }
    function winGame() {
      won = true; ctx.clear(); vib(80);
      var rec = ctx.setBest('freecell', secs, true);
      ctx.modal({ title: L('youWin'), lock: true, html: '<div class="big">' + fmtTime(secs) + '</div><p>' + L('moves') + ': <b>' + moves + '</b></p>' + (rec ? '<div class="rec">' + L('newRecord') + '</div>' : ''), buttons: [{ label: L('playAgain'), primary: true, fn: deal }] });
    }
    function deal() {
      P = {}; KEYS.forEach(function (k) { P[k] = []; });
      var ids = shuffleArr(C.map(function (c) { return c.id; }));
      ids.forEach(function (id, i) { P['t' + (i % 8)].push(id); });
      moves = 0; secs = 0; started = false; won = false; undoStack = [];
      C.forEach(function (c) { c.el.style.transition = 'none'; setPos(c, lay.W / 2 - lay.cw / 2, -lay.ch * 1.5, 1); });
      void K.offsetWidth; C.forEach(function (c) { c.el.style.transition = ''; });
      render();
      C.forEach(function (c, n) { var e = c.el, d = (ids.indexOf(c.id)) * 14; e.style.transitionDelay = d + 'ms'; setTimeout(function () { e.style.transitionDelay = ''; }, d + 400); });
      stats(); persist(); tools.u.disabled = true;
    }
    // ввод
    var drag = null;
    ctx.ptr(K, 'pointerdown', function (e) {
      if (won) return; var ce = e.target.closest('.pg-cd'); if (!ce) return;
      var id = +ce.dataset.id, w = where(id); if (!w || w.k[0] === 'f') return;
      try { K.setPointerCapture(e.pointerId); } catch (_) {}
      drag = { w: w, ids: P[w.k].slice(w.i), sx: e.clientX, sy: e.clientY, on: false, ok: isRun(w.k, w.i) };
    });
    ctx.ptr(K, 'pointermove', function (e) {
      if (!drag || !drag.ok) return;
      var dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
      if (!drag.on) { if (Math.hypot(dx, dy) < 7) return; drag.on = true; drag.ids.forEach(function (id, i) { C[id].el.classList.add('drag'); C[id].el.style.zIndex = 1000 + i; }); }
      drag.ids.forEach(function (id) { var c = C[id]; c.el.style.transform = 'translate(' + (c.x + dx) + 'px,' + (c.y + dy) + 'px)'; });
      drag.dx = dx; drag.dy = dy;
    });
    function end(cancel) {
      var d = drag; drag = null; if (!d) return;
      d.ids.forEach(function (id) { C[id].el.classList.remove('drag'); });
      if (cancel) return render();
      if (!d.on) return autoMove(d.ids[0]);
      var c = C[d.ids[0]], cx = c.x + d.dx, cy = c.y + d.dy, best = null, area = 0, hit = null, hitA = 0;
      KEYS.forEach(function (k) {
        var p = slotPos(k), y = p[1], h = lay.ch;
        if (k[0] === 't') { var tp = top(k); if (tp) y = tp.y; h = lay.H - y; }
        var ox = Math.max(0, Math.min(cx + lay.cw, p[0] + lay.cw) - Math.max(cx, p[0])), oy = Math.max(0, Math.min(cy + lay.ch, y + h) - Math.max(cy, y));
        if (k !== d.w.k && ox * oy > hitA) { hitA = ox * oy; hit = k; }
        if (legalTo(d.w, k) && ox * oy > area) { area = ox * oy; best = k; }
      });
      if (best) return moveCards(d.w.k, d.w.i, best);
      render();
      // карты вернулись на место — объясняем почему, если их бросили на подходящий столбец
      if (hit && tooMany(d.w, hit)) { hintTooMany(hit); nope(c); }
    }
    ctx.ptr(K, 'pointerup', function () { end(false); });
    ctx.ptr(K, 'pointercancel', function () { end(true); });
    var tools = ctx.tools([{ id: 'u', ic: IC.undo, fn: undo }, { ic: IC.cards, fn: function () { ctx.modal({ title: L('newGameQ'), buttons: [{ label: L('newGame'), primary: true, fn: deal }, { label: L('cancel') }] }); } }]);
    ctx.every(function () { if (started && !won) { secs = (ctx.now() - t0) / 1000 | 0; stats(); if (secs % 5 === 0) persist(); } }, 500);
    ctx.onResize(layout);
    KEYS.forEach(function (k) { P[k] = []; });
    layout();
    var sv = ctx.load();
    if (sv && sv.P && sv.ids) {
      sv.ids.forEach(function (p, i) { C[i].s = p[0]; C[i].r = p[1]; C[i].el.innerHTML = cardFace(p[0], p[1]); C[i].el.classList.toggle('red', p[0] === 1 || p[0] === 2); });
      P = sv.P; moves = sv.m; secs = sv.t || 0; started = moves > 0; t0 = ctx.now() - secs * 1000; render(); stats(); tools.u.disabled = true;
    } else deal();
  }
});

// ── games/pyramid.js ──
// ── Пирамида ──
// 28 карт пирамидой, остальные в колоде. Убираются пары открытых карт на 13
// (валет 11, дама 12, король 13 — уходит один). Открыта та карта, которую не
// накрывают две карты ряда ниже. Колоду можно пройти три раза.
reg({
  id: 'pyramid', styles: true, color: NEON.yl, name: { ru: 'Пирамида', en: 'Pyramid' },
  icon: GAME_ICONS.pyramid,
  bestText: function () { var w = DB.best['pyramid.w'] || 0; return w ? L('wins') + ' ' + w : ''; },
  mount: function (ctx) {
    var K = el('div', 'pg-kl'); ctx.body.appendChild(K);
    var C = [], pyr = new Array(28).fill(-1), stock = [], waste = [], gone = [], passes = 1, moves = 0, secs = 0, t0 = 0, started = false, won = false, sel = -1, undoStack = [], lay = {};
    var stSlot = el('div', 'pg-slot st', IC.restart), wsSlot = el('div', 'pg-slot'); K.appendChild(stSlot); K.appendChild(wsSlot);
    for (var s = 0; s < 4; s++) for (var r = 1; r <= 13; r++) {
      var id = C.length, e = el('div', 'pg-cd dn' + ((s === 1 || s === 2) ? ' red' : ''), cardFace(s, r));
      e.dataset.id = id; K.appendChild(e); C.push({ id: id, s: s, r: r, el: e, x: 0, y: 0 });
    }
    // pyr[k] — id карты на позиции k (ряд rr, место j: k = rr*(rr+1)/2 + j) или -1, если убрана
    function rowOf(k) { var rr = 0; while ((rr + 1) * (rr + 2) / 2 <= k) rr++; return rr; }
    function free(k) {
      if (pyr[k] < 0) return false;
      var rr = rowOf(k); if (rr === 6) return true;
      var j = k - rr * (rr + 1) / 2, a = (rr + 1) * (rr + 2) / 2 + j;
      return pyr[a] < 0 && pyr[a + 1] < 0;
    }
    function layout() {
      var rc = ctx.body.getBoundingClientRect(), W = rc.width, H = rc.height;
      var cw = Math.min((W - 20) / 7.3, 74, (H - 30) / (1.42 * 4.6)), ch = cw * 1.42, g = cw * .05;
      lay = { W: W, H: H, cw: cw, ch: ch, g: g, top: 10, vy: ch * .52 };
      K.style.setProperty('--cw', cw + 'px');
      C.forEach(function (c) { c.el.style.width = cw + 'px'; c.el.style.height = ch + 'px'; });
      var by = lay.top + 6 * lay.vy + ch + ch * .35;
      lay.stX = W / 2 - cw - g * 4; lay.wsX = W / 2 + g * 4; lay.by = by;
      Object.assign(stSlot.style, { left: lay.stX + 'px', top: by + 'px', width: cw + 'px', height: ch + 'px' });
      Object.assign(wsSlot.style, { left: lay.wsX + 'px', top: by + 'px', width: cw + 'px', height: ch + 'px' });
      render();
    }
    function setPos(c, x, y, z, up) { c.x = x; c.y = y; c.el.style.transform = 'translate(' + x + 'px,' + y + 'px)'; c.el.style.zIndex = z; c.el.classList.toggle('dn', !up); c.el.style.opacity = ''; }
    function render() {
      var z = 1;
      for (var k = 0; k < 28; k++) {
        var id = pyr[k]; if (id < 0) continue;
        var rr = rowOf(k), j = k - rr * (rr + 1) / 2;
        var x = lay.W / 2 - (rr + 1) * (lay.cw + lay.g) / 2 + j * (lay.cw + lay.g);
        setPos(C[id], x, lay.top + rr * lay.vy, z++, true);
        C[id].el.classList.toggle('lock', !free(k));
      }
      stock.forEach(function (id) { setPos(C[id], lay.stX, lay.by, z++, false); C[id].el.classList.remove('lock'); });
      waste.forEach(function (id) { setPos(C[id], lay.wsX, lay.by, z++, true); C[id].el.classList.remove('lock'); });
      gone.forEach(function (id) { setPos(C[id], lay.W + 40, lay.by, 0, true); C[id].el.style.opacity = 0; });
      C.forEach(function (c) { c.el.classList.toggle('hl', c.id === sel); });
      stSlot.style.opacity = stock.length ? 0 : (passes < 3 ? 1 : .3);
    }
    function stats() { ctx.stats([[L('time'), fmtTime(secs)], [L('moves'), moves], [L('pyPass'), passes + '/3'], [L('wins'), DB.best['pyramid.w'] || 0]]); }
    function snap() { return { p: pyr.slice(), st: stock.slice(), w: waste.slice(), g: gone.slice(), ps: passes, m: moves }; }
    function restore(s) { pyr = s.p; stock = s.st; waste = s.w; gone = s.g; passes = s.ps; moves = s.m; }
    function persist() { if (won) return; var s = snap(); s.t = secs; s.ids = C.map(function (c) { return [c.s, c.r]; }); ctx.save(s); }
    function where(id) {
      var k = pyr.indexOf(id); if (k >= 0) return free(k) ? 'p' : null;
      if (waste.length && waste[waste.length - 1] === id) return 'w';
      return null;
    }
    function removeCards(ids) {
      undoStack.push(snap()); if (undoStack.length > 200) undoStack.shift();
      ids.forEach(function (id) { var k = pyr.indexOf(id); if (k >= 0) pyr[k] = -1; var w = waste.indexOf(id); if (w >= 0) waste.splice(w, 1); gone.push(id); C[id].el.animate([{ transform: C[id].el.style.transform + ' scale(1)', opacity: 1 }, { transform: C[id].el.style.transform + ' scale(1.25)', opacity: 0 }], { duration: 260 }); });
      sel = -1; moves++; vib(15);
      if (!started) { started = true; t0 = ctx.now(); }
      setTimeout(function () { if (ctx.alive()) { render(); if (pyr.every(function (x) { return x < 0; })) winGame(); } }, 230);
      stats(); persist(); tools.u.disabled = false;
    }
    function tapCard(id) {
      if (won) return;
      if (stock.indexOf(id) >= 0) return drawCard();
      var w = where(id); if (!w) return;
      var c = C[id];
      if (c.r === 13) return removeCards([id]);
      if (sel < 0 || sel === id) { sel = sel === id ? -1 : id; render(); return; }
      if (C[sel].r + c.r === 13) return removeCards([sel, id]);
      sel = id; render();
      c.el.classList.remove('no'); void c.el.offsetWidth; c.el.classList.add('no');
    }
    function drawCard() {
      if (won) return;
      undoStack.push(snap());
      if (stock.length) { waste.push(stock.pop()); }
      else if (passes < 3 && waste.length) { stock = waste.reverse(); waste = []; passes++; }
      else { undoStack.pop(); return; }
      sel = -1; moves++; if (!started) { started = true; t0 = ctx.now(); }
      render(); stats(); persist(); tools.u.disabled = false;
      if (!stock.length && passes >= 3 && !anyPair()) setTimeout(stuck, 400);
    }
    function anyPair() {
      var open = []; for (var k = 0; k < 28; k++) if (free(k)) open.push(C[pyr[k]]);
      if (waste.length) open.push(C[waste[waste.length - 1]]);
      for (var i = 0; i < open.length; i++) { if (open[i].r === 13) return true; for (var j = i + 1; j < open.length; j++) if (open[i].r + open[j].r === 13) return true; }
      return false;
    }
    function stuck() { if (!ctx.alive() || won) return; ctx.modal({ title: L('pyStuck'), text: L('pyStuckT'), buttons: [{ label: L('undo'), primary: true, fn: function () { tools.u.onclick(); } }, { label: L('newGame'), fn: deal }] }); }
    function winGame() {
      won = true; ctx.clear(); vib(80);
      DB.best['pyramid.w'] = (DB.best['pyramid.w'] || 0) + 1; saveDB();
      ctx.modal({ title: L('youWin'), lock: true, html: '<div class="big">' + fmtTime(secs) + '</div><p>' + L('moves') + ': <b>' + moves + '</b></p>', buttons: [{ label: L('playAgain'), primary: true, fn: deal }] });
    }
    function deal() {
      var ids = shuffleArr(C.map(function (c) { return c.id; }));
      pyr = ids.slice(0, 28); stock = ids.slice(28); waste = []; gone = [];
      passes = 1; moves = 0; secs = 0; started = false; won = false; sel = -1; undoStack = [];
      C.forEach(function (c) { c.el.style.transition = 'none'; setPos(c, lay.stX, lay.by, 1, false); });
      void K.offsetWidth; C.forEach(function (c) { c.el.style.transition = ''; });
      render();
      pyr.forEach(function (id, n) { var e = C[id].el; e.style.transitionDelay = n * 25 + 'ms'; setTimeout(function () { e.style.transitionDelay = ''; }, n * 25 + 400); });
      stats(); persist(); tools.u.disabled = true;
    }
    K.addEventListener('click', function (e) {
      var ce = e.target.closest('.pg-cd');
      if (ce) return tapCard(+ce.dataset.id);
      if (e.target.closest('.pg-slot.st')) drawCard();
    });
    var tools = ctx.tools([
      { id: 'u', ic: IC.undo, fn: function () { if (!undoStack.length) return; restore(undoStack.pop()); sel = -1; render(); stats(); persist(); tools.u.disabled = !undoStack.length; } },
      { ic: IC.cards, fn: function () { ctx.modal({ title: L('newGameQ'), buttons: [{ label: L('newGame'), primary: true, fn: deal }, { label: L('cancel') }] }); } }
    ]);
    tools.u.onclick = function () { if (!undoStack.length) return; restore(undoStack.pop()); sel = -1; render(); stats(); persist(); tools.u.disabled = !undoStack.length; };
    ctx.every(function () { if (started && !won) { secs = (ctx.now() - t0) / 1000 | 0; stats(); } }, 500);
    ctx.onResize(layout);
    var sv = ctx.load();
    layout();
    if (sv && sv.p && sv.ids) {
      sv.ids.forEach(function (p, i) { C[i].s = p[0]; C[i].r = p[1]; C[i].el.innerHTML = cardFace(p[0], p[1]); C[i].el.classList.toggle('red', p[0] === 1 || p[0] === 2); });
      restore(sv); secs = sv.t || 0; started = moves > 0; t0 = ctx.now() - secs * 1000; render(); stats(); tools.u.disabled = true;
    } else deal();
  }
});

// ── games/tripeaks.js ──
// ── Три пика ──
// 28 карт тремя вершинами (ряды 3-6-9-10), нижний ряд открыт. Снимаешь открытую
// карту на единицу старше или младше верхней карты отбоя (король и туз смыкаются).
// Серия снятых подряд карт даёт растущие очки; нечего снять — бери из колоды.
reg({
  id: 'tripeaks', styles: true, color: NEON.mn, name: { ru: 'Три пика', en: 'TriPeaks' },
  icon: GAME_ICONS.tripeaks,
  bestText: function () { var b = DB.best.tripeaks; return b ? L('best') + ' ' + b : ''; },
  mount: function (ctx) {
    var K = el('div', 'pg-kl'); ctx.body.appendChild(K);
    var C = [], pk = new Array(28).fill(-1), stock = [], waste = [], score = 0, streak = 0, moves = 0, won = false, over = false, undoStack = [], lay = {}, pos = [];
    var stSlot = el('div', 'pg-slot st'); K.appendChild(stSlot);
    for (var s = 0; s < 4; s++) for (var r = 1; r <= 13; r++) {
      var id = C.length, e = el('div', 'pg-cd dn' + ((s === 1 || s === 2) ? ' red' : ''), cardFace(s, r));
      e.dataset.id = id; K.appendChild(e); C.push({ id: id, s: s, r: r, el: e });
    }
    // кто кого накрывает
    var COVER = [];
    (function () {
      var rows = [[0, 3], [3, 6], [9, 9], [18, 10]];
      for (var p = 0; p < 3; p++) COVER[p] = [3 + 2 * p, 3 + 2 * p + 1];
      for (var j = 0; j < 6; j++) { var k = j + (j >> 1); COVER[3 + j] = [9 + k, 9 + k + 1]; }
      for (var q = 0; q < 9; q++) COVER[9 + q] = [18 + q, 18 + q + 1];
      for (var b = 0; b < 10; b++) COVER[18 + b] = [];
    })();
    function free(k) { return pk[k] >= 0 && COVER[k].every(function (x) { return pk[x] < 0; }); }
    function layout() {
      var rc = ctx.body.getBoundingClientRect(), W = rc.width, H = rc.height;
      var cw = Math.min((W - 12) / 10.2, 62, H / 5.4), ch = cw * 1.42, left = (W - 10 * cw * 1.02) / 2;
      lay = { W: W, H: H, cw: cw, ch: ch, top: 10, vy: ch * .5 };
      K.style.setProperty('--cw', cw + 'px');
      C.forEach(function (c) { c.el.style.width = cw + 'px'; c.el.style.height = ch + 'px'; });
      // нижний ряд по сетке, остальные — над серединой своих накрывающих
      pos = [];
      for (var b = 0; b < 10; b++) pos[18 + b] = [left + b * cw * 1.02, lay.top + 3 * lay.vy];
      for (var k = 17; k >= 0; k--) { var a = pos[COVER[k][0]], z = pos[COVER[k][1]]; pos[k] = [(a[0] + z[0]) / 2, a[1] - lay.vy]; }
      lay.by = lay.top + 3 * lay.vy + ch + ch * .45;
      lay.stX = W / 2 - cw * 1.6; lay.wsX = W / 2 + cw * .3;
      Object.assign(stSlot.style, { left: lay.stX + 'px', top: lay.by + 'px', width: cw + 'px', height: ch + 'px' });
      render();
    }
    function setPos(c, x, y, z, up) { c.el.style.transform = 'translate(' + x + 'px,' + y + 'px)'; c.el.style.zIndex = z; c.el.classList.toggle('dn', !up); c.el.style.opacity = ''; }
    function render() {
      var z = 1, seen = {};
      for (var k = 0; k < 28; k++) { var id = pk[k]; if (id < 0) continue; setPos(C[id], pos[k][0], pos[k][1], z++, free(k)); seen[id] = 1; }
      stock.forEach(function (id, i) { setPos(C[id], lay.stX - i * .4, lay.by - i * .4, z++, false); seen[id] = 1; });
      waste.forEach(function (id) { setPos(C[id], lay.wsX, lay.by, z++, true); seen[id] = 1; });
      C.forEach(function (c) { if (!seen[c.id]) { setPos(c, lay.wsX, lay.by, 0, true); c.el.style.opacity = 0; } });
      stSlot.style.opacity = stock.length ? 0 : .5;
    }
    function stats() { ctx.stats([[L('score'), score], [L('streak'), streak > 1 ? '×' + streak : '—'], [L('tpStock'), stock.length], [L('best'), Math.max(DB.best.tripeaks || 0, score)]]); }
    function snap() { return { p: pk.slice(), st: stock.slice(), w: waste.slice(), s: score, k: streak, m: moves }; }
    function restore(x) { pk = x.p; stock = x.st; waste = x.w; score = x.s; streak = x.k; moves = x.m; }
    function persist() { if (!won && !over) { var x = snap(); x.ids = C.map(function (c) { return [c.s, c.r]; }); ctx.save(x); } }
    function near(a, b) { var d = Math.abs(C[a].r - C[b].r); return d === 1 || d === 12; }
    function anyMove() { var t = waste[waste.length - 1]; for (var k = 0; k < 28; k++) if (free(k) && near(pk[k], t)) return true; return false; }
    function tap(id) {
      if (won || over) return;
      if (stock.indexOf(id) >= 0) return drawCard();
      var k = pk.indexOf(id); if (k < 0 || !free(k)) return;
      var top = waste[waste.length - 1];
      if (!near(id, top)) { C[id].el.classList.remove('no'); void C[id].el.offsetWidth; C[id].el.classList.add('no'); return; }
      undoStack.push(snap()); tools.u.disabled = false;
      pk[k] = -1; waste.push(id); streak++; moves++; score += streak;
      // открыта вершина — бонус
      if (k < 3) { score += 15; ctx.toast(L('tpPeak')); }
      vib(10); render(); stats(); persist();
      if (pk.every(function (x) { return x < 0; })) return winGame();
      if (!stock.length && !anyMove()) setTimeout(lose, 500);
    }
    function drawCard() {
      if (!stock.length || won || over) return;
      undoStack.push(snap()); tools.u.disabled = false;
      waste.push(stock.pop()); streak = 0; moves++;
      render(); stats(); persist();
      if (!stock.length && !anyMove()) setTimeout(lose, 500);
    }
    function winGame() {
      won = true; ctx.clear(); score += stock.length * 5; vib(80);
      var rec = ctx.setBest('tripeaks', score); stats();
      ctx.modal({ title: L('youWin'), lock: true, html: '<div class="big">' + score + '</div>' + (rec ? '<div class="rec">' + L('newRecord') + '</div>' : ''), buttons: [{ label: L('playAgain'), primary: true, fn: deal }] });
    }
    function lose() {
      if (!ctx.alive() || won || stock.length || anyMove()) return;
      over = true; ctx.clear(); var rec = ctx.setBest('tripeaks', score);
      ctx.modal({ title: L('gameOver'), html: '<div class="big">' + score + '</div>' + (rec ? '<div class="rec">' + L('newRecord') + '</div>' : ''), buttons: [{ label: L('playAgain'), primary: true, fn: deal }, { label: L('undo'), fn: function () { over = false; undo(); } }] });
    }
    function undo() { if (!undoStack.length) return; restore(undoStack.pop()); over = false; render(); stats(); persist(); tools.u.disabled = !undoStack.length; }
    function deal() {
      var ids = shuffleArr(C.map(function (c) { return c.id; }));
      pk = ids.slice(0, 28); waste = [ids[28]]; stock = ids.slice(29);
      score = 0; streak = 0; moves = 0; won = false; over = false; undoStack = [];
      C.forEach(function (c) { c.el.style.transition = 'none'; setPos(c, lay.stX, lay.by, 1, false); });
      void K.offsetWidth; C.forEach(function (c) { c.el.style.transition = ''; });
      render();
      pk.forEach(function (id, n) { var e = C[id].el; e.style.transitionDelay = n * 22 + 'ms'; setTimeout(function () { e.style.transitionDelay = ''; }, n * 22 + 400); });
      stats(); persist(); tools.u.disabled = true;
    }
    K.addEventListener('click', function (e) {
      var ce = e.target.closest('.pg-cd'); if (ce) return tap(+ce.dataset.id);
      if (e.target.closest('.pg-slot.st')) drawCard();
    });
    var tools = ctx.tools([{ id: 'u', ic: IC.undo, fn: undo }, { ic: IC.cards, fn: function () { ctx.modal({ title: L('newGameQ'), buttons: [{ label: L('newGame'), primary: true, fn: deal }, { label: L('cancel') }] }); } }]);
    ctx.onResize(layout);
    layout();
    var sv = ctx.load();
    if (sv && sv.p && sv.ids) {
      sv.ids.forEach(function (p, i) { C[i].s = p[0]; C[i].r = p[1]; C[i].el.innerHTML = cardFace(p[0], p[1]); C[i].el.classList.toggle('red', p[0] === 1 || p[0] === 2); });
      restore(sv); render(); stats(); tools.u.disabled = true;
    } else deal();
  }
});

// ── games/durak.js ──
// ── Дурак подкидной ──
// 36 карт, козырь — нижняя карта колоды. Ход под того, кто слева; бить старшей
// той же масти или козырем. Подкидывать можно карты тех же достоинств, что уже
// на столе, всего не больше шести и не больше, чем карт у отбивающегося.
// Отбился — он ходит следующим; взял — ход переходит через него.
var DK_ORD = [6, 7, 8, 9, 10, 11, 12, 13, 1];
function dkStr(r) { return DK_ORD.indexOf(r); }
reg({
  id: 'durak', styles: true, color: NEON.cy, name: { ru: 'Дурак', en: 'Durak' },
  icon: GAME_ICONS.durak,
  bestText: function () { var w = DB.best['durak.w'] || 0; return w ? L('wins') + ' ' + w : ''; },
  mount: function (ctx) {
    var K = el('div', 'pg-kl pg-th'), info = el('div', 'pg-thi'), panel = el('div', 'pg-thbar');
    ctx.body.appendChild(K); ctx.body.appendChild(info); ctx.body.appendChild(panel);
    var C = [];
    for (var s = 0; s < 4; s++) DK_ORD.forEach(function (r) {
      var id = C.length, e = el('div', 'pg-cd dn' + ((s === 1 || s === 2) ? ' red' : ''), cardFace(s, r));
      e.dataset.id = id; K.appendChild(e); C.push({ id: id, s: s, r: r, el: e });
    });
    var NAMES = [L('ckYou'), L('thBot1'), L('thBot2')];
    var lay = {}, n = 2, hands = [], deck = [], trump = 0, trumpCard = -1, table = [], out = [], human = null, waiter = null, gen = 0, over = false, msg = '';
    var nextP = function (p) { for (var k = 1; k <= n; k++) { var q = (p + k) % n; if (!out[q]) return q; } return p; };
    var beats = function (a, b) { var A = C[a], B = C[b]; return (B.s === A.s && dkStr(B.r) > dkStr(A.r)) || (B.s === trump && A.s !== trump); };
    var cost = function (id) { var c = C[id]; return dkStr(c.r) + (c.s === trump ? 10 : 0); };

    function layout() {
      var r = ctx.body.getBoundingClientRect(), W = r.width, H = r.height;
      var cw = Math.min(W / 6.4, 70, H / 7.2), ch = cw * 1.42;
      lay = { W: W, H: H, cw: cw, ch: ch, cy: H * .44 };
      K.style.setProperty('--cw', cw + 'px'); panel.style.bottom = (ch + 22) + 'px';
      C.forEach(function (c) { c.el.style.width = cw + 'px'; c.el.style.height = ch + 'px'; });
      draw();
    }
    function setPos(c, x, y, z, up, rot, sc) {
      c.el.style.transform = 'translate(' + x + 'px,' + y + 'px)' + (rot ? ' rotate(' + rot + 'deg)' : '') + (sc ? ' scale(' + sc + ')' : '');
      c.el.style.zIndex = z; c.el.classList.toggle('dn', !up); c.el.style.opacity = '';
    }
    function sortHand(h) { h.sort(function (a, b) { var A = C[a], B = C[b]; return (A.s === trump) - (B.s === trump) || A.s - B.s || dkStr(A.r) - dkStr(B.r); }); }
    function draw() {
      if (!hands.length) return;
      var W = lay.W, cw = lay.cw, ch = lay.ch, seen = {};
      var h = hands[0], m = h.length, step = m > 1 ? Math.min(cw * .7, (W - 16 - cw) / (m - 1)) : 0, x0 = (W - (step * (m - 1) + cw)) / 2;
      var ok = human ? playable() : null;
      h.forEach(function (id, i) {
        var c = C[id], can = ok && ok.indexOf(id) >= 0;
        setPos(c, x0 + i * step, lay.H - ch - 8 - (can ? ch * .12 : 0), 100 + i, true);
        c.el.classList.toggle('lock', !!ok && !can); seen[id] = 1;
      });
      for (var p = 1; p < n; p++) {
        var hp = hands[p], spots = n === 2 ? [W / 2] : [W * .22, W * .78], cx = spots[p - 1], st = Math.min(cw * .25, 120 / Math.max(1, hp.length));
        hp.forEach(function (id, i) { setPos(C[id], cx - cw / 2 + (i - (hp.length - 1) / 2) * st, 30, 10 + i, false, 0, .7); C[id].el.classList.remove('lock'); seen[id] = 1; });
      }
      // колода и козырь слева
      if (trumpCard >= 0 && deck.indexOf(trumpCard) >= 0) { setPos(C[trumpCard], 8 + ch * .2, lay.cy - ch / 2, 2, true, 90, .8); seen[trumpCard] = 1; }
      deck.forEach(function (id, i) { if (id === trumpCard) return; setPos(C[id], 4 - i * .3, lay.cy - ch / 2 - i * .3, 3 + i, false, 0, .8); seen[id] = 1; });
      // стол: до шести пар в две строки
      table.forEach(function (pr, i) {
        var col = i % 3, row = i / 3 | 0, x = W / 2 - cw * 1.25 + col * cw * 1.15, y = lay.cy - ch * .9 + row * ch * .95;
        setPos(C[pr.a], x, y, 40 + i * 2, true, -4); C[pr.a].el.classList.remove('lock'); seen[pr.a] = 1;
        if (pr.d != null) { setPos(C[pr.d], x + cw * .18, y + ch * .2, 41 + i * 2, true, 6); C[pr.d].el.classList.remove('lock'); seen[pr.d] = 1; }
      });
      C.forEach(function (c) { if (!seen[c.id]) { setPos(c, W + cw, lay.cy - ch, 1, false); c.el.style.opacity = 0; c.el.classList.remove('lock'); } });
      drawInfo();
    }
    function suitIcon(s) { return '<svg viewBox="0 0 24 24" style="width:1em;height:1em;vertical-align:-.12em"><g fill="' + ((s === 1 || s === 2) ? 'var(--cred)' : 'currentColor') + '">' + SUIT_PATH[s] + '</g></svg>'; }
    function drawInfo() {
      var h = n === 3 ? '<div class="pl l">' + NAMES[1] + '</div><div class="pl r">' + NAMES[2] + '</div>' : '';
      info.innerHTML = h + '<div class="mid">' + L('thTrump') + ' ' + suitIcon(trump) + ' · ' + L('dkDeck') + ' ' + deck.length + (msg ? '<br><b>' + msg + '</b>' : '') + '</div>';
    }
    function stats() { ctx.stats([[L('mode'), n === 2 ? L('dk1') : L('dk2')], [L('wins'), DB.best['durak.w'] || 0], [L('dkLoss'), DB.best['durak.l'] || 0]]); }

    // ── ввод игрока ──
    var mode = null;
    function playable() {
      var h = hands[0];
      if (mode === 'lead') return h.slice();
      if (mode === 'throw') { var rs = ranksOnTable(); return h.filter(function (id) { return rs[C[id].r]; }); }
      if (mode === 'defend') { var un = table.filter(function (p) { return p.d == null; }); return h.filter(function (id) { return un.some(function (p) { return beats(p.a, id); }); }); }
      return [];
    }
    function ask(kind, buttons) {
      mode = kind; human = kind; panel.innerHTML = '';
      (buttons || []).forEach(function (b) {
        var x = el('button', 'pg-btn sm' + (b.sec ? ' sec' : ''), b.label);
        x.onclick = function () { if (waiter) { var w = waiter; waiter = null; human = null; panel.innerHTML = ''; w(b.v); } };
        panel.appendChild(x);
      });
      draw();
      return new Promise(function (res) { waiter = res; });
    }
    K.addEventListener('click', function (e) {
      var ce = e.target.closest('.pg-cd'); if (!ce || !waiter) return;
      var id = +ce.dataset.id; if (hands[0].indexOf(id) < 0) return;
      if (playable().indexOf(id) < 0) { ce.classList.remove('no'); void ce.offsetWidth; ce.classList.add('no'); return; }
      var w = waiter; waiter = null; human = null; panel.innerHTML = ''; w(id);
    });

    // ── правила ──
    function ranksOnTable() { var rs = {}; table.forEach(function (p) { rs[C[p.a].r] = 1; if (p.d != null) rs[C[p.d].r] = 1; }); return rs; }
    function take(p, id) { hands[p].splice(hands[p].indexOf(id), 1); }
    function refill(order) {
      order.forEach(function (p) { while (hands[p].length < 6 && deck.length) hands[p].push(deck.shift()); });
      sortHand(hands[0]);
    }
    // бот подкидывает: младшие не козыри; под конец колоды — всё подряд
    function botThrow(p, defender) {
      var rs = ranksOnTable(), opts = hands[p].filter(function (id) { return rs[C[id].r]; }).sort(function (a, b) { return cost(a) - cost(b); });
      if (!opts.length) return null;
      var c = opts[0];
      if (C[c].s === trump && deck.length > 4) return null;
      if (dkStr(C[c].r) >= 7 && deck.length > 8 && hands[defender].length > 3) return null;
      return c;
    }
    function botLead(p) {
      var h = hands[p].slice().sort(function (a, b) { return cost(a) - cost(b); });
      return h[0];
    }
    function botDefend(p, att) {
      var opts = hands[p].filter(function (id) { return beats(att, id); }).sort(function (a, b) { return cost(a) - cost(b); });
      if (!opts.length) return null;
      var c = opts[0];
      // дорого отбиваться козырным тузом от мелочи в начале — лучше взять
      if (C[c].s === trump && dkStr(C[c].r) >= 6 && deck.length > 10 && C[att].s !== trump && table.length < 3) return null;
      return c;
    }

    async function game() {
      var my = ++gen, dead = function () { return !ctx.alive() || my !== gen; };
      over = false; out = []; for (var q = 0; q < n; q++) out.push(false);
      var ids = shuffleArr(C.map(function (c) { return c.id; }));
      hands = []; for (var p = 0; p < n; p++) hands.push(ids.splice(0, 6));
      deck = ids; trumpCard = deck[deck.length - 1]; trump = C[trumpCard].s; table = []; msg = '';
      sortHand(hands[0]);
      C.forEach(function (c) { c.el.style.transition = 'none'; setPos(c, 4, lay.cy - lay.ch / 2, 1, false, 0, .8); });
      void K.offsetWidth; C.forEach(function (c) { c.el.style.transition = ''; });
      draw(); await wait(400); if (dead()) return;
      // первым ходит тот, у кого младший козырь
      var att = 0, low = 99;
      hands.forEach(function (h, pp) { h.forEach(function (id) { if (C[id].s === trump && dkStr(C[id].r) < low) { low = dkStr(C[id].r); att = pp; } }); });
      ctx.toast(att === 0 ? L('bgYouFirst') : L('dkFirst', { p: NAMES[att] }));
      while (true) {
        var def = nextP(att), limit = Math.min(6, hands[def].length), taking = false;
        table = [];
        msg = att === 0 ? L('dkYouAttack') : def === 0 ? L('dkYouDefend') : L('dkBotsTurn', { a: NAMES[att], d: NAMES[def] });
        // заход
        var lead = att === 0 ? await ask('lead') : (await wait(650), botLead(att));
        if (dead()) return;
        take(att, lead); table.push({ a: lead, d: null }); vib(6); draw();
        var throwers = [att]; if (n === 3) { var o = nextP(def); if (o !== att) throwers.push(o); }
        while (true) {
          // отбой
          if (!taking) {
            for (var i = 0; i < table.length; i++) {
              if (table[i].d != null) continue;
              var d;
              if (def === 0) { d = await ask('defend', [{ label: L('dkTake'), v: 'take', sec: true }]); }
              else { await wait(600); d = botDefend(def, table[i].a); if (d == null) d = 'take'; }
              if (dead()) return;
              if (d === 'take') { taking = true; ctx.toast(L('dkTakes', { p: NAMES[def] })); break; }
              // человек мог выбрать карту — кроем первую атаку, которую она бьёт
              var tgt = table.findIndex(function (pr) { return pr.d == null && beats(pr.a, d); });
              take(def, d); table[tgt].d = d; vib(6); draw();
              i = -1;
            }
          }
          if (dead()) return;
          // подкидывание: по одной карте, потом снова отбой
          var added = false;
          for (var t = 0; t < throwers.length && !added; t++) {
            var tp = throwers[t];
            if (table.length >= limit || !hands[tp].length) continue;
            var rs = ranksOnTable(), can = hands[tp].some(function (id) { return rs[C[id].r]; });
            if (!can) continue;
            var c;
            if (tp === 0) c = await ask('throw', [{ label: taking ? L('dkEnough') : L('dkBito'), v: null, sec: true }]);
            else { await wait(500); c = botThrow(tp, def); }
            if (dead()) return;
            if (c != null) { take(tp, c); table.push({ a: c, d: null }); added = true; vib(6); draw(); }
          }
          if (!added) break;
        }
        // итог круга
        await wait(500); if (dead()) return;
        if (taking) { table.forEach(function (pr) { hands[def].push(pr.a); if (pr.d != null) hands[def].push(pr.d); }); }
        table = [];
        var order = [att]; throwers.forEach(function (x) { if (order.indexOf(x) < 0) order.push(x); }); order.push(def);
        refill(order);
        if (def === 0) sortHand(hands[0]);
        draw();
        // кто вышел
        if (!deck.length) for (var k = 0; k < n; k++) if (!hands[k].length) out[k] = true;
        var left = out.map(function (x, j) { return x ? -1 : j; }).filter(function (j) { return j >= 0; });
        if (left.length <= 1) return finish(left.length ? left[0] : -1);
        att = taking ? nextP(def) : (out[def] ? nextP(def) : def);
      }
    }
    function finish(fool) {
      over = true; msg = ''; drawInfo(); vib(70);
      if (fool !== 0) DB.best['durak.w'] = (DB.best['durak.w'] || 0) + 1; else DB.best['durak.l'] = (DB.best['durak.l'] || 0) + 1;
      saveDB(); stats();
      ctx.modal({ title: fool === 0 ? L('dkYouFool') : fool < 0 ? L('ckDraw') : L('dkBotFool', { p: NAMES[fool] }), lock: true, buttons: modeButtons() });
    }
    function modeButtons() {
      return [{ label: L('dk1'), primary: true, c: 'var(--cy)', fn: function () { start(2); } }, { label: L('dk2'), primary: true, c: 'var(--pk)', fn: function () { start(3); } }];
    }
    function start(k) { waiter = null; human = null; panel.innerHTML = ''; n = k || n; DB.set.dkN = n; saveDB(); stats(); game(); }
    ctx.tools([{ ic: IC.restart, fn: function () { ctx.modal({ title: L('newGame'), buttons: modeButtons().concat([{ label: L('cancel') }]) }); } }]);
    ctx.onResize(layout);
    ctx.onLeave(function () { gen++; waiter = null; });
    layout(); stats();
    ctx.modal({ title: L('dkTitle'), text: L('dkText'), lock: true, buttons: modeButtons() });
  }
});

// ── games/thousand.js ──
// ── Тысяча ──
// 24 карты (9, 10, В, Д, К, Т), три игрока: вы и два бота. Раздача 7×3 и прикуп 3.
// Торговля с 100 шагом 5 (первый после сдающего обязан играть «на ста», если все
// спасуют). Без марьяжа на руках выше 120 не заказать. Взявший прикуп отдаёт по
// карте соперникам и может поднять заказ. 8 взяток: масть обязательна, нет масти —
// козырь, если он объявлен. Марьяж (К+Д одной масти) объявляется своим ходом, со
// второй взятки: ♥100, ♦80, ♣60, ♠40, масть становится козырем. Заказавший
// получает заказ, если набрал его, иначе теряет; остальные — свои очки, округлённые до 5.
var TH_RANKS = [9, 11, 12, 13, 10, 1];                 // от младшей к старшей
var TH_PTS = { 9: 0, 11: 2, 12: 3, 13: 4, 10: 10, 1: 11 };
var TH_MAR = [40, 100, 80, 60];                       // ♠ ♥ ♦ ♣
function thStr(r) { return TH_RANKS.indexOf(r); }
function thR5(x) { return Math.round(x / 5) * 5; }

reg({
  id: 'thousand', styles: true, color: NEON.yl, name: { ru: 'Тысяча', en: 'Thousand' },
  icon: GAME_ICONS.thousand,
  bestText: function () { var w = DB.best['thousand.w'] || 0; return w ? L('wins') + ' ' + w : ''; },
  mount: function (ctx) {
    var K = el('div', 'pg-kl pg-th'), info = el('div', 'pg-thi'), panel = el('div', 'pg-thbar');
    ctx.body.appendChild(K); ctx.body.appendChild(info); ctx.body.appendChild(panel);
    var C = [];
    for (var s = 0; s < 4; s++) TH_RANKS.forEach(function (r) {
      var id = C.length, e = el('div', 'pg-cd dn' + ((s === 1 || s === 2) ? ' red' : ''), cardFace(s, r));
      e.dataset.id = id; K.appendChild(e); C.push({ id: id, s: s, r: r, el: e });
    });
    var NAMES = [L('ckYou'), L('thBot1'), L('thBot2')];
    var lay = {}, scores = [0, 0, 0], target = 1000, dealer = 2, hands = [[], [], []], prikup = [], bid = 100, declarer = 0, trump = -1,
      trick = [], leader = 0, trickNum = 0, taken = [[], [], []], marr = [0, 0, 0], phase = 'idle', human = null, over = false, showPrik = false, lastWin = -1;
    var next = function (p) { return (p + 1) % 3; }, dealGen = 0;

    // ── раскладка ──
    function layout() {
      var r = ctx.body.getBoundingClientRect(), W = r.width, H = r.height;
      var cw = Math.min(W / 6.4, 70, H / 7.5), ch = cw * 1.42;
      lay = { W: W, H: H, cw: cw, ch: ch, cy: H * .42 };
      K.style.setProperty('--cw', cw + 'px'); panel.style.bottom = (ch + 22) + 'px';
      C.forEach(function (c) { c.el.style.width = cw + 'px'; c.el.style.height = ch + 'px'; });
      draw();
    }
    function setPos(c, x, y, z, up, rot) {
      c.el.style.transform = 'translate(' + x + 'px,' + y + 'px)' + (rot ? ' rotate(' + rot + 'deg)' : '');
      c.el.style.zIndex = z; c.el.classList.toggle('dn', !up); c.el.style.opacity = '';
    }
    function sortHand(h) { h.sort(function (a, b) { return C[a].s - C[b].s || thStr(C[b].r) - thStr(C[a].r); }); }
    function legal(p) {
      var h = hands[p]; if (!trick.length) return h.slice();
      var ls = C[trick[0].id].s, same = h.filter(function (id) { return C[id].s === ls; });
      if (same.length) return same;
      if (trump >= 0) { var tr = h.filter(function (id) { return C[id].s === trump; }); if (tr.length) return tr; }
      return h.slice();
    }
    function draw() {
      var z = 1, W = lay.W, cw = lay.cw, ch = lay.ch;
      var inHand = {};
      // ваша рука
      var h = hands[0], n = h.length, avail = W - 16, step = n > 1 ? Math.min(cw * .7, (avail - cw) / (n - 1)) : 0, x0 = (W - (step * (n - 1) + cw)) / 2;
      var canPlay = phase === 'play' && human === 'play' ? legal(0) : null;
      h.forEach(function (id, i) {
        var c = C[id], lift = (canPlay && canPlay.indexOf(id) >= 0) ? -ch * .12 : 0;
        setPos(c, x0 + i * step, lay.H - ch - 8 + lift, 100 + i, true);
        c.el.classList.toggle('lock', !!canPlay && canPlay.indexOf(id) < 0);
        c.el.classList.toggle('pick', phase === 'give' && human === 'give');
        inHand[id] = 1;
      });
      // боты: рубашки веером по бокам
      [1, 2].forEach(function (p) {
        hands[p].forEach(function (id, i) {
          var x = p === 1 ? 6 : W - cw * .7 - 6, y = 44 + i * ch * .16;
          C[id].el.classList.remove('lock', 'pick');
          setPos(C[id], x, y, 10 + i, false, p === 1 ? 90 : -90);
          C[id].el.style.transform += ' scale(.7)';
          inHand[id] = 1;
        });
      });
      // прикуп
      prikup.forEach(function (id, i) { setPos(C[id], W / 2 - cw * 1.6 + i * cw * 1.1, lay.cy - ch / 2, 50 + i, showPrik); C[id].el.classList.remove('lock', 'pick'); inHand[id] = 1; });
      // взятка на столе
      trick.forEach(function (t, i) {
        var pos = t.p === 0 ? [W / 2 - cw / 2, lay.cy - ch * .1] : t.p === 1 ? [W / 2 - cw * 1.35, lay.cy - ch * .6] : [W / 2 + cw * .35, lay.cy - ch * .6];
        setPos(C[t.id], pos[0], pos[1], 60 + i, true, t.p === 0 ? 0 : t.p === 1 ? -8 : 8);
        C[t.id].el.classList.remove('lock', 'pick');
        inHand[t.id] = 1;
      });
      // остальные (взятые) — уходят к взявшему и прячутся
      C.forEach(function (c) {
        if (inHand[c.id]) return;
        var wx = lastWin === 1 ? -cw * 1.5 : lastWin === 2 ? W + cw : W / 2 - cw / 2, wy = lastWin === 0 ? lay.H + ch : lay.cy - ch;
        setPos(c, wx, wy, 1, true); c.el.style.opacity = 0; c.el.classList.remove('lock', 'pick');
      });
      drawInfo();
    }
    function suitIcon(s) { return '<svg viewBox="0 0 24 24" style="width:1em;height:1em;vertical-align:-.12em"><g fill="' + ((s === 1 || s === 2) ? 'var(--cred)' : 'currentColor') + '">' + SUIT_PATH[s] + '</g></svg>'; }
    function drawInfo() {
      var h = '<div class="pl l">' + NAMES[1] + '</div><div class="pl r">' + NAMES[2] + '</div><div class="mid">';
      if (phase !== 'idle') h += L('thBid') + ': <b>' + bid + '</b> · ' + NAMES[declarer] + (trump >= 0 ? ' · ' + L('thTrump') + ' ' + suitIcon(trump) : '');
      h += '</div>';
      info.innerHTML = h;
    }
    function stats() { ctx.stats([[NAMES[0], scores[0]], [NAMES[1], scores[1]], [NAMES[2], scores[2]], [L('thTarget'), target]]); }

    // ── ввод игрока через обещания ──
    var waiter = null;
    function ask(kind, buttons) {
      human = kind; panel.innerHTML = '';
      (buttons || []).forEach(function (b) {
        var x = el('button', 'pg-btn sm' + (b.sec ? ' sec' : ''), b.label);
        if (b.c) x.style.setProperty('--c', b.c);
        x.onclick = function () { if (waiter) { var w = waiter; waiter = null; human = null; panel.innerHTML = ''; w(b.v); } };
        panel.appendChild(x);
      });
      draw();
      return new Promise(function (res) { waiter = res; });
    }
    K.addEventListener('click', function (e) {
      var ce = e.target.closest('.pg-cd'); if (!ce || !waiter) return;
      var id = +ce.dataset.id;
      if (hands[0].indexOf(id) < 0) return;
      if (human === 'play' && legal(0).indexOf(id) < 0) { ce.classList.remove('no'); void ce.offsetWidth; ce.classList.add('no'); return; }
      if (human !== 'play' && human !== 'give') return;
      var w = waiter; waiter = null; human = null; panel.innerHTML = ''; w(id);
    });

    // ── оценка руки ботом ──
    function marriages(h) { var m = 0; for (var s = 0; s < 4; s++) if (h.some(function (id) { return C[id].s === s && C[id].r === 13; }) && h.some(function (id) { return C[id].s === s && C[id].r === 12; })) m += TH_MAR[s]; return m; }
    function estimate(h) {
      var e = 0;
      h.forEach(function (id) {
        var c = C[id];
        if (c.r === 1) e += 16;
        else if (c.r === 10) e += h.some(function (x) { return C[x].s === c.s && C[x].r === 1; }) ? 13 : 6;
        else if (c.r === 13) e += 3; else if (c.r === 12) e += 2; else if (c.r === 11) e += 1;
      });
      // марьяж ещё надо успеть объявить, поэтому не в полную силу
      return e + marriages(h) * .8;
    }
    function maxBid(h) { return 120 + marriages(h); }

    // ── кон ──
    async function runDeal() {
      var my = ++dealGen, dead = function () { return !ctx.alive() || my !== dealGen; };
      phase = 'deal'; trump = -1; trick = []; trickNum = 0; taken = [[], [], []]; marr = [0, 0, 0]; showPrik = false; lastWin = -1;
      dealer = next(dealer);
      var ids = shuffleArr(C.map(function (c) { return c.id; }));
      hands = [ids.slice(0, 7), ids.slice(7, 14), ids.slice(14, 21)]; prikup = ids.slice(21);
      sortHand(hands[0]);
      // карты слетаются из центра
      C.forEach(function (c) { c.el.style.transition = 'none'; setPos(c, lay.W / 2 - lay.cw / 2, lay.cy - lay.ch / 2, 1, false); });
      void K.offsetWidth; C.forEach(function (c) { c.el.style.transition = ''; });
      phase = 'bid'; draw(); await wait(450);
      if (dead()) return;

      // торговля
      var passed = [false, false, false], cur = next(dealer);
      bid = 100; declarer = cur;
      ctx.toast(L('thForced', { p: NAMES[cur] }));
      drawInfo();
      while (passed.filter(Boolean).length < 2) {
        cur = next(cur);
        if (passed[cur] || cur === declarer) continue;
        var nb = bid + 5, mx = maxBid(hands[cur]), choice;
        if (cur === 0) {
          var btns = [{ label: L('thPass'), v: 0, sec: true }];
          [5, 10, 20].forEach(function (d) { if (bid + d <= mx) btns.push({ label: String(bid + d), v: bid + d }); });
          choice = await ask('bid', btns);
        } else {
          await wait(550);
          var est = Math.min(mx, Math.floor((estimate(hands[cur]) + 12) / 5) * 5);
          choice = est >= nb ? (est - bid >= 20 && Math.random() < .3 ? bid + 10 : nb) : 0;
          ctx.toast(NAMES[cur] + ': ' + (choice ? choice : L('thPass')));
        }
        if (dead()) return;
        if (choice) { bid = choice; declarer = cur; } else passed[cur] = true;
        drawInfo();
      }
      // прикуп
      showPrik = true; draw(); await wait(1300); if (dead()) return;
      hands[declarer] = hands[declarer].concat(prikup); prikup = []; showPrik = false;
      if (declarer === 0) sortHand(hands[0]);
      phase = 'give'; draw(); await wait(300);
      // отдать по карте соперникам
      for (var g = 1; g <= 2; g++) {
        var to = (declarer + g) % 3, give;
        if (declarer === 0) give = await ask('give', [{ label: L('thGiveTo', { p: NAMES[to] }), v: -1, sec: true }]);
        else { await wait(450); give = botGive(declarer); }
        if (dead()) return;
        if (give < 0) { g--; continue; }
        hands[declarer].splice(hands[declarer].indexOf(give), 1); hands[to].push(give);
        if (to === 0) sortHand(hands[0]);
        draw();
      }
      // поднять заказ
      var mx2 = maxBid(hands[declarer]);
      if (declarer === 0) {
        var rb = [{ label: L('thKeep', { n: bid }), v: bid }];
        [10, 20, 40].forEach(function (d) { if (bid + d <= mx2) rb.push({ label: String(bid + d), v: bid + d, sec: true }); });
        bid = await ask('raise', rb);
      } else {
        var e2 = Math.min(mx2, Math.floor((estimate(hands[declarer]) - 10) / 5) * 5);
        if (e2 > bid) { bid = e2; ctx.toast(L('thRaised', { p: NAMES[declarer], n: bid })); }
      }
      if (dead()) return;
      // розыгрыш
      phase = 'play'; leader = declarer; drawInfo();
      for (trickNum = 0; trickNum < 8; trickNum++) {
        trick = []; var p = leader;
        for (var k = 0; k < 3; k++) {
          var id;
          if (p === 0) id = await ask('play');
          else { await wait(600); id = botPlay(p); }
          if (dead()) return;
          // марьяж: ходит первым, со второй взятки, король или дама при паре
          var c = C[id];
          if (k === 0 && trickNum > 0 && (c.r === 13 || c.r === 12) && hands[p].some(function (x) { return C[x].s === c.s && C[x].r === (c.r === 13 ? 12 : 13); })) {
            marr[p] += TH_MAR[c.s]; trump = c.s;
            ctx.toast(L('thMarriage', { p: NAMES[p], n: TH_MAR[c.s] })); vib(30);
          }
          hands[p].splice(hands[p].indexOf(id), 1);
          trick.push({ p: p, id: id }); vib(6); draw();
          p = next(p);
        }
        await wait(800); if (dead()) return;
        var w = trickWinner(); lastWin = w;
        trick.forEach(function (t) { taken[w].push(t.id); });
        trick = []; leader = w; draw();
        await wait(350); if (dead()) return;
      }
      if (dead()) return;
      endDeal();
    }
    function trickWinner() {
      var best = trick[0], ls = C[trick[0].id].s;
      trick.forEach(function (t) {
        var a = C[t.id], b = C[best.id];
        var at = a.s === trump, bt = b.s === trump;
        if (at && !bt) best = t;
        else if (at === bt && a.s === b.s && thStr(a.r) > thStr(b.r)) best = t;
        else if (!at && !bt && a.s === ls && b.s !== ls) best = t;
      });
      return best.p;
    }
    function botGive(p) {
      var h = hands[p], keep = {};
      for (var s = 0; s < 4; s++) if (h.some(function (id) { return C[id].s === s && C[id].r === 13; }) && h.some(function (id) { return C[id].s === s && C[id].r === 12; })) h.forEach(function (id) { if (C[id].s === s && (C[id].r === 13 || C[id].r === 12)) keep[id] = 1; });
      var cand = h.filter(function (id) { return !keep[id]; }).sort(function (a, b) { return TH_PTS[C[a].r] - TH_PTS[C[b].r]; });
      return (cand.length ? cand : h)[0];
    }
    function botPlay(p) {
      var opts = legal(p), h = hands[p];
      var pts = function (id) { return TH_PTS[C[id].r]; };
      if (!trick.length) {
        if (trickNum > 0) {
          var bestM = -1, mid = -1;
          opts.forEach(function (id) { var c = C[id]; if ((c.r === 13) && h.some(function (x) { return C[x].s === c.s && C[x].r === 12; }) && TH_MAR[c.s] > bestM) { bestM = TH_MAR[c.s]; mid = id; } });
          if (mid >= 0) return mid;
        }
        var ace = opts.filter(function (id) { return C[id].r === 1 && C[id].s !== trump; })[0]; if (ace != null) return ace;
        var ten = opts.filter(function (id) { return C[id].r === 10 && h.some(function (x) { return C[x].s === C[id].s && C[x].r === 1; }); })[0]; if (ten != null) return ten;
        return opts.slice().sort(function (a, b) { return pts(a) - pts(b); })[0];
      }
      // кто сейчас берёт
      var saved = trick.slice();
      var winners = opts.filter(function (id) { trick = saved.concat([{ p: p, id: id }]); var w = trickWinner(); trick = saved; return w === p; });
      var onTable = saved.reduce(function (a, t) { return a + pts(t.id); }, 0);
      var curW = (function () { var w = trickWinner(); return w; })();
      var friendly = declarer !== p && curW !== declarer && saved.length === 2;
      if (winners.length && !friendly) {
        winners.sort(function (a, b) { return thStr(C[a].r) - thStr(C[b].r); });
        if (saved.length === 2 || onTable >= 10 || thStr(C[winners[0]].r) >= 4) return winners[0];
        return winners[0];
      }
      var sorted = opts.slice().sort(function (a, b) { return pts(a) - pts(b); });
      // защитник подкидывает очки защитнику, который берёт
      if (friendly) return sorted[sorted.length - 1];
      return sorted[0];
    }
    function endDeal() {
      phase = 'end';
      var got = [0, 1, 2].map(function (p) { return taken[p].reduce(function (a, id) { return a + TH_PTS[C[id].r]; }, 0) + marr[p]; });
      var delta = got.map(function (g, p) { return p === declarer ? (g >= bid ? bid : -bid) : thR5(g); });
      delta.forEach(function (d, p) { scores[p] += d; });
      stats(); drawInfo(); persist();
      var rows = [0, 1, 2].map(function (p) { return '<tr><td>' + NAMES[p] + (p === declarer ? ' · ' + bid : '') + '</td><td>' + got[p] + '</td><td class="' + (delta[p] < 0 ? 'neg' : 'pos') + '">' + (delta[p] > 0 ? '+' : '') + delta[p] + '</td><td><b>' + scores[p] + '</b></td></tr>'; }).join('');
      var html = '<table class="pg-tht"><tr><th></th><th>' + L('thTook') + '</th><th>±</th><th>' + L('dpTotal') + '</th></tr>' + rows + '</table>';
      var win = scores.some(function (x) { return x >= target; });
      if (win) {
        over = true; ctx.clear();
        var best = scores.indexOf(Math.max.apply(null, scores));
        if (best === 0) { DB.best['thousand.w'] = (DB.best['thousand.w'] || 0) + 1; saveDB(); }
        vib(80);
        ctx.modal({ title: best === 0 ? L('youWin') : L('thBotWin', { p: NAMES[best] }), html: html, lock: true, buttons: targetButtons() });
      } else {
        var made = got[declarer] >= bid;
        ctx.modal({ title: declarer === 0 ? (made ? L('thMadeYou') : L('thFailedYou')) : (made ? L('thMade', { p: NAMES[declarer] }) : L('thFailed', { p: NAMES[declarer] })), html: html, lock: true, buttons: [{ label: L('thNext'), primary: true, fn: function () { runDeal(); } }] });
      }
    }
    function persist() { if (!over) ctx.save({ sc: scores, t: target, d: dealer }); }
    function targetButtons() {
      return [{ label: L('thTo1000'), primary: true, c: 'var(--yl)', fn: function () { start(1000); } },
        { label: L('thTo500'), primary: true, c: 'var(--mn)', fn: function () { start(500); } }];
    }
    function start(t) { waiter = null; human = null; panel.innerHTML = ''; target = t || target; scores = [0, 0, 0]; dealer = rnd(3); over = false; stats(); persist(); runDeal(); }
    ctx.tools([{ ic: IC.restart, fn: function () { ctx.modal({ title: L('newGameQ'), buttons: targetButtons().concat([{ label: L('cancel') }]) }); } }]);
    ctx.onResize(layout);
    ctx.onLeave(function () { waiter = null; });
    layout();
    var sv = ctx.load();
    if (sv && sv.sc) { scores = sv.sc; target = sv.t; dealer = sv.d; stats(); runDeal(); }
    else { stats(); ctx.modal({ title: L('thTitle'), text: L('thText'), lock: true, buttons: targetButtons() }); }
  }
});

// ── games/hearts.js ──
// ── Червы ──
// Четыре игрока: вы и три бота. Перед раздачей передаёте 3 карты: влево, вправо,
// напротив, каждую четвёртую — без передачи. Первым ходит обладатель 2♣.
// Масть обязательна; червы нельзя заходить, пока они не «сломаны»; в первой
// взятке нельзя сбрасывать червы и даму пик. Черва — 1 очко, дама пик — 13.
// Взял все 26 — «луна»: остальным по 26. До 100 очков, побеждает меньший счёт.
function hrV(r) { return r === 1 ? 14 : r; }
reg({
  id: 'hearts', styles: true, color: NEON.rd, name: { ru: 'Червы', en: 'Hearts' },
  icon: GAME_ICONS.hearts,
  bestText: function () { var w = DB.best['hearts.w'] || 0; return w ? L('wins') + ' ' + w : ''; },
  mount: function (ctx) {
    var K = el('div', 'pg-kl pg-th'), info = el('div', 'pg-thi'), panel = el('div', 'pg-thbar');
    ctx.body.appendChild(K); ctx.body.appendChild(info); ctx.body.appendChild(panel);
    var C = [];
    for (var s = 0; s < 4; s++) for (var r = 1; r <= 13; r++) {
      var id = C.length, e = el('div', 'pg-cd dn' + ((s === 1 || s === 2) ? ' red' : ''), cardFace(s, r));
      e.dataset.id = id; K.appendChild(e); C.push({ id: id, s: s, r: r, el: e });
    }
    var QS = C.find(function (c) { return c.s === 0 && c.r === 12; }).id, TWO = C.find(function (c) { return c.s === 3 && c.r === 2; }).id;
    var NAMES = [L('ckYou'), L('thBot1'), L('hrBot3'), L('thBot2')];
    var lay = {}, hands = [[], [], [], []], trick = [], scores = [0, 0, 0, 0], got = [0, 0, 0, 0], handNo = 0, broken = false, first = true, gen = 0, waiter = null, human = null, picked = [], lastWin = -1, over = false;
    var pts = function (id) { return C[id].s === 1 ? 1 : id === QS ? 13 : 0; };

    function layout() {
      var rc = ctx.body.getBoundingClientRect(), W = rc.width, H = rc.height;
      var cw = Math.min(W / 6.6, 62, H / 8), ch = cw * 1.42;
      lay = { W: W, H: H, cw: cw, ch: ch, cy: H * .43 };
      K.style.setProperty('--cw', cw + 'px'); panel.style.bottom = (ch + 22) + 'px';
      C.forEach(function (c) { c.el.style.width = cw + 'px'; c.el.style.height = ch + 'px'; });
      draw();
    }
    function setPos(c, x, y, z, up, rot, sc) {
      c.el.style.transform = 'translate(' + x + 'px,' + y + 'px)' + (rot ? ' rotate(' + rot + 'deg)' : '') + (sc ? ' scale(' + sc + ')' : '');
      c.el.style.zIndex = z; c.el.classList.toggle('dn', !up); c.el.style.opacity = '';
    }
    function sortHand(h) { var ord = [3, 2, 0, 1]; h.sort(function (a, b) { return ord.indexOf(C[a].s) - ord.indexOf(C[b].s) || hrV(C[a].r) - hrV(C[b].r); }); }
    function legal(p) {
      var h = hands[p];
      if (!trick.length) {
        if (first) return h.indexOf(TWO) >= 0 ? [TWO] : h.slice();
        if (!broken) { var nh = h.filter(function (id) { return C[id].s !== 1; }); if (nh.length) return nh; }
        return h.slice();
      }
      var ls = C[trick[0].id].s, same = h.filter(function (id) { return C[id].s === ls; });
      if (same.length) return same;
      if (first) { var safe = h.filter(function (id) { return !pts(id); }); if (safe.length) return safe; }
      return h.slice();
    }
    function draw() {
      var W = lay.W, cw = lay.cw, ch = lay.ch, seen = {};
      var h = hands[0], m = h.length, step = m > 1 ? Math.min(cw * .62, (W - 12 - cw) / (m - 1)) : 0, x0 = (W - (step * (m - 1) + cw)) / 2;
      var ok = human === 'play' ? legal(0) : null;
      h.forEach(function (id, i) {
        var c = C[id], up = (ok && ok.indexOf(id) >= 0) || picked.indexOf(id) >= 0;
        setPos(c, x0 + i * step, lay.H - ch - 8 - (up ? ch * .14 : 0), 100 + i, true);
        c.el.classList.toggle('lock', !!ok && ok.indexOf(id) < 0);
        c.el.classList.toggle('hl', picked.indexOf(id) >= 0);
        seen[id] = 1;
      });
      // боты: слева, сверху, справа
      [[1, 4, lay.cy - ch * 1.2, 90], [2, W / 2 - cw / 2, 26, 0], [3, W - cw - 4, lay.cy - ch * 1.2, -90]].forEach(function (q) {
        hands[q[0]].forEach(function (id, i) {
          var off = (i - hands[q[0]].length / 2) * cw * .09;
          setPos(C[id], q[3] ? q[1] : q[1] + off, q[3] ? q[2] + off * 1.4 : q[2], 10 + i, false, q[3], .55);
          C[id].el.classList.remove('lock', 'hl'); seen[id] = 1;
        });
      });
      trick.forEach(function (t, i) {
        var P = [[W / 2 - cw / 2, lay.cy], [W / 2 - cw * 1.45, lay.cy - ch * .45], [W / 2 - cw / 2, lay.cy - ch * .9], [W / 2 + cw * .45, lay.cy - ch * .45]][t.p];
        setPos(C[t.id], P[0], P[1], 60 + i, true, [0, -6, 3, 6][t.p]); C[t.id].el.classList.remove('lock', 'hl'); seen[t.id] = 1;
      });
      C.forEach(function (c) {
        if (seen[c.id]) return;
        var pos = [[W / 2 - cw / 2, lay.H + ch], [-cw * 2, lay.cy - ch], [W / 2 - cw / 2, -ch * 2], [W + cw, lay.cy - ch]][lastWin < 0 ? 0 : lastWin];
        setPos(c, pos[0], pos[1], 1, true); c.el.style.opacity = 0; c.el.classList.remove('lock', 'hl');
      });
      drawInfo();
    }
    function drawInfo() {
      var pass = [L('hrLeft'), L('hrRight'), L('hrAcross'), L('hrNone')][handNo % 4];
      info.innerHTML = '<div class="pl l">' + NAMES[1] + ' · ' + got[1] + '</div><div class="pl r">' + NAMES[3] + ' · ' + got[3] + '</div><div class="mid">' + NAMES[2] + ' · ' + got[2] + '<br><small>' + (human === 'pass' ? L('hrPassTo', { d: pass }) : (broken ? L('hrBroken') : '')) + ' · ' + L('hrMine', { n: got[0] }) + '</small></div>';
    }
    function stats() { ctx.stats(NAMES.map(function (n, i) { return [n, scores[i]]; })); }

    // ── ввод ──
    function ask(kind, buttons) {
      human = kind; panel.innerHTML = '';
      (buttons || []).forEach(function (b) {
        var x = el('button', 'pg-btn sm' + (b.sec ? ' sec' : ''), b.label); if (b.dis) x.disabled = true; x.dataset.v = b.v;
        x.onclick = function () { if (waiter && !x.disabled) { var w = waiter; waiter = null; human = null; panel.innerHTML = ''; w(b.v); } };
        panel.appendChild(x);
      });
      draw();
      return new Promise(function (res) { waiter = res; });
    }
    K.addEventListener('click', function (e) {
      var ce = e.target.closest('.pg-cd'); if (!ce || !waiter) return;
      var id = +ce.dataset.id; if (hands[0].indexOf(id) < 0) return;
      if (human === 'pass') {
        var k = picked.indexOf(id);
        if (k >= 0) picked.splice(k, 1); else if (picked.length < 3) picked.push(id);
        var b = panel.querySelector('button'); if (b) b.disabled = picked.length !== 3;
        vib(5); draw(); return;
      }
      if (human !== 'play') return;
      if (legal(0).indexOf(id) < 0) { ce.classList.remove('no'); void ce.offsetWidth; ce.classList.add('no'); return; }
      var w = waiter; waiter = null; human = null; panel.innerHTML = ''; w(id);
    });

    // ── боты ──
    function botPass(p) {
      var h = hands[p].slice(), out = [];
      var danger = function (id) { var c = C[id]; return (id === QS ? 100 : 0) + (c.s === 0 && hrV(c.r) > 12 ? 60 : 0) + (c.s === 1 ? 20 + hrV(c.r) : 0) + hrV(c.r); };
      h.sort(function (a, b) { return danger(b) - danger(a); });
      return h.slice(0, 3);
    }
    function botPlay(p) {
      var opts = legal(p);
      if (opts.length === 1) return opts[0];
      var by = function (f) { return opts.slice().sort(function (a, b) { return f(a) - f(b); }); };
      if (!trick.length) {
        // заходим младшей картой самой «безопасной» масти; пики не трогаем, пока на руках дама
        var hasQ = hands[p].indexOf(QS) >= 0;
        return by(function (id) { var c = C[id]; return hrV(c.r) + (c.s === 1 ? 6 : 0) + (c.s === 0 && hasQ ? 20 : 0) + (id === QS ? 50 : 0); })[0];
      }
      var ls = C[trick[0].id].s, top = trick.filter(function (t) { return C[t.id].s === ls; }).reduce(function (a, t) { return Math.max(a, hrV(C[t.id].r)); }, 0);
      var onTable = trick.reduce(function (a, t) { return a + pts(t.id); }, 0), last = trick.length === 3;
      if (C[opts[0]].s === ls) {
        var under = opts.filter(function (id) { return hrV(C[id].r) < top; });
        if (opts.indexOf(QS) >= 0 && under.indexOf(QS) >= 0) return QS;           // скинуть даму под старшую пику
        if (under.length) return by(function (id) { return -hrV(C[id].r); }).filter(function (id) { return under.indexOf(id) >= 0; })[0];
        if (last && !onTable) return by(function (id) { return -hrV(C[id].r) + (id === QS ? 100 : 0); })[0];
        return by(function (id) { return hrV(C[id].r) + (id === QS ? 100 : 0); })[0];
      }
      // своей масти нет — сбрасываем опасное
      if (opts.indexOf(QS) >= 0) return QS;
      return by(function (id) { var c = C[id]; return -(c.s === 1 ? 30 + hrV(c.r) : (c.s === 0 && hrV(c.r) > 12 ? 25 : 0) + hrV(c.r)); })[0];
    }

    async function runHand() {
      var my = ++gen, dead = function () { return !ctx.alive() || my !== gen; };
      var ids = shuffleArr(C.map(function (c) { return c.id; }));
      hands = [ids.slice(0, 13), ids.slice(13, 26), ids.slice(26, 39), ids.slice(39)];
      sortHand(hands[0]); trick = []; got = [0, 0, 0, 0]; broken = false; first = true; picked = []; lastWin = -1;
      C.forEach(function (c) { c.el.style.transition = 'none'; setPos(c, lay.W / 2 - lay.cw / 2, lay.cy - lay.ch / 2, 1, false); });
      void K.offsetWidth; C.forEach(function (c) { c.el.style.transition = ''; });
      draw(); await wait(400); if (dead()) return;
      // передача
      var dir = [1, 3, 2, 0][handNo % 4];
      if (dir) {
        var pass = [L('hrLeft'), L('hrRight'), L('hrAcross')][handNo % 4];
        await ask('pass', [{ label: L('hrPassBtn', { d: pass }), v: 1, dis: true }]);
        if (dead()) return;
        var give = [picked.slice(), botPass(1), botPass(2), botPass(3)];
        for (var p = 0; p < 4; p++) give[p].forEach(function (id) { hands[p].splice(hands[p].indexOf(id), 1); });
        for (var p2 = 0; p2 < 4; p2++) hands[(p2 + dir) % 4] = hands[(p2 + dir) % 4].concat(give[p2]);
        picked = give[(4 - dir) % 4].slice();      // что пришло вам — подсветим на секунду
        sortHand(hands[0]); draw(); await wait(1200); if (dead()) return;
        picked = []; draw();
      }
      var leader = hands.findIndex(function (h) { return h.indexOf(TWO) >= 0; });
      for (var t = 0; t < 13; t++) {
        trick = []; var pl = leader;
        for (var k = 0; k < 4; k++) {
          var id = pl === 0 ? await ask('play') : (await wait(520), botPlay(pl));
          if (dead()) return;
          hands[pl].splice(hands[pl].indexOf(id), 1);
          if (C[id].s === 1 && !broken) { broken = true; ctx.toast(L('hrBroken')); }
          trick.push({ p: pl, id: id }); vib(id === QS ? 30 : 6); draw();
          pl = (pl + 1) % 4;
        }
        first = false;
        await wait(750); if (dead()) return;
        var ls = C[trick[0].id].s, win = trick.filter(function (x) { return C[x.id].s === ls; }).sort(function (a, b) { return hrV(C[b.id].r) - hrV(C[a.id].r); })[0].p;
        got[win] += trick.reduce(function (a, x) { return a + pts(x.id); }, 0);
        lastWin = win; leader = win; trick = []; draw();
        await wait(300); if (dead()) return;
      }
      endHand();
    }
    function endHand() {
      var moon = got.indexOf(26), delta = got.slice();
      if (moon >= 0) { delta = [26, 26, 26, 26]; delta[moon] = 0; ctx.toast(L('hrMoon', { p: NAMES[moon] })); }
      delta.forEach(function (d, i) { scores[i] += d; });
      handNo++; stats(); persist();
      var rows = NAMES.map(function (n, i) { return '<tr><td>' + n + '</td><td class="' + (delta[i] ? 'neg' : 'pos') + '">+' + delta[i] + '</td><td><b>' + scores[i] + '</b></td></tr>'; }).join('');
      var html = '<table class="pg-tht"><tr><th></th><th>±</th><th>' + L('dpTotal') + '</th></tr>' + rows + '</table>';
      if (scores.some(function (x) { return x >= 100; })) {
        over = true; ctx.clear();
        var min = Math.min.apply(null, scores), w = scores.indexOf(min);
        if (w === 0) { DB.best['hearts.w'] = (DB.best['hearts.w'] || 0) + 1; saveDB(); }
        vib(80);
        ctx.modal({ title: w === 0 ? L('youWin') : L('thBotWin', { p: NAMES[w] }), html: html, lock: true, buttons: [{ label: L('playAgain'), primary: true, fn: start }] });
      } else ctx.modal({ title: moon >= 0 ? L('hrMoon', { p: NAMES[moon] }) : L('hrHandEnd'), html: html, lock: true, buttons: [{ label: L('thNext'), primary: true, fn: function () { runHand(); } }] });
    }
    function persist() { if (!over) ctx.save({ sc: scores, h: handNo }); }
    function start() { waiter = null; human = null; panel.innerHTML = ''; scores = [0, 0, 0, 0]; handNo = 0; over = false; stats(); persist(); runHand(); }
    ctx.tools([{ ic: IC.restart, fn: function () { ctx.modal({ title: L('newGameQ'), buttons: [{ label: L('newGame'), primary: true, fn: start }, { label: L('cancel') }] }); } }]);
    ctx.onResize(layout);
    ctx.onLeave(function () { gen++; waiter = null; });
    layout();
    var sv = ctx.load();
    if (sv && sv.sc) { scores = sv.sc; handNo = sv.h; stats(); runHand(); }
    else { stats(); ctx.modal({ title: L('hrTitle'), text: L('hrText'), lock: true, buttons: [{ label: L('newGame'), primary: true, fn: start }] }); }
  }
});

// ── games/sudoku.js ──
// ── Судоку ──
// Генератор: случайное решённое поле, затем убираем цифры, пока решение остаётся единственным.
function suPeers(i) {
  var r = i / 9 | 0, c = i % 9, br = r - r % 3, bc = c - c % 3, out = [];
  for (var k = 0; k < 9; k++) { out.push(r * 9 + k); out.push(k * 9 + c); out.push((br + (k / 3 | 0)) * 9 + bc + k % 3); }
  return out.filter(function (x, j, a) { return x !== i && a.indexOf(x) === j; });
}
var SU_PEERS = []; for (var _i = 0; _i < 81; _i++) SU_PEERS.push(suPeers(_i));
// считает решения, останавливаясь на limit; если fill — дописывает первое решение в g
function suSolve(g, limit, fill) {
  var cnt = 0, a = g.slice();
  function cand(i) { var m = 0x3fe; SU_PEERS[i].forEach(function (p) { if (a[p]) m &= ~(1 << a[p]); }); return m; }
  function rec() {
    var best = -1, bm = 0, bc = 10;
    for (var i = 0; i < 81; i++) if (!a[i]) {
      var m = cand(i), n = 0; for (var v = 1; v <= 9; v++) if (m & (1 << v)) n++;
      if (n < bc) { bc = n; best = i; bm = m; if (!n) return false; }
    }
    if (best < 0) { cnt++; if (fill && cnt === 1) for (var k = 0; k < 81; k++) g[k] = a[k]; return cnt >= limit; }
    var vals = []; for (var v2 = 1; v2 <= 9; v2++) if (bm & (1 << v2)) vals.push(v2);
    if (fill) shuffleArr(vals);
    for (var j = 0; j < vals.length; j++) { a[best] = vals[j]; if (rec()) return true; }
    a[best] = 0; return false;
  }
  rec();
  return cnt;
}
function suGenerate(clues) {
  var sol = new Array(81).fill(0); suSolve(sol, 1, true);
  var puz = sol.slice(), order = shuffleArr(Array.from({ length: 81 }, function (_, i) { return i; })), left = 81;
  for (var k = 0; k < order.length && left > clues; k++) {
    var i = order[k], keep = puz[i]; puz[i] = 0;
    if (suSolve(puz, 2, false) !== 1) puz[i] = keep; else left--;
  }
  return { puz: puz, sol: sol };
}

reg({
  id: 'sudoku', color: NEON.mn, name: { ru: 'Судоку', en: 'Sudoku' },
  icon: GAME_ICONS.sudoku,
  bestText: function () { var b = DB.best['sudoku.e']; return b != null ? L('best') + ' ' + fmtTime(b) : ''; },
  mount: function (ctx) {
    var LV = { e: 40, m: 32, h: 26 };
    var wrap = el('div', 'pg-center'), GR = el('div', 'pg-su'), acts = el('div', 'pg-acts'), pad = el('div', 'pg-pad');
    var col = el('div'); col.style.cssText = 'display:flex;flex-direction:column;gap:10px;align-items:center';
    col.appendChild(GR); col.appendChild(acts); col.appendChild(pad); wrap.appendChild(col); ctx.body.appendChild(wrap);
    var lv = 'e', puz = [], sol = [], cur = [], notes = [], sel = -1, notesMode = false, mistakes = 0, secs = 0, t0 = 0, done = false, hist = [], cells = [];
    for (var i = 0; i < 81; i++) {
      var r = i / 9 | 0, c = i % 9, e = el('div', 'pg-sc' + (c === 2 || c === 5 ? ' bR' : '') + (r === 2 || r === 5 ? ' bB' : ''));
      e.dataset.i = i; GR.appendChild(e); cells.push(e);
    }
    for (var n = 1; n <= 9; n++) { var b = el('button', '', n + '<small></small>'); b.dataset.n = n; pad.appendChild(b); }
    acts.innerHTML = '<button data-a="undo">' + IC.undo + L('undo1') + '</button><button data-a="erase">' + ico('<path d="M20 20H8l-5-5 10-10 8 8-6 7"/><path d="M8 11l6 6"/>') + L('erase') + '</button>' +
      '<button data-a="notes">' + ico('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>') + L('notes') + '</button><button data-a="hint">' + IC.hint + L('hintW') + '</button>';

    function layout() {
      var rc = ctx.body.getBoundingClientRect();
      var s = Math.floor(Math.min(rc.width - 20, rc.height - 150, 520));
      GR.style.width = GR.style.height = s + 'px'; GR.style.fontSize = (s / 9 * .55) + 'px';
      pad.style.width = acts.style.width = s + 'px';
    }
    function stats() { var b = DB.best['sudoku.' + lv]; ctx.stats([[L('level'), L({ e: 'lvE', m: 'lvM', h: 'lvH' }[lv])], [L('time'), fmtTime(secs)], [L('mistakes'), mistakes], [L('best'), b != null ? fmtTime(b) : '—']]); }
    function draw() {
      var sv = sel >= 0 ? cur[sel] : 0, peers = sel >= 0 ? SU_PEERS[sel] : [];
      cells.forEach(function (e, i) {
        var v = cur[i];
        e.className = 'pg-sc' + (i % 9 === 2 || i % 9 === 5 ? ' bR' : '') + ((i / 9 | 0) === 2 || (i / 9 | 0) === 5 ? ' bB' : '') +
          (puz[i] ? ' giv' : v ? ' usr' : '') + (v && v !== sol[i] ? ' bad' : '') +
          (i === sel ? ' cur' : sv && v === sv ? ' same' : peers.indexOf(i) >= 0 ? ' peer' : '');
        if (v) e.textContent = v;
        else if (notes[i]) { var h = '<div class="nt">'; for (var k = 1; k <= 9; k++) h += '<span>' + (notes[i] & (1 << k) ? k : '') + '</span>'; e.innerHTML = h + '</div>'; }
        else e.textContent = '';
      });
      pad.querySelectorAll('button').forEach(function (b) {
        var nn = +b.dataset.n, left = 9 - cur.filter(function (v, i) { return v === nn && v === sol[i]; }).length;
        b.disabled = left <= 0; b.querySelector('small').textContent = left > 0 ? left : '';
      });
      acts.querySelector('[data-a=notes]').classList.toggle('on', notesMode);
    }
    function persist() { if (!done) ctx.save({ lv: lv, puz: puz, sol: sol, cur: cur, notes: notes, m: mistakes, t: secs }); }
    function start(l) {
      lv = l || lv; DB.set.suLv = lv; saveDB();
      var g = suGenerate(LV[lv]);
      puz = g.puz; sol = g.sol; cur = puz.slice(); notes = new Array(81).fill(0); sel = -1; mistakes = 0; secs = 0; t0 = ctx.now(); done = false; hist = [];
      draw(); stats(); persist();
    }
    function setVal(n) {
      if (sel < 0 || done || puz[sel]) return;
      if (notesMode) {
        if (cur[sel]) return;
        hist.push({ i: sel, v: cur[sel], n: notes[sel] });
        notes[sel] ^= (1 << n); draw(); persist(); return;
      }
      if (cur[sel] === n) return;
      hist.push({ i: sel, v: cur[sel], n: notes[sel] });
      cur[sel] = n; notes[sel] = 0;
      if (n !== sol[sel]) { mistakes++; vib(40); }
      else {
        vib(8);
        SU_PEERS[sel].forEach(function (p) { notes[p] &= ~(1 << n); });
        // вспышка по заполненной строке, столбцу или квадрату
        var r = sel / 9 | 0, c = sel % 9, groups = [[], [], []];
        for (var k = 0; k < 9; k++) { groups[0].push(r * 9 + k); groups[1].push(k * 9 + c); groups[2].push((r - r % 3 + (k / 3 | 0)) * 9 + c - c % 3 + k % 3); }
        groups.forEach(function (gr) { if (gr.every(function (x) { return cur[x] === sol[x]; })) gr.forEach(function (x, j) { setTimeout(function () { cells[x].classList.remove('flash'); void cells[x].offsetWidth; cells[x].classList.add('flash'); }, j * 30); }); });
      }
      draw(); stats(); persist();
      if (cur.every(function (v, i) { return v === sol[i]; })) win();
    }
    function win() {
      done = true; ctx.clear(); vib(80);
      var rec = ctx.setBest('sudoku.' + lv, secs, true);
      cells.forEach(function (e, i) { setTimeout(function () { e.classList.add('flash'); }, ((i / 9 | 0) + i % 9) * 25); });
      setTimeout(function () {
        if (!ctx.alive()) return;
        ctx.modal({ title: L('youWin'), html: '<div class="big">' + fmtTime(secs) + '</div><p>' + L('mistakes') + ': <b>' + mistakes + '</b></p>' + (rec ? '<div class="rec">' + L('newRecord') + '</div>' : ''), buttons: lvButtons() });
      }, 900);
    }
    function lvButtons() {
      return [{ label: L('lvE'), primary: true, c: 'var(--mn)', fn: function () { start('e'); } },
        { label: L('lvM'), primary: true, c: 'var(--yl)', fn: function () { start('m'); } },
        { label: L('lvH'), primary: true, c: 'var(--rd)', fn: function () { start('h'); } }];
    }
    GR.addEventListener('click', function (e) { var c = e.target.closest('.pg-sc'); if (!c) return; sel = +c.dataset.i; draw(); });
    pad.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b && !b.disabled) setVal(+b.dataset.n); });
    acts.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || done) return;
      var a = b.dataset.a;
      if (a === 'notes') { notesMode = !notesMode; draw(); }
      else if (a === 'erase') { if (sel >= 0 && !puz[sel] && (cur[sel] || notes[sel])) { hist.push({ i: sel, v: cur[sel], n: notes[sel] }); cur[sel] = 0; notes[sel] = 0; draw(); persist(); } }
      else if (a === 'undo') { var h = hist.pop(); if (h) { cur[h.i] = h.v; notes[h.i] = h.n; sel = h.i; draw(); persist(); } }
      else if (a === 'hint') {
        var i = sel >= 0 && cur[sel] !== sol[sel] ? sel : -1;
        if (i < 0) { var empty = []; cur.forEach(function (v, k) { if (v !== sol[k]) empty.push(k); }); if (!empty.length) return; i = empty[rnd(empty.length)]; }
        sel = i; var keep = notesMode; notesMode = false; setVal(sol[i]); notesMode = keep; draw();
      }
    });
    ctx.onKey(function (e) {
      if (/^[1-9]$/.test(e.key)) setVal(+e.key);
      else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') acts.querySelector('[data-a=erase]').click();
      else if (sel >= 0 && e.key.indexOf('Arrow') === 0) { var d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -9, ArrowDown: 9 }[e.key]; sel = (sel + d + 81) % 81; draw(); e.preventDefault(); }
    });
    ctx.tools([{ ic: IC.level, fn: function () { ctx.modal({ title: L('newGame'), buttons: lvButtons().concat([{ label: L('cancel') }]) }); } }]);
    ctx.every(function () { if (!done && puz.length) { secs = (ctx.now() - t0) / 1000 | 0; stats(); if (secs % 5 === 0) persist(); } }, 500);
    ctx.onResize(layout);
    layout();
    var sv = ctx.load();
    if (sv && sv.puz) { lv = sv.lv; puz = sv.puz; sol = sv.sol; cur = sv.cur; notes = sv.notes; mistakes = sv.m; secs = sv.t || 0; t0 = ctx.now() - secs * 1000; draw(); stats(); }
    else { done = true; puz = new Array(81).fill(0); sol = puz.slice(); cur = puz.slice(); notes = puz.slice(); draw(); stats(); ctx.modal({ title: L('suTitle'), lock: true, buttons: lvButtons() }); }
  }
});

// ── games/nonogram.js ──
// ── Японские кроссворды (нонограммы) ──
// Числа у строк и столбцов — длины закрашенных отрезков по порядку. Победа —
// когда закраска совпадает со всеми числами (даже если решений больше одного).
var NG_PICS = [
  ['heart', ['..##..##..', '.####.####', '##########', '##########', '##########', '.########.', '..######..', '...####...', '....##....', '..........']],
  ['cat', ['.#......#.', '.##....##.', '.########.', '##########', '##.####.##', '##########', '###.##.###', '.###..###.', '..######..', '...####...']],
  ['star', ['....##....', '....##....', '...####...', '##########', '.########.', '..######..', '..######..', '.###..###.', '.##....##.', '##......##']],
  ['moon', ['...#####..', '..###.....', '.###......', '###.......', '###.......', '###.......', '###.......', '.###......', '..###.....', '...#####..']],
  ['paw', ['.##....##.', '.##.##.##.', '....##....', '##......##', '##.####.##', '..######..', '.########.', '.########.', '..######..', '...####...']],
  ['fish', ['..........', '...###...#', '..#####.##', '.#########', '##.#######', '##########', '.#########', '..#####.##', '...###...#', '..........']],
  ['tree', ['....##....', '...####...', '..######..', '...####...', '..######..', '.########.', '##########', '....##....', '....##....', '...####...']],
  ['mushroom', ['...####...', '.########.', '##..##..##', '##########', '#..####..#', '.########.', '...#..#...', '...#..#...', '...####...', '..........']],
  ['note', ['....######', '....######', '....#....#', '....#....#', '....#....#', '..###..###', '.####.####', '.####.####', '..##...##.', '..........']],
  ['cup', ['..........', '#########.', '#########.', '#######.##', '#######..#', '#######.##', '.#####.##.', '..####....', '.######...', '..........']],
  ['umbrella', ['....##....', '..######..', '.########.', '##########', '#..#..#..#', '....#.....', '....#.....', '....#.....', '.#..#.....', '..##......']],
  ['bow', ['##......##', '####..####', '##########', '##########', '####..####', '##......##', '...#..#...', '..#....#..', '..........', '..........']],
  ['house', ['....##....', '...####...', '..######..', '.########.', '##########', '.########.', '.#..###..#', '.#..###..#', '.######..#', '.########.']],
  ['ghost', ['...####...', '.########.', '##########', '##..##..##', '##..##..##', '##########', '##########', '##########', '#.##..##.#', '..........']]
];
function ngClues(line) { var out = [], run = 0; line.forEach(function (v) { if (v) run++; else if (run) { out.push(run); run = 0; } }); if (run) out.push(run); return out.length ? out : [0]; }
reg({
  id: 'nonogram', styles: true, color: NEON.mn, name: { ru: 'Японские кроссворды', en: 'Nonograms' },
  icon: GAME_ICONS.nonogram,
  bestText: function () { var w = DB.best['nono.n'] || 0; return w ? L('flSolved') + ' ' + w : ''; },
  mount: function (ctx) {
    var wrap = el('div', 'pg-center'), B = el('div', 'pg-ng'), bar = el('div', 'pg-bgbar');
    wrap.appendChild(B); wrap.appendChild(bar); ctx.body.appendChild(wrap);
    var N = 10, sol = [], cur = [], rowC = [], colC = [], name = '', crossMode = false, done = false, drag = null, cs = 0, ox = 0, oy = 0, hist = [];
    var cellEls = [];
    function build() {
      rowC = []; colC = [];
      for (var r = 0; r < N; r++) rowC.push(ngClues(sol.slice(r * N, r * N + N)));
      for (var c = 0; c < N; c++) { var col = []; for (var r2 = 0; r2 < N; r2++) col.push(sol[r2 * N + c]); colC.push(ngClues(col)); }
      layout();
    }
    function layout() {
      var rc = ctx.body.getBoundingClientRect();
      var mr = Math.max.apply(null, rowC.map(function (a) { return a.length; })), mc = Math.max.apply(null, colC.map(function (a) { return a.length; }));
      cs = Math.floor(Math.min((rc.width - 16) / (N + mr * .62), (rc.height - 70) / (N + mc * .62), 40));
      ox = Math.ceil(mr * .62 * cs) + 2; oy = Math.ceil(mc * .62 * cs) + 2;
      B.style.width = (ox + cs * N) + 'px'; B.style.height = (oy + cs * N) + 'px'; B.style.fontSize = Math.max(9, cs * .48) + 'px';
      var h = '';
      rowC.forEach(function (a, r) { h += '<div class="ngr" data-r="' + r + '" style="left:0;top:' + (oy + r * cs) + 'px;width:' + (ox - 4) + 'px;height:' + cs + 'px">' + a.map(function (x) { return '<span>' + x + '</span>'; }).join('') + '</div>'; });
      colC.forEach(function (a, c) { h += '<div class="ngc" data-c="' + c + '" style="top:0;left:' + (ox + c * cs) + 'px;width:' + cs + 'px;height:' + (oy - 4) + 'px">' + a.map(function (x) { return '<span>' + x + '</span>'; }).join('') + '</div>'; });
      for (var i = 0; i < N * N; i++) {
        var r3 = i / N | 0, c3 = i % N;
        h += '<div class="ngx' + (c3 % 5 === 4 && c3 < N - 1 ? ' bR' : '') + (r3 % 5 === 4 && r3 < N - 1 ? ' bB' : '') + '" data-i="' + i + '" style="left:' + (ox + c3 * cs) + 'px;top:' + (oy + r3 * cs) + 'px;width:' + cs + 'px;height:' + cs + 'px"></div>';
      }
      B.innerHTML = h; cellEls = B.querySelectorAll('.ngx');
      draw();
    }
    var faceDot = '<svg viewBox="0 0 64 64">' + face(32, 34, 1.4, '#fff') + '</svg>';
    function draw() {
      var faces = ST() === 'faces'; B.classList.toggle('fc', faces);
      cellEls.forEach(function (e, i) {
        var v = cur[i];
        e.classList.toggle('f', v === 1); e.classList.toggle('x', v === 2);
        e.innerHTML = v === 1 && faces && cs >= 18 ? faceDot : '';
      });
      for (var r = 0; r < N; r++) { var ok = String(ngClues(cur.slice(r * N, r * N + N).map(function (v) { return v === 1; }))) === String(rowC[r]); B.querySelector('.ngr[data-r="' + r + '"]').classList.toggle('ok', ok); }
      for (var c = 0; c < N; c++) { var col = []; for (var r2 = 0; r2 < N; r2++) col.push(cur[r2 * N + c] === 1); B.querySelector('.ngc[data-c="' + c + '"]').classList.toggle('ok', String(ngClues(col)) === String(colC[c])); }
      bar.innerHTML = '';
      var mb = el('button', 'pg-btn sm pg-btn-ic' + (crossMode ? ' sec' : ''), crossMode ? IC.close + '<span>' + L('ngCross') + '</span>' : IC.fill + '<span>' + L('ngFill') + '</span>');
      mb.onclick = function () { crossMode = !crossMode; draw(); }; bar.appendChild(mb);
    }
    function stats() { ctx.stats([[L('ngPic'), done ? L('ng.' + name) : '?'], [L('level'), N + '×' + N], [L('flSolved'), DB.best['nono.n'] || 0]]); }
    function persist() { if (!done) ctx.save({ N: N, s: sol, c: cur, n: name }); }
    function check() {
      for (var r = 0; r < N; r++) if (String(ngClues(cur.slice(r * N, r * N + N).map(function (v) { return v === 1; }))) !== String(rowC[r])) return false;
      for (var c = 0; c < N; c++) { var col = []; for (var r2 = 0; r2 < N; r2++) col.push(cur[r2 * N + c] === 1); if (String(ngClues(col)) !== String(colC[c])) return false; }
      return true;
    }
    function win() {
      done = true; ctx.clear(); vib(70);
      DB.best['nono.n'] = (DB.best['nono.n'] || 0) + 1; saveDB();
      cur = cur.map(function (v) { return v === 1 ? 1 : 0; }); draw(); stats();
      cellEls.forEach(function (e, i) { if (cur[i]) setTimeout(function () { e.classList.add('win'); }, ((i / N | 0) + i % N) * 30); });
      setTimeout(function () { if (ctx.alive()) ctx.modal({ title: L('youWin'), text: name ? L('ngWas', { p: L('ng.' + name) }) : '', buttons: [{ label: L('ngNext'), primary: true, fn: function () { start(); } }, { label: L('ngRandom15'), fn: function () { start(15); } }] }); }, 900);
    }
    function start(size) {
      done = false; hist = [];
      if (size === 15) { N = 15; name = ''; sol = rndPic(15); }
      else { N = 10; var seen = DB.set.ngSeen || 0, p = NG_PICS[seen % NG_PICS.length]; DB.set.ngSeen = seen + 1; saveDB(); name = p[0]; sol = p[1].join('').split('').map(function (ch) { return ch === '#'; }); }
      cur = new Array(N * N).fill(0); build(); stats(); persist();
    }
    function rndPic(n) {
      // случайная картинка с «пятнами», чтобы было интересно, а не шум
      var g = new Array(n * n).fill(false);
      for (var k = 0; k < n * 1.4; k++) { var cx = rnd(n), cy = rnd(n), rr = 1 + rnd(3); for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= rr * rr) g[y * n + x] = true; }
      return g;
    }
    function apply(i) {
      var v = drag.val;
      if (cur[i] === v) return;
      cur[i] = v; draw();
    }
    ctx.ptr(B, 'pointerdown', function (e) {
      var t = e.target.closest('.ngx'); if (!t || done) return;
      try { B.setPointerCapture(e.pointerId); } catch (_) {}
      var i = +t.dataset.i, want = crossMode ? 2 : 1;
      hist.push(cur.slice());
      drag = { val: cur[i] === want ? 0 : want, r: i / N | 0, c: i % N, axis: null };
      apply(i); vib(5);
    });
    ctx.ptr(B, 'pointermove', function (e) {
      if (!drag) return;
      var r = B.getBoundingClientRect(), c = Math.floor((e.clientX - r.left - ox) / cs), rr = Math.floor((e.clientY - r.top - oy) / cs);
      if (c < 0 || rr < 0 || c >= N || rr >= N) return;
      if (!drag.axis && (c !== drag.c || rr !== drag.r)) drag.axis = rr === drag.r ? 'h' : 'v';
      if (drag.axis === 'h') rr = drag.r; else if (drag.axis === 'v') c = drag.c;
      apply(rr * N + c);
    });
    function end() { if (!drag) return; drag = null; persist(); if (check()) win(); }
    ctx.ptr(B, 'pointerup', end); ctx.ptr(B, 'pointercancel', end);
    ctx.tools([
      { ic: IC.undo, fn: function () { var h = hist.pop(); if (h && !done) { cur = h; draw(); persist(); } } },
      { ic: IC.level, fn: function () { ctx.modal({ title: L('newGame'), buttons: [{ label: L('ngPicture'), primary: true, fn: function () { start(); } }, { label: L('ngRandom15'), primary: true, c: 'var(--vi)', fn: function () { start(15); } }, { label: L('cancel') }] }); } }
    ]);
    ctx.onResize(layout);
    var sv = ctx.load();
    if (sv && sv.s) { N = sv.N; sol = sv.s; cur = sv.c; name = sv.n; build(); stats(); }
    else start();
  }
});

// ── games/memory.js ──
// ── Мемори ──
// Карточки рубашкой вверх; открываешь по две, одинаковые остаются открытыми.
function memoIcon(i) {
  if (ST() === 'faces') {
    if (i < 6) return gemPiece(i, true);
    if (i < 12) return skBall(['#ef4054', '#f7a325', '#2fbf71', '#2fc6d6', '#3b82f6', '#a259f0'][i - 6], 'faces');
    if (i < 18) return skChess('pnbrqk'[i - 12], (i % 2) === 0, 'faces');
    return '<svg viewBox="0 0 24 24" style="color:' + ((i - 18 === 1 || i - 18 === 2) ? '#e0314b' : '#7c5cd6') + '">' + skSuitFace(i - 18, true) + '</svg>';
  }
  if (i < 6) {
    // фишки PUSYA: в неоне светятся, в светлой и тёмной — чистые линии
    var c = PCOL[i], out = '';
    GEO[i].forEach(function (l) { out += glow(l[1], l[0] === 'acc' ? (NACC[i] || c) : c, l[0] === 'body' ? 2.6 : 1.8, l[0] === 'body' ? .1 : 0); });
    return svg64('<g stroke-linecap="round" stroke-linejoin="round"' + (i === 0 ? ' transform="' + BOWT + '"' : '') + '>' + out + '</g>');
  }
  if (i < 12) return gemPiece(i - 6);
  if (i < 18) { var t = 'pnbrqk'[i - 12]; return chessSVG(t, (i % 2) === 0); }
  var s = i - 18, col = (s === 1 || s === 2) ? NEON.rd : NEON.vi;
  return '<svg viewBox="0 0 24 24" stroke-linejoin="round">' + glow(SUIT_PATH[s], col, 1.3, .3) + '</svg>';
}
reg({
  id: 'memory', styles: true, color: NEON.pk, name: { ru: 'Мемори', en: 'Memory' },
  icon: GAME_ICONS.memory,
  bestText: function () { var b = DB.best['memory.m']; return b != null ? L('best') + ' ' + b + ' ' + L('memMovesShort') : ''; },
  mount: function (ctx) {
    var LV = { e: [4, 4], m: [4, 5], h: [5, 6] };
    var K = el('div', 'pg-kl'); ctx.body.appendChild(K);
    var lv = DB.set.memLv || 'm', cols, rows, cards = [], open = [], moves = 0, found = 0, secs = 0, t0 = 0, started = false, done = false, lock = false, lay = {};
    function layout() {
      var rc = ctx.body.getBoundingClientRect(), g = 8;
      var cw = Math.min((rc.width - 20 - g * (cols - 1)) / cols, ((rc.height - 20 - g * (rows - 1)) / rows) / 1.2, 96), ch = cw * 1.2;
      var left = (rc.width - (cols * cw + (cols - 1) * g)) / 2, top = (rc.height - (rows * ch + (rows - 1) * g)) / 2;
      K.style.setProperty('--cw', cw + 'px');
      cards.forEach(function (c, i) {
        var x = left + (i % cols) * (cw + g), y = top + (i / cols | 0) * (ch + g);
        Object.assign(c.el.style, { width: cw + 'px', height: ch + 'px', transform: 'translate(' + x + 'px,' + y + 'px)' });
      });
    }
    function stats() { var b = DB.best['memory.' + lv]; ctx.stats([[L('moves'), moves], [L('memPairs'), found + '/' + cards.length / 2], [L('time'), fmtTime(secs)], [L('best'), b != null ? b : '—']]); }
    function build(icons) {
      K.innerHTML = ''; cards = [];
      icons.forEach(function (ic, i) {
        var e = el('div', 'pg-cd pg-mm dn', '<div class="in"><div class="fa">' + memoIcon(ic) + '</div><div class="bk"></div></div>');
        e.dataset.i = i; K.appendChild(e); cards.push({ ic: ic, el: e, up: false, got: false });
      });
      layout(); requestAnimationFrame(function () { if (ctx.alive()) layout(); });
    }
    function persist() { if (!done) ctx.save({ lv: lv, ic: cards.map(function (c) { return c.ic; }), got: cards.map(function (c) { return c.got ? 1 : 0; }), m: moves, t: secs }); }
    function start(l) {
      lv = l || lv; DB.set.memLv = lv; saveDB();
      cols = LV[lv][0]; rows = LV[lv][1];
      var pairs = cols * rows / 2, pool = shuffleArr(Array.from({ length: 22 }, function (_, i) { return i; })).slice(0, pairs);
      build(shuffleArr(pool.concat(pool)));
      open = []; moves = 0; found = 0; secs = 0; started = false; done = false; lock = false;
      // показываем на секунду всё, чтобы было что запоминать
      setTimeout(function () { if (ctx.alive()) cards.forEach(function (c) { c.el.classList.remove('dn'); }); }, 200);
      setTimeout(function () { if (ctx.alive()) cards.forEach(function (c) { c.el.classList.add('dn'); }); }, 1400);
      stats(); persist();
    }
    function flip(i) {
      var c = cards[i]; if (lock || done || c.up || c.got) return;
      if (!started) { started = true; t0 = ctx.now(); }
      c.up = true; c.el.classList.remove('dn'); open.push(c); vib(6);
      if (open.length < 2) return;
      moves++; lock = true;
      var a = open[0], b = open[1]; open = [];
      if (a.ic === b.ic) {
        a.got = b.got = true; found++; vib(20);
        setTimeout(function () { a.el.classList.add('got'); b.el.classList.add('got'); lock = false; stats(); persist(); if (found === cards.length / 2) win(); }, 300);
      } else {
        setTimeout(function () { if (!ctx.alive()) return; a.up = b.up = false; a.el.classList.add('dn'); b.el.classList.add('dn'); lock = false; }, 750);
      }
      stats();
    }
    function win() {
      done = true; ctx.clear(); vib(80);
      var rec = ctx.setBest('memory.' + lv, moves, true); ctx.setBest('memory.m', moves, true);
      ctx.modal({ title: L('youWin'), html: '<div class="big">' + moves + '</div><p>' + L('moves') + ' · ' + fmtTime(secs) + '</p>' + (rec ? '<div class="rec">' + L('newRecord') + '</div>' : ''), buttons: lvButtons() });
    }
    function lvButtons() {
      return [{ label: '4 × 4', primary: true, c: 'var(--mn)', fn: function () { start('e'); } },
        { label: '4 × 5', primary: true, c: 'var(--yl)', fn: function () { start('m'); } },
        { label: '5 × 6', primary: true, c: 'var(--rd)', fn: function () { start('h'); } }];
    }
    K.addEventListener('click', function (e) { var c = e.target.closest('.pg-mm'); if (c) flip(+c.dataset.i); });
    ctx.tools([{ ic: IC.level, fn: function () { ctx.modal({ title: L('newGame'), buttons: lvButtons().concat([{ label: L('cancel') }]) }); } }]);
    ctx.every(function () { if (started && !done) { secs = (ctx.now() - t0) / 1000 | 0; stats(); } }, 500);
    ctx.onResize(layout);
    var sv = ctx.load();
    if (sv && sv.ic) {
      lv = sv.lv; cols = LV[lv][0]; rows = LV[lv][1]; build(sv.ic);
      cards.forEach(function (c, i) { if (sv.got[i]) { c.got = c.up = true; c.el.classList.remove('dn'); c.el.classList.add('got'); found += .5; } });
      moves = sv.m; secs = sv.t || 0; started = moves > 0; t0 = ctx.now() - secs * 1000; stats();
    } else { cols = LV[lv][0]; rows = LV[lv][1]; start(lv); }
  }
});

// ── games/mines.js ──
// ── Сапёр ──
// Нажатие открывает (или ставит флаг в режиме флажков), долгое нажатие — флаг,
// нажатие по цифре открывает соседей, если флажков вокруг ровно столько же.
function MINE_SVG() { return svg64(glow('<circle cx="32" cy="34" r="15"/><path d="M32 13v6M32 49v6M11 34h6M47 34h6M17 19l4 4M43 45l4 4M47 19l-4 4M21 45l-4 4"/>', NEON.rd, 3, ST() === 'faces' ? .3 : .25) + (ST() === 'faces' ? face(32, 35, .75, '#3a2433') : '')); }
function FLAG_SVG() { return svg64(glow('<path d="M22 54V10"/><path d="M22 12h22l-5 9 5 9H22"/>', NEON.pk, 3.2, .3) + (ST() === 'faces' ? face(34, 21, .45, '#3a2433') : '')); }
reg({
  id: 'mines', styles: true, color: NEON.cy, name: { ru: 'Сапёр', en: 'Minesweeper' },
  icon: GAME_ICONS.mines,
  bestText: function () { var b = DB.best['mines.e']; return b != null ? L('best') + ' ' + fmtTime(b) : ''; },
  mount: function (ctx) {
    var LV = { e: { w: 9, h: 9, m: 10 }, m: { w: 10, h: 14, m: 24 }, h: { w: 12, h: 18, m: 42 } };
    var lv = DB.set.minesLv || 'e', W, H, M, cells, G, started, over, t0, secs, flagMode = false, opened, longT, pressed;
    var wrap = el('div', 'pg-center'); ctx.body.appendChild(wrap);
    G = el('div', 'pg-ms'); wrap.appendChild(G);

    function nb(i) {
      var x = i % W, y = i / W | 0, out = [];
      for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue; var nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < W && ny < H) out.push(ny * W + nx);
      }
      return out;
    }
    function flags() { return cells.filter(function (c) { return c.f; }).length; }
    function stats() { ctx.stats([[L('mines'), M - flags()], [L('time'), fmtTime(secs)], [L('best'), DB.best['mines.' + lv] != null ? fmtTime(DB.best['mines.' + lv]) : '—']]); }
    function layout() {
      var r = ctx.body.getBoundingClientRect(), gap = 3;
      var s = Math.floor(Math.min((r.width - 16 - gap * (W - 1)) / W, (r.height - 16 - gap * (H - 1)) / H, 46));
      G.style.gridTemplateColumns = 'repeat(' + W + ',' + s + 'px)';
      G.style.gridAutoRows = s + 'px';
      G.style.fontSize = (s * .55) + 'px';
    }
    function start(l) {
      if (l) { lv = l; DB.set.minesLv = l; saveDB(); }
      W = LV[lv].w; H = LV[lv].h; M = LV[lv].m;
      cells = []; started = false; over = false; secs = 0; opened = 0;
      G.innerHTML = '';
      for (var i = 0; i < W * H; i++) { var e = el('div', 'pg-mc'); e.dataset.i = i; G.appendChild(e); cells.push({ m: false, n: 0, o: false, f: false, el: e }); }
      layout(); stats();
    }
    function plant(safe) {
      var ban = new Set(nb(safe).concat([safe])), pool = [];
      for (var i = 0; i < W * H; i++) if (!ban.has(i)) pool.push(i);
      shuffleArr(pool).slice(0, M).forEach(function (i) { cells[i].m = true; });
      cells.forEach(function (c, i) { c.n = nb(i).filter(function (j) { return cells[j].m; }).length; });
      started = true; t0 = ctx.now();
    }
    function draw(i, delay) {
      var c = cells[i], e = c.el;
      e.className = 'pg-mc' + (c.o ? ' op' : '');
      if (c.o) {
        e.innerHTML = c.n ? '<span class="pg-n' + c.n + '">' + c.n + '</span>' : '';
        if (delay != null) { e.style.animationDelay = delay + 'ms'; e.classList.add('reveal'); }
      } else e.innerHTML = c.f ? FLAG_SVG() : '';
    }
    function open(i) {
      var c = cells[i]; if (c.o || c.f) return;
      if (!started) plant(i);
      if (c.m) return boom(i);
      // заливка пустых клеток, волна по расстоянию
      var q = [[i, 0]], seen = new Set([i]);
      while (q.length) {
        var it = q.shift(), k = it[0], cc = cells[k];
        if (cc.f) continue;
        cc.o = true; opened++; draw(k, Math.min(it[1] * 22, 500));
        if (cc.n === 0) nb(k).forEach(function (j) { if (!seen.has(j) && !cells[j].m && !cells[j].o) { seen.add(j); q.push([j, it[1] + 1]); } });
      }
      vib(8);
      if (opened === W * H - M) winGame();
    }
    function chord(i) {
      var c = cells[i]; if (!c.o || !c.n) return;
      var ns = nb(i), f = ns.filter(function (j) { return cells[j].f; }).length;
      if (f !== c.n) return;
      ns.forEach(function (j) { if (!over) open(j); });
    }
    function toggleFlag(i) {
      var c = cells[i]; if (c.o || over) return;
      c.f = !c.f; draw(i); vib(15); stats();
    }
    function boom(i) {
      over = true; vib([60, 40, 90]);
      cells[i].el.classList.add('boom');
      var order = [];
      cells.forEach(function (c, k) { if (c.m && !c.f) order.push(k); else if (c.f && !c.m) c.el.classList.add('wrong'); });
      var bx = i % W, by = i / W | 0;
      order.sort(function (a, b) { return Math.hypot(a % W - bx, (a / W | 0) - by) - Math.hypot(b % W - bx, (b / W | 0) - by); });
      order.forEach(function (k, n) {
        setTimeout(function () { if (!ctx.alive()) return; var e = cells[k].el; e.className = 'pg-mc op reveal' + (k === i ? ' boom' : ''); e.innerHTML = MINE_SVG(); }, n * 35);
      });
      setTimeout(function () {
        if (!ctx.alive()) return;
        ctx.modal({ title: L('youLose'), text: L('minesLose'), buttons: [{ label: L('playAgain'), primary: true, fn: function () { start(); } }, { label: L('level'), fn: pickLevel }] });
      }, Math.min(order.length * 35, 900) + 400);
    }
    function winGame() {
      over = true; var t = secs;
      cells.forEach(function (c, k) {
        if (c.m && !c.f) { c.f = true; draw(k); }
        var x = k % W, y = k / W | 0;
        setTimeout(function () { if (ctx.alive()) { c.el.classList.remove('win'); void c.el.offsetWidth; c.el.classList.add('win'); } }, (x + y) * 40);
      });
      stats(); vib(80);
      var rec = ctx.setBest('mines.' + lv, t, true);
      setTimeout(function () {
        if (!ctx.alive()) return;
        ctx.modal({ title: L('youWin'), html: '<div class="big">' + fmtTime(t) + '</div>' + (rec ? '<div class="rec">' + L('newRecord') + '</div>' : ''),
          buttons: [{ label: L('playAgain'), primary: true, fn: function () { start(); } }, { label: L('level'), fn: pickLevel }] });
      }, (W + H) * 40 + 300);
    }
    function pickLevel() {
      ctx.modal({ title: L('level'), buttons: [
        { label: L('lvE') + ' · 9×9 · 10', primary: lv === 'e', fn: function () { start('e'); } },
        { label: L('lvM') + ' · 10×14 · 24', primary: lv === 'm', fn: function () { start('m'); } },
        { label: L('lvH') + ' · 12×18 · 42', primary: lv === 'h', fn: function () { start('h'); } }] });
    }

    // ввод: долгое нажатие ставит флаг
    G.addEventListener('pointerdown', function (e) {
      var t = e.target.closest('.pg-mc'); if (!t || over || e.button === 2) { pressed = null; return; }
      var i = +t.dataset.i; pressed = { i: i, long: false };
      clearTimeout(longT);
      longT = setTimeout(function () { if (pressed && pressed.i === i) { pressed.long = true; toggleFlag(i); } }, 380);
    });
    G.addEventListener('pointerup', function (e) {
      clearTimeout(longT);
      var p = pressed; pressed = null; if (!p || p.long || over) return;
      var t = e.target.closest('.pg-mc'); if (!t || +t.dataset.i !== p.i) return;
      var c = cells[p.i];
      if (c.o) chord(p.i);
      else if (flagMode) toggleFlag(p.i);
      else open(p.i);
    });
    G.addEventListener('pointerleave', function () { clearTimeout(longT); pressed = null; });
    G.addEventListener('pointercancel', function () { clearTimeout(longT); pressed = null; });
    G.addEventListener('contextmenu', function (e) { e.preventDefault(); var t = e.target.closest('.pg-mc'); if (t && !(pressed && pressed.long)) toggleFlag(+t.dataset.i); });

    var tools = ctx.tools([
      { id: 'f', ic: IC.flag, fn: function (b) { flagMode = !flagMode; b.classList.toggle('on', flagMode); ctx.toast(flagMode ? L('flagOn') : L('flagOff')); } },
      { ic: IC.level, fn: pickLevel },
      { ic: IC.restart, fn: function () { start(); } }
    ]);
    ctx.every(function () { if (started && !over) { secs = (ctx.now() - t0) / 1000 | 0; stats(); } }, 500);
    ctx.onResize(layout);
    start();
  }
});

// ── games/battleship.js ──
// ── Морской бой ──
// Поле 10×10, флот: 4, 3+3, 2+2+2, 1+1+1+1; корабли не касаются друг друга даже
// углами. Попал — стреляешь ещё. Потопленный корабль обводится промахами.
// Компьютер: охота по «шахматке», после попадания добивает по линии.
var BS_FLEET = [4, 3, 3, 2, 2, 2, 1, 1, 1, 1];
function bsPlace() {
  for (var tries = 0; tries < 200; tries++) {
    var g = new Array(100).fill(-1), ships = [], ok = true;
    for (var s = 0; s < BS_FLEET.length && ok; s++) {
      var len = BS_FLEET[s], placed = false;
      for (var t = 0; t < 300 && !placed; t++) {
        var hz = Math.random() < .5, r = rnd(hz ? 10 : 11 - len), c = rnd(hz ? 11 - len : 10), cells = [];
        for (var k = 0; k < len; k++) cells.push((r + (hz ? 0 : k)) * 10 + c + (hz ? k : 0));
        var clear = cells.every(function (i) {
          var rr = i / 10 | 0, cc = i % 10;
          for (var dr = -1; dr <= 1; dr++) for (var dc = -1; dc <= 1; dc++) { var x = rr + dr, y = cc + dc; if (x >= 0 && y >= 0 && x < 10 && y < 10 && g[x * 10 + y] >= 0) return false; }
          return true;
        });
        if (clear) { cells.forEach(function (i) { g[i] = s; }); ships.push(cells); placed = true; }
      }
      if (!placed) ok = false;
    }
    if (ok) return { g: g, ships: ships };
  }
  return bsPlace();
}
function bsAround(cells) {
  var out = {};
  cells.forEach(function (i) { var r = i / 10 | 0, c = i % 10; for (var dr = -1; dr <= 1; dr++) for (var dc = -1; dc <= 1; dc++) { var x = r + dr, y = c + dc; if (x >= 0 && y >= 0 && x < 10 && y < 10) out[x * 10 + y] = 1; } });
  cells.forEach(function (i) { delete out[i]; });
  return Object.keys(out).map(Number);
}
reg({
  id: 'battleship', color: NEON.cy, name: { ru: 'Морской бой', en: 'Battleship' },
  icon: GAME_ICONS.battleship,
  bestText: function () { var w = DB.best['bship.w'] || 0; return w ? L('wins') + ' ' + w : ''; },
  mount: function (ctx) {
    var wrap = el('div', 'pg-center'), lb1 = el('div', 'pg-turn'), E = el('div', 'pg-bsh big'), lb2 = el('div', 'pg-turn'), M = el('div', 'pg-bsh');
    wrap.style.gap = '6px'; wrap.appendChild(lb1); wrap.appendChild(E); wrap.appendChild(lb2); wrap.appendChild(M); ctx.body.appendChild(wrap);
    var me, ai, shotsE, shotsM, phase = 'setup', turn = 0, busy = false, over = false, hunt = [], ecells = [], mcells = [];
    for (var i = 0; i < 100; i++) { var a = el('div', 'pg-bc2'); a.dataset.i = i; E.appendChild(a); ecells.push(a); var z = el('div', 'pg-bc2'); M.appendChild(z); mcells.push(z); }
    function layout() {
      var r = ctx.body.getBoundingClientRect(), big = Math.floor(Math.min(r.width - 20, (r.height - 60) * .62, 420)), small = Math.floor(Math.min(big * .62, r.height - big - 70));
      E.style.width = E.style.height = big + 'px'; M.style.width = M.style.height = Math.max(120, small) + 'px';
      E.style.gridTemplateColumns = M.style.gridTemplateColumns = 'repeat(10,1fr)';
    }
    function sunk(fleet, shots, s) { return fleet.ships[s].every(function (i) { return shots[i]; }); }
    function alive(fleet, shots) { return fleet.ships.filter(function (c, s) { return !sunk(fleet, shots, s); }).length; }
    function drawBoard(cells, fleet, shots, showShips) {
      cells.forEach(function (e, i) {
        var s = fleet.g[i], st = shots[i];
        e.className = 'pg-bc2' + (showShips && s >= 0 ? ' ship' : '') + (st && s >= 0 ? (sunk(fleet, shots, s) ? ' sunk' : ' hit') : st ? ' miss' : '');
      });
    }
    function draw() {
      drawBoard(ecells, ai, shotsE, over);
      drawBoard(mcells, me, shotsM, true);
      lb1.innerHTML = phase === 'setup' ? '<b>' + L('bsSetup') + '</b>' : '<b>' + (over ? L('bsEnemy') : turn === 0 ? L('bsYourShot') : L('ckThinking')) + '</b> · ' + L('bsLeft', { n: alive(ai, shotsE) });
      lb2.innerHTML = L('bsYours') + ' · ' + L('bsLeft', { n: alive(me, shotsM) });
      ctx.stats([[L('bsEnemy'), alive(ai, shotsE) + '/10'], [L('bsYours'), alive(me, shotsM) + '/10'], [L('wins'), DB.best['bship.w'] || 0]]);
    }
    function persist() { if (!over) ctx.save({ me: me, ai: ai, se: shotsE, sm: shotsM, p: phase, t: turn, h: hunt }); }
    function setup() {
      me = bsPlace(); ai = bsPlace(); shotsE = {}; shotsM = {}; phase = 'setup'; turn = 0; over = false; busy = false; hunt = [];
      draw();
      ctx.tools([
        { ic: ico('<path d="M4 7h3l10 10h3M4 17h3l3-3M14 10l3-3h3"/><path d="M18 4l2 3-2 3M18 14l2 3-2 3"/>'), fn: function () { if (phase === 'setup') { me = bsPlace(); draw(); vib(8); } } },
        { ic: IC.restart, fn: function () { ctx.modal({ title: L('newGameQ'), buttons: [{ label: L('newGame'), primary: true, fn: setup }, { label: L('cancel') }] }); } }
      ]);
      ctx.modal({ title: L('bsTitle'), text: L('bsText'), buttons: [{ label: L('bsGo'), primary: true, fn: function () { phase = 'play'; draw(); persist(); } }, { label: L('bsShuffle'), fn: function () { me = bsPlace(); draw(); setTimeout(setupAgain, 0); } }] });
    }
    function setupAgain() { ctx.modal({ title: L('bsTitle'), text: L('bsText'), buttons: [{ label: L('bsGo'), primary: true, fn: function () { phase = 'play'; draw(); persist(); } }, { label: L('bsShuffle'), fn: function () { me = bsPlace(); draw(); setTimeout(setupAgain, 0); } }] }); }
    function shoot(fleet, shots, i) {
      shots[i] = 1;
      var s = fleet.g[i];
      if (s < 0) return 'miss';
      if (sunk(fleet, shots, s)) { bsAround(fleet.ships[s]).forEach(function (x) { shots[x] = 1; }); return 'sunk'; }
      return 'hit';
    }
    function fire(i) {
      if (phase !== 'play' || over || busy || turn !== 0 || shotsE[i]) return;
      var res = shoot(ai, shotsE, i);
      var cell = ecells[i]; cell.classList.add('boom');
      vib(res === 'miss' ? 6 : res === 'sunk' ? 40 : 20);
      if (res === 'sunk') ctx.toast(L('bsSunk'));
      draw(); persist();
      if (!alive(ai, shotsE)) return finish(true);
      if (res === 'miss') { turn = 1; draw(); aiTurn(); }
    }
    // компьютер: добиваем раненого, иначе стреляем по шахматке с учётом самого длинного живого
    function aiPick() {
      var open = function (i) { return !shotsM[i]; };
      var hits = Object.keys(shotsM).map(Number).filter(function (i) { return me.g[i] >= 0 && !sunk(me, shotsM, me.g[i]); });
      if (hits.length) {
        var cand = [];
        if (hits.length >= 2) {
          var hz = (hits[0] / 10 | 0) === (hits[1] / 10 | 0);
          hits.sort(function (a, b) { return a - b; });
          var a = hits[0], z = hits[hits.length - 1];
          if (hz) { if (a % 10 > 0) cand.push(a - 1); if (z % 10 < 9) cand.push(z + 1); }
          else { if (a >= 10) cand.push(a - 10); if (z < 90) cand.push(z + 10); }
        } else {
          var h = hits[0]; if (h % 10 > 0) cand.push(h - 1); if (h % 10 < 9) cand.push(h + 1); if (h >= 10) cand.push(h - 10); if (h < 90) cand.push(h + 10);
        }
        cand = cand.filter(open);
        if (cand.length) return cand[rnd(cand.length)];
      }
      var longest = 1; me.ships.forEach(function (c, s) { if (!sunk(me, shotsM, s)) longest = Math.max(longest, c.length); });
      var pool = [];
      for (var i = 0; i < 100; i++) if (open(i) && (longest === 1 || ((i / 10 | 0) + i % 10) % 2 === 0)) pool.push(i);
      if (!pool.length) for (var j = 0; j < 100; j++) if (open(j)) pool.push(j);
      return pool[rnd(pool.length)];
    }
    async function aiTurn() {
      busy = true;
      while (ctx.alive() && !over) {
        await wait(650); if (!ctx.alive()) return;
        var i = aiPick(), res = shoot(me, shotsM, i);
        mcells[i].classList.add('boom'); vib(res === 'miss' ? 4 : 18);
        draw(); persist();
        if (!alive(me, shotsM)) { busy = false; return finish(false); }
        if (res === 'miss') break;
      }
      busy = false; turn = 0; draw();
    }
    function finish(win) {
      over = true; ctx.clear(); draw(); vib(70);
      if (win) { DB.best['bship.w'] = (DB.best['bship.w'] || 0) + 1; saveDB(); }
      ctx.modal({ title: win ? L('youWin') : L('ckAIWin'), buttons: [{ label: L('playAgain'), primary: true, fn: setup }] });
    }
    E.addEventListener('click', function (e) { var c = e.target.closest('.pg-bc2'); if (c) fire(+c.dataset.i); });
    ctx.onResize(layout);
    layout();
    var sv = ctx.load();
    if (sv && sv.me) {
      me = sv.me; ai = sv.ai; shotsE = sv.se; shotsM = sv.sm; phase = sv.p; turn = sv.t; hunt = sv.h || [];
      ctx.tools([{ ic: IC.restart, fn: function () { ctx.modal({ title: L('newGameQ'), buttons: [{ label: L('newGame'), primary: true, fn: setup }, { label: L('cancel') }] }); } }]);
      draw(); if (phase === 'setup') setupAgain(); else if (turn === 1) aiTurn();
    } else setup();
  }
});

// ── games/dicepoker.js ──
// ── Покер на костях ──
// Пять кубиков, до трёх бросков за ход, кубики можно придерживать. 13 строк
// таблицы, каждую заполняешь один раз. Верх (единицы…шестёрки) от 63 очков даёт +35.
var DP_CATS = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'three', 'four', 'full', 'small', 'large', 'five', 'chance'];
function dpScore(cat, d) {
  var c = [0, 0, 0, 0, 0, 0, 0], sum = 0;
  d.forEach(function (v) { c[v]++; sum += v; });
  var max = Math.max.apply(null, c), run = 0, best = 0;
  for (var v = 1; v <= 6; v++) { run = c[v] ? run + 1 : 0; best = Math.max(best, run); }
  if (cat[0] === 'n') { var n = +cat[1]; return c[n] * n; }
  if (cat === 'three') return max >= 3 ? sum : 0;
  if (cat === 'four') return max >= 4 ? sum : 0;
  if (cat === 'full') return (c.indexOf(3) > 0 && c.indexOf(2) > 0) ? 25 : 0;
  if (cat === 'small') return best >= 4 ? 30 : 0;
  if (cat === 'large') return best >= 5 ? 40 : 0;
  if (cat === 'five') return max === 5 ? 50 : 0;
  return sum;
}
function dpUpper(sheet) { var s = 0; for (var n = 1; n <= 6; n++) s += sheet['n' + n] || 0; return s; }
function dpTotal(sheet) { var u = dpUpper(sheet), s = u + (u >= 63 ? 35 : 0); DP_CATS.slice(6).forEach(function (k) { s += sheet[k] || 0; }); return s; }
// компьютер: что придержать и куда записать
function dpAIHold(d, sheet) {
  var c = [0, 0, 0, 0, 0, 0, 0]; d.forEach(function (v) { c[v]++; });
  var open = function (k) { return sheet[k] == null; };
  if (dpScore('large', d) && open('large')) return d.map(function () { return true; });
  if (dpScore('five', d) && open('five')) return d.map(function () { return true; });
  if (dpScore('full', d) && open('full')) return d.map(function () { return true; });
  // почти стрит
  if ((open('small') || open('large'))) {
    for (var st = 1; st <= 3; st++) {
      var need = [st, st + 1, st + 2, st + 3], have = need.filter(function (v) { return c[v]; }).length;
      if (have >= 4 || (have === 3 && Math.max.apply(null, c) < 3)) {
        var used = {}; return d.map(function (v) { if (need.indexOf(v) >= 0 && !used[v]) { used[v] = 1; return true; } return false; });
      }
    }
  }
  var bestV = 6, bestN = -1;
  for (var v = 6; v >= 1; v--) { var w = c[v] + (open('n' + v) ? .5 : 0) + v * .05; if (w > bestN) { bestN = w; bestV = v; } }
  return d.map(function (x) { return x === bestV; });
}
function dpAIPick(d, sheet) {
  var best = null, bs = -Infinity, u = dpUpper(sheet);
  DP_CATS.forEach(function (k) {
    if (sheet[k] != null) return;
    var s = dpScore(k, d), w = s;
    if (k[0] === 'n') { var n = +k[1], cnt = s / n; w = s + (cnt >= 3 ? 12 : cnt === 2 ? 2 : -4) + (u + s >= 63 && u < 63 ? 30 : 0); }
    if (k === 'chance') w = s - 20;
    if (k === 'three' || k === 'four') w = s - (k === 'three' ? 8 : 4);
    if (!s) w = { n1: -1, n2: -3, five: -6, large: -8, four: -9, n3: -10, small: -11, full: -12 }[k] || -20;
    if (w > bs) { bs = w; best = k; }
  });
  return best;
}
reg({
  id: 'dicepoker', color: NEON.rd, name: { ru: 'Покер на костях', en: 'Dice Poker' },
  icon: GAME_ICONS.dicepoker,
  bestText: function () { var b = DB.best.dicepoker; return b ? L('best') + ' ' + b : ''; },
  mount: function (ctx) {
    var wrap = el('div', 'pg-dp'); ctx.body.appendChild(wrap);
    var dice = [1, 1, 1, 1, 1], held = [false, false, false, false, false], rolls = 0, mode = 'solo', turn = 0, sheets = [{}, {}], over = false, busy = false;
    var PIPS = { 1: [[50, 50]], 2: [[28, 28], [72, 72]], 3: [[25, 25], [50, 50], [75, 75]], 4: [[28, 28], [72, 28], [28, 72], [72, 72]], 5: [[26, 26], [74, 26], [50, 50], [26, 74], [74, 74]], 6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]] };
    var vsAI = function () { return mode === 'ai'; };
    function dieHTML(v, i, anim) { return '<div class="pg-die' + (held[i] ? ' held' : '') + (anim && !held[i] ? ' roll' : '') + '" data-d="' + i + '">' + PIPS[v].map(function (p) { return '<i style="left:' + p[0] + '%;top:' + p[1] + '%"></i>'; }).join('') + '</div>'; }
    function draw(anim) {
      var me = turn === 0 || !vsAI(), canPick = rolls > 0 && !busy && me && !over;
      var h = '<div class="pg-dpd">' + dice.map(function (v, i) { return dieHTML(v, i, anim); }).join('') + '</div>';
      h += '<div class="pg-dpb"><button class="pg-btn pg-btn-ic" data-a="roll"' + (rolls >= 3 || busy || over || !me ? ' disabled' : '') + '>' + IC.dice + '<span>' + (rolls ? L('dpReroll', { n: 3 - rolls }) : L('bgRoll')) + '</span></button></div>';
      h += '<div class="pg-dpt"><table><tr><th></th><th>' + (vsAI() ? L('ckYou') : L('score')) + '</th>' + (vsAI() ? '<th>' + L('ckAI') + '</th>' : '') + '</tr>';
      DP_CATS.forEach(function (k, idx) {
        if (idx === 6) {
          h += '<tr class="sub"><td>' + L('dpBonus') + '</td>' + sheets.slice(0, vsAI() ? 2 : 1).map(function (s) { var u = dpUpper(s); return '<td>' + (u >= 63 ? '+35' : u + '/63') + '</td>'; }).join('') + '</tr>';
        }
        h += '<tr><td>' + L('dp.' + k) + '</td>';
        for (var p = 0; p < (vsAI() ? 2 : 1); p++) {
          var v = sheets[p][k];
          if (v != null) h += '<td class="got">' + v + '</td>';
          else if (p === turn && canPick) h += '<td class="can" data-k="' + k + '">' + dpScore(k, dice) + '</td>';
          else h += '<td></td>';
        }
        h += '</tr>';
      });
      h += '<tr class="tot"><td>' + L('dpTotal') + '</td>' + sheets.slice(0, vsAI() ? 2 : 1).map(function (s) { return '<td>' + dpTotal(s) + '</td>'; }).join('') + '</tr></table></div>';
      wrap.innerHTML = h;
    }
    function stats() {
      var round = Math.min(13, Object.keys(sheets[turn]).length + 1);
      ctx.stats([[L('dpRound'), round + '/13'], [L('score'), dpTotal(sheets[0])], vsAI() ? [L('ckAI'), dpTotal(sheets[1])] : [L('best'), DB.best.dicepoker || 0]]);
    }
    function persist() { if (!over) ctx.save({ m: mode, s: sheets, t: turn }); }
    async function roll() {
      if (rolls >= 3 || busy) return;
      busy = true;
      for (var i = 0; i < 5; i++) if (!held[i] || !rolls) { held[i] = rolls ? held[i] : false; if (!held[i]) dice[i] = rnd(6) + 1; }
      rolls++; vib(12);
      draw(true); await wait(420);
      busy = false; draw(false);
    }
    function pick(k) {
      sheets[turn][k] = dpScore(k, dice); vib(15);
      nextTurn();
    }
    function nextTurn() {
      held = [false, false, false, false, false]; rolls = 0;
      var full = function (s) { return DP_CATS.every(function (k) { return s[k] != null; }); };
      if (vsAI()) turn = 1 - turn;
      if (full(sheets[0]) && (!vsAI() || full(sheets[1]))) return finish();
      stats(); draw(false); persist();
      if (vsAI() && turn === 1) aiTurn();
    }
    async function aiTurn() {
      busy = true; draw(false);
      for (var r = 0; r < 3; r++) {
        await wait(600); if (!ctx.alive()) return;
        if (r > 0) { held = dpAIHold(dice, sheets[1]); draw(false); await wait(500); if (!ctx.alive()) return; if (held.every(Boolean)) break; }
        for (var i = 0; i < 5; i++) if (!held[i]) dice[i] = rnd(6) + 1;
        rolls = r + 1; draw(true); vib(8);
      }
      await wait(700); if (!ctx.alive()) return;
      var k = dpAIPick(dice, sheets[1]);
      ctx.toast(L('dpAIPick', { k: L('dp.' + k), n: dpScore(k, dice) }));
      sheets[1][k] = dpScore(k, dice);
      busy = false; nextTurn();
    }
    function finish() {
      over = true; ctx.clear(); stats(); draw(false);
      var a = dpTotal(sheets[0]), b = dpTotal(sheets[1]);
      var rec = ctx.setBest('dicepoker', a);
      var title = !vsAI() ? L('gameOver') : a > b ? L('youWin') : a < b ? L('ckAIWin') : L('ckDraw');
      vib(70);
      ctx.modal({ title: title, html: '<div class="big">' + a + (vsAI() ? ' : ' + b : '') + '</div>' + (rec ? '<div class="rec">' + L('newRecord') + '</div>' : ''), buttons: modeButtons() });
    }
    function modeButtons() {
      return [{ label: L('dpSolo'), primary: true, c: 'var(--mn)', fn: function () { start('solo'); } },
        { label: L('dpVsAI'), primary: true, c: 'var(--rd)', fn: function () { start('ai'); } }];
    }
    function start(m) {
      mode = m || mode; sheets = [{}, {}]; turn = 0; over = false; busy = false; held = [false, false, false, false, false]; rolls = 0;
      stats(); draw(false); persist();
    }
    wrap.addEventListener('click', function (e) {
      if (over || busy || (vsAI() && turn === 1)) return;
      var d = e.target.closest('.pg-die'), b = e.target.closest('[data-a=roll]'), c = e.target.closest('td.can');
      if (b) return roll();
      if (d && rolls > 0 && rolls < 3) { var i = +d.dataset.d; held[i] = !held[i]; vib(5); draw(false); return; }
      if (c) pick(c.dataset.k);
    });
    ctx.tools([{ ic: IC.restart, fn: function () { if (!busy) ctx.modal({ title: L('newGame'), buttons: modeButtons().concat([{ label: L('cancel') }]) }); } }]);
    var sv = ctx.load();
    if (sv && sv.s) { mode = sv.m; sheets = sv.s; turn = sv.t; stats(); draw(false); if (vsAI() && turn === 1) aiTurn(); }
    else { stats(); draw(false); ctx.modal({ title: L('dpTitle'), text: L('dpText'), lock: true, buttons: modeButtons() }); }
  }
});

// ── games/checkers.js ──
// ── Русские шашки ──
// Бить обязательно, простая бьёт и назад, дамка ходит и бьёт на любое расстояние.
// Сбитые снимаются после хода целиком (турецкий удар запрещён). Шашка, дошедшая
// до последнего ряда во время боя, продолжает бить уже дамкой. Если после боя
// дамка может встать на поле, откуда бьёт дальше, — встаёт туда.
var CK_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
function ckIn(r, c) { return r >= 0 && c >= 0 && r < 8 && c < 8; }
function ckCanCap(b, pos, side, capt) {
  var r = pos >> 3, c = pos & 7;
  for (var d = 0; d < 4; d++) {
    var dr = CK_DIRS[d][0], dc = CK_DIRS[d][1], rr = r + dr, cc = c + dc;
    while (ckIn(rr, cc) && b[rr * 8 + cc] === 0) { rr += dr; cc += dc; }
    if (!ckIn(rr, cc)) continue;
    var m = rr * 8 + cc;
    if (b[m] * side >= 0 || capt.indexOf(m) >= 0) continue;
    if (ckIn(rr + dr, cc + dc) && b[(rr + dr) * 8 + cc + dc] === 0) return true;
  }
  return false;
}
function ckDfs(b, pos, king, path, capt, out, from, side, prom) {
  var r = pos >> 3, c = pos & 7, found = false;
  for (var d = 0; d < 4; d++) {
    var dr = CK_DIRS[d][0], dc = CK_DIRS[d][1];
    if (!king) {
      var r2 = r + 2 * dr, c2 = c + 2 * dc; if (!ckIn(r2, c2)) continue;
      var m = (r + dr) * 8 + c + dc, l = r2 * 8 + c2;
      if (b[m] * side < 0 && capt.indexOf(m) < 0 && b[l] === 0) {
        found = true;
        var pr = (side === 1 && r2 === 0) || (side === -1 && r2 === 7);
        ckDfs(b, l, pr, path.concat(l), capt.concat(m), out, from, side, prom || pr);
      }
    } else {
      var rr = r + dr, cc = c + dc;
      while (ckIn(rr, cc) && b[rr * 8 + cc] === 0) { rr += dr; cc += dc; }
      if (!ckIn(rr, cc)) continue;
      var mm = rr * 8 + cc;
      if (b[mm] * side >= 0 || capt.indexOf(mm) >= 0) continue;
      var lands = [], lr = rr + dr, lc = cc + dc;
      while (ckIn(lr, lc) && b[lr * 8 + lc] === 0) { lands.push(lr * 8 + lc); lr += dr; lc += dc; }
      if (!lands.length) continue;
      found = true;
      var nc = capt.concat(mm);
      var cont = lands.filter(function (x) { return ckCanCap(b, x, side, nc); });
      (cont.length ? cont : lands).forEach(function (x) { ckDfs(b, x, true, path.concat(x), nc, out, from, side, prom); });
    }
  }
  if (!found && path.length) out.push({ from: from, path: path, caps: capt, promote: prom });
}
function ckGen(b, side) {
  var caps = [], quiet = [], i, d;
  for (i = 0; i < 64; i++) {
    if (b[i] * side <= 0) continue;
    var t = b.slice(); t[i] = 0;
    ckDfs(t, i, Math.abs(b[i]) === 2, [], [], caps, i, side, false);
  }
  if (caps.length) return caps;
  for (i = 0; i < 64; i++) {
    var v = b[i]; if (v * side <= 0) continue;
    var r = i >> 3, c = i & 7;
    if (Math.abs(v) === 2) {
      for (d = 0; d < 4; d++) {
        var rr = r + CK_DIRS[d][0], cc = c + CK_DIRS[d][1];
        while (ckIn(rr, cc) && b[rr * 8 + cc] === 0) { quiet.push({ from: i, path: [rr * 8 + cc], caps: [], promote: false }); rr += CK_DIRS[d][0]; cc += CK_DIRS[d][1]; }
      }
    } else {
      var nr = r - side;
      [-1, 1].forEach(function (dc) {
        var nc = c + dc; if (!ckIn(nr, nc) || b[nr * 8 + nc] !== 0) return;
        quiet.push({ from: i, path: [nr * 8 + nc], caps: [], promote: (side === 1 && nr === 0) || (side === -1 && nr === 7) });
      });
    }
  }
  return quiet;
}
function ckApply(b, mv) {
  var n = b.slice(), v = n[mv.from], side = v > 0 ? 1 : -1;
  n[mv.from] = 0; mv.caps.forEach(function (i) { n[i] = 0; });
  n[mv.path[mv.path.length - 1]] = mv.promote ? 2 * side : v;
  return n;
}
function ckEval(b) {
  var s = 0;
  for (var i = 0; i < 64; i++) {
    var v = b[i]; if (!v) continue;
    var r = i >> 3, c = i & 7, center = (c >= 2 && c <= 5 && r >= 2 && r <= 5) ? 6 : 0;
    if (v === 1) s += 100 + (7 - r) * 5 + center + (r === 7 ? 8 : 0);
    else if (v === -1) s -= 100 + r * 5 + center + (r === 0 ? 8 : 0);
    else if (v === 2) s += 320;
    else s -= 320;
  }
  return s;
}
function ckSearch(b, side, depth, alpha, beta, ply, budget) {
  var moves = ckGen(b, side);
  if (!moves.length) return -100000 + ply;
  var forcing = moves[0].caps.length > 0;
  if (depth <= 0 && (!forcing || depth < -6)) return ckEval(b) * side;
  if (--budget.n < 0) return ckEval(b) * side;
  moves.sort(function (a, z) { return z.caps.length - a.caps.length || (z.promote ? 1 : 0) - (a.promote ? 1 : 0); });
  var best = -Infinity;
  for (var i = 0; i < moves.length; i++) {
    var sc = -ckSearch(ckApply(b, moves[i]), -side, depth - 1, -beta, -alpha, ply + 1, budget);
    if (sc > best) best = sc;
    if (sc > alpha) alpha = sc;
    if (alpha >= beta) break;
  }
  return best;
}
function ckBest(b, side, level) {
  var moves = ckGen(b, side);
  if (moves.length === 1) return moves[0];
  var depth = level === 1 ? 2 : level === 2 ? 4 : 7, budget = { n: level === 3 ? 400000 : 60000 };
  var scored = moves.map(function (m) { return { m: m, s: -ckSearch(ckApply(b, m), -side, depth - 1, -Infinity, Infinity, 1, budget) }; });
  scored.sort(function (a, z) { return z.s - a.s; });
  if (level === 1 && Math.random() < .45) return moves[rnd(moves.length)];
  var top = scored.filter(function (x) { return x.s >= scored[0].s - (level === 2 ? 8 : 0); });
  return top[rnd(top.length)].m;
}

reg({
  id: 'checkers', styles: true, color: NEON.mn, name: { ru: 'Шашки', en: 'Checkers' },
  icon: GAME_ICONS.checkers,
  bestText: function () { var w = DB.best['checkers.w'] || 0; return w ? L('wins') + ' ' + w : ''; },
  mount: function (ctx) {
    var pieceSvg = discSVG;
    var SIDE = TH() === 'neon' ? ['ckCyan', 'ckPink'] : ['ckWhite', 'ckBlack'];
    var wrap = el('div', 'pg-center'), BD = el('div', 'pg-ck'), info = el('div', 'pg-turn');
    wrap.appendChild(BD); wrap.appendChild(info); ctx.body.appendChild(wrap);
    var S = 0, b = [], turn = 1, mode = 'ai2', sel = -1, legal = [], last = [], pieces = {}, busy = false, over = false, quiet = 0;
    var sqs = [];
    for (var i = 0; i < 64; i++) { var q = el('div', 'pg-sq ' + (((i >> 3) + (i & 7)) % 2 ? 'd' : 'l')); q.dataset.i = i; BD.appendChild(q); sqs.push(q); }
    var vsAI = function () { return mode !== 'pvp'; };
    var level = function () { return mode === 'ai1' ? 1 : mode === 'ai3' ? 3 : 2; };

    function layout() {
      var r = ctx.body.getBoundingClientRect();
      var s = Math.floor(Math.min(r.width - 16, r.height - 50, 560));
      BD.style.width = BD.style.height = s + 'px'; S = s / 8;
      sqs.forEach(function (q, i) { Object.assign(q.style, { left: (i & 7) * S + 'px', top: (i >> 3) * S + 'px', width: S + 'px', height: S + 'px' }); });
      for (var k in pieces) placeEl(pieces[k], +k);
    }
    function placeEl(e, i) { e.style.width = e.style.height = S + 'px'; e.style.transform = 'translate(' + ((i & 7) * S) + 'px,' + ((i >> 3) * S) + 'px)'; }
    function drawPieces() {
      for (var k in pieces) pieces[k].remove();
      pieces = {};
      b.forEach(function (v, i) { if (!v) return; var e = el('div', 'pg-pc', pieceSvg(v, Math.abs(v) === 2)); placeEl(e, i); BD.appendChild(e); pieces[i] = e; });
    }
    function count(side) { return b.filter(function (v) { return v * side > 0; }).length; }
    function stats() {
      ctx.stats([[vsAI() ? L('ckYou') : L(SIDE[0]), count(1)], [vsAI() ? L('ckAI') : L(SIDE[1]), count(-1)], [L('mode'), L('ck.' + mode)]]);
      info.innerHTML = over ? '' : vsAI() ? (turn === 1 ? '<b>' + L('ckYourTurn') + '</b>' : L('ckThinking')) : '<b>' + (turn === 1 ? L(SIDE[0] + 'Turn') : L(SIDE[1] + 'Turn')) + '</b>';
    }
    function marks() {
      sqs.forEach(function (q, i) { q.classList.toggle('last', last.indexOf(i) >= 0); q.classList.remove('dest', 'must'); });
      for (var k in pieces) pieces[k].classList.toggle('sel', +k === sel);
      if (sel >= 0) legal.forEach(function (m) { if (m.from === sel) sqs[m.path[m.path.length - 1]].classList.add('dest'); });
    }
    function persist() { if (!over) ctx.save({ b: b, turn: turn, mode: mode, last: last, q: quiet }); }

    function start(m) {
      mode = m || mode;
      b = new Array(64).fill(0);
      for (var i = 0; i < 64; i++) { var r = i >> 3, c = i & 7; if ((r + c) % 2) { if (r < 3) b[i] = -1; else if (r > 4) b[i] = 1; } }
      turn = 1; sel = -1; last = []; over = false; busy = false; quiet = 0;
      drawPieces(); nextTurn();
    }
    function nextTurn() {
      legal = ckGen(b, turn);
      stats(); marks(); persist();
      if (!legal.length) return finish(-turn);
      if (quiet >= 30) return finish(0);
      if (vsAI() && turn === -1) { busy = true; setTimeout(aiMove, 350); }
    }
    function aiMove() {
      if (!ctx.alive() || over) return;
      var t = Date.now(), mv = ckBest(b, -1, level());
      setTimeout(function () { if (ctx.alive()) play(mv); }, Math.max(0, 450 - (Date.now() - t)));
    }
    async function play(mv) {
      busy = true; sel = -1; marks();
      var e = pieces[mv.from];
      for (var k = 0; k < mv.path.length; k++) {
        placeEl(e, mv.path[k]); vib(8);
        await wait(210);
        if (!ctx.alive()) return;
        if (mv.caps[k] != null && pieces[mv.caps[k]]) pieces[mv.caps[k]].classList.add('cap');
      }
      var wasKing = Math.abs(b[mv.from]) === 2;
      if (mv.caps.length || !wasKing) quiet = 0; else quiet++;
      b = ckApply(b, mv);
      last = [mv.from].concat(mv.path);
      if (mv.caps.length) vib(25);
      drawPieces();
      turn = -turn; busy = false;
      nextTurn();
    }
    function finish(winner) {
      over = true; ctx.clear(); stats(); marks();
      var title;
      if (winner === 0) title = L('ckDraw');
      else if (vsAI()) { title = winner === 1 ? L('youWin') : L('ckAIWin'); if (winner === 1) { DB.best['checkers.w'] = (DB.best['checkers.w'] || 0) + 1; saveDB(); } }
      else title = winner === 1 ? L(SIDE[0] + 'Win') : L(SIDE[1] + 'Win');
      vib(70);
      setTimeout(function () {
        if (!ctx.alive()) return;
        ctx.modal({ title: title, buttons: [{ label: L('playAgain'), primary: true, fn: function () { start(); } }, { label: L('chooseMode'), fn: pickMode }] });
      }, 500);
    }
    function pickMode() {
      ctx.modal({ title: L('ckTitle'), text: L('ckText'), lock: !b.length, buttons: [
        { label: L('ck.ai1'), primary: true, c: 'var(--mn)', fn: function () { start('ai1'); } },
        { label: L('ck.ai2'), primary: true, c: 'var(--yl)', fn: function () { start('ai2'); } },
        { label: L('ck.ai3'), primary: true, c: 'var(--rd)', fn: function () { start('ai3'); } },
        { label: L('ck.pvp'), primary: true, c: 'var(--cy)', fn: function () { start('pvp'); } }] });
    }

    BD.addEventListener('click', function (e) {
      var q = e.target.closest('.pg-sq'); if (!q || busy || over) return;
      if (vsAI() && turn !== 1) return;
      var i = +q.dataset.i;
      if (b[i] * turn > 0) {
        if (legal.some(function (m) { return m.from === i; })) { sel = i; marks(); vib(6); }
        else {
          sel = -1; marks();
          if (legal.length && legal[0].caps.length) {
            ctx.toast(L('ckMust'));
            legal.forEach(function (m) { sqs[m.from].classList.add('must'); });
          }
        }
        return;
      }
      if (sel < 0) return;
      var opts = legal.filter(function (m) { return m.from === sel && m.path[m.path.length - 1] === i; });
      if (!opts.length) { sel = -1; marks(); return; }
      opts.sort(function (a, z) { return z.caps.length - a.caps.length; });
      play(opts[0]);
    });

    ctx.tools([{ ic: IC.restart, fn: function () { if (!busy) ctx.modal({ title: L('newGameQ'), buttons: [{ label: L('newGame'), primary: true, fn: pickMode }, { label: L('cancel') }] }); } }]);
    ctx.onResize(layout);
    layout();
    var sv = ctx.load();
    if (sv && sv.b && sv.b.length === 64) { b = sv.b; turn = sv.turn; mode = sv.mode; last = sv.last || []; quiet = sv.q || 0; drawPieces(); nextTurn(); }
    else { b = []; stats(); pickMode(); }
  }
});

// ── games/chess.js ──
// ── Шахматы ──
// Доска — 64 клетки, индекс r*8+c, r=0 — восьмая горизонталь (сверху).
// Белые фигуры — заглавные буквы, чёрные — строчные.
var CH_KN = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
var CH_KG = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
var CH_DI = [[-1, -1], [-1, 1], [1, -1], [1, 1]], CH_OR = [[-1, 0], [1, 0], [0, -1], [0, 1]];
var CH_VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
function chW(p) { return p && p === p.toUpperCase(); }
function chSide(p) { return p ? (chW(p) ? 'w' : 'b') : ''; }
function chStart() {
  var b = new Array(64).fill(''), back = 'rnbqkbnr';
  for (var c = 0; c < 8; c++) { b[c] = back[c]; b[8 + c] = 'p'; b[48 + c] = 'P'; b[56 + c] = back[c].toUpperCase(); }
  return { b: b, turn: 'w', cas: 'KQkq', ep: -1, half: 0, full: 1 };
}
function chAttacked(b, sq, by) {
  var r = sq >> 3, c = sq & 7, i, rr, cc, p;
  var pr = by === 'w' ? r + 1 : r - 1;
  for (i = -1; i <= 1; i += 2) { cc = c + i; if (pr >= 0 && pr < 8 && cc >= 0 && cc < 8) { p = b[pr * 8 + cc]; if (p === (by === 'w' ? 'P' : 'p')) return true; } }
  for (i = 0; i < 8; i++) { rr = r + CH_KN[i][0]; cc = c + CH_KN[i][1]; if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) { p = b[rr * 8 + cc]; if (p && chSide(p) === by && p.toLowerCase() === 'n') return true; } }
  for (i = 0; i < 8; i++) { rr = r + CH_KG[i][0]; cc = c + CH_KG[i][1]; if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) { p = b[rr * 8 + cc]; if (p && chSide(p) === by && p.toLowerCase() === 'k') return true; } }
  function ray(dirs, kinds) {
    for (var d = 0; d < 4; d++) {
      var r2 = r + dirs[d][0], c2 = c + dirs[d][1];
      while (r2 >= 0 && r2 < 8 && c2 >= 0 && c2 < 8) {
        var q = b[r2 * 8 + c2];
        if (q) { if (chSide(q) === by && kinds.indexOf(q.toLowerCase()) >= 0) return true; break; }
        r2 += dirs[d][0]; c2 += dirs[d][1];
      }
    }
    return false;
  }
  return ray(CH_DI, 'bq') || ray(CH_OR, 'rq');
}
function chGen(S, capsOnly) {
  var out = [], b = S.b, side = S.turn, enemy = side === 'w' ? 'b' : 'w';
  function add(f, t, extra) {
    var m = { f: f, t: t, p: b[f], cap: b[t] || '' };
    if (extra) for (var k in extra) m[k] = extra[k];
    out.push(m);
  }
  for (var i = 0; i < 64; i++) {
    var p = b[i]; if (!p || chSide(p) !== side) continue;
    var t = p.toLowerCase(), r = i >> 3, c = i & 7, d, rr, cc, q;
    if (t === 'p') {
      var dir = side === 'w' ? -1 : 1, st = side === 'w' ? 6 : 1, last = side === 'w' ? 0 : 7;
      rr = r + dir;
      if (rr >= 0 && rr < 8) {
        var promos = rr === last ? (capsOnly ? ['q'] : ['q', 'r', 'b', 'n']) : [null];
        if (!b[rr * 8 + c] && (!capsOnly || rr === last)) {
          promos.forEach(function (pr) { add(i, rr * 8 + c, pr ? { promo: pr } : null); });
          if (r === st && !b[(r + 2 * dir) * 8 + c] && !capsOnly) add(i, (r + 2 * dir) * 8 + c, { dbl: true });
        }
        for (d = -1; d <= 1; d += 2) {
          cc = c + d; if (cc < 0 || cc > 7) continue;
          var to = rr * 8 + cc;
          if (b[to] && chSide(b[to]) === enemy) promos.forEach(function (pr) { add(i, to, pr ? { promo: pr } : null); });
          else if (to === S.ep) add(i, to, { ep: true, cap: side === 'w' ? 'p' : 'P' });
        }
      }
    } else if (t === 'n' || t === 'k') {
      var offs = t === 'n' ? CH_KN : CH_KG;
      for (d = 0; d < 8; d++) {
        rr = r + offs[d][0]; cc = c + offs[d][1]; if (rr < 0 || rr > 7 || cc < 0 || cc > 7) continue;
        q = b[rr * 8 + cc];
        if (!q ? !capsOnly : chSide(q) === enemy) add(i, rr * 8 + cc);
      }
      if (t === 'k' && !capsOnly) {
        var home = side === 'w' ? 60 : 4, K = side === 'w' ? 'K' : 'k', Q = side === 'w' ? 'Q' : 'q';
        if (i === home && !chAttacked(b, home, enemy)) {
          if (S.cas.indexOf(K) >= 0 && !b[home + 1] && !b[home + 2] && b[home + 3] === (side === 'w' ? 'R' : 'r') && !chAttacked(b, home + 1, enemy) && !chAttacked(b, home + 2, enemy)) add(i, home + 2, { castle: 'k' });
          if (S.cas.indexOf(Q) >= 0 && !b[home - 1] && !b[home - 2] && !b[home - 3] && b[home - 4] === (side === 'w' ? 'R' : 'r') && !chAttacked(b, home - 1, enemy) && !chAttacked(b, home - 2, enemy)) add(i, home - 2, { castle: 'q' });
        }
      }
    } else {
      var dirs = t === 'b' ? CH_DI : t === 'r' ? CH_OR : CH_DI.concat(CH_OR);
      for (d = 0; d < dirs.length; d++) {
        rr = r + dirs[d][0]; cc = c + dirs[d][1];
        while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
          q = b[rr * 8 + cc];
          if (!q) { if (!capsOnly) add(i, rr * 8 + cc); }
          else { if (chSide(q) === enemy) add(i, rr * 8 + cc); break; }
          rr += dirs[d][0]; cc += dirs[d][1];
        }
      }
    }
  }
  return out;
}
function chMake(S, m) {
  var b = S.b.slice(), side = S.turn, p = b[m.f];
  b[m.f] = '';
  if (m.ep) b[side === 'w' ? m.t + 8 : m.t - 8] = '';
  b[m.t] = m.promo ? (side === 'w' ? m.promo.toUpperCase() : m.promo) : p;
  if (m.castle === 'k') { b[m.f + 1] = b[m.f + 3]; b[m.f + 3] = ''; }
  if (m.castle === 'q') { b[m.f - 1] = b[m.f - 4]; b[m.f - 4] = ''; }
  var cas = S.cas;
  if (p === 'K') cas = cas.replace('K', '').replace('Q', '');
  if (p === 'k') cas = cas.replace('k', '').replace('q', '');
  if (m.f === 63 || m.t === 63) cas = cas.replace('K', '');
  if (m.f === 56 || m.t === 56) cas = cas.replace('Q', '');
  if (m.f === 7 || m.t === 7) cas = cas.replace('k', '');
  if (m.f === 0 || m.t === 0) cas = cas.replace('q', '');
  return { b: b, turn: side === 'w' ? 'b' : 'w', cas: cas, ep: m.dbl ? (m.f + m.t) / 2 : -1,
    half: (p.toLowerCase() === 'p' || m.cap) ? 0 : S.half + 1, full: S.full + (side === 'b' ? 1 : 0) };
}
function chKing(b, side) { var k = side === 'w' ? 'K' : 'k'; return b.indexOf(k); }
function chInCheck(S) { return chAttacked(S.b, chKing(S.b, S.turn), S.turn === 'w' ? 'b' : 'w'); }
function chLegal(S, capsOnly) {
  return chGen(S, capsOnly).filter(function (m) { var n = chMake(S, m); return !chAttacked(n.b, chKing(n.b, S.turn), n.turn); });
}
function chEval(b) {
  // от лица белых
  var s = 0, mat = 0, i, p, t, r, c, rr, dc;
  for (i = 0; i < 64; i++) { p = b[i]; if (p && p.toLowerCase() !== 'p' && p.toLowerCase() !== 'k') mat += CH_VAL[p.toLowerCase()]; }
  var endgame = mat < 2600;
  for (i = 0; i < 64; i++) {
    p = b[i]; if (!p) continue;
    t = p.toLowerCase(); r = i >> 3; c = i & 7;
    var w = chW(p); rr = w ? r : 7 - r;   // 0 — дальняя от своего края горизонталь
    dc = Math.abs(3.5 - r) + Math.abs(3.5 - c);
    var v = CH_VAL[t];
    if (t === 'p') v += (6 - rr) * (endgame ? 12 : 6) + ((c === 3 || c === 4) && rr >= 2 && rr <= 4 ? 14 : 0);
    else if (t === 'n') v += 20 - dc * 8;
    else if (t === 'b') v += 10 - dc * 4;
    else if (t === 'r') v += rr === 1 ? 18 : 0;
    else if (t === 'q') v += 5 - dc * 2;
    else if (t === 'k') v += endgame ? 20 - dc * 8 : (rr === 7 ? ((c <= 2 || c >= 6) ? 25 : 0) : -25 * (7 - rr));
    s += w ? v : -v;
  }
  return s;
}
var CH_MATE = 100000;
function chOrder(ms) {
  ms.forEach(function (m) { m.o = (m.cap ? 10 * CH_VAL[m.cap.toLowerCase()] - CH_VAL[m.p.toLowerCase()] / 10 + 1000 : 0) + (m.promo ? 900 : 0); });
  return ms.sort(function (a, z) { return z.o - a.o; });
}
function chQuiesce(S, alpha, beta, ctl, qd) {
  var stand = chEval(S.b) * (S.turn === 'w' ? 1 : -1);
  if (stand >= beta) return beta;
  if (stand > alpha) alpha = stand;
  if (qd > 6) return alpha;
  var ms = chOrder(chLegal(S, true));
  for (var i = 0; i < ms.length; i++) {
    if (++ctl.n % 1024 === 0 && Date.now() > ctl.end) ctl.stop = true;
    if (ctl.stop) return alpha;
    var sc = -chQuiesce(chMake(S, ms[i]), -beta, -alpha, ctl, qd + 1);
    if (sc >= beta) return beta;
    if (sc > alpha) alpha = sc;
  }
  return alpha;
}
function chSearch(S, depth, alpha, beta, ply, ctl) {
  var ms = chLegal(S);
  if (!ms.length) return chInCheck(S) ? -CH_MATE + ply : 0;
  if (S.half >= 100) return 0;
  if (depth <= 0) return chQuiesce(S, alpha, beta, ctl, 0);
  chOrder(ms);
  var best = -Infinity;
  for (var i = 0; i < ms.length; i++) {
    if (++ctl.n % 1024 === 0 && Date.now() > ctl.end) ctl.stop = true;
    if (ctl.stop) return best === -Infinity ? 0 : best;
    var sc = -chSearch(chMake(S, ms[i]), depth - 1, -beta, -alpha, ply + 1, ctl);
    if (sc > best) best = sc;
    if (sc > alpha) alpha = sc;
    if (alpha >= beta) break;
  }
  return best;
}
function chBest(S, level) {
  var ms = chLegal(S); if (ms.length === 1) return ms[0];
  if (level === 1 && Math.random() < .35) return ms[rnd(ms.length)];
  var maxD = level === 1 ? 1 : level === 2 ? 3 : 5, ctl = { n: 0, end: Date.now() + (level === 3 ? 1600 : 700), stop: false };
  var best = chOrder(ms)[0], bestScore = -Infinity;
  for (var d = 1; d <= maxD; d++) {
    var cur = null, curScore = -Infinity, alpha = -Infinity;
    // лучший ход прошлой глубины смотрим первым
    var list = [best].concat(ms.filter(function (m) { return m !== best; }));
    for (var i = 0; i < list.length; i++) {
      var sc = -chSearch(chMake(S, list[i]), d - 1, -Infinity, -alpha, 1, ctl);
      if (ctl.stop) break;
      if (sc > curScore || (sc === curScore && level === 1 && Math.random() < .5)) { curScore = sc; cur = list[i]; }
      if (sc > alpha) alpha = sc;
    }
    if (ctl.stop && !cur) break;
    if (cur) { best = cur; bestScore = curScore; }
    if (ctl.stop || bestScore > CH_MATE - 100) break;
  }
  return best;
}
function chKey(S) { return S.b.join(',') + S.turn + S.cas + S.ep; }
function chInsufficient(b) {
  var rest = b.filter(function (p) { return p && p.toLowerCase() !== 'k'; });
  return !rest.length || (rest.length === 1 && 'nb'.indexOf(rest[0].toLowerCase()) >= 0);
}

reg({
  id: 'chess', styles: true, color: NEON.cy, name: { ru: 'Шахматы', en: 'Chess' },
  icon: GAME_ICONS.chess,
  bestText: function () { var w = DB.best['chess.w'] || 0; return w ? L('wins') + ' ' + w : ''; },
  mount: function (ctx) {
    var wrap = el('div', 'pg-center'), BD = el('div', 'pg-ck'), info = el('div', 'pg-turn');
    wrap.appendChild(BD); wrap.appendChild(info); ctx.body.appendChild(wrap);
    var S = null, mode = 'ai2', sel = -1, legal = [], last = [], pieces = {}, busy = false, over = false, hist = {}, stack = [], sz = 0;
    var SIDE = TH() === 'neon' ? ['ckCyan', 'ckPink'] : ['ckWhite', 'ckBlack'];
    var sqs = [];
    for (var i = 0; i < 64; i++) {
      var r = i >> 3, c = i & 7, q = el('div', 'pg-sq ' + ((r + c) % 2 ? 'd' : 'l'));
      if (r === 7) q.innerHTML += '<span class="co f">' + 'abcdefgh'[c] + '</span>';
      if (c === 0) q.innerHTML += '<span class="co r">' + (8 - r) + '</span>';
      q.dataset.i = i; BD.appendChild(q); sqs.push(q);
    }
    var vsAI = function () { return mode !== 'pvp'; };
    var level = function () { return mode === 'ai1' ? 1 : mode === 'ai3' ? 3 : 2; };
    function layout() {
      var rc = ctx.body.getBoundingClientRect();
      var s = Math.floor(Math.min(rc.width - 28, rc.height - 60, 560));
      BD.style.width = BD.style.height = s + 'px'; sz = s / 8;
      sqs.forEach(function (q, i) { Object.assign(q.style, { left: (i & 7) * sz + 'px', top: (i >> 3) * sz + 'px', width: sz + 'px', height: sz + 'px' }); });
      for (var k in pieces) placeEl(pieces[k], +k);
    }
    function placeEl(e, i) { e.style.width = e.style.height = sz + 'px'; e.style.transform = 'translate(' + ((i & 7) * sz) + 'px,' + ((i >> 3) * sz) + 'px)'; }
    function drawPieces() {
      for (var k in pieces) pieces[k].remove();
      pieces = {};
      S.b.forEach(function (p, i) { if (!p) return; var e = el('div', 'pg-pc', chessSVG(p.toLowerCase(), chW(p))); placeEl(e, i); BD.appendChild(e); pieces[i] = e; });
    }
    function material() { var s = 0; S.b.forEach(function (p) { if (p) s += (chW(p) ? 1 : -1) * CH_VAL[p.toLowerCase()]; }); return Math.round(s / 100); }
    function stats() {
      var m = material();
      ctx.stats([[L('mode'), L('ck.' + mode)], [L('chMove'), S.full], [L('chMat'), (m > 0 ? '+' : '') + m]]);
      var chk = chInCheck(S) ? ' · <b style="color:var(--rd)">' + L('chCheck') + '</b>' : '';
      info.innerHTML = over ? '' : (vsAI() ? (S.turn === 'w' ? '<b>' + L('ckYourTurn') + '</b>' : L('ckThinking')) : '<b>' + L(SIDE[S.turn === 'w' ? 0 : 1] + 'Turn') + '</b>') + chk;
    }
    function marks() {
      var kc = chInCheck(S) ? chKing(S.b, S.turn) : -1;
      sqs.forEach(function (q, i) { q.classList.toggle('last', last.indexOf(i) >= 0); q.classList.toggle('chk', i === kc); q.classList.remove('dest', 'cap'); });
      for (var k in pieces) pieces[k].classList.toggle('sel', +k === sel);
      if (sel >= 0) legal.forEach(function (m) { if (m.f === sel) { sqs[m.t].classList.add('dest'); if (m.cap) sqs[m.t].classList.add('cap'); } });
    }
    function persist() { if (!over) ctx.save({ S: S, mode: mode, last: last, hist: hist }); }
    function start(m) {
      mode = m || mode; S = chStart(); sel = -1; last = []; over = false; busy = false; hist = {}; stack = [];
      hist[chKey(S)] = 1; drawPieces(); nextTurn();
    }
    function nextTurn() {
      legal = chLegal(S);
      stats(); marks(); persist(); tools.u.disabled = !stack.length || (vsAI() && S.turn !== 'w');
      if (!legal.length) return finish(chInCheck(S) ? (S.turn === 'w' ? 'b' : 'w') : 'draw', chInCheck(S) ? 'mate' : 'stalemate');
      if (S.half >= 100) return finish('draw', 'fifty');
      if (hist[chKey(S)] >= 3) return finish('draw', 'repeat');
      if (chInsufficient(S.b)) return finish('draw', 'material');
      if (vsAI() && S.turn === 'b') { busy = true; setTimeout(aiMove, 250); }
    }
    function aiMove() {
      if (!ctx.alive() || over) return;
      var t = Date.now(), mv = chBest(S, level());
      setTimeout(function () { if (ctx.alive()) play(mv); }, Math.max(0, 350 - (Date.now() - t)));
    }
    async function play(m) {
      busy = true; sel = -1; marks();
      stack.push({ S: S, last: last, hist: Object.assign({}, hist) });
      var e = pieces[m.f];
      if (m.cap && pieces[m.ep ? (S.turn === 'w' ? m.t + 8 : m.t - 8) : m.t]) pieces[m.ep ? (S.turn === 'w' ? m.t + 8 : m.t - 8) : m.t].classList.add('cap');
      if (e) { e.style.zIndex = 5; placeEl(e, m.t); }
      if (m.castle) { var rf = m.castle === 'k' ? m.f + 3 : m.f - 4, rt = m.castle === 'k' ? m.f + 1 : m.f - 1; if (pieces[rf]) placeEl(pieces[rf], rt); }
      vib(m.cap ? 20 : 8);
      await wait(220);
      if (!ctx.alive()) return;
      S = chMake(S, m); last = [m.f, m.t];
      var k = chKey(S); hist[k] = (hist[k] || 0) + 1;
      drawPieces(); busy = false;
      nextTurn();
    }
    function finish(winner, why) {
      over = true; ctx.clear(); stats(); marks();
      var title;
      if (winner === 'draw') title = L('ckDraw');
      else if (vsAI()) { title = winner === 'w' ? L('youWin') : L('ckAIWin'); if (winner === 'w') { DB.best['chess.w'] = (DB.best['chess.w'] || 0) + 1; saveDB(); } }
      else title = L(SIDE[winner === 'w' ? 0 : 1] + 'Win');
      vib(70);
      setTimeout(function () {
        if (!ctx.alive()) return;
        ctx.modal({ title: title, text: L('ch.' + why), buttons: [{ label: L('playAgain'), primary: true, fn: function () { start(); } }, { label: L('chooseMode'), fn: pickMode }] });
      }, 600);
    }
    function undo() {
      if (busy || !stack.length) return;
      var st = stack.pop();
      if (vsAI() && st.S.turn === 'b' && stack.length) st = stack.pop();
      S = st.S; last = st.last; hist = st.hist; over = false; sel = -1;
      drawPieces(); nextTurn();
    }
    function pickMode() {
      ctx.modal({ title: L('chTitle'), text: L('chText'), lock: !S, buttons: [
        { label: L('ck.ai1'), primary: true, c: 'var(--mn)', fn: function () { start('ai1'); } },
        { label: L('ck.ai2'), primary: true, c: 'var(--yl)', fn: function () { start('ai2'); } },
        { label: L('ck.ai3'), primary: true, c: 'var(--rd)', fn: function () { start('ai3'); } },
        { label: L('ck.pvp'), primary: true, c: 'var(--cy)', fn: function () { start('pvp'); } }] });
    }
    function promoPick(opts) {
      var names = { q: L('chQ'), r: L('chR'), b: L('chB'), n: L('chN') };
      var white = S.turn === 'w';
      ctx.modal({ title: L('chPromo'), lock: true, html: '<div class="pg-seg" style="margin-bottom:6px">' + ['q', 'r', 'b', 'n'].map(function (t) { return '<button data-p="' + t + '">' + chessSVG(t, white) + names[t] + '</button>'; }).join('') + '</div>', buttons: [] });
      dlgEl.querySelectorAll('[data-p]').forEach(function (b) {
        b.onclick = function () { closeModal(); var m = opts.find(function (x) { return x.promo === b.dataset.p; }); if (m) play(m); };
      });
    }
    BD.addEventListener('click', function (e) {
      var q = e.target.closest('.pg-sq'); if (!q || busy || over || !S) return;
      if (vsAI() && S.turn !== 'w') return;
      var i = +q.dataset.i, p = S.b[i];
      if (p && chSide(p) === S.turn) {
        sel = legal.some(function (m) { return m.f === i; }) ? i : -1; marks(); if (sel >= 0) vib(5);
        return;
      }
      if (sel < 0) return;
      var opts = legal.filter(function (m) { return m.f === sel && m.t === i; });
      if (!opts.length) { sel = -1; marks(); return; }
      if (opts.length > 1) promoPick(opts); else play(opts[0]);
    });
    var tools = ctx.tools([
      { id: 'u', ic: IC.undo, fn: undo },
      { ic: IC.restart, fn: function () { if (!busy) ctx.modal({ title: L('newGameQ'), buttons: [{ label: L('newGame'), primary: true, fn: pickMode }, { label: L('cancel') }] }); } }
    ]);
    ctx.onResize(layout);
    layout();
    var sv = ctx.load();
    if (sv && sv.S && sv.S.b) { S = sv.S; mode = sv.mode; last = sv.last || []; hist = sv.hist || {}; drawPieces(); nextTurn(); }
    else { info.innerHTML = ''; tools.u.disabled = true; pickMode(); }
  }
});

// ── games/backgammon.js ──
// ── Нарды: длинные и короткие ──
// Пункты 0..23 по доске: нижний ряд справа налево 0..11, верхний слева направо 12..23.
// Каждая сторона считает свой путь p = 23..0 (23 — старт/«голова», 0..5 — дом).
// Короткие: стороны идут навстречу, бьют одиночные фишки, есть «бар».
// Длинные: обе стороны идут в одну сторону, бить нельзя, с головы одна фишка за ход
// (первый бросок 6-6, 4-4, 3-3 — две), нельзя строить заслон из 6 подряд, если
// впереди него нет ни одной фишки соперника.
function bgAbs(kind, side, p) { return side === 1 ? p : (kind === 'short' ? 23 - p : (p + 12) % 24); }
function bgPath(kind, side, a) { return side === 1 ? a : (kind === 'short' ? 23 - a : (a + 12) % 24); }
function bgNew(kind) {
  var G = { kind: kind, pts: new Array(24).fill(0), bar: { 1: 0, '-1': 0 }, off: { 1: 0, '-1': 0 }, first: { 1: true, '-1': true } };
  [1, -1].forEach(function (s) {
    var init = kind === 'short' ? [[23, 2], [12, 5], [7, 3], [5, 5]] : [[23, 15]];
    init.forEach(function (x) { G.pts[bgAbs(kind, s, x[0])] += s * x[1]; });
  });
  return G;
}
function bgCopy(G) { return { kind: G.kind, pts: G.pts.slice(), bar: { 1: G.bar[1], '-1': G.bar[-1] }, off: { 1: G.off[1], '-1': G.off[-1] }, first: { 1: G.first[1], '-1': G.first[-1] } }; }
function bgOwn(G, side, p) { var v = G.pts[bgAbs(G.kind, side, p)] * side; return v > 0 ? v : 0; }
function bgOpp(G, side, p) { var v = G.pts[bgAbs(G.kind, side, p)] * side; return v < 0 ? -v : 0; }
function bgAllHome(G, side) {
  if (G.bar[side]) return false;
  for (var p = 6; p < 24; p++) if (bgOwn(G, side, p)) return false;
  return true;
}
function bgSingles(G, side, d, headUsed, headLimit) {
  var res = [], k = G.kind;
  if (k === 'short' && G.bar[side]) {
    var q0 = 24 - d; if (bgOpp(G, side, q0) < 2) res.push({ from: 24, to: q0, die: d });
    return res;
  }
  var home = bgAllHome(G, side), high = -1;
  for (var h = 23; h >= 0; h--) if (bgOwn(G, side, h)) { high = h; break; }
  for (var p = 0; p < 24; p++) {
    if (!bgOwn(G, side, p)) continue;
    if (k === 'long' && p === 23 && headUsed >= headLimit) continue;
    var q = p - d;
    if (q >= 0) {
      var o = bgOpp(G, side, q);
      if (k === 'long' ? o === 0 : o < 2) res.push({ from: p, to: q, die: d });
    } else if (home && (q === -1 || p === high)) res.push({ from: p, to: -1, die: d });
  }
  return res;
}
function bgApply(G, side, m) {
  var n = bgCopy(G), k = n.kind;
  if (m.from === 24) n.bar[side]--; else n.pts[bgAbs(k, side, m.from)] -= side;
  if (m.to < 0) n.off[side]++;
  else {
    var a = bgAbs(k, side, m.to);
    if (k === 'short' && n.pts[a] * side === -1) { n.pts[a] = 0; n.bar[-side]++; m.hit = true; }
    n.pts[a] += side;
  }
  return n;
}
// длинные: заслон из 6 подряд запрещён, если впереди него нет фишек соперника
function bgBadBlock(G, side) {
  var run = 0;
  for (var p = 0; p < 24; p++) {
    run = bgOwn(G, side, p) ? run + 1 : 0;
    if (run >= 6) {
      var minOpp = 99;
      for (var q = p - 5; q <= p; q++) minOpp = Math.min(minOpp, bgPath(G.kind, -side, bgAbs(G.kind, side, q)));
      var ahead = false;
      for (var r = 0; r < minOpp; r++) if (bgOwn(G, -side, r)) { ahead = true; break; }
      if (!ahead) return true;
    }
  }
  return false;
}
function bgKey(G) { return G.pts.join(',') + '|' + G.bar[1] + G.bar[-1] + '|' + G.off[1] + ',' + G.off[-1]; }
// все ходы на бросок: оставляем только те, что используют максимум кубиков
function bgSequences(G, side, dice, headUsed0) {
  var headLimit = 1;
  if (G.kind === 'long' && G.first[side] && dice.length === 4 && [6, 4, 3].indexOf(dice[0]) >= 0) headLimit = 2;
  var finals = {}, maxUsed = 0, seen = {};
  function dfs(S, rem, moves, headUsed) {
    var key = bgKey(S) + '#' + rem.join('') + '#' + headUsed;
    if (seen[key]) return; seen[key] = 1;
    var any = false, tried = {};
    for (var i = 0; i < rem.length; i++) {
      var d = rem[i]; if (tried[d]) continue; tried[d] = 1;
      var rest = rem.slice(); rest.splice(i, 1);
      bgSingles(S, side, d, headUsed, headLimit).forEach(function (m) {
        var S2 = bgApply(S, side, m);
        if (S2.kind === 'long' && bgBadBlock(S2, side)) return;
        any = true;
        dfs(S2, rest, moves.concat([m]), headUsed + (S.kind === 'long' && m.from === 23 ? 1 : 0));
      });
    }
    if (!any) {
      if (moves.length > maxUsed) maxUsed = moves.length;
      var fk = bgKey(S);
      if (!finals[fk] || finals[fk].moves.length < moves.length) finals[fk] = { moves: moves, state: S };
    }
  }
  dfs(G, dice.slice(), [], headUsed0 || 0);
  var list = Object.keys(finals).map(function (k) { return finals[k]; }).filter(function (f) { return f.moves.length === maxUsed; });
  if (maxUsed === 1 && dice.length === 2 && dice[0] !== dice[1]) {
    var big = Math.max(dice[0], dice[1]);
    if (list.some(function (f) { return f.moves[0].die === big; })) list = list.filter(function (f) { return f.moves[0].die === big; });
  }
  return { list: list, max: maxUsed, headLimit: headLimit };
}
function bgPip(G, side) {
  var s = G.bar[side] * 25;
  for (var p = 0; p < 24; p++) s += bgOwn(G, side, p) * (p + 1);
  return s;
}
function bgScore(G, side) {
  var me = side, op = -side, s = (bgPip(G, op) - bgPip(G, me)) + G.off[me] * 8;
  if (G.kind === 'short') {
    s += G.bar[op] * 18 - G.bar[me] * 18;
    for (var p = 0; p < 24; p++) {
      var n = bgOwn(G, me, p);
      if (n >= 2) s += 5 + (p <= 5 ? 5 : 0) + (p >= 4 && p <= 7 ? 3 : 0);
      else if (n === 1 && p > 0) {
        // кто может ударить одиночку: фишки соперника позади неё по его ходу
        var a = bgAbs(G.kind, me, p), opp = bgPath(G.kind, op, a), threats = G.bar[op];
        for (var q = opp + 1; q <= Math.min(23, opp + 12); q++) threats += bgOwn(G, op, q);
        s -= threats ? 6 + threats * 1.5 + (23 - p) * .3 : 1;
      }
    }
  } else {
    var run = 0, best = 0;
    for (var p2 = 0; p2 < 24; p2++) {
      var n2 = bgOwn(G, me, p2);
      run = n2 ? run + 1 : 0; best = Math.max(best, run);
      if (n2 && p2 >= 6 && p2 <= 17) s += 3;
    }
    s += best * 5;
    s -= Math.max(0, bgOwn(G, me, 23) - 1) * 1.2;
  }
  return s;
}

reg({
  id: 'backgammon', styles: true, color: NEON.or, name: { ru: 'Нарды', en: 'Backgammon' },
  icon: GAME_ICONS.backgammon,
  bestText: function () { var w = (DB.best['bg.long'] || 0) + (DB.best['bg.short'] || 0); return w ? L('wins') + ' ' + w : ''; },
  mount: function (ctx) {
    var wrap = el('div', 'pg-center'), BD = el('div', 'pg-bg'), bar = el('div', 'pg-bgbar'), info = el('div', 'pg-turn');
    wrap.appendChild(info); wrap.appendChild(BD); wrap.appendChild(bar); ctx.body.appendChild(wrap);
    var G = null, kind = 'long', mode = 'ai', turn = 1, dice = [], rem = [], rolled = false, busy = false, over = false, sel = null;
    var turnStart = null, headUsed = 0, seqs = null, Lg = {}, hits = [], disc = {};
    var NAMES = TH() === 'neon' ? ['ckCyan', 'ckPink'] : ['ckWhite', 'ckBlack'];
    var vsAI = function () { return mode === 'ai'; };
    var human = function () { return !vsAI() || turn === 1; };

    // ── геометрия ──
    function layout() {
      var r = ctx.body.getBoundingClientRect();
      var BW = Math.floor(Math.min(r.width - 16, 560)), BH = Math.floor(Math.min(BW * .9, r.height - 130));
      var fr = Math.max(6, BW * .02), pw = (BW - 2 * fr) / 12.7, barW = pw * .7;
      Lg = { BW: BW, BH: BH, fr: fr, pw: pw, barW: barW, half: (BH - 2 * fr) / 2, cs: Math.min(pw * .94, ((BH - 2 * fr) / 2 - 6) / 5) };
      BD.style.width = BW + 'px'; BD.style.height = BH + 'px';
      drawBoard(); render();
    }
    function colX(col) { return Lg.fr + col * Lg.pw + (col >= 6 ? Lg.barW : 0); }
    function ptCol(a) { return a >= 12 ? a - 12 : 11 - a; }
    function drawBoard() {
      var th = TH(), W = Lg.BW, H = Lg.BH, f = Lg.fr, pw = Lg.pw;
      var C = th === 'neon' ? { frame: '#1d1531', field: '#100a19', a: NEON.pk, b: NEON.cy, bar: '#1d1531' }
        : th === 'dark' ? { frame: '#2a2230', field: '#3a3040', a: '#8a4f6d', b: '#5f566c', bar: '#2a2230' }
          : { frame: '#c58b8a', field: '#fbf1ea', a: '#ef8fb1', b: '#c9a487', bar: '#c58b8a' };
      var s = '<svg class="brd" viewBox="0 0 ' + W + ' ' + H + '"><rect width="' + W + '" height="' + H + '" rx="12" fill="' + C.frame + '"/>' +
        '<rect x="' + f + '" y="' + f + '" width="' + (W - 2 * f) + '" height="' + (H - 2 * f) + '" rx="6" fill="' + C.field + '"/>' +
        '<rect x="' + (colX(6) - Lg.barW) + '" y="' + f + '" width="' + Lg.barW + '" height="' + (H - 2 * f) + '" fill="' + C.bar + '"/>';
      for (var a = 0; a < 24; a++) {
        var col = ptCol(a), x = colX(col), top = a >= 12, h = Lg.half * .86, color = (col % 2) ? C.b : C.a;
        var y0 = top ? f : H - f, y1 = top ? f + h : H - f - h;
        var d = 'M' + (x + 1) + ' ' + y0 + 'L' + (x + pw / 2) + ' ' + y1 + 'L' + (x + pw - 1) + ' ' + y0 + 'Z';
        s += th === 'neon' ? '<g stroke-linejoin="round">' + glow('<path d="' + d + '"/>', color, 1.4, .08, 'neon') + '</g>' : '<path d="' + d + '" fill="' + color + '"/>';
      }
      s += '</svg>';
      var old = BD.querySelector('svg.brd'); if (old) old.remove();
      BD.insertAdjacentHTML('afterbegin', s);
      BD.querySelectorAll('.pg-bt').forEach(function (e) { e.remove(); });
      hits = [];
      for (var a2 = 0; a2 < 24; a2++) {
        var c2 = ptCol(a2), e = el('div', 'pg-bt ' + (a2 >= 12 ? 'top' : 'bot'));
        Object.assign(e.style, { left: colX(c2) + 'px', width: pw + 'px', top: (a2 >= 12 ? f : f + Lg.half) + 'px', height: Lg.half + 'px' });
        e.dataset.a = a2; BD.appendChild(e); hits.push(e);
      }
      var be = el('div', 'pg-bt'); Object.assign(be.style, { left: (colX(6) - Lg.barW) + 'px', width: Lg.barW + 'px', top: f + 'px', height: (H - 2 * f) + 'px' });
      be.dataset.a = 'bar'; BD.appendChild(be); hits.push(be);
    }
    function discEl(side) { var e = el('div', 'pg-bc', discSVG(side, false)); return e; }
    function render() {
      BD.querySelectorAll('.pg-bc,.pg-bn').forEach(function (e) { e.remove(); });
      if (!G) return;
      var cs = Lg.cs;
      for (var a = 0; a < 24; a++) {
        var v = G.pts[a]; if (!v) continue;
        var side = v > 0 ? 1 : -1, n = Math.abs(v), col = ptCol(a), top = a >= 12;
        var x = colX(col) + (Lg.pw - cs) / 2, step = n > 5 ? (Lg.half - 4 - cs) / (n - 1) : cs;
        for (var i = 0; i < n; i++) {
          var e = discEl(side), y = top ? Lg.fr + 2 + i * step : Lg.BH - Lg.fr - 2 - cs - i * step;
          Object.assign(e.style, { width: cs + 'px', height: cs + 'px', transform: 'translate(' + x + 'px,' + y + 'px)' });
          if (sel && sel.from !== 24 && bgAbs(G.kind, turn, sel.from) === a && i === n - 1) e.classList.add('sel');
          BD.appendChild(e);
        }
        if (n > 5) { var lb = el('div', 'pg-bn', n); Object.assign(lb.style, { left: (colX(col) + Lg.pw / 2 - 9) + 'px', top: (top ? Lg.fr + Lg.half - 22 : Lg.BH - Lg.fr - Lg.half + 4) + 'px' }); BD.appendChild(lb); }
      }
      [1, -1].forEach(function (side) {
        for (var i = 0; i < G.bar[side]; i++) {
          var e = discEl(side), x = colX(6) - Lg.barW / 2 - cs / 2, y = side === 1 ? Lg.BH / 2 + 4 + i * cs * .5 : Lg.BH / 2 - 4 - cs - i * cs * .5;
          Object.assign(e.style, { width: cs + 'px', height: cs + 'px', transform: 'translate(' + x + 'px,' + y + 'px)' });
          if (sel && sel.from === 24 && side === turn && i === G.bar[side] - 1) e.classList.add('sel');
          BD.appendChild(e);
        }
      });
      marks();
    }
    function marks() {
      hits.forEach(function (h) { h.classList.remove('dest', 'src'); });
      if (!sel) return;
      firstMoves().forEach(function (m) { if (m.from === sel.from && m.to >= 0) hits[bgAbs(G.kind, turn, m.to)].classList.add('dest'); });
    }
    function stats() {
      var me = vsAI() ? L('ckYou') : L(NAMES[0]), them = vsAI() ? L('ckAI') : L(NAMES[1]);
      ctx.stats([[me, G ? (G.off[1] + '/15 · ' + bgPip(G, 1)) : '—'], [them, G ? (G.off[-1] + '/15 · ' + bgPip(G, -1)) : '—'], [L('mode'), L('bg.' + kind)]]);
      info.innerHTML = over || !G ? '' : '<b>' + (vsAI() ? (turn === 1 ? L('ckYourTurn') : L('ckThinking')) : L(NAMES[turn === 1 ? 0 : 1] + 'Turn')) + '</b>';
    }

    // ── кубики и кнопки под доской ──
    var PIPS = { 1: [[50, 50]], 2: [[28, 28], [72, 72]], 3: [[25, 25], [50, 50], [75, 75]], 4: [[28, 28], [72, 28], [28, 72], [72, 72]], 5: [[26, 26], [74, 26], [50, 50], [26, 74], [74, 74]], 6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]] };
    function dieHTML(v, used, anim) { return '<div class="pg-die' + (used ? ' used' : '') + (anim ? ' roll' : '') + '">' + PIPS[v].map(function (p) { return '<i style="left:' + p[0] + '%;top:' + p[1] + '%"></i>'; }).join('') + '</div>'; }
    function drawBar(anim) {
      bar.innerHTML = '';
      if (over || !G) return;
      if (!rolled) {
        if (human()) { var b = el('button', 'pg-btn pg-btn-ic', IC.dice + '<span>' + L('bgRoll') + '</span>'); b.onclick = roll; bar.appendChild(b); }
        return;
      }
      var d = el('div', 'pg-dice'), usedLeft = rem.slice(), html = '';
      dice.forEach(function (v) { var k = usedLeft.indexOf(v); var used = k < 0; if (!used) usedLeft.splice(k, 1); html += dieHTML(v, used, anim); });
      d.innerHTML = html; bar.appendChild(d);
      if (human()) {
        var canOff = sel && firstMoves().some(function (m) { return m.from === sel.from && m.to < 0; });
        if (canOff) { var ob = el('button', 'pg-btn sm', L('bgOff')); ob.style.setProperty('--c', 'var(--mn)'); ob.onclick = function () { var m = firstMoves().filter(function (x) { return x.from === sel.from && x.to < 0; }).sort(function (a, z) { return a.die - z.die; })[0]; doMove(m); }; bar.appendChild(ob); }
        if (turnStart && rem.length < dice.length) { var ub = el('button', 'pg-btn sm sec', L('bgReset')); ub.onclick = resetTurn; bar.appendChild(ub); }
      }
    }

    // ── ход ──
    function firstMoves() {
      if (!seqs) return [];
      var out = [], seen = {};
      seqs.list.forEach(function (f) { var m = f.moves[0]; if (!m) return; var k = m.from + ':' + m.to + ':' + m.die; if (!seen[k]) { seen[k] = 1; out.push(m); } });
      return out;
    }
    function persist() { if (!over && G) ctx.save({ G: G, kind: kind, mode: mode, turn: turn }); }
    function start(k, m) {
      kind = k || kind; mode = m || mode; G = bgNew(kind); over = false; busy = false; sel = null;
      turn = Math.random() < .5 ? 1 : -1;
      ctx.toast(vsAI() ? (turn === 1 ? L('bgYouFirst') : L('bgAIFirst')) : L(NAMES[turn === 1 ? 0 : 1] + 'Turn'));
      beginTurn();
    }
    function beginTurn() {
      rolled = false; dice = []; rem = []; sel = null; seqs = null; headUsed = 0; turnStart = null;
      stats(); render(); drawBar(); persist();
      if (!human()) setTimeout(roll, 500);
    }
    async function roll() {
      if (busy || rolled || over) return;
      var a = rnd(6) + 1, b = rnd(6) + 1;
      dice = a === b ? [a, a, a, a] : [a, b]; rem = dice.slice(); rolled = true; turnStart = bgCopy(G);
      vib(15); drawBar(true);
      seqs = bgSequences(G, turn, rem, 0);
      await wait(500);
      if (!ctx.alive()) return;
      if (!seqs.max) { ctx.toast(L('bgNoMoves')); await wait(900); return endTurn(); }
      if (!human()) return aiPlay();
      var froms = {}; firstMoves().forEach(function (x) { froms[x.from] = 1; });
      var keys = Object.keys(froms); if (keys.length === 1) { sel = { from: +keys[0] }; render(); }
      drawBar(false);
    }
    function doMove(m) {
      if (!m) return;
      G = bgApply(G, turn, m);
      if (G.kind === 'long' && m.from === 23) headUsed++;
      rem.splice(rem.indexOf(m.die), 1);
      sel = null; vib(10);
      if (m.hit) vib(30);
      seqs = rem.length ? bgSequences(G, turn, rem, headUsed) : null;
      // новый перебор может найти ходы длиннее, чем допускал исходный бросок — режем по нему
      render(); stats();
      if (!rem.length || !seqs || !seqs.max) return endTurn();
      drawBar(false);
      // одна-единственная фишка может ходить — подсветим её сразу
      var froms = {}; firstMoves().forEach(function (x) { froms[x.from] = 1; });
      var keys = Object.keys(froms); if (keys.length === 1) { sel = { from: +keys[0] }; render(); drawBar(false); }
    }
    function resetTurn() {
      if (!turnStart) return;
      G = bgCopy(turnStart); rem = dice.slice(); headUsed = 0; sel = null;
      seqs = bgSequences(G, turn, rem, 0); render(); stats(); drawBar(false);
    }
    async function endTurn() {
      if (G.off[turn] === 15) return finish(turn);
      G.first[turn] = false;
      await wait(250);
      if (!ctx.alive()) return;
      turn = -turn; beginTurn();
    }
    async function aiPlay() {
      busy = true;
      var best = null, bs = -Infinity;
      seqs.list.forEach(function (f) { var s = bgScore(f.state, turn) + Math.random() * .5; if (s > bs) { bs = s; best = f; } });
      for (var i = 0; i < best.moves.length; i++) {
        await wait(380);
        if (!ctx.alive()) return;
        var m = best.moves[i];
        G = bgApply(G, turn, m); rem.splice(rem.indexOf(m.die), 1);
        render(); stats(); drawBar(false); vib(m.hit ? 30 : 6);
      }
      busy = false;
      await wait(300);
      endTurn();
    }
    function finish(w) {
      over = true; ctx.clear(); stats(); drawBar();
      var mars = G.off[-w] === 0;
      var title = vsAI() ? (w === 1 ? L('youWin') : L('ckAIWin')) : L(NAMES[w === 1 ? 0 : 1] + 'Win');
      if (vsAI() && w === 1) { DB.best['bg.' + kind] = (DB.best['bg.' + kind] || 0) + 1; saveDB(); }
      vib(70);
      setTimeout(function () {
        if (!ctx.alive()) return;
        ctx.modal({ title: title, text: mars ? L('bgMars') : '', buttons: [{ label: L('playAgain'), primary: true, fn: function () { start(); } }, { label: L('chooseMode'), fn: pickMode }] });
      }, 500);
    }
    function pickMode() {
      ctx.modal({ title: L('bgTitle'), text: L('bgText'), lock: !G, buttons: [
        { label: L('bg.long') + ' · ' + L('bgVsAI'), primary: true, c: 'var(--or)', fn: function () { start('long', 'ai'); } },
        { label: L('bg.short') + ' · ' + L('bgVsAI'), primary: true, c: 'var(--pk)', fn: function () { start('short', 'ai'); } },
        { label: L('bg.long') + ' · ' + L('ck.pvp'), fn: function () { start('long', 'pvp'); } },
        { label: L('bg.short') + ' · ' + L('ck.pvp'), fn: function () { start('short', 'pvp'); } }] });
    }

    BD.addEventListener('click', function (e) {
      var h = e.target.closest('.pg-bt'); if (!h || busy || over || !rolled || !human() || !seqs) return;
      var fm = firstMoves();
      var p = h.dataset.a === 'bar' ? 24 : bgPath(G.kind, turn, +h.dataset.a);
      if (sel) {
        var opts = fm.filter(function (m) { return m.from === sel.from && m.to === p; });
        if (opts.length) return doMove(opts[0]);
      }
      if (fm.some(function (m) { return m.from === p; })) { sel = { from: p }; vib(5); }
      else { sel = null; if (fm.length && h.dataset.a !== 'bar' && bgOwn(G, turn, p)) ctx.toast(L('bgCant')); }
      render(); drawBar(false);
    });

    ctx.tools([{ ic: IC.restart, fn: function () { if (!busy) ctx.modal({ title: L('newGameQ'), buttons: [{ label: L('newGame'), primary: true, fn: pickMode }, { label: L('cancel') }] }); } }]);
    ctx.onResize(layout);
    layout();
    var sv = ctx.load();
    if (sv && sv.G && sv.G.pts) { G = sv.G; kind = sv.kind; mode = sv.mode; turn = sv.turn; beginTurn(); }
    else { stats(); pickMode(); }
  }
});

// ── games/reversi.js ──
// ── Реверси ──
// Ставишь фишку так, чтобы зажать ряд фишек соперника между своими — они
// переворачиваются. Нет хода — пропуск. Побеждает тот, чьих фишек больше.
var RV_W = [100, -20, 10, 5, 5, 10, -20, 100, -20, -50, -2, -2, -2, -2, -50, -20, 10, -2, 1, 1, 1, 1, -2, 10, 5, -2, 1, 0, 0, 1, -2, 5,
  5, -2, 1, 0, 0, 1, -2, 5, 10, -2, 1, 1, 1, 1, -2, 10, -20, -50, -2, -2, -2, -2, -50, -20, 100, -20, 10, 5, 5, 10, -20, 100];
var RV_D = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
function rvFlips(b, i, who) {
  if (b[i]) return [];
  var r = i >> 3, c = i & 7, out = [];
  RV_D.forEach(function (d) {
    var rr = r + d[0], cc = c + d[1], run = [];
    while (rr >= 0 && cc >= 0 && rr < 8 && cc < 8 && b[rr * 8 + cc] === -who) { run.push(rr * 8 + cc); rr += d[0]; cc += d[1]; }
    if (run.length && rr >= 0 && cc >= 0 && rr < 8 && cc < 8 && b[rr * 8 + cc] === who) out = out.concat(run);
  });
  return out;
}
function rvMoves(b, who) { var m = []; for (var i = 0; i < 64; i++) { var f = rvFlips(b, i, who); if (f.length) m.push({ i: i, f: f }); } return m; }
function rvApply(b, m, who) { var n = b.slice(); n[m.i] = who; m.f.forEach(function (x) { n[x] = who; }); return n; }
function rvEval(b, who) {
  var s = 0, mine = 0, theirs = 0;
  for (var i = 0; i < 64; i++) { if (b[i] === who) { s += RV_W[i]; mine++; } else if (b[i] === -who) { s -= RV_W[i]; theirs++; } }
  var mob = rvMoves(b, who).length - rvMoves(b, -who).length;
  return s + mob * 8 + (mine + theirs > 54 ? (mine - theirs) * 10 : 0);
}
function rvSearch(b, who, depth, a, z) {
  var ms = rvMoves(b, who);
  if (!depth) return rvEval(b, who);
  if (!ms.length) {
    if (!rvMoves(b, -who).length) { var d = 0; b.forEach(function (v) { d += v * who; }); return d * 1000; }
    return -rvSearch(b, -who, depth - 1, -z, -a);
  }
  ms.sort(function (x, y) { return RV_W[y.i] - RV_W[x.i]; });
  var best = -Infinity;
  for (var k = 0; k < ms.length; k++) {
    var v = -rvSearch(rvApply(b, ms[k], who), -who, depth - 1, -z, -a);
    if (v > best) best = v; if (v > a) a = v; if (a >= z) break;
  }
  return best;
}
function rvBest(b, who, level) {
  var ms = rvMoves(b, who);
  if (level === 1 && Math.random() < .5) return ms[rnd(ms.length)];
  var depth = level === 1 ? 1 : level === 2 ? 3 : 5, best = ms[0], bv = -Infinity;
  ms.forEach(function (m) { var v = -rvSearch(rvApply(b, m, who), -who, depth - 1, -Infinity, Infinity) + Math.random() * .5; if (v > bv) { bv = v; best = m; } });
  return best;
}
reg({
  id: 'reversi', styles: true, color: NEON.mn, name: { ru: 'Реверси', en: 'Reversi' },
  icon: GAME_ICONS.reversi,
  bestText: function () { var w = DB.best['reversi.w'] || 0; return w ? L('wins') + ' ' + w : ''; },
  mount: function (ctx) {
    var wrap = el('div', 'pg-center'), BD = el('div', 'pg-ck pg-rv'), info = el('div', 'pg-turn');
    wrap.appendChild(BD); wrap.appendChild(info); ctx.body.appendChild(wrap);
    var b = [], turn = -1, mode = 'ai2', legal = [], busy = false, over = false, last = -1, S = 0, sqs = [], pcs = {};
    var vsAI = function () { return mode !== 'pvp'; };
    var level = function () { return mode === 'ai1' ? 1 : mode === 'ai3' ? 3 : 2; };
    var NAMES = TH() === 'neon' ? ['ckPink', 'ckCyan'] : ['ckBlack', 'ckWhite'];   // -1 ходит первым
    for (var i = 0; i < 64; i++) { var q = el('div', 'pg-sq d'); q.dataset.i = i; BD.appendChild(q); sqs.push(q); }
    function layout() {
      var r = ctx.body.getBoundingClientRect(), s = Math.floor(Math.min(r.width - 28, r.height - 60, 540));
      BD.style.width = BD.style.height = s + 'px'; S = s / 8;
      sqs.forEach(function (q, i) { Object.assign(q.style, { left: (i & 7) * S + 'px', top: (i >> 3) * S + 'px', width: S + 'px', height: S + 'px', boxShadow: 'inset 0 0 0 .5px rgba(0,0,0,.18)' }); });
      draw(true);
    }
    function draw(full) {
      sqs.forEach(function (q, i) { q.classList.toggle('dest', legal.some(function (m) { return m.i === i; }) && (!vsAI() || turn === -1) && !over); q.classList.toggle('last', i === last); });
      b.forEach(function (v, i) {
        var e = pcs[i];
        if (!v) { if (e) { e.remove(); delete pcs[i]; } return; }
        if (!e) { e = el('div', 'pg-pc pg-rvp'); BD.appendChild(e); pcs[i] = e; e.dataset.v = 0; }
        e.style.width = e.style.height = S + 'px'; e.style.transform = 'translate(' + ((i & 7) * S) + 'px,' + ((i >> 3) * S) + 'px)';
        if (+e.dataset.v !== v) { var was = +e.dataset.v; e.dataset.v = v; e.innerHTML = discSVG(v === 1 ? 1 : -1, false); if (was && !full) { e.classList.remove('flip'); void e.offsetWidth; e.classList.add('flip'); } }
      });
    }
    function count(v) { return b.filter(function (x) { return x === v; }).length; }
    function stats() {
      ctx.stats([[vsAI() ? L('ckYou') : L(NAMES[0]), count(-1)], [vsAI() ? L('ckAI') : L(NAMES[1]), count(1)], [L('mode'), L('ck.' + mode)]]);
      info.innerHTML = over ? '' : '<b>' + (vsAI() ? (turn === -1 ? L('ckYourTurn') : L('ckThinking')) : L(NAMES[turn === -1 ? 0 : 1] + 'Turn')) + '</b>';
    }
    function persist() { if (!over) ctx.save({ b: b, t: turn, m: mode, l: last }); }
    function start(m) {
      mode = m || mode; b = new Array(64).fill(0); b[27] = b[36] = 1; b[28] = b[35] = -1; turn = -1; last = -1; over = false; busy = false;
      for (var k in pcs) pcs[k].remove(); pcs = {};
      next();
    }
    function next() {
      legal = rvMoves(b, turn);
      if (!legal.length) {
        if (!rvMoves(b, -turn).length) return finish();
        ctx.toast(L('rvPass')); turn = -turn; legal = rvMoves(b, turn);
      }
      draw(); stats(); persist();
      if (vsAI() && turn === 1) { busy = true; setTimeout(function () { if (!ctx.alive() || over) return; play(rvBest(b, 1, level())); }, 450); }
    }
    function play(m) {
      b = rvApply(b, m, turn); last = m.i; vib(m.f.length > 4 ? 20 : 8);
      busy = false; turn = -turn; next();
    }
    function finish() {
      over = true; ctx.clear(); draw(); stats();
      var a = count(-1), z = count(1), w = a === z ? 0 : a > z ? -1 : 1;
      var title = w === 0 ? L('ckDraw') : vsAI() ? (w === -1 ? L('youWin') : L('ckAIWin')) : L(NAMES[w === -1 ? 0 : 1] + 'Win');
      if (vsAI() && w === -1) { DB.best['reversi.w'] = (DB.best['reversi.w'] || 0) + 1; saveDB(); }
      vib(70);
      setTimeout(function () { if (ctx.alive()) ctx.modal({ title: title, html: '<div class="big">' + a + ' : ' + z + '</div>', buttons: [{ label: L('playAgain'), primary: true, fn: function () { start(); } }, { label: L('chooseMode'), fn: pickMode }] }); }, 600);
    }
    function pickMode() {
      ctx.modal({ title: L('rvTitle'), text: L('rvText'), buttons: [
        { label: L('ck.ai1'), primary: true, c: 'var(--mn)', fn: function () { start('ai1'); } },
        { label: L('ck.ai2'), primary: true, c: 'var(--yl)', fn: function () { start('ai2'); } },
        { label: L('ck.ai3'), primary: true, c: 'var(--rd)', fn: function () { start('ai3'); } },
        { label: L('ck.pvp'), primary: true, c: 'var(--cy)', fn: function () { start('pvp'); } }] });
    }
    BD.addEventListener('click', function (e) {
      var q = e.target.closest('.pg-sq'); if (!q || busy || over || (vsAI() && turn === 1)) return;
      var m = legal.find(function (x) { return x.i === +q.dataset.i; }); if (m) play(m);
    });
    ctx.tools([{ ic: IC.restart, fn: function () { if (!busy) ctx.modal({ title: L('newGameQ'), buttons: [{ label: L('newGame'), primary: true, fn: pickMode }, { label: L('cancel') }] }); } }]);
    ctx.onResize(layout);
    var sv = ctx.load();
    if (sv && sv.b) { b = sv.b; turn = sv.t; mode = sv.m; last = sv.l; layout(); next(); }
    else { start('ai2'); layout(); pickMode(); }
  }
});

// ── games/four.js ──
// ── Четыре в ряд ──
// Поле 7×6, фишки падают вниз по столбцу. Четыре в ряд в любую сторону — победа.
function c4Win(b, i) {
  var who = b[i], r = i / 7 | 0, c = i % 7, D = [[0, 1], [1, 0], [1, 1], [1, -1]];
  for (var k = 0; k < 4; k++) {
    var cells = [i];
    for (var s = -1; s <= 1; s += 2) { var rr = r + D[k][0] * s, cc = c + D[k][1] * s; while (rr >= 0 && cc >= 0 && rr < 6 && cc < 7 && b[rr * 7 + cc] === who) { cells.push(rr * 7 + cc); rr += D[k][0] * s; cc += D[k][1] * s; } }
    if (cells.length >= 4) return cells;
  }
  return null;
}
function c4Drop(b, c) { for (var r = 5; r >= 0; r--) if (!b[r * 7 + c]) return r * 7 + c; return -1; }
function c4Eval(b, who) {
  var s = 0;
  for (var r = 0; r < 6; r++) for (var c = 0; c < 7; c++) {
    if (b[r * 7 + c] === who && c === 3) s += 3;
    [[0, 1], [1, 0], [1, 1], [1, -1]].forEach(function (d) {
      var mine = 0, theirs = 0;
      for (var k = 0; k < 4; k++) { var rr = r + d[0] * k, cc = c + d[1] * k; if (rr < 0 || cc < 0 || rr > 5 || cc > 6) { mine = -9; break; } var v = b[rr * 7 + cc]; if (v === who) mine++; else if (v) theirs++; }
      if (mine < 0) return;
      if (!theirs) s += mine === 3 ? 5 : mine === 2 ? 2 : 0;
      if (!mine) s -= theirs === 3 ? 6 : theirs === 2 ? 2 : 0;
    });
  }
  return s;
}
function c4Search(b, who, depth, a, z) {
  var cols = [3, 2, 4, 1, 5, 0, 6], any = false, best = -Infinity;
  for (var k = 0; k < 7; k++) {
    var i = c4Drop(b, cols[k]); if (i < 0) continue; any = true;
    b[i] = who;
    var v = c4Win(b, i) ? 1000 + depth : depth <= 1 ? c4Eval(b, who) : -c4Search(b, 3 - who, depth - 1, -z, -a);
    b[i] = 0;
    if (v > best) best = v; if (v > a) a = v; if (a >= z) break;
  }
  return any ? best : 0;
}
function c4Best(b, who, level) {
  var depth = level === 1 ? 2 : level === 2 ? 5 : 7, best = 3, bv = -Infinity, cols = [3, 2, 4, 1, 5, 0, 6];
  cols.forEach(function (c) {
    var i = c4Drop(b, c); if (i < 0) return;
    b[i] = who;
    var v = c4Win(b, i) ? 1e6 : -c4Search(b, 3 - who, depth - 1, -Infinity, Infinity);
    b[i] = 0;
    v += Math.random() * (level === 1 ? 6 : .1);
    if (v > bv) { bv = v; best = c; }
  });
  return best;
}
reg({
  id: 'four', styles: true, color: NEON.yl, name: { ru: 'Четыре в ряд', en: 'Connect Four' },
  icon: GAME_ICONS.four,
  bestText: function () { var w = DB.best['four.w'] || 0; return w ? L('wins') + ' ' + w : ''; },
  mount: function (ctx) {
    var wrap = el('div', 'pg-center'), info = el('div', 'pg-turn'), B = el('div', 'pg-c4');
    wrap.appendChild(B); wrap.appendChild(info); ctx.body.appendChild(wrap);
    var b = new Array(42).fill(0), turn = 1, mode = 'ai2', busy = false, over = false, S = 0, disc = {}, holes = [];
    var vsAI = function () { return mode !== 'pvp'; };
    var level = function () { return mode === 'ai1' ? 1 : mode === 'ai3' ? 3 : 2; };
    var COL = TH() === 'neon' ? [NEON.pk, NEON.cy] : ['#ef4054', '#f7c325'];
    var NAMES = TH() === 'neon' ? ['ckPink', 'ckCyan'] : ['c4Red', 'c4Yellow'];
    for (var i = 0; i < 42; i++) { var h = el('div', 'pg-c4h'); B.appendChild(h); holes.push(h); }
    function layout() {
      var r = ctx.body.getBoundingClientRect(), w = Math.floor(Math.min(r.width - 20, (r.height - 60) * 7 / 6, 520));
      S = w / 7; B.style.width = w + 'px'; B.style.height = S * 6 + 'px';
      holes.forEach(function (h, i) { Object.assign(h.style, { left: (i % 7) * S + S * .1 + 'px', top: (i / 7 | 0) * S + S * .1 + 'px', width: S * .8 + 'px', height: S * .8 + 'px' }); });
      for (var k in disc) place(disc[k], +k);
    }
    function discHTML(who) {
      var c = COL[who - 1];
      if (TH() === 'neon') return svg64(glow('<circle cx="32" cy="32" r="24"/><circle cx="32" cy="32" r="14"/>', c, 2.6, .18, 'neon'));
      if (ST() === 'faces') return skBall(c, 'faces');
      return svg64('<circle cx="32" cy="32" r="28" fill="' + c + '"/><circle cx="32" cy="32" r="19" fill="none" stroke="rgba(0,0,0,.15)" stroke-width="3"/><ellipse cx="24" cy="21" rx="8" ry="5" fill="#fff" opacity=".45" transform="rotate(-30 24 21)"/>');
    }
    function place(e, i) { e.style.width = e.style.height = S * .84 + 'px'; e.style.transform = 'translate(' + ((i % 7) * S + S * .08) + 'px,' + ((i / 7 | 0) * S + S * .08) + 'px)'; }
    function stats() {
      ctx.stats([[L('mode'), L('ck.' + mode)], [L('wins'), DB.best['four.w'] || 0]]);
      info.innerHTML = over ? '' : '<b>' + (vsAI() ? (turn === 1 ? L('ckYourTurn') : L('ckThinking')) : L(NAMES[turn - 1] + 'Turn')) + '</b>';
    }
    function persist() { if (!over) ctx.save({ b: b, t: turn, m: mode }); }
    function drawAll() { for (var k in disc) disc[k].remove(); disc = {}; b.forEach(function (v, i) { if (v) { var e = el('div', 'pg-c4d', discHTML(v)); place(e, i); B.appendChild(e); disc[i] = e; } }); }
    function drop(c) {
      var i = c4Drop(b, c); if (i < 0 || over) return;
      b[i] = turn;
      var e = el('div', 'pg-c4d', discHTML(turn)); e.style.transition = 'none'; place(e, c); e.style.transform = 'translate(' + (c * S + S * .08) + 'px,' + (-S) + 'px)'; B.appendChild(e); disc[i] = e;
      void e.offsetWidth; e.style.transition = 'transform ' + (.12 + (i / 7 | 0) * .05) + 's cubic-bezier(.5,0,1,1)'; place(e, i);
      vib(10);
      var w = c4Win(b, i);
      if (w) { setTimeout(function () { w.forEach(function (x) { if (disc[x]) disc[x].classList.add('win'); }); }, 350); return finish(turn); }
      if (b.every(Boolean)) return finish(0);
      turn = 3 - turn; stats(); persist();
      if (vsAI() && turn === 2) { busy = true; setTimeout(function () { if (!ctx.alive() || over) return; busy = false; drop(c4Best(b, 2, level())); }, 500); }
    }
    function finish(w) {
      over = true; ctx.clear(); stats(); vib(70);
      var title = w === 0 ? L('ckDraw') : vsAI() ? (w === 1 ? L('youWin') : L('ckAIWin')) : L(NAMES[w - 1] + 'Win');
      if (vsAI() && w === 1) { DB.best['four.w'] = (DB.best['four.w'] || 0) + 1; saveDB(); }
      setTimeout(function () { if (ctx.alive()) ctx.modal({ title: title, buttons: [{ label: L('playAgain'), primary: true, fn: function () { start(); } }, { label: L('chooseMode'), fn: pickMode }] }); }, 900);
    }
    function start(m) { mode = m || mode; b = new Array(42).fill(0); turn = 1; over = false; busy = false; drawAll(); stats(); persist(); }
    function pickMode() {
      ctx.modal({ title: L('c4Title'), text: L('c4Text'), buttons: [
        { label: L('ck.ai1'), primary: true, c: 'var(--mn)', fn: function () { start('ai1'); } },
        { label: L('ck.ai2'), primary: true, c: 'var(--yl)', fn: function () { start('ai2'); } },
        { label: L('ck.ai3'), primary: true, c: 'var(--rd)', fn: function () { start('ai3'); } },
        { label: L('ck.pvp'), primary: true, c: 'var(--cy)', fn: function () { start('pvp'); } }] });
    }
    B.addEventListener('click', function (e) {
      if (busy || over || (vsAI() && turn === 2)) return;
      var r = B.getBoundingClientRect(), c = (e.clientX - r.left) / S | 0; if (c >= 0 && c < 7) drop(c);
    });
    ctx.tools([{ ic: IC.restart, fn: function () { if (!busy) ctx.modal({ title: L('newGameQ'), buttons: [{ label: L('newGame'), primary: true, fn: pickMode }, { label: L('cancel') }] }); } }]);
    ctx.onResize(layout);
    layout();
    var sv = ctx.load();
    if (sv && sv.b) { b = sv.b; turn = sv.t; mode = sv.m; drawAll(); stats(); if (vsAI() && turn === 2) drop(c4Best(b, 2, level())); }
    else { stats(); pickMode(); }
  }
});

// ── games/gomoku.js ──
// ── Гомоку: пять в ряд на доске 15×15 ──
// Компьютер оценивает каждую свободную точку рядом с камнями: свои линии
// (атака) и линии соперника (защита) по шаблонам — пятёрка, открытая четвёрка,
// четвёрка, открытая тройка и т. д.
var GM_N = 15;
function gmLine(b, i, d, who) {
  // длина ряда через i в направлении d и сколько концов открыто
  var N = GM_N, r = i / N | 0, c = i % N, cnt = 1, open = 0;
  for (var s = -1; s <= 1; s += 2) {
    var rr = r + d[0] * s, cc = c + d[1] * s;
    while (rr >= 0 && cc >= 0 && rr < N && cc < N && b[rr * N + cc] === who) { cnt++; rr += d[0] * s; cc += d[1] * s; }
    if (rr >= 0 && cc >= 0 && rr < N && cc < N && b[rr * N + cc] === 0) open++;
  }
  return [cnt, open];
}
var GM_DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];
// окна по пять клеток через точку i: сколько своих камней и без чужих —
// так видны и сплошные, и разрывные линии (XX_XX, X_XX_)
function gmDir(b, i, d, who) {
  var N = GM_N, r = i / N | 0, c = i % N, comp = {}, n3 = 0, n2 = 0, five = false;
  for (var s = -4; s <= 0; s++) {
    var ok = true, cnt = 0, empty = [];
    for (var k = 0; k < 5; k++) {
      var rr = r + d[0] * (s + k), cc = c + d[1] * (s + k);
      if (rr < 0 || cc < 0 || rr >= N || cc >= N) { ok = false; break; }
      var v = b[rr * N + cc];
      if (v === who) cnt++; else if (v === 0) empty.push(rr * N + cc); else { ok = false; break; }
    }
    if (!ok) continue;
    if (cnt === 5) five = true; else if (cnt === 4) comp[empty[0]] = 1; else if (cnt === 3) n3++; else if (cnt === 2) n2++;
  }
  return { five: five, four: Object.keys(comp).length, n3: n3, n2: n2 };
}
function gmPointScore(b, i, who) {
  b[i] = who;
  var s = 0, fours = 0, threes = 0;
  for (var k = 0; k < 4; k++) {
    var x = gmDir(b, i, GM_DIRS[k], who);
    if (x.five) s += 1e6;
    else if (x.four >= 2) s += 1e5;
    else if (x.four === 1) { s += 1e4; fours++; }
    else if (x.n3 >= 2) { s += 5e3; threes++; }
    else if (x.n3 === 1) s += 400;
    else s += x.n2 * 25;
  }
  b[i] = 0;
  if (fours >= 2 || (fours && threes)) s += 5e4;   // вилка: две угрозы разом
  if (threes >= 2) s += 8e3;
  return s;
}
function gmWin(b, i) {
  var who = b[i];
  for (var k = 0; k < 4; k++) if (gmLine(b, i, GM_DIRS[k], who)[0] >= 5) return GM_DIRS[k];
  return null;
}
// кандидаты: свободные клетки не дальше двух от камней
function gmCand(b) {
  var N = GM_N, out = [];
  for (var i = 0; i < N * N; i++) {
    if (b[i]) continue;
    var r = i / N | 0, c = i % N, near = false;
    for (var dr = -2; dr <= 2 && !near; dr++) for (var dc = -2; dc <= 2; dc++) { var rr = r + dr, cc = c + dc; if (rr >= 0 && cc >= 0 && rr < N && cc < N && b[rr * N + cc]) { near = true; break; } }
    if (near) out.push(i);
  }
  return out;
}
// лучшая угроза, которую сторона может создать следующим ходом
function gmThreat(b, who, cand) { var m = 0; for (var k = 0; k < cand.length; k++) { var i = cand[k]; if (b[i]) continue; var s = gmPointScore(b, i, who); if (s > m) m = s; } return m; }
function gmPick(b, me, level) {
  var cand = gmCand(b);
  if (!cand.length) return 7 * GM_N + 7;
  var S = cand.map(function (i) { return { i: i, a: gmPointScore(b, i, me), d: gmPointScore(b, i, 3 - me) }; });
  var maxBy = function (list, f) { var best = null, bv = -Infinity; list.forEach(function (x) { var v = f(x) + Math.random() * .01; if (v > bv) { bv = v; best = x; } }); return best; };
  var w = S.filter(function (x) { return x.a >= 1e6; }); if (w.length) return w[0].i;
  var bl = S.filter(function (x) { return x.d >= 1e6; }); if (bl.length && (level > 1 || Math.random() < .85)) return maxBy(bl, function (x) { return x.a; }).i;
  if (level === 1) {
    // лёгкий: часто просто «неплохой» ход из первых восьми
    S.forEach(function (x) { x.s = x.a + x.d * .5; });
    var tops = S.sort(function (x, y) { return y.s - x.s; }).slice(0, 8);
    return (Math.random() < .4 ? tops[rnd(tops.length)] : tops[0]).i;
  }
  {
    var f = S.filter(function (x) { return x.a >= 5e4; }); if (f.length) return maxBy(f, function (x) { return x.a; }).i;
    var fb = S.filter(function (x) { return x.d >= 5e4; }); if (fb.length) return maxBy(fb, function (x) { return x.d + x.a * .5; }).i;
  }
  var defW = level === 1 ? .55 : .9;
  S.forEach(function (x) { x.s = x.a + x.d * defW + (level === 1 ? Math.random() * 400 : 0); });
  if (level < 3) return maxBy(S, function (x) { return x.s; }).i;
  // сложный: два полухода — мой ход, лучший ответ соперника, оценка угроз
  var top = S.sort(function (x, y) { return y.s - x.s; }).slice(0, 12), best = top[0].i, bestV = -Infinity;
  top.forEach(function (m) {
    b[m.i] = me;
    var c2 = gmCand(b);
    var replies = c2.map(function (i) { return { i: i, s: gmPointScore(b, i, 3 - me) + gmPointScore(b, i, me) * .9 }; }).sort(function (x, y) { return y.s - x.s; }).slice(0, 10);
    var worst = Infinity;
    replies.forEach(function (rp) {
      b[rp.i] = 3 - me;
      var v;
      if (gmWin(b, rp.i)) v = -1e9;
      else {
        var c3 = gmCand(b), my = gmThreat(b, me, c3), op = gmThreat(b, 3 - me, c3);
        v = (my >= 1e6 ? 5e6 : my) - op * 1.3;
      }
      b[rp.i] = 0;
      if (v < worst) worst = v;
    });
    b[m.i] = 0;
    if (worst > bestV) { bestV = worst; best = m.i; }
  });
  return best;
}
function gmBest(b, me, level) { return gmPick(b, me, level); }
reg({
  id: 'gomoku', styles: true, color: NEON.cy, name: { ru: 'Гомоку', en: 'Gomoku' },
  icon: GAME_ICONS.gomoku,
  bestText: function () { var w = DB.best['gomoku.w'] || 0; return w ? L('wins') + ' ' + w : ''; },
  mount: function (ctx) {
    var N = GM_N;
    var wrap = el('div', 'pg-center'), info = el('div', 'pg-turn'), B = el('div', 'pg-gm');
    wrap.appendChild(B); wrap.appendChild(info); ctx.body.appendChild(wrap);
    var ns = 'http://www.w3.org/2000/svg', SV = pdoc.createElementNS(ns, 'svg'); B.appendChild(SV);
    var b = new Array(N * N).fill(0), turn = 1, mode = 'ai2', last = -1, hist = [], over = false, busy = false, winLine = null, sz = 0;
    var vsAI = function () { return mode !== 'pvp'; };
    var level = function () { return mode === 'ai1' ? 1 : mode === 'ai3' ? 3 : 2; };
    var NAMES = TH() === 'neon' ? ['ckCyan', 'ckPink'] : ['ckBlack', 'ckWhite'];
    function layout() {
      var r = ctx.body.getBoundingClientRect(); sz = Math.floor(Math.min(r.width - 20, r.height - 50, 540));
      B.style.width = B.style.height = sz + 'px'; SV.setAttribute('viewBox', '0 0 ' + sz + ' ' + sz); SV.setAttribute('width', sz); SV.setAttribute('height', sz);
      draw();
    }
    function pt(i) { var st = sz / N; return [(i % N + .5) * st, ((i / N | 0) + .5) * st]; }
    function stone(i, who) {
      var p = pt(i), rr = sz / N * .43, neon = TH() === 'neon';
      if (neon) { var c = who === 1 ? NEON.cy : NEON.pk; return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + rr * .85 + '" fill="' + c + '" fill-opacity=".15" stroke="' + c + '" stroke-width="2.4" style="filter:drop-shadow(0 0 4px ' + c + ')"/>'; }
      return '<circle cx="' + p[0] + '" cy="' + (p[1] + 1.2) + '" r="' + rr + '" fill="rgba(0,0,0,.25)"/><circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + rr + '" fill="' + (ST() === 'faces' ? (who === 1 ? '#6b4a72' : '#ffe4ee') : 'url(#' + (who === 1 ? 'pgDB' : 'pgDW') + ')') + '" stroke="' + (who === 1 ? '#160f15' : '#b9a898') + '" stroke-width="1"/>' + (ST() === 'faces' ? '<g transform="translate(' + p[0] + ' ' + (p[1] + rr * .1) + ') scale(' + (rr / 26) + ')">' + face(0, 0, 1, who === 1 ? '#fff6fb' : '#3a2433') + '</g>' : '');
    }
    function draw() {
      var st = sz / N, neon = TH() === 'neon', lc = neon ? 'rgba(76,195,255,.28)' : 'rgba(80,50,40,.45)', h = '';
      for (var k = 0; k < N; k++) { var o = (k + .5) * st; h += '<path d="M' + st / 2 + ' ' + o + 'H' + (sz - st / 2) + 'M' + o + ' ' + st / 2 + 'V' + (sz - st / 2) + '" stroke="' + lc + '" stroke-width="1"/>'; }
      [[3, 3], [3, 11], [11, 3], [11, 11], [7, 7]].forEach(function (q) { var p = pt(q[0] * N + q[1]); h += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + st * .09 + '" fill="' + lc + '"/>'; });
      b.forEach(function (v, i) { if (v) h += stone(i, v); });
      if (last >= 0) { var p = pt(last); h += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + st * .12 + '" fill="' + (neon ? '#fff' : 'var(--rd)') + '"/>'; }
      if (winLine) { var a = pt(winLine[0]), z = pt(winLine[1]); h += '<path d="M' + a[0] + ' ' + a[1] + 'L' + z[0] + ' ' + z[1] + '" stroke="var(--rd)" stroke-width="' + st * .18 + '" stroke-linecap="round" opacity=".8"/>'; }
      SV.innerHTML = h;
    }
    function stats() {
      ctx.stats([[L('mode'), L('ck.' + mode)], [L('chMove'), hist.length], [L('wins'), DB.best['gomoku.w'] || 0]]);
      info.innerHTML = over ? '' : '<b>' + (vsAI() ? (turn === 1 ? L('ckYourTurn') : L('ckThinking')) : L(NAMES[turn - 1] + 'Turn')) + '</b>';
    }
    function persist() { if (!over) ctx.save({ b: b, t: turn, m: mode, h: hist }); }
    function place(i) {
      b[i] = turn; last = i; hist.push(i); vib(8);
      var d = gmWin(b, i);
      if (d) {
        // концы выигрышной линии
        var who = turn, ends = [];
        [-1, 1].forEach(function (s) { var r = i / N | 0, c = i % N; while (true) { var rr = r + d[0] * s, cc = c + d[1] * s; if (rr < 0 || cc < 0 || rr >= N || cc >= N || b[rr * N + cc] !== who) break; r = rr; c = cc; } ends.push(r * N + c); });
        winLine = ends; draw(); return finish(turn);
      }
      if (hist.length === N * N) return finish(0);
      turn = 3 - turn; draw(); stats(); persist();
      if (vsAI() && turn === 2) { busy = true; setTimeout(function () { if (!ctx.alive() || over) return; busy = false; place(gmBest(b, 2, level())); }, 350); }
    }
    function finish(w) {
      over = true; ctx.clear(); stats(); vib(70);
      var title = w === 0 ? L('ckDraw') : vsAI() ? (w === 1 ? L('youWin') : L('ckAIWin')) : L(NAMES[w - 1] + 'Win');
      if (vsAI() && w === 1) { DB.best['gomoku.w'] = (DB.best['gomoku.w'] || 0) + 1; saveDB(); }
      setTimeout(function () { if (ctx.alive()) ctx.modal({ title: title, buttons: [{ label: L('playAgain'), primary: true, fn: function () { start(); } }, { label: L('chooseMode'), fn: pickMode }] }); }, 700);
    }
    function start(m) { mode = m || mode; b = new Array(N * N).fill(0); turn = 1; last = -1; hist = []; over = false; busy = false; winLine = null; draw(); stats(); persist(); }
    function undo() {
      if (busy || !hist.length) return;
      var k = vsAI() ? Math.min(2, hist.length) : 1;
      for (var j = 0; j < k; j++) { var i = hist.pop(); b[i] = 0; turn = 3 - turn; }
      if (vsAI()) turn = 1;
      last = hist.length ? hist[hist.length - 1] : -1; over = false; winLine = null; draw(); stats(); persist();
    }
    function pickMode() {
      ctx.modal({ title: L('gmTitle'), text: L('gmText'), buttons: [
        { label: L('ck.ai1'), primary: true, c: 'var(--mn)', fn: function () { start('ai1'); } },
        { label: L('ck.ai2'), primary: true, c: 'var(--yl)', fn: function () { start('ai2'); } },
        { label: L('ck.ai3'), primary: true, c: 'var(--rd)', fn: function () { start('ai3'); } },
        { label: L('ck.pvp'), primary: true, c: 'var(--cy)', fn: function () { start('pvp'); } }] });
    }
    B.addEventListener('click', function (e) {
      if (over || busy || (vsAI() && turn === 2)) return;
      var r = B.getBoundingClientRect(), st = sz / N, c = (e.clientX - r.left) / st | 0, rr = (e.clientY - r.top) / st | 0;
      if (c < 0 || rr < 0 || c >= N || rr >= N) return;
      var i = rr * N + c; if (b[i]) return;
      place(i);
    });
    ctx.tools([{ ic: IC.undo, fn: undo }, { ic: IC.restart, fn: function () { if (!busy) ctx.modal({ title: L('newGameQ'), buttons: [{ label: L('newGame'), primary: true, fn: pickMode }, { label: L('cancel') }] }); } }]);
    ctx.onResize(layout);
    layout();
    var sv = ctx.load();
    if (sv && sv.b) { b = sv.b; turn = sv.t; mode = sv.m; hist = sv.h || []; last = hist.length ? hist[hist.length - 1] : -1; draw(); stats(); if (vsAI() && turn === 2) place(gmBest(b, 2, level())); }
    else { stats(); pickMode(); }
  }
});

// ── games/go.js ──
// ── Го 9×9 ──
// Доска с рамкой 11×11 (3 — край). Камень без дамэ снимается; самоубийство и
// простое ко запрещены. Два паса подряд — конец, счёт по площади (камни +
// окружённая пустота), белым коми 6,5. Компьютер — Монте-Карло: много случайных
// партий из каждой позиции, ходы с лучшим процентом побед исследуются чаще (UCB1).
var GO_N = 9, GO_W = 11, GO_D = [-1, 1, -11, 11];
function goEmpty() { var b = new Array(121).fill(3); for (var r = 1; r <= 9; r++) for (var c = 1; c <= 9; c++) b[r * 11 + c] = 0; return b; }
function goGroup(b, p) {
  var col = b[p], st = [p], seen = {}, libs = 0, libSeen = {}, stones = [];
  seen[p] = 1;
  while (st.length) {
    var q = st.pop(); stones.push(q);
    for (var k = 0; k < 4; k++) {
      var n = q + GO_D[k], v = b[n];
      if (v === 0) { if (!libSeen[n]) { libSeen[n] = 1; libs++; } }
      else if (v === col && !seen[n]) { seen[n] = 1; st.push(n); }
    }
  }
  return { stones: stones, libs: libs };
}
// ставит камень; null — нельзя. Возвращает новую доску, число снятых и точку ко.
function goPlay(b, p, col, ko) {
  if (b[p] !== 0 || p === ko) return null;
  var n = b.slice(), opp = 3 - col, cap = 0, capAt = -1;
  n[p] = col;
  for (var k = 0; k < 4; k++) {
    var q = p + GO_D[k];
    if (n[q] === opp) { var g = goGroup(n, q); if (!g.libs) { g.stones.forEach(function (s) { n[s] = 0; }); cap += g.stones.length; capAt = g.stones[0]; } }
  }
  if (!goGroup(n, p).libs) return null;
  // ко: съели ровно один камень одиночным камнем, оставшимся с одной свободой
  var newKo = -1;
  if (cap === 1) { var me = goGroup(n, p); if (me.stones.length === 1 && me.libs === 1) newKo = capAt; }
  return { b: n, cap: cap, ko: newKo };
}
function goEye(b, p, col) {
  for (var k = 0; k < 4; k++) { var v = b[p + GO_D[k]]; if (v !== col && v !== 3) return false; }
  return true;
}
function goScore(b) {   // площадь: [чёрные, белые]
  var s = [0, 0, 0], seen = {};
  for (var p = 12; p < 109; p++) {
    var v = b[p]; if (v === 3) continue;
    if (v) { s[v]++; continue; }
    if (seen[p]) continue;
    var st = [p], reg = [], touch = {}; seen[p] = 1;
    while (st.length) { var q = st.pop(); reg.push(q); for (var k = 0; k < 4; k++) { var n = q + GO_D[k], w = b[n]; if (w === 0 && !seen[n]) { seen[n] = 1; st.push(n); } else if (w === 1 || w === 2) touch[w] = 1; } }
    if (touch[1] && !touch[2]) s[1] += reg.length; else if (touch[2] && !touch[1]) s[2] += reg.length;
  }
  return [s[1], s[2] + 6.5];
}
function goPlayout(b, col, ko) {
  var passes = 0, moves = 0, empties = [];
  for (var p = 12; p < 109; p++) if (b[p] === 0) empties.push(p);
  b = b.slice();
  while (passes < 2 && moves < 160) {
    var played = false, n = empties.length;
    for (var t = 0; t < n; t++) {
      var j = t + rnd(n - t), p2 = empties[j]; empties[j] = empties[t]; empties[t] = p2;
      if (b[p2] !== 0 || goEye(b, p2, col)) continue;
      var r = goPlay(b, p2, col, ko); if (!r) continue;
      b = r.b; ko = r.ko; played = true;
      if (r.cap) { empties = []; for (var q = 12; q < 109; q++) if (b[q] === 0) empties.push(q); }
      else empties.splice(empties.indexOf(p2), 1);
      break;
    }
    passes = played ? 0 : passes + 1; col = 3 - col; moves++;
  }
  var sc = goScore(b); return sc[0] > sc[1] ? 1 : 2;
}
function goThink(b, col, ko, ms) {
  var cand = [];
  for (var p = 12; p < 109; p++) if (b[p] === 0 && !goEye(b, p, col)) { var r = goPlay(b, p, col, ko); if (r) cand.push({ p: p, r: r, w: 0, n: 0 }); }
  if (!cand.length) return null;
  var end = Date.now() + ms, total = 0;
  while (Date.now() < end || total < cand.length) {
    var best = null, bv = -1;
    for (var i = 0; i < cand.length; i++) {
      var c = cand[i], v = c.n ? c.w / c.n + Math.sqrt(2 * Math.log(total + 1) / c.n) : 1e9;
      if (v > bv) { bv = v; best = c; }
    }
    best.n++; total++;
    if (goPlayout(best.r.b, 3 - col, best.r.ko) === col) best.w++;
  }
  cand.sort(function (a, z) { return z.n - a.n; });
  return { p: cand[0].p, rate: cand[0].w / cand[0].n };
}
reg({
  id: 'go', styles: true, color: NEON.vi, name: { ru: 'Го 9×9', en: 'Go 9×9' },
  icon: GAME_ICONS.go,
  bestText: function () { var w = DB.best['go.w'] || 0; return w ? L('wins') + ' ' + w : ''; },
  mount: function (ctx) {
    var wrap = el('div', 'pg-center'), B = el('div', 'pg-gm pg-go'), info = el('div', 'pg-turn'), bar = el('div', 'pg-bgbar');
    wrap.appendChild(B); wrap.appendChild(info); wrap.appendChild(bar); ctx.body.appendChild(wrap);
    var b = goEmpty(), turn = 1, ko = -1, passes = 0, caps = [0, 0, 0], hist = [], mode = 'ai2', busy = false, over = false, last = -1, sz = 0, terr = null;
    var vsAI = function () { return mode !== 'pvp'; };
    var think = function () { return mode === 'ai1' ? 200 : mode === 'ai3' ? 2200 : 900; };
    var NAMES = ['goBlack', 'goWhite'];
    function layout() { var r = ctx.body.getBoundingClientRect(); sz = Math.floor(Math.min(r.width - 24, r.height - 110, 520)); B.style.width = B.style.height = sz + 'px'; draw(); }
    function pt(p) { var st = sz / 9, r = (p / 11 | 0) - 1, c = p % 11 - 1; return [(c + .5) * st, (r + .5) * st]; }
    function draw() {
      var st = sz / 9, neon = TH() === 'neon', lc = neon ? 'rgba(176,124,255,.4)' : 'rgba(80,50,40,.55)', h = '';
      for (var k = 0; k < 9; k++) { var o = (k + .5) * st; h += '<path d="M' + st / 2 + ' ' + o + 'H' + (sz - st / 2) + 'M' + o + ' ' + st / 2 + 'V' + (sz - st / 2) + '" stroke="' + lc + '" stroke-width="1.2"/>'; }
      [[2, 2], [2, 6], [6, 2], [6, 6], [4, 4]].forEach(function (q) { var p = pt((q[0] + 1) * 11 + q[1] + 1); h += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + st * .08 + '" fill="' + lc + '"/>'; });
      var d = st * .94;
      for (var p = 12; p < 109; p++) {
        var v = b[p], q = pt(p);
        if (v === 1 || v === 2) h += '<svg x="' + (q[0] - d / 2) + '" y="' + (q[1] - d / 2) + '" width="' + d + '" height="' + d + '" viewBox="0 0 64 64">' + skStone(v, ST()).replace(/^<svg[^>]*>|<\/svg>$/g, '') + '</svg>';
        if (terr && v === 0 && terr[p]) h += '<rect x="' + (q[0] - st * .14) + '" y="' + (q[1] - st * .14) + '" width="' + st * .28 + '" height="' + st * .28 + '" fill="' + (terr[p] === 1 ? (neon ? NEON.pk : '#2a2530') : (neon ? NEON.cy : '#fff')) + '" stroke="rgba(0,0,0,.4)" stroke-width=".8"/>';
      }
      if (last >= 0) { var lp = pt(last); h += '<circle cx="' + lp[0] + '" cy="' + lp[1] + '" r="' + st * .12 + '" fill="none" stroke="var(--rd)" stroke-width="2"/>'; }
      B.innerHTML = '<svg width="' + sz + '" height="' + sz + '" viewBox="0 0 ' + sz + ' ' + sz + '">' + h + '</svg>';
    }
    function stats() {
      var sc = goScore(b);
      ctx.stats([[vsAI() ? L('ckYou') : L(NAMES[0]), L('goCaps', { n: caps[1] })], [vsAI() ? L('ckAI') : L(NAMES[1]), L('goCaps', { n: caps[2] })], [L('goEst'), (sc[0] > sc[1] ? L(NAMES[0]).charAt(0) + '+' : L(NAMES[1]).charAt(0) + '+') + Math.abs(sc[0] - sc[1]).toFixed(1)]]);
      info.innerHTML = over ? '' : '<b>' + (vsAI() ? (turn === 1 ? L('goYour') : L('ckThinking')) : L(NAMES[turn - 1] + 'Turn')) + '</b>' + (passes ? ' · ' + L('goPassed') : '');
      bar.innerHTML = '';
      if (!over && (!vsAI() || turn === 1)) { var pb = el('button', 'pg-btn sm sec', L('goPass')); pb.onclick = function () { if (!busy) pass(); }; bar.appendChild(pb); }
    }
    function persist() { if (!over) ctx.save({ b: b, t: turn, ko: ko, p: passes, c: caps, m: mode, l: last }); }
    function snap() { return { b: b, t: turn, ko: ko, p: passes, c: caps.slice(), l: last }; }
    function put(p) {
      var r = goPlay(b, p, turn, ko); if (!r) return false;
      hist.push(snap());
      b = r.b; ko = r.ko; caps[turn] += r.cap; passes = 0; last = p; vib(r.cap ? 25 : 8);
      turn = 3 - turn; draw(); stats(); persist(); aiTurn();
      return true;
    }
    function pass() {
      hist.push(snap());
      passes++; last = -1; ko = -1; turn = 3 - turn; ctx.toast(L('goPassed'));
      if (passes >= 2) return finish();
      draw(); stats(); persist(); aiTurn();
    }
    function aiTurn() {
      if (!vsAI() || turn !== 2 || over) return;
      busy = true; stats();
      setTimeout(function () {
        if (!ctx.alive() || over) return;
        var sc = goScore(b);
        // человек спасовал, а белые впереди — пасуем и мы
        if (passes && sc[1] > sc[0]) { busy = false; return pass(); }
        var m = goThink(b, 2, ko, think());
        busy = false;
        if (!m || m.rate < .04) return pass();
        put(m.p);
      }, 60);
    }
    function finish() {
      over = true; ctx.clear();
      var sc = goScore(b); terr = {};
      // разметка территории для показа
      var seen = {};
      for (var p = 12; p < 109; p++) if (b[p] === 0 && !seen[p]) {
        var st = [p], reg = [], touch = {}; seen[p] = 1;
        while (st.length) { var q = st.pop(); reg.push(q); for (var k = 0; k < 4; k++) { var n = q + GO_D[k], w = b[n]; if (w === 0 && !seen[n]) { seen[n] = 1; st.push(n); } else if (w === 1 || w === 2) touch[w] = 1; } }
        var owner = touch[1] && !touch[2] ? 1 : touch[2] && !touch[1] ? 2 : 0;
        reg.forEach(function (x) { terr[x] = owner; });
      }
      draw(); stats(); vib(70);
      var w = sc[0] > sc[1] ? 1 : 2;
      if (vsAI() && w === 1) { DB.best['go.w'] = (DB.best['go.w'] || 0) + 1; saveDB(); }
      var title = vsAI() ? (w === 1 ? L('youWin') : L('ckAIWin')) : L(NAMES[w - 1] + 'Win');
      setTimeout(function () { if (ctx.alive()) ctx.modal({ title: title, html: '<div class="big">' + sc[0] + ' : ' + sc[1] + '</div><p>' + L('goScoreT') + '</p>', buttons: [{ label: L('playAgain'), primary: true, fn: function () { start(); } }, { label: L('chooseMode'), fn: pickMode }] }); }, 700);
    }
    function undo() {
      if (busy || !hist.length) return;
      var k = vsAI() ? Math.min(2, hist.length) : 1, s;
      for (var j = 0; j < k; j++) s = hist.pop();
      b = s.b; turn = s.t; ko = s.ko; passes = s.p; caps = s.c; last = s.l; over = false; terr = null;
      if (vsAI() && turn === 2 && hist.length) { s = hist.pop(); b = s.b; turn = s.t; ko = s.ko; passes = s.p; caps = s.c; last = s.l; }
      draw(); stats(); persist();
    }
    function start(m) { mode = m || mode; b = goEmpty(); turn = 1; ko = -1; passes = 0; caps = [0, 0, 0]; hist = []; over = false; busy = false; last = -1; terr = null; draw(); stats(); persist(); }
    function pickMode() {
      ctx.modal({ title: L('goTitle'), text: L('goText'), buttons: [
        { label: L('ck.ai1'), primary: true, c: 'var(--mn)', fn: function () { start('ai1'); } },
        { label: L('ck.ai2'), primary: true, c: 'var(--yl)', fn: function () { start('ai2'); } },
        { label: L('ck.ai3'), primary: true, c: 'var(--rd)', fn: function () { start('ai3'); } },
        { label: L('ck.pvp'), primary: true, c: 'var(--cy)', fn: function () { start('pvp'); } }] });
    }
    B.addEventListener('click', function (e) {
      if (over || busy || (vsAI() && turn === 2)) return;
      var r = B.getBoundingClientRect(), st = sz / 9, c = (e.clientX - r.left) / st | 0, rr = (e.clientY - r.top) / st | 0;
      if (c < 0 || rr < 0 || c > 8 || rr > 8) return;
      if (!put((rr + 1) * 11 + c + 1)) ctx.toast(L('goIllegal'));
    });
    ctx.tools([{ ic: IC.undo, fn: undo }, { ic: IC.restart, fn: function () { if (!busy) ctx.modal({ title: L('newGameQ'), buttons: [{ label: L('newGame'), primary: true, fn: pickMode }, { label: L('cancel') }] }); } }]);
    ctx.onResize(layout);
    layout();
    var sv = ctx.load();
    if (sv && sv.b) { b = sv.b; turn = sv.t; ko = sv.ko; passes = sv.p; caps = sv.c; mode = sv.m; last = sv.l; draw(); stats(); aiTurn(); }
    else { stats(); pickMode(); }
  }
});

// ── games/mill.js ──
// ── Мельница ──
// 24 точки на трёх квадратах, у каждого по 9 фишек. Сначала по очереди ставим,
// потом ходим к соседней точке; когда остаётся 3 — можно «летать» в любую.
// Три в линию — «мельница»: снимаешь фишку соперника (не из мельницы, если можно).
// Проигрыш — меньше трёх фишек или некуда ходить.
var ML_XY = [[0, 0], [3, 0], [6, 0], [1, 1], [3, 1], [5, 1], [2, 2], [3, 2], [4, 2], [0, 3], [1, 3], [2, 3], [4, 3], [5, 3], [6, 3], [2, 4], [3, 4], [4, 4], [1, 5], [3, 5], [5, 5], [0, 6], [3, 6], [6, 6]];
var ML_MILLS = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [9, 10, 11], [12, 13, 14], [15, 16, 17], [18, 19, 20], [21, 22, 23], [0, 9, 21], [3, 10, 18], [6, 11, 15], [1, 4, 7], [16, 19, 22], [8, 12, 17], [5, 13, 20], [2, 14, 23]];
var ML_ADJ = (function () {
  var a = []; for (var i = 0; i < 24; i++) a.push([]);
  ML_MILLS.forEach(function (m) { a[m[0]].push(m[1]); a[m[1]].push(m[0]); a[m[1]].push(m[2]); a[m[2]].push(m[1]); });
  return a;
})();
function mlInMill(b, i) { var v = b[i]; return v && ML_MILLS.some(function (m) { return m.indexOf(i) >= 0 && b[m[0]] === v && b[m[1]] === v && b[m[2]] === v; }); }
function mlCount(b, s) { var n = 0; for (var i = 0; i < 24; i++) if (b[i] === s) n++; return n; }
function mlRemovable(b, s) {   // фишки стороны s, которые можно снять
  var all = [], free = [];
  for (var i = 0; i < 24; i++) if (b[i] === s) { all.push(i); if (!mlInMill(b, i)) free.push(i); }
  return free.length ? free : all;
}
function mlMoves(S) {
  var b = S.b, s = S.turn, out = [], steps = [];
  if (S.hand[s] > 0) { for (var i = 0; i < 24; i++) if (!b[i]) steps.push([-1, i]); }
  else {
    var fly = mlCount(b, s) === 3;
    for (var f = 0; f < 24; f++) if (b[f] === s) {
      if (fly) { for (var t = 0; t < 24; t++) if (!b[t]) steps.push([f, t]); }
      else ML_ADJ[f].forEach(function (t2) { if (!b[t2]) steps.push([f, t2]); });
    }
  }
  steps.forEach(function (st) {
    var n = b.slice(); if (st[0] >= 0) n[st[0]] = 0; n[st[1]] = s;
    if (mlInMill(n, st[1])) mlRemovable(n, -s).forEach(function (r) { out.push({ f: st[0], t: st[1], r: r }); });
    else out.push({ f: st[0], t: st[1], r: -1 });
  });
  return out;
}
function mlApply(S, m) {
  var b = S.b.slice(), hand = { 1: S.hand[1], '-1': S.hand[-1] };
  if (m.f >= 0) b[m.f] = 0; else hand[S.turn]--;
  b[m.t] = S.turn; if (m.r >= 0) b[m.r] = 0;
  return { b: b, hand: hand, turn: -S.turn };
}
function mlLost(S) { var s = S.turn; return (S.hand[s] === 0 && mlCount(S.b, s) < 3) || !mlMoves(S).length; }
function mlEval(S, s) {
  var b = S.b, v = (mlCount(b, s) + S.hand[s] - mlCount(b, -s) - S.hand[-s]) * 100;
  ML_MILLS.forEach(function (m) { var a = 0, z = 0; m.forEach(function (i) { if (b[i] === s) a++; else if (b[i] === -s) z++; }); if (a === 3) v += 25; if (z === 3) v -= 25; if (a === 2 && !z) v += 12; if (z === 2 && !a) v -= 12; });
  return v;
}
function mlSearch(S, depth, al, be) {
  if (mlLost(S)) return -10000 - depth;
  if (!depth) return mlEval(S, S.turn);
  var ms = mlMoves(S); ms.sort(function (a, z) { return (z.r >= 0) - (a.r >= 0); });
  var best = -Infinity;
  for (var i = 0; i < ms.length; i++) {
    var v = -mlSearch(mlApply(S, ms[i]), depth - 1, -be, -al);
    if (v > best) best = v; if (v > al) al = v; if (al >= be) break;
  }
  return best;
}
function mlBest(S, level) {
  var ms = mlMoves(S);
  if (level === 1 && Math.random() < .4) return ms[rnd(ms.length)];
  var d = level === 1 ? 1 : level === 2 ? 3 : 4, best = ms[0], bv = -Infinity;
  ms.forEach(function (m) { var v = -mlSearch(mlApply(S, m), d - 1, -Infinity, Infinity) + Math.random(); if (v > bv) { bv = v; best = m; } });
  return best;
}
reg({
  id: 'mill', styles: true, color: NEON.or, name: { ru: 'Мельница', en: 'Mill' },
  icon: GAME_ICONS.mill,
  bestText: function () { var w = DB.best['mill.w'] || 0; return w ? L('wins') + ' ' + w : ''; },
  mount: function (ctx) {
    var wrap = el('div', 'pg-center'), info = el('div', 'pg-turn'), B = el('div', 'pg-ml'), hands = el('div', 'pg-turn');
    wrap.appendChild(hands); wrap.appendChild(B); wrap.appendChild(info); ctx.body.appendChild(wrap);
    var S = null, mode = 'ai2', sel = -1, pendingRemove = null, busy = false, over = false, sz = 0, last = [];
    var vsAI = function () { return mode !== 'pvp'; };
    var level = function () { return mode === 'ai1' ? 1 : mode === 'ai3' ? 3 : 2; };
    var NAMES = TH() === 'neon' ? ['ckCyan', 'ckPink'] : ['ckWhite', 'ckBlack'];   // 1 — светлые (вы), -1 — тёмные
    function layout() { var r = ctx.body.getBoundingClientRect(); sz = Math.floor(Math.min(r.width - 24, r.height - 90, 520)); B.style.width = B.style.height = sz + 'px'; draw(); }
    function xy(i) { var u = sz / 7; return [(ML_XY[i][0] + .5) * u, (ML_XY[i][1] + .5) * u]; }
    function draw() {
      if (!S) return;
      var u = sz / 7, neon = TH() === 'neon', lc = neon ? NEON.or : 'var(--frame)', h = '<svg width="' + sz + '" height="' + sz + '" viewBox="0 0 ' + sz + ' ' + sz + '">';
      var lines = '';
      [0, 1, 2].forEach(function (k) { var a = (k + .5) * u, z = (6 - k + .5) * u; lines += '<rect x="' + a + '" y="' + a + '" width="' + (z - a) + '" height="' + (z - a) + '"/>'; });
      lines += '<path d="M' + 3.5 * u + ' ' + .5 * u + 'V' + 2.5 * u + 'M' + 3.5 * u + ' ' + 4.5 * u + 'V' + 6.5 * u + 'M' + .5 * u + ' ' + 3.5 * u + 'H' + 2.5 * u + 'M' + 4.5 * u + ' ' + 3.5 * u + 'H' + 6.5 * u + '"/>';
      h += neon ? glow(lines, NEON.or, 2, 0, 'neon') : '<g fill="none" stroke="' + lc + '" stroke-width="3">' + lines + '</g>';
      var dests = sel >= 0 || (S.hand[S.turn] > 0 && !pendingRemove) ? legalNow().filter(function (m) { return m.f === sel || (sel < 0 && m.f < 0); }).map(function (m) { return m.t; }) : [];
      var rem = pendingRemove ? pendingRemove.map(function (m) { return m.r; }) : [];
      for (var i = 0; i < 24; i++) {
        var p = xy(i);
        h += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + u * .1 + '" fill="' + (neon ? 'rgba(255,154,60,.5)' : 'var(--frame)') + '"/>';
        if (dests.indexOf(i) >= 0 && (!vsAI() || S.turn === 1)) h += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + u * .2 + '" fill="var(--mn)" opacity=".7"/>';
        if (last.indexOf(i) >= 0) h += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + u * .44 + '" fill="rgba(255,200,40,.25)"/>';
      }
      h += '</svg>';
      for (var j = 0; j < 24; j++) if (S.b[j]) {
        var q = xy(j), d = u * .8;
        h += '<div class="pg-mlp' + (j === sel ? ' sel' : '') + (rem.indexOf(j) >= 0 ? ' rem' : '') + '" style="left:' + (q[0] - d / 2) + 'px;top:' + (q[1] - d / 2) + 'px;width:' + d + 'px;height:' + d + 'px">' + discSVG(S.b[j], false) + '</div>';
      }
      B.innerHTML = h;
      var me = vsAI() ? L('ckYou') : L(NAMES[0]), them = vsAI() ? L('ckAI') : L(NAMES[1]);
      hands.innerHTML = me + ': <b>' + S.hand[1] + '</b> ' + L('mlInHand') + ' · ' + them + ': <b>' + S.hand[-1] + '</b>';
      info.innerHTML = over ? '' : '<b>' + (pendingRemove ? L('mlRemove') : vsAI() ? (S.turn === 1 ? L('ckYourTurn') : L('ckThinking')) : L(NAMES[S.turn === 1 ? 0 : 1] + 'Turn')) + '</b>';
      ctx.stats([[me, mlCount(S.b, 1) + S.hand[1]], [them, mlCount(S.b, -1) + S.hand[-1]], [L('mode'), L('ck.' + mode)]]);
    }
    var legalCache = null;
    function legalNow() { return legalCache || (legalCache = mlMoves(S)); }
    function persist() { if (!over) ctx.save({ S: S, m: mode }); }
    function start(m) { mode = m || mode; S = { b: new Array(24).fill(0), hand: { 1: 9, '-1': 9 }, turn: 1 }; sel = -1; pendingRemove = null; over = false; busy = false; last = []; next(); }
    function next() {
      legalCache = null; draw(); persist();
      if (mlLost(S)) return finish(-S.turn);
      if (vsAI() && S.turn === -1) { busy = true; setTimeout(function () { if (!ctx.alive() || over) return; play(mlBest(S, level())); }, 450); }
    }
    function play(m) {
      busy = false; sel = -1; pendingRemove = null;
      last = [m.t]; if (m.f >= 0) last.push(m.f);
      if (m.r >= 0) { ctx.toast(L('mlMill')); vib(30); } else vib(8);
      S = mlApply(S, m); next();
    }
    function finish(w) {
      over = true; ctx.clear(); draw(); vib(70);
      var title = vsAI() ? (w === 1 ? L('youWin') : L('ckAIWin')) : L(NAMES[w === 1 ? 0 : 1] + 'Win');
      if (vsAI() && w === 1) { DB.best['mill.w'] = (DB.best['mill.w'] || 0) + 1; saveDB(); }
      setTimeout(function () { if (ctx.alive()) ctx.modal({ title: title, buttons: [{ label: L('playAgain'), primary: true, fn: function () { start(); } }, { label: L('chooseMode'), fn: pickMode }] }); }, 500);
    }
    function pickMode() {
      ctx.modal({ title: L('mlTitle'), text: L('mlText'), buttons: [
        { label: L('ck.ai1'), primary: true, c: 'var(--mn)', fn: function () { start('ai1'); } },
        { label: L('ck.ai2'), primary: true, c: 'var(--yl)', fn: function () { start('ai2'); } },
        { label: L('ck.ai3'), primary: true, c: 'var(--rd)', fn: function () { start('ai3'); } },
        { label: L('ck.pvp'), primary: true, c: 'var(--cy)', fn: function () { start('pvp'); } }] });
    }
    B.addEventListener('click', function (e) {
      if (!S || busy || over || (vsAI() && S.turn === -1)) return;
      var r = B.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, u = sz / 7, hit = -1;
      for (var i = 0; i < 24; i++) { var p = xy(i); if (Math.hypot(p[0] - x, p[1] - y) < u * .48) { hit = i; break; } }
      if (hit < 0) return;
      if (pendingRemove) { var mr = pendingRemove.find(function (m) { return m.r === hit; }); if (mr) play(mr); return; }
      var ms = legalNow();
      if (S.b[hit] === S.turn && S.hand[S.turn] === 0) { sel = ms.some(function (m) { return m.f === hit; }) ? hit : -1; vib(5); draw(); return; }
      var opts = ms.filter(function (m) { return m.t === hit && (S.hand[S.turn] > 0 ? m.f < 0 : m.f === sel); });
      if (!opts.length) return;
      if (opts[0].r < 0) return play(opts[0]);
      if (opts.length === 1) return play(opts[0]);
      pendingRemove = opts; ctx.toast(L('mlMill')); vib(20); draw();
    });
    ctx.tools([{ ic: IC.restart, fn: function () { if (!busy) ctx.modal({ title: L('newGameQ'), buttons: [{ label: L('newGame'), primary: true, fn: pickMode }, { label: L('cancel') }] }); } }]);
    ctx.onResize(layout);
    var sv = ctx.load();
    if (sv && sv.S) { S = sv.S; mode = sv.m; layout(); next(); }
    else { start('ai2'); layout(); pickMode(); }
  }
});

// ── games/kalah.js ──
// ── Калах (манкала) ──
// Лунки 0..5 — ваши (нижний ряд слева направо), 6 — ваш калах справа;
// 7..12 — лунки соперника (верхний ряд справа налево), 13 — его калах слева.
// Последний камень в своём калахе — ещё ход; в свою пустую лунку — забираешь
// его и камни из лунки напротив. Когда у кого-то лунки опустели, остальное
// забирает хозяин.
function khSow(s, pit, side) {
  var n = s.slice(), seeds = n[pit], i = pit, skip = side === 0 ? 13 : 6, store = side === 0 ? 6 : 13;
  n[pit] = 0;
  var path = [];
  while (seeds) { i = (i + 1) % 14; if (i === skip) continue; n[i]++; seeds--; path.push(i); }
  var again = i === store, cap = -1;
  var own = side === 0 ? (i >= 0 && i <= 5) : (i >= 7 && i <= 12);
  if (!again && own && n[i] === 1 && n[12 - i] > 0) { cap = 12 - i; n[store] += n[cap] + 1; n[cap] = 0; n[i] = 0; }
  var done = false;
  var a = n.slice(0, 6).reduce(function (x, y) { return x + y; }, 0), b = n.slice(7, 13).reduce(function (x, y) { return x + y; }, 0);
  if (!a || !b) { for (var k = 0; k < 6; k++) { n[6] += n[k]; n[k] = 0; n[13] += n[k + 7]; n[k + 7] = 0; } done = true; }
  return { s: n, again: again && !done, cap: cap, last: i, path: path, done: done };
}
function khMoves(s, side) { var o = side === 0 ? 0 : 7, m = []; for (var k = o; k < o + 6; k++) if (s[k]) m.push(k); return m; }
function khSearch(s, side, depth, alpha, beta) {
  var ms = khMoves(s, side);
  if (!ms.length || depth === 0) return (s[13] - s[6]) * (side === 1 ? 1 : -1);
  var best = -Infinity;
  for (var i = 0; i < ms.length; i++) {
    var r = khSow(s, ms[i], side), sc;
    if (r.done) sc = (r.s[13] - r.s[6]) * (side === 1 ? 1 : -1) * 100;
    else if (r.again) sc = khSearch(r.s, side, depth - 1, alpha, beta);
    else sc = -khSearch(r.s, 1 - side, depth - 1, -beta, -alpha);
    if (sc > best) best = sc;
    if (sc > alpha) alpha = sc;
    if (alpha >= beta) break;
  }
  return best;
}
function khBest(s, side, level) {
  var ms = khMoves(s, side);
  if (level === 1 && Math.random() < .4) return ms[rnd(ms.length)];
  var depth = level === 1 ? 2 : level === 2 ? 5 : 9, best = ms[0], bs = -Infinity;
  ms.forEach(function (m) {
    var r = khSow(s, m, side), sc = r.done ? (r.s[13] - r.s[6]) * (side === 1 ? 1 : -1) * 100 : r.again ? khSearch(r.s, side, depth - 1, -Infinity, Infinity) : -khSearch(r.s, 1 - side, depth - 1, -Infinity, Infinity);
    sc += Math.random() * .1;
    if (sc > bs) { bs = sc; best = m; }
  });
  return best;
}
var KH_STONES = ['#ff6aa8', '#ffb938', '#4ea3ff', '#34c98f', '#a78bfa', '#ff7a5c'];
reg({
  id: 'kalah', color: NEON.mn, name: { ru: 'Калах', en: 'Kalah' },
  icon: GAME_ICONS.kalah,
  bestText: function () { var w = DB.best['kalah.w'] || 0; return w ? L('wins') + ' ' + w : ''; },
  mount: function (ctx) {
    var wrap = el('div', 'pg-center'), info = el('div', 'pg-turn'), B = el('div', 'pg-kh');
    wrap.appendChild(info); wrap.appendChild(B); ctx.body.appendChild(wrap);
    var s = [], turn = 0, mode = 'ai2', busy = false, over = false, pits = [];
    var vsAI = function () { return mode !== 'pvp'; };
    var level = function () { return mode === 'ai1' ? 1 : mode === 'ai3' ? 3 : 2; };
    var NAMES = TH() === 'neon' ? ['ckCyan', 'ckPink'] : ['khBottom', 'khTop'];
    for (var i = 0; i < 14; i++) { var p = el('div', 'pg-pit' + (i === 6 || i === 13 ? ' store' : '')); p.dataset.i = i; B.appendChild(p); pits.push(p); }
    function layout() {
      var r = ctx.body.getBoundingClientRect();
      var W = Math.min(r.width - 16, 600), cell = W / 8.2, ph = cell * 1.3, g = cell * .1;
      B.style.width = W + 'px'; B.style.height = (ph * 2 + g * 3) + 'px';
      pits.forEach(function (p, i) {
        var x, y, w = cell - g, h = ph;
        if (i === 13) { x = g; y = g; h = ph * 2 + g; }
        else if (i === 6) { x = W - cell; y = g; h = ph * 2 + g; }
        else if (i < 6) { x = cell * (i + 1) + g / 2; y = ph + g * 2; }
        else { x = cell * (13 - i) + g / 2; y = g; }
        Object.assign(p.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
      });
      B.style.setProperty('--st', Math.max(7, cell * .17) + 'px');
      draw();
    }
    // камни раскладываем по псевдослучайным, но постоянным местам
    function stones(n, store) {
      var out = '', show = Math.min(n, store ? 30 : 14);
      for (var k = 0; k < show; k++) {
        var a = k * 2.399, rr = Math.sqrt(k + .5) / Math.sqrt(show + .5) * 34;
        out += '<i style="left:' + (50 + Math.cos(a) * rr * (store ? .8 : 1)).toFixed(1) + '%;top:' + (50 + Math.sin(a) * rr * (store ? 1.6 : 1)).toFixed(1) + '%;--c:' + KH_STONES[k % 6] + '"></i>';
      }
      return out + '<b>' + n + '</b>';
    }
    function draw(hi) {
      if (!s.length) return;
      pits.forEach(function (p, i) {
        p.innerHTML = stones(s[i], i === 6 || i === 13);
        var mine = turn === 0 ? i < 6 : (i >= 7 && i <= 12);
        p.classList.toggle('can', !busy && !over && s[i] > 0 && mine && (turn === 0 || !vsAI()) && i !== 6 && i !== 13);
        p.classList.toggle('hi', i === hi);
      });
    }
    function stats() {
      ctx.stats([[vsAI() ? L('ckYou') : L(NAMES[0]), s[6] || 0], [vsAI() ? L('ckAI') : L(NAMES[1]), s[13] || 0], [L('mode'), L('ck.' + mode)]]);
      info.innerHTML = over ? '' : '<b>' + (vsAI() ? (turn === 0 ? L('ckYourTurn') : L('ckThinking')) : L(NAMES[turn] + 'Turn')) + '</b>';
    }
    function persist() { if (!over) ctx.save({ s: s, t: turn, m: mode }); }
    async function play(pit) {
      busy = true; draw();
      var r = khSow(s, pit, turn), cur = s.slice();
      cur[pit] = 0; s = cur; draw(pit);
      for (var k = 0; k < r.path.length; k++) {
        await wait(110); if (!ctx.alive()) return;
        s[r.path[k]]++; draw(r.path[k]); vib(4);
      }
      await wait(200); if (!ctx.alive()) return;
      s = r.s;
      if (r.cap >= 0) { ctx.toast(L('khCapture')); vib(25); }
      draw(); busy = false;
      if (r.done) return finish();
      if (r.again) ctx.toast(L('khAgain')); else turn = 1 - turn;
      stats(); draw(); persist();
      if (vsAI() && turn === 1) setTimeout(ai, 450);
    }
    function ai() { if (!ctx.alive() || over) return; play(khBest(s, 1, level())); }
    function finish() {
      over = true; ctx.clear(); stats(); draw();
      var a = s[6], b = s[13], title;
      if (a === b) title = L('ckDraw');
      else if (vsAI()) { title = a > b ? L('youWin') : L('ckAIWin'); if (a > b) { DB.best['kalah.w'] = (DB.best['kalah.w'] || 0) + 1; saveDB(); } }
      else title = L(NAMES[a > b ? 0 : 1] + 'Win');
      vib(70);
      setTimeout(function () { if (ctx.alive()) ctx.modal({ title: title, html: '<div class="big">' + a + ' : ' + b + '</div>', buttons: [{ label: L('playAgain'), primary: true, fn: function () { start(); } }, { label: L('chooseMode'), fn: pickMode }] }); }, 400);
    }
    function start(m) {
      mode = m || mode; s = [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0]; turn = 0; over = false; busy = false;
      stats(); draw(); persist();
    }
    function pickMode() {
      ctx.modal({ title: L('khTitle'), text: L('khText'), lock: !s.length, buttons: [
        { label: L('ck.ai1'), primary: true, c: 'var(--mn)', fn: function () { start('ai1'); } },
        { label: L('ck.ai2'), primary: true, c: 'var(--yl)', fn: function () { start('ai2'); } },
        { label: L('ck.ai3'), primary: true, c: 'var(--rd)', fn: function () { start('ai3'); } },
        { label: L('ck.pvp'), primary: true, c: 'var(--cy)', fn: function () { start('pvp'); } }] });
    }
    B.addEventListener('click', function (e) {
      var p = e.target.closest('.pg-pit'); if (!p || busy || over) return;
      var i = +p.dataset.i;
      if (vsAI() && turn === 1) return;
      var mine = turn === 0 ? i < 6 : (i >= 7 && i <= 12);
      if (mine && s[i]) play(i);
    });
    ctx.tools([{ ic: IC.restart, fn: function () { if (!busy) ctx.modal({ title: L('newGameQ'), buttons: [{ label: L('newGame'), primary: true, fn: pickMode }, { label: L('cancel') }] }); } }]);
    ctx.onResize(layout);
    var sv = ctx.load();
    if (sv && sv.s) { s = sv.s; turn = sv.t; mode = sv.m; layout(); stats(); if (vsAI() && turn === 1) setTimeout(ai, 450); }
    else { layout(); stats(); pickMode(); }
  }
});

if (document.body) boot(); else document.addEventListener("DOMContentLoaded", boot, { once: true });
})("st");
