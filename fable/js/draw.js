'use strict';
/* ===== 연필 그림 도구 — 모든 그림은 코드로 그린다 ===== */
const INK = '#34322e', PAPER = '#faf6ea', GRAY = '#8f8b83', SHADE = 'rgba(52,50,46,.16)';
const SC = 2; // 선명하게 보이도록 2배로 그린다

class Pen {
  constructor(ctx, seed, j) { this.c = ctx; this.r = mulberry(seed | 0); this.j = j === undefined ? 0.8 : j; this.col = INK; this.w = 1.3; }
  jit() { return (this.r() - 0.5) * 2 * this.j; }
  _tr(pts, close) { const c = this.c; c.beginPath(); for (let i = 0; i < pts.length; i++) { const x = pts[i][0] + this.jit(), y = pts[i][1] + this.jit(); i ? c.lineTo(x, y) : c.moveTo(x, y); } if (close) c.closePath(); }
  stroke(pts, close) {
    const c = this.c; c.strokeStyle = this.col; c.lineWidth = this.w; c.lineCap = 'round'; c.lineJoin = 'round';
    c.globalAlpha = 0.9; this._tr(pts, close); c.stroke();
    c.globalAlpha = 0.35; this._tr(pts, close); c.stroke(); c.globalAlpha = 1;
  }
  line(x1, y1, x2, y2) { this.stroke([[x1, y1], [(x1 + x2) / 2, (y1 + y2) / 2], [x2, y2]]); }
  fill(pts, col) { const c = this.c; c.fillStyle = col || PAPER; this._tr(pts, true); c.fill(); }
  shape(pts, fill) { if (fill !== null) this.fill(pts, fill); this.stroke(pts, true); }
  _bl(P) { const c = this.c, n = P.length; c.beginPath(); c.moveTo((P[n - 1][0] + P[0][0]) / 2, (P[n - 1][1] + P[0][1]) / 2); for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; c.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); } c.closePath(); }
  blob(pts, fill) {
    const c = this.c, P = pts.map(p => [p[0] + this.jit(), p[1] + this.jit()]);
    if (fill !== null) { c.fillStyle = fill || PAPER; this._bl(P); c.fill(); }
    c.strokeStyle = this.col; c.lineWidth = this.w; c.lineJoin = 'round'; c.globalAlpha = 0.9; this._bl(P); c.stroke();
    c.globalAlpha = 0.3; this._bl(P.map(p => [p[0] + this.jit(), p[1] + this.jit()])); c.stroke(); c.globalAlpha = 1;
  }
  circ(cx, cy, rx, ry, fill) { const pts = [], n = 9; if (ry === undefined) ry = rx; for (let i = 0; i < n; i++) { const a = i / n * 6.2832; pts.push([cx + Math.cos(a) * rx * 1.08, cy + Math.sin(a) * ry * 1.08]); } this.blob(pts, fill); }
  /* 빗금: 다각형 안을 사선으로 칠한다 */
  hatch(pts, gap, alpha, col) {
    const c = this.c; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    pts.forEach(p => { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); });
    c.save(); c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.clip();
    c.strokeStyle = col || this.col; c.lineWidth = 1; c.globalAlpha = alpha || 0.5; const h = y1 - y0; c.beginPath();
    for (let x = x0 - h; x < x1; x += gap || 3) { c.moveTo(x + this.jit(), y1); c.lineTo(x + h + this.jit(), y0); }
    c.stroke(); c.restore(); c.globalAlpha = 1;
  }
  rectPts(x, y, w, h) { return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]; }
  dot(x, y, r) { const c = this.c; c.fillStyle = this.col; c.beginPath(); c.arc(x, y, r || 1, 0, 6.3); c.fill(); }
  ink(col, w) { this.col = col || INK; this.w = w || 1.3; return this; }
}

/* ---------- 아이템 아이콘 (40x40) : 아이템마다 하나씩 ---------- */
const HANDLE = p => { p.w = 2.2; p.line(9, 33, 27, 11); p.w = 1.3; };
const IC = {
  wood(p) { p.shape([[7, 23], [27, 11], [34, 17], [13, 30]]); p.circ(10, 26.5, 3.6, 4.6); p.circ(10, 26.5, 1.3, 1.8, null); p.line(15, 21, 27, 14); p.line(18, 24, 30, 17); },
  stone(p) { const s = [[7, 28], [10, 16], [20, 10], [31, 14], [34, 27], [22, 32]]; p.shape(s); p.line(20, 10, 19, 20); p.line(19, 20, 34, 27); p.line(19, 20, 7, 28); p.hatch([[19, 20], [34, 27], [22, 32], [7, 28]], 3, 0.4); },
  ore(p) { const s = [[6, 29], [9, 15], [19, 8], [31, 12], [35, 26], [23, 33]]; p.shape(s); p.hatch(s, 4, 0.25); [[14, 17], [24, 15], [20, 25], [29, 23]].forEach(([x, y]) => p.shape([[x, y - 4], [x + 3, y], [x, y + 4], [x - 3, y]], INK)); },
  ingot(p) { p.shape([[8, 20], [24, 14], [33, 18], [17, 25]]); p.shape([[8, 20], [17, 25], [17, 31], [8, 26]]); p.shape([[17, 25], [33, 18], [33, 24], [17, 31]]); p.hatch([[17, 25], [33, 18], [33, 24], [17, 31]], 2.5, 0.6); p.line(13, 20, 24, 16); },
  plank(p) { p.shape([[5, 22], [28, 10], [35, 13], [12, 26]]); p.shape([[5, 28], [28, 16], [35, 19], [12, 32]]); p.line(10, 23, 27, 14); p.line(11, 29, 30, 19); p.line(5, 22, 5, 28); p.line(35, 13, 35, 19); p.dot(30, 13, 0.9); p.dot(9, 27, 0.9); },
  wheat(p) { p.line(20, 37, 20, 12); p.line(20, 30, 12, 24); p.line(20, 27, 28, 21); for (let i = 0; i < 4; i++) { const y = 20 - i * 4.5; p.circ(16.5, y, 2.6, 3.4); p.circ(23.5, y - 2, 2.6, 3.4); } p.circ(20, 5, 2.4, 3.4); },
  bread(p) { p.circ(20, 22, 14, 9); [[12, 17, 15, 25], [18, 15, 21, 25], [24, 16, 27, 25]].forEach(a => p.line(a[0], a[1], a[2], a[3])); p.hatch([[7, 24], [33, 24], [30, 32], [10, 32]], 3, 0.4); },
  herb(p) { p.line(20, 36, 20, 20); p.blob([[20, 20], [13, 12], [16, 4], [22, 11]]); p.blob([[19, 25], [9, 24], [5, 17], [14, 19]]); p.blob([[21, 26], [31, 24], [35, 17], [26, 19]]); p.line(20, 19, 17, 8); p.line(18, 24, 9, 20); p.line(22, 25, 31, 20); },
  potion(p) { p.circ(20, 25, 10, 9.5); p.shape([[16.5, 7], [23.5, 7], [23.5, 16], [16.5, 16]]); p.shape([[15.5, 4], [24.5, 4], [24.5, 8], [15.5, 8]], INK); p.hatch([[10, 25], [30, 25], [28, 33], [20, 36], [12, 33]], 2.5, 0.6); p.line(11, 25, 29, 25); },
  meat(p) { p.blob([[10, 14], [20, 7], [30, 12], [31, 22], [22, 27], [12, 24]]); p.hatch([[10, 14], [20, 7], [30, 12], [31, 22], [22, 27], [12, 24]], 4, 0.3); p.w = 2.4; p.line(14, 25, 8, 32); p.w = 1.3; p.circ(6, 32, 2.2); p.circ(9, 35, 2.2); p.circ(22, 16, 3, 3, null); },
  hide(p) { const s = [[12, 6], [20, 9], [28, 6], [27, 14], [34, 17], [28, 21], [31, 33], [23, 29], [20, 34], [17, 29], [9, 33], [12, 21], [6, 17], [13, 14]]; p.shape(s); p.hatch(s, 5, 0.3); p.line(20, 12, 20, 27); },
  fang(p) { p.blob([[13, 8], [26, 8], [27, 16], [20, 34], [17, 22]]); p.hatch([[13, 8], [26, 8], [26, 12], [13, 12]], 2, 0.6); },
  axe(p) { HANDLE(p); const s = [[21, 9], [27, 4], [36, 10], [36, 20], [29, 19], [25, 15]]; p.shape(s); p.hatch([[29, 6], [36, 10], [36, 20], [31, 18]], 2.5, 0.6); },
  pickaxe(p) { HANDLE(p); const s = [[11, 7], [22, 5], [31, 10], [35, 19], [36, 27], [31, 21], [26, 14], [19, 10]]; p.shape(s, INK); },
  hammer(p) { HANDLE(p); const s = [[18, 10], [25, 3], [36, 13], [29, 20]]; p.shape(s); p.hatch(s, 2.5, 0.65); },
  flint(p) { p.shape([[6, 30], [10, 19], [19, 16], [24, 24], [18, 33]]); p.hatch([[6, 30], [10, 19], [19, 16], [24, 24], [18, 33]], 3, 0.5); p.shape([[22, 16], [31, 8], [35, 12], [26, 20]], INK); [[25, 27, 30, 30], [27, 23, 34, 23], [22, 29, 25, 35]].forEach(a => p.line(a[0], a[1], a[2], a[3])); },
  club(p) { p.blob([[8, 31], [10, 34], [24, 24], [35, 12], [31, 5], [24, 8], [16, 20]]); p.dot(28, 11, 1.2); p.dot(24, 16, 1); p.line(12, 29, 14, 31); },
  sword(p) { p.shape([[14, 24], [31, 4], [35, 5], [34, 9], [17, 27]]); p.line(16, 25, 33, 6); p.w = 2.2; p.line(10, 20, 20, 30); p.line(14, 27, 9, 33); p.w = 1.3; p.dot(8, 34, 1.8); },
  strawhat(p) { p.circ(20, 26, 16, 5.5); p.shape([[10, 25], [20, 8], [30, 25]]); for (let i = 0; i < 4; i++) p.line(13 + i * 4.6, 24, 20, 9); p.line(12, 21, 28, 21); },
  helm(p) { const s = [[8, 26], [9, 15], [15, 8], [25, 8], [31, 15], [32, 26]]; p.shape(s); p.hatch([[20, 8], [25, 8], [31, 15], [32, 26], [20, 26]], 2.5, 0.5); p.shape([[6, 26], [34, 26], [34, 30], [6, 30]]); p.shape([[18, 26], [22, 26], [22, 35], [18, 35]]); p.line(20, 8, 20, 4); },
  cloth(p) { const s = [[13, 8], [27, 8], [36, 16], [31, 21], [28, 18], [28, 33], [12, 33], [12, 18], [9, 21], [4, 16]]; p.shape(s); p.line(13, 8, 20, 17); p.line(27, 8, 20, 17); p.line(20, 17, 24, 33); p.line(20, 20, 26, 23); },
  leather(p) { const s = [[11, 7], [16, 9], [24, 9], [29, 7], [33, 15], [29, 18], [29, 33], [11, 33], [11, 18], [7, 15]]; p.shape(s); p.hatch(s, 3, 0.45); p.line(20, 10, 20, 33); [14, 20, 26].forEach(y => { p.line(17, y, 23, y); }); p.line(11, 27, 29, 27); },
  shield(p) { p.circ(20, 20, 14); p.circ(20, 20, 4, 4, INK); p.line(11, 9, 11, 31); p.line(29, 9, 29, 31); p.hatch([[6, 20], [34, 20], [28, 33], [12, 33]], 3.5, 0.3); },
  shoes(p) { p.blob([[6, 27], [12, 20], [26, 20], [35, 25], [33, 31], [10, 32]]); [14, 19, 24, 29].forEach(x => p.line(x, 21, x - 2, 31)); p.line(8, 26, 34, 27); p.line(12, 20, 17, 13); p.line(26, 20, 17, 13); },
  boots(p) { const s = [[12, 5], [23, 5], [23, 23], [34, 27], [34, 34], [11, 34]]; p.shape(s); p.hatch(s, 3, 0.45); p.line(11, 30, 34, 30); p.line(12, 10, 23, 10); },
  moonflower(p) {
    p.ink('#3c7a4a'); p.line(20, 37, 20, 22); p.blob([[20, 31], [11, 29], [9, 23], [16, 26]], 'rgba(60,122,74,.2)');
    p.ink('#2f6fd6'); for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283 - 1.57, x = 20 + Math.cos(a) * 8, y = 14 + Math.sin(a) * 8; p.circ(x, y, 4.6, 4.6, 'rgba(47,111,214,.25)'); }
    p.ink('#d49a0e'); p.circ(20, 14, 3, 3, 'rgba(212,154,14,.6)'); p.ink();
  },
  gold(p) { p.ink('#b8830a'); const s = [[7, 27], [11, 16], [19, 12], [25, 15], [32, 13], [35, 25], [26, 32], [14, 32]]; p.blob(s, 'rgba(232,180,40,.35)'); p.hatch(s, 3, 0.6, '#d49a0e'); p.line(19, 12, 20, 22); p.line(20, 22, 32, 24); [[30, 6], [8, 9]].forEach(([x, y]) => { p.line(x - 3, y, x + 3, y); p.line(x, y - 3, x, y + 3); }); p.ink(); },
  starsword(p) {
    p.ink('#1f8fb8'); const s = [[14, 24], [31, 4], [35, 5], [34, 9], [17, 27]]; p.shape(s, 'rgba(31,143,184,.22)'); p.hatch(s, 2.5, 0.6, '#1f8fb8'); p.line(16, 25, 33, 6);
    p.ink('#d49a0e', 2.2); p.line(10, 20, 20, 30); p.ink(INK, 2.2); p.line(14, 27, 9, 33); p.ink('#d49a0e'); p.dot(8, 34, 2);
    [[27, 22], [9, 9]].forEach(([x, y]) => { p.line(x - 4, y, x + 4, y); p.line(x, y - 4, x, y + 4); }); p.ink();
  },
  whitefang(p) { p.ink(GRAY); p.stroke([[6, 6], [13, 13], [20, 15], [27, 13], [34, 6]]); p.ink('#c8372d'); p.blob([[14, 14], [26, 14], [27, 21], [20, 36], [17, 25]], 'rgba(200,55,45,.15)'); p.hatch([[14, 14], [26, 14], [26, 18], [14, 18]], 2, 0.8, '#c8372d'); p.ink(); },
  amulet(p) { p.ink(GRAY); p.line(20, 3, 20, 9); p.ink('#7b49c9'); const s = [[12, 9], [28, 9], [28, 35], [12, 35]]; p.shape(s, 'rgba(123,73,201,.16)'); p.circ(20, 17, 4, 4, null); p.line(16, 24, 24, 24); p.line(20, 24, 20, 32); p.line(16, 29, 24, 29); p.ink(); },
  parcel(p) { p.blob([[7, 30], [9, 18], [20, 14], [31, 18], [33, 30], [20, 35]]); p.blob([[16, 14], [12, 6], [19, 9]]); p.blob([[24, 14], [28, 6], [21, 9]]); p.line(20, 14, 14, 30); p.line(20, 14, 27, 30); p.hatch([[20, 25], [33, 25], [33, 34], [20, 35]], 3, 0.35); },
  coin(p) { p.circ(20, 20, 13); p.shape([[16, 16], [24, 16], [24, 24], [16, 24]]); p.hatch([[20, 7], [33, 20], [20, 33]], 3, 0.3); },
};
const _iconCache = {};
function iconCanvas(id) {
  if (_iconCache[id]) return _iconCache[id];
  const c = document.createElement('canvas'); c.width = c.height = 40 * SC; const x = c.getContext('2d'); x.scale(SC, SC);
  (IC[id] || IC.parcel)(new Pen(x, hashStr(id), 0.5));
  return _iconCache[id] = c;
}
const _iconURL = {};
function iconURL(id) { return _iconURL[id] || (_iconURL[id] = iconCanvas(id).toDataURL()); }
function iconImg(id, sz) { return `<img class="ic" src="${iconURL(id)}" width="${sz || 32}" height="${sz || 32}" alt="">`; }

/* ---------- 스프라이트 캐시 ---------- */
const _spr = {};
function spr(key, w, h, fn) {
  let c = _spr[key];
  if (!c) { c = _spr[key] = document.createElement('canvas'); c.width = w * SC; c.height = h * SC; const x = c.getContext('2d'); x.scale(SC, SC); fn(x, new Pen(x, hashStr(key))); c._w = w; c._h = h; }
  return c;
}
function clearSpr(prefix) { for (const k in _spr) if (k.startsWith(prefix)) delete _spr[k]; }

/* ---------- 땅 ---------- */
function drawGround(ctx, area) {
  const T = TILES[area];
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, CW, CH);
  ctx.strokeStyle = 'rgba(90,110,150,.13)'; ctx.lineWidth = 1; ctx.beginPath();
  for (let y = 20; y < CH; y += 20) { ctx.moveTo(0, y + .5); ctx.lineTo(CW, y + .5); } ctx.stroke();
  const at = (x, y) => (T[y] || [])[x];
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const t = T[y][x], p = new Pen(ctx, hashStr(area + x + '_' + y)), X = x * TS, Y = y * TS, r = p.r;
    if (t === '.') { const n = 1 + Math.floor(r() * 3); ctx.globalAlpha = .55; for (let i = 0; i < n; i++) { const gx = X + 5 + r() * 30, gy = Y + 8 + r() * 28; p.ink(GRAY, 1); p.stroke([[gx - 2, gy - 4], [gx, gy], [gx + 3, gy - 5]]); } ctx.globalAlpha = 1; }
    else if (t === ',' || t === 'f') {
      ctx.fillStyle = t === ',' ? 'rgba(120,105,80,.11)' : 'rgba(90,75,50,.16)'; ctx.fillRect(X, Y, TS, TS);
      if (t === ',') { p.ink(GRAY, 1); for (let i = 0; i < 2; i++) p.dot(X + 4 + r() * 32, Y + 4 + r() * 32, .9); }
      else { p.ink(GRAY, 1); for (let i = 0; i < 3; i++) p.line(X + 2, Y + 8 + i * 12, X + 38, Y + 9 + i * 12); }
      p.ink(GRAY, 1.1);
      if (at(x, y - 1) !== t) p.line(X, Y, X + TS, Y); if (at(x, y + 1) !== t && y < MH - 1) p.line(X, Y + TS, X + TS, Y + TS);
      if (at(x - 1, y) !== t && x > 0) p.line(X, Y, X, Y + TS); if (at(x + 1, y) !== t && x < MW - 1) p.line(X + TS, Y, X + TS, Y + TS);
    }
    else if (t === '~') {
      ctx.fillStyle = 'rgba(70,80,100,.13)'; ctx.fillRect(X, Y, TS, TS); p.ink(GRAY, 1.1);
      for (let i = 0; i < 2; i++) { const wy = Y + 10 + i * 18 + r() * 4, wx = X + r() * 8; p.stroke([[wx, wy], [wx + 6, wy - 3], [wx + 12, wy], [wx + 18, wy - 3], [wx + 24, wy]]); }
      p.ink(INK, 1.3); if (at(x - 1, y) !== '~' && x > 0) p.line(X, Y, X, Y + TS); if (at(x + 1, y) !== '~' && x < MW - 1) p.line(X + TS, Y, X + TS, Y + TS);
      if (at(x, y - 1) !== '~' && y > 0) p.line(X, Y, X + TS, Y); if (at(x, y + 1) !== '~' && y < MH - 1) p.line(X, Y + TS, X + TS, Y + TS);
    }
    else if (t === '#') {
      ctx.fillStyle = 'rgba(52,50,46,.13)'; ctx.fillRect(X, Y, TS, TS);
      p.hatch(p.rectPts(X, Y, TS, TS), 5, .28);
      p.blob([[X + 4, Y + 30], [X + 8, Y + 10], [X + 22, Y + 4], [X + 35, Y + 14], [X + 36, Y + 32], [X + 20, Y + 37]], 'rgba(250,246,234,.75)');
      p.line(X + 20, Y + 6, X + 18, Y + 22); p.line(X + 18, Y + 22, X + 34, Y + 30);
    }
    else if (t === 'T') {
      for (let i = 0; i < 2; i++) { const cx = X + 11 + i * 17 + r() * 4, cy = Y + 14 + (i ? 10 : 0) + r() * 4; p.ink(INK, 1.2); p.line(cx, cy + 8, cx, cy + 17); p.circ(cx, cy, 11, 11, '#e9e5d8'); p.hatch([[cx - 2, cy - 10], [cx + 11, cy - 4], [cx + 9, cy + 10], [cx - 4, cy + 10]], 3, .35); }
    }
    else if (t === '=') {
      p.ink(INK, 1.3); const horiz = (y === 0 || y === MH - 1);
      if (horiz) { p.line(X, Y + 16, X + TS, Y + 16); p.line(X, Y + 25, X + TS, Y + 25); p.shape([[X + 17, Y + 9], [X + 23, Y + 9], [X + 23, Y + 32], [X + 17, Y + 32]]); }
      else { p.line(X + 16, Y, X + 16, Y + TS); p.line(X + 24, Y, X + 24, Y + TS); p.shape([[X + 12, Y + 16], [X + 28, Y + 16], [X + 28, Y + 22], [X + 12, Y + 22]]); }
    }
  }
}

/* ---------- 사물 (56x64 캔버스, 타일 원점은 (8,22)) ---------- */
const OBJ_OX = 8, OBJ_OY = 22;
const OBJD = {
  tree(c, p) { p.shape([[17, 24], [23, 24], [24, 37], [16, 37]]); p.hatch([[20, 24], [23, 24], [24, 37], [20, 37]], 2, .6); const s = [[20, -13], [31, -8], [36, 4], [33, 18], [22, 25], [9, 22], [3, 10], [7, -5]]; p.blob(s, '#f1eee2'); p.hatch([[22, -8], [36, 0], [34, 20], [20, 25], [24, 8]], 3.2, .4); p.ink(GRAY, 1); p.stroke([[10, 4], [14, -2], [19, 2]]); p.stroke([[12, 14], [17, 9], [22, 13]]); p.stroke([[20, -4], [25, -8], [29, -3]]); },
  stump(c, p) { p.shape([[13, 24], [27, 24], [29, 36], [11, 36]]); p.circ(20, 24, 7.5, 3.5); p.circ(20, 24, 3.5, 1.6, null); p.hatch([[20, 27], [28, 27], [29, 36], [20, 36]], 2.5, .5); },
  rock(c, p) { const s = [[4, 34], [8, 16], [20, 8], [32, 13], [36, 33], [22, 38]]; p.blob(s, '#f3f0e5'); p.line(20, 9, 18, 23); p.line(18, 23, 35, 31); p.line(18, 23, 5, 33); p.hatch([[18, 23], [35, 31], [22, 38], [5, 33]], 3.2, .4); },
  ore(c, p) { OBJD.rock(c, p); [[12, 18], [25, 15], [27, 27], [13, 29]].forEach(([x, y]) => p.shape([[x, y - 4.5], [x + 3.5, y], [x, y + 4.5], [x - 3.5, y]], INK)); p.line(31, 4, 31, 10); p.line(28, 7, 34, 7); },
  herb(c, p) { c.save(); c.translate(2, 6); c.scale(.9, .85); IC.herb(p); c.restore(); },
  wheat(c, p) { [[9, 0], [20, -3], [31, 1]].forEach(([x, dy]) => { p.line(x, 38, x, 12 + dy); for (let i = 0; i < 3; i++) { p.circ(x - 2.6, 16 + dy + i * 4.5, 2, 2.8); p.circ(x + 2.6, 14 + dy + i * 4.5, 2, 2.8); } p.circ(x, 9 + dy, 2, 2.8); }); },
  stubble(c, p) { p.ink(GRAY, 1); [[9, 34], [20, 33], [31, 35]].forEach(([x, y]) => { p.line(x, y, x - 1, y - 5); p.line(x + 3, y, x + 4, y - 4); }); },
  moon(c, p) { c.save(); c.translate(2, 2); c.scale(.9, .9); IC.moonflower(p); c.restore(); },
  well(c, p) { p.line(6, 26, 6, -4); p.line(34, 26, 34, -4); p.shape([[1, -4], [20, -14], [39, -4]]); p.hatch([[1, -4], [20, -14], [39, -4]], 3, .5); p.line(20, -4, 20, 12); p.shape([[16, 12], [24, 12], [23, 19], [17, 19]]); p.blob([[2, 30], [4, 21], [20, 18], [36, 21], [38, 30], [36, 37], [20, 39], [4, 37]], '#f3f0e5'); p.circ(20, 25, 14, 4.5, 'rgba(52,50,46,.5)'); [[10, 32], [20, 34], [30, 32]].forEach(([x, y]) => p.line(x, y - 3, x, y + 3)); },
  board(c, p) { p.w = 2; p.line(7, 38, 7, 4); p.line(33, 38, 33, 4); p.w = 1.3; p.shape([[2, 2], [38, 2], [38, 26], [2, 26]]); p.shape([[6, 6], [17, 6], [17, 16], [6, 16]]); p.shape([[21, 8], [34, 8], [34, 22], [21, 22]]); p.ink(GRAY, 1); p.line(8, 9, 15, 9); p.line(8, 12, 14, 12); p.line(23, 12, 32, 12); p.line(23, 15, 31, 15); p.line(23, 18, 29, 18); },
};
function objSprite(o, boil) {
  const t = o._st || o.t;
  return spr('o|' + t + '|' + (o.v || 0) + '|' + boil, 56, 64, (c, p) => { c.translate(OBJ_OX, OBJ_OY); OBJD[t](c, p); });
}

/* ---------- 건물 ---------- */
const B_OX = 10, B_OY = 26;
function bldSprite(bid, st, boil) {
  const b = BLDS[bid], W = b.w * TS, H = b.h * TS;
  return spr('b|' + bid + '|' + st + '|' + boil, W + 20, H + 30, (c, p) => {
    c.translate(B_OX, B_OY);
    const sign = id => { p.line(W - 30, 36, W - 30, 40); p.shape([[W - 42, 40], [W - 18, 40], [W - 18, 62], [W - 42, 62]]); c.save(); c.translate(W - 41, 40.5); c.scale(.55, .55); IC[id](new Pen(c, 7, .4)); c.restore(); };
    const door = dx => { p.shape([[dx - 9, H - 30], [dx + 9, H - 30], [dx + 9, H - 1], [dx - 9, H - 1]], '#e6e1d2'); p.line(dx, H - 30, dx, H - 1); p.dot(dx + 4, H - 15, 1.2); };
    if (st === 'lot' || st === 'mylot') {
      c.setLineDash([7, 6]); p.ink(st === 'mylot' ? INK : GRAY, 1.4); p.stroke([[3, 3], [W - 3, 3], [W - 3, H - 3], [3, H - 3]], true); c.setLineDash([]);
      p.ink(INK, 1.3); p.line(W / 2, H - 6, W / 2, H - 26); p.shape([[W / 2 - 22, H - 44], [W / 2 + 22, H - 44], [W / 2 + 22, H - 24], [W / 2 - 22, H - 24]]);
      c.fillStyle = INK; c.font = '600 12px "Noto Sans KR",sans-serif'; c.textAlign = 'center'; c.fillText(st === 'mylot' ? '내 땅' : '빈터', W / 2, H - 30);
      return;
    }
    if (st === 'ruin') {
      const s = [[4, H - 2], [6, H - 26], [18, H - 20], [26, H - 40], [40, H - 22], [58, H - 30], [70, H - 14], [88, H - 34], [100, H - 16], [W - 4, H - 22], [W - 3, H - 2]];
      p.shape(s, 'rgba(52,50,46,.25)'); p.hatch(s, 3, .6); p.w = 2.4; p.line(14, H - 4, 50, H - 46); p.line(60, H - 3, 104, H - 40); p.line(30, H - 6, 96, H - 12); p.w = 1.3;
      p.ink(GRAY, 1); [[20, H - 50], [70, H - 52], [96, H - 46]].forEach(([x, y]) => p.stroke([[x, y], [x + 3, y - 8], [x - 2, y - 15], [x + 2, y - 22]]));
      return;
    }
    if (st === 'stall') {
      p.line(8, H - 2, 8, H - 62); p.line(W - 8, H - 2, W - 8, H - 62);
      const aw = [[0, H - 62], [W, H - 62], [W - 6, H - 40], [6, H - 40]]; p.shape(aw);
      for (let i = 0; i < 6; i++) { const x = 3 + i * 20; if (i % 2 === 0) p.hatch([[x, H - 62], [x + 20, H - 62], [x + 19, H - 40], [x + 3, H - 40]], 3, .55); }
      p.shape([[4, H - 24], [W - 4, H - 24], [W - 4, H - 14], [4, H - 14]]); p.line(12, H - 14, 12, H - 2); p.line(W - 12, H - 14, W - 12, H - 2);
      ['bread', 'wood', 'herb'].forEach((id, i) => { c.save(); c.translate(18 + i * 30, H - 42); c.scale(.5, .5); IC[id](new Pen(c, 3, .4)); c.restore(); });
      return;
    }
    if (b.cave) {
      const s = [[0, H], [4, 30], [22, 2], [52, -12], [86, -6], [112, 18], [W, H]];
      p.blob(s.concat([[W / 2, H + 2]]), '#ece8db'); p.hatch([[60, -10], [112, 18], [W, H], [84, H]], 4, .4);
      p.blob([[38, H], [40, 44], [60, 28], [80, 44], [82, H]], 'rgba(40,38,35,.85)');
      p.w = 2.4; p.line(36, H - 1, 38, 38); p.line(84, H - 1, 82, 38); p.line(34, 38, 86, 38); p.w = 1.3; sign(b.sign); return;
    }
    // 보통 집
    p.shape([[4, 20], [W - 4, 20], [W - 4, H - 1], [4, H - 1]], '#f6f2e6');
    p.hatch([[W - 30, 20], [W - 4, 20], [W - 4, H - 1], [W - 30, H - 1]], 4, .22);
    const roof = [[-6, 24], [12, -16], [W - 12, -16], [W + 6, 24]];
    p.shape(roof, '#e4dfd0');
    if (b.thatch || st === 'house') { for (let i = 0; i < 9; i++) { const x = 4 + i * 13; p.ink(GRAY, 1); p.line(x + 6, -14, x - 2, 22); } p.ink(); }
    else { p.hatch(roof, 5, .45); for (let i = 1; i < 4; i++) p.line(-6 + i * 4.5, 24 - i * 10, W + 6 - i * 4.5, 24 - i * 10); }
    door(W / 2);
    p.shape([[14, 34], [34, 34], [34, 52], [14, 52]], '#e6e1d2'); p.line(24, 34, 24, 52); p.line(14, 43, 34, 43);
    if (st === 'house') { p.shape([[W - 36, 34], [W - 16, 34], [W - 16, 52], [W - 36, 52]], '#e6e1d2'); p.line(W - 26, 34, W - 26, 52); p.shape([[W - 34, -22], [W - 24, -22], [W - 24, -6], [W - 34, -6]]); }
    else sign(b.sign);
  });
}

/* ---------- 사람 (40x40 타일 기준, 머리 위로 조금 넘친다) ---------- */
function drawChar(c, ox, oy, L, dir, step, seed, ex) {
  ex = ex || {};
  const p = new Pen(c, seed, 0.55);
  c.save(); c.translate(ox, oy + (step === 1 ? -1 : 0));
  const s = step === 1 ? 2.5 : step === 2 ? -2.5 : 0, side = dir === 1 || dir === 3, fl = dir === 3 ? -1 : 1;
  if (side) { c.translate(20, 0); c.scale(fl, 1); c.translate(-20, 0); }
  // 그림자
  c.fillStyle = 'rgba(52,50,46,.13)'; c.beginPath(); c.ellipse(20, 37.5, 10, 3, 0, 0, 6.3); c.fill();
  p.w = 2; p.line(16.5, 29, 16 + s, 37); p.line(23.5, 29, 24 - s, 37); p.w = 1.3;
  const body = L.belly ? [[12, 18], [28, 18], [31, 30], [9, 30]] : [[13, 18], [27, 18], [28.5, 30.5], [11.5, 30.5]];
  p.shape(body, L.coat ? '#cfcabb' : '#f6f2e6'); if (L.coat) p.hatch(body, 2.6, .55);
  if (L.apron && dir !== 0) { p.shape([[15, 21], [25, 21], [26, 30], [14, 30]], PAPER); }
  if (L.me) { p.hatch([[13, 18], [27, 18], [27, 22], [13, 22]], 1.8, .9); }
  // 팔
  const sw = ex.swing || 0;
  if (!side) { p.line(13, 19.5, 10, 27 - s * .6); p.line(27, 19.5, 30, 27 + s * .6); } else { p.line(20, 20, 22 + s, 27); }
  // 머리
  p.circ(20, 11, 7, 7.2, '#f8f4e8');
  if (dir === 2) { p.dot(17.4, 11.5, 1); p.dot(22.6, 11.5, 1); if (L.beard) { p.ink(INK, 1); [16, 18.5, 21, 23.5].forEach(x => p.line(x, 16, x + .5, 20)); p.ink(); } }
  else if (side) { p.dot(23.5, 11.5, 1); if (L.beard) { p.ink(INK, 1); p.line(23, 16, 24, 20); p.line(21, 16.5, 21.5, 20); p.ink(); } }
  const hat = ex.head || L.hat;
  if (hat === 'gat') { p.circ(20, 6, 14, 2.6, 'rgba(52,50,46,.55)'); p.shape([[15, 5], [16, -5], [24, -5], [25, 5]], '#5a5751'); }
  else if (hat === 'band') { p.w = 2.2; p.line(13, 7.5, 27, 7.5); p.w = 1.3; p.line(13, 7.5, 9, 11); p.hatch([[13, 3], [27, 3], [27, 7], [13, 7]], 1.6, .8); }
  else if (hat === 'headband') { p.w = 2; p.line(13, 8, 27, 8); p.w = 1.3; p.line(27, 8, 31, 4); p.hatch([[14, 3], [26, 3], [27, 7], [13, 7]], 2.4, .55); }
  else if (hat === 'helmet' || hat === 'helm') { p.blob([[12, 9], [13, 3], [20, 0], [27, 3], [28, 9]], '#bdb9ad'); p.hatch([[20, 0], [27, 3], [28, 9], [20, 9]], 1.8, .7); p.line(11, 9, 29, 9); if (hat === 'helmet') p.circ(20, 4, 2, 2, PAPER); }
  else if (hat === 'fur') { p.blob([[11, 9], [12, 2], [20, -1], [28, 2], [29, 9], [20, 7]], '#d6d2c5'); p.hatch([[11, 9], [12, 2], [20, -1], [28, 2], [29, 9]], 2, .6); }
  else if (hat === 'satgat' || hat === 'strawhat') { p.shape([[20, -5], [35, 9], [5, 9]], '#f1eddf'); p.line(20, -5, 14, 9); p.line(20, -5, 26, 9); p.line(11, 4, 29, 4); }
  else if (hat === 'bun') { p.circ(20, 2, 3.4, 3, '#5a5751'); p.blob([[12.5, 10], [14, 4], [20, 3], [26, 4], [27.5, 10], [20, 6.5]], '#5a5751'); }
  else if (hat === 'scarf') { p.blob([[12, 11], [13, 4], [20, 2], [27, 4], [28, 11], [20, 7]], '#f1eddf'); p.hatch([[12, 11], [13, 4], [20, 2], [27, 4], [28, 11], [20, 7]], 3, .35); p.line(27, 10, 30, 16); }
  else if (hat === 'cap') { p.blob([[12.5, 8], [14, 3], [20, 1.5], [26, 3], [27.5, 8]], '#cfcabb'); p.dot(20, 1, 1.5); }
  else if (hat === 'me') { p.blob([[12, 11], [12.5, 4], [17, 1], [24, 1], [28, 5], [28, 10], [24, 6.5], [16, 7]], '#45423d'); }
  if (dir === 0 && !['gat', 'satgat', 'strawhat'].includes(hat)) p.hatch([[13.5, 6], [26.5, 6], [26, 15], [14, 15]], 2, .55);
  if (L.basket && dir !== 0) { p.shape([[5, 22], [12, 22], [11, 29], [6, 29]]); p.hatch([[5, 22], [12, 22], [11, 29], [6, 29]], 2, .6); }
  if (ex.shield && dir !== 1 && dir !== 3) { p.circ(9, 25, 5.5, 5.5, '#f1eddf'); p.dot(9, 25, 1.4); }
  if (ex.weapon && IC[ex.weapon]) {
    const hx = side ? 26 + s : 30, hy = 26;
    c.save(); c.translate(hx, hy); c.rotate(-0.55 + sw * 1.9); c.scale(.56, .56); c.translate(-10, -32); IC[ex.weapon](new Pen(c, 11, .4)); c.restore();
  }
  c.restore();
}

/* ---------- 짐승 ---------- */
function drawMon(c, ox, oy, kind, dir, step, seed, hurt) {
  const p = new Pen(c, seed, 0.6); c.save(); c.translate(ox, oy);
  if (dir === 3 || dir === 0) { c.translate(20, 0); c.scale(-1, 1); c.translate(-20, 0); }
  if (hurt) c.globalAlpha = .55;
  const s = step ? 2 : -2;
  c.fillStyle = 'rgba(52,50,46,.13)'; c.beginPath(); c.ellipse(20, 37, 12, 3, 0, 0, 6.3); c.fill();
  if (kind === 'boar') {
    p.w = 2; [[12, 30], [17, 31], [24, 31], [29, 30]].forEach(([x, y], i) => p.line(x, y, x + (i % 2 ? s : -s) * .6, 37)); p.w = 1.3;
    const b = [[5, 22], [10, 13], [22, 11], [32, 15], [37, 23], [33, 30], [18, 32], [8, 30]]; p.blob(b, '#d9d5c8'); p.hatch(b, 3, .45);
    p.line(12, 12, 15, 8); p.line(17, 11, 20, 7); p.dot(31, 19, 1.2); p.ink(INK, 1.6); p.stroke([[35, 25], [38, 21], [37, 18]]); p.ink(); p.line(5, 22, 2, 19);
  } else if (kind === 'wolf' || kind === 'wwolf') {
    const W = kind === 'wwolf';
    if (W) { c.translate(20, 38); c.scale(1.25, 1.25); c.translate(-20, -38); }
    p.w = 2; [[11, 28], [15, 29], [25, 29], [29, 28]].forEach(([x, y], i) => p.line(x, y, x + (i % 2 ? s : -s), 37)); p.w = 1.3;
    const b = [[8, 20], [14, 16], [26, 16], [31, 20], [30, 28], [12, 29]]; p.blob(b, W ? '#fbfaf5' : '#bcb8ac'); if (!W) p.hatch(b, 2.4, .6);
    p.blob([[27, 19], [29, 10], [36, 12], [39, 18], [33, 22]], W ? '#fbfaf5' : '#bcb8ac'); p.shape([[29, 11], [30, 5], [33, 10]], W ? PAPER : '#77736b'); p.dot(34, 15, 1.1);
    p.stroke([[9, 21], [4, 17], [2, 12]]); p.stroke([[9, 22], [5, 20], [2, 12]]);
    if (W) { p.ink('#c8372d', 1.2); p.dot(34, 15, 1.4); p.line(36, 19.5, 37, 22.5); p.ink(); }
  } else if (kind === 'bat') {
    const f = step ? -6 : 3;
    p.blob([[16, 18], [20, 14], [24, 18], [23, 25], [17, 25]], '#55524c');
    p.shape([[16, 19], [9, 12 + f], [2, 16 + f], [6, 20 + f * .5], [9, 24], [13, 22]], '#8f8b83'); p.shape([[24, 19], [31, 12 + f], [38, 16 + f], [34, 20 + f * .5], [31, 24], [27, 22]], '#8f8b83');
    p.line(17, 14, 16, 10); p.line(23, 14, 24, 10);
  }
  c.restore();
}

function portraitCanvas(L, w, seed, ex) {
  const c = document.createElement('canvas'); c.width = w * SC; c.height = w * 1.1 * SC; const x = c.getContext('2d');
  const k = w / 40 * SC * 0.95; x.scale(k, k); drawChar(x, 1, 6, L, 2, 0, seed, ex); return c;
}
