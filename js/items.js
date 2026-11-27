'use strict';
/* =========================================================
   items.js — 아이템, 가방, 장비
   아이콘은 전부 코드로 연필 스케치처럼 그린다.
   희귀한 것(rare: true)만 색이 있다.
   ========================================================= */

const ITEMS = {
  ore:     { name: '광석', kind: '재료', price: 3, desc: '광산에서 캔 돌덩이. 대장간에 팔거나 광석 더미에 쌓는다.' },
  silver:  { name: '은빛 광석', kind: '재료', price: 40, rare: true, desc: '아주 드물게 나오는 광석. 무쇠에게 가져가면 특별한 검을 만들어 준다.' },
  tool:    { name: '연장', kind: '상품', price: 14, desc: '대장간에서 만든 연장. 장터에서 팔린다.' },
  herb:    { name: '약초', kind: '소모품', price: 4, heal: 5, desc: '숲에서 캔 약초. 먹으면 체력 5 회복. 금자가 사 간다.' },
  bread:   { name: '보리빵', kind: '소모품', price: 3, heal: 10, desc: '딱딱한 보리빵. 체력 10 회복.' },
  meat:    { name: '멧돼지 고기', kind: '소모품', price: 6, heal: 15, desc: '멧돼지에게서 얻은 고기. 체력 15 회복.' },
  pelt:    { name: '늑대 가죽', kind: '재료', price: 10, desc: '늑대에게서 얻은 가죽. 금자가 사 간다.' },
  fang:    { name: '늑대왕 송곳니', kind: '전리품', price: 60, rare: true, desc: '숲의 늑대왕을 쓰러뜨린 증표. 비싸게 팔린다.' },
  club:    { name: '나무 몽둥이', kind: '무기', slot: 'weapon', atk: 2, price: 1, desc: '길에서 주운 몽둥이. 공격 +2' },
  pickaxe: { name: '곡괭이', kind: '무기', slot: 'weapon', atk: 3, price: 8, desc: '광석을 캘 때 필요하다. 손에 들면 한 번에 더 캔다. 공격 +3' },
  sword:   { name: '무쇠 검', kind: '무기', slot: 'weapon', atk: 6, price: 45, desc: '무쇠가 두드려 만든 검. 공격 +6' },
  silversword: { name: '은빛 검', kind: '무기', slot: 'weapon', atk: 11, price: 150, rare: true, desc: '은빛 광석으로 벼린 검. 공격 +11' },
  rags:    { name: '누더기 옷', kind: '몸', slot: 'body', def: 0, price: 0, desc: '떠돌이의 옷. 방어 +0' },
  vest:    { name: '가죽 조끼', kind: '몸', slot: 'body', def: 2, price: 25, desc: '질긴 가죽 조끼. 방어 +2' },
  helm:    { name: '무쇠 투구', kind: '머리', slot: 'head', def: 2, price: 35, desc: '무거운 쇠 투구. 방어 +2' },
};

const INV_SIZE = 16;
const SLOT_NAMES_KO = { weapon: '무기', head: '머리', body: '몸' };

/* ---------- 가방 ---------- */
function invCount(id) { const s = W.player.inv.find(i => i.id === id); return s ? s.n : 0; }
function invAdd(id, n = 1) {
  const s = W.player.inv.find(i => i.id === id);
  if (s) { s.n += n; return true; }
  if (W.player.inv.length >= INV_SIZE) { log(`가방이 꽉 차서 ${josa(ITEMS[id].name, '을/를')} 버렸다.`, 'player'); return false; }
  W.player.inv.push({ id, n });
  return true;
}
function invRemove(id, n = 1) {
  const s = W.player.inv.find(i => i.id === id);
  if (!s || s.n < n) return false;
  s.n -= n;
  if (s.n <= 0) W.player.inv.splice(W.player.inv.indexOf(s), 1);
  return true;
}
function hasItem(id) { return invCount(id) > 0 || Object.values(W.player.equip).includes(id); }

function playerAtk() { const w = W.player.equip.weapon; return 2 + (w ? ITEMS[w].atk : 0); }
function playerDef() {
  const e = W.player.equip;
  return (e.head ? ITEMS[e.head].def : 0) + (e.body ? ITEMS[e.body].def : 0);
}

function equipItem(id) {
  const it = ITEMS[id];
  if (!it.slot || !invRemove(id)) return;
  const old = W.player.equip[it.slot];
  W.player.equip[it.slot] = id;
  if (old) invAdd(old);
}
function unequip(slot) {
  const id = W.player.equip[slot];
  if (!id || W.player.inv.length >= INV_SIZE) return;
  W.player.equip[slot] = null;
  invAdd(id);
}
function useItem(id) {
  const it = ITEMS[id];
  if (!it.heal || !invRemove(id)) return false;
  const p = W.player;
  p.hp = Math.min(p.maxHp, p.hp + it.heal);
  return true;
}

/* =========================================================
   아이콘: 32×32 캔버스에 그려서 data URL로 만든다
   ========================================================= */
const ICONS = {};

function iconCanvas(draw, rare) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;            // 고해상도로 그려서 작게 보여준다
  const g = c.getContext('2d');
  g.scale(2, 2);
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = '#2b2b2b'; g.fillStyle = '#2b2b2b'; g.lineWidth = 1.6;
  let seed = 7;
  const r = () => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647 - 0.5) * 1.2; };
  const P = {
    g, r,
    line(pts, close) {
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x + r(), y + r()) : g.moveTo(x + r(), y + r())));
      if (close) g.closePath();
      g.stroke();
    },
    shape(pts, fill) {
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
      if (fill) { g.save(); g.fillStyle = fill; g.fill(); g.restore(); }
      g.stroke();
    },
    circle(x, y, rad, fill) {
      g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2);
      if (fill) { g.save(); g.fillStyle = fill; g.fill(); g.restore(); }
      g.stroke();
    },
    hatch(x1, y1, x2, y2, gap = 3) {
      g.save(); g.lineWidth = 0.8; g.strokeStyle = '#777';
      for (let x = x1 - (y2 - y1); x < x2; x += gap) { g.beginPath(); g.moveTo(x, y2); g.lineTo(x + (y2 - y1), y1); g.stroke(); }
      g.restore();
    },
  };
  draw(P);
  if (rare) { // 희귀품: 반짝이는 별표
    g.save(); g.strokeStyle = '#c98a00'; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(27, 1); g.lineTo(27, 7); g.moveTo(24, 4); g.lineTo(30, 4); g.stroke();
    g.restore();
  }
  return c.toDataURL();
}

const ICON_DRAW = {
  ore: P => { P.shape([[6, 22], [10, 12], [18, 9], [26, 14], [27, 23], [17, 27]], '#d8d8d4'); P.circle(13, 17, 1.5, '#555'); P.circle(20, 20, 1.2, '#555'); P.circle(19, 13, 1, '#555'); },
  silver: P => { P.shape([[6, 22], [10, 12], [18, 9], [26, 14], [27, 23], [17, 27]], '#b9c7d6'); P.g.save(); P.g.strokeStyle = '#ffffff'; P.line([[11, 15], [16, 12]]); P.line([[18, 22], [23, 18]]); P.g.restore(); },
  tool: P => { P.line([[9, 26], [21, 10]]); P.shape([[16, 6], [26, 12], [24, 15], [14, 9]], '#e5e5e0'); P.hatch(15, 7, 25, 14); },
  herb: P => { P.line([[16, 28], [16, 12]]); P.shape([[16, 18], [8, 12], [10, 8], [16, 14]], '#eeeeea'); P.shape([[16, 14], [24, 8], [25, 12], [16, 19]], '#eeeeea'); P.shape([[16, 12], [13, 5], [16, 3], [19, 5]], '#eeeeea'); },
  bread: P => { P.shape([[5, 20], [7, 12], [16, 8], [25, 12], [27, 20], [16, 23]], '#efe9dc'); P.line([[11, 13], [13, 18]]); P.line([[16, 11], [17, 17]]); P.line([[21, 12], [21, 18]]); },
  meat: P => { P.shape([[6, 17], [10, 9], [20, 7], [25, 13], [22, 21], [12, 22]], '#e4e1dc'); P.hatch(9, 10, 22, 20, 4); P.line([[22, 19], [27, 26]]); P.circle(28, 27, 2, '#fff'); },
  pelt: P => { P.shape([[8, 6], [24, 6], [27, 13], [24, 26], [16, 23], [8, 26], [5, 13]], '#e2e2de'); P.hatch(8, 8, 24, 24, 3); },
  fang: P => { P.shape([[12, 4], [20, 4], [18, 18], [16, 28], [14, 18]], '#fff8ea'); P.g.save(); P.g.strokeStyle = '#b5321b'; P.line([[15, 20], [16, 26]]); P.g.restore(); },
  club: P => { P.shape([[7, 27], [10, 24], [24, 6], [27, 9], [12, 28]], '#ddd6c8'); P.line([[18, 12], [21, 14]]); },
  pickaxe: P => { P.line([[16, 9], [16, 29]]); P.shape([[3, 11], [16, 5], [29, 11], [16, 8]], '#d9d9d4'); },
  sword: P => { P.shape([[15, 3], [18, 3], [18, 20], [15, 20]], '#e8e8e4'); P.line([[10, 20], [23, 20]]); P.line([[16.5, 20], [16.5, 28]]); P.circle(16.5, 29, 1.5); },
  silversword: P => { P.shape([[15, 2], [18, 2], [18, 20], [15, 20]], '#b9c7d6'); P.g.save(); P.g.strokeStyle = '#c98a00'; P.line([[9, 20], [24, 20]]); P.g.restore(); P.line([[16.5, 20], [16.5, 28]]); P.circle(16.5, 29, 1.6, '#c98a00'); },
  rags: P => { P.shape([[8, 6], [12, 4], [20, 4], [24, 6], [26, 14], [22, 14], [22, 28], [10, 28], [10, 14], [6, 14]], '#eeeeea'); P.line([[12, 18], [15, 21]]); P.line([[18, 24], [20, 26]]); },
  vest: P => { P.shape([[9, 5], [14, 5], [16, 10], [18, 5], [23, 5], [25, 27], [7, 27]], '#e0dbd0'); P.hatch(8, 12, 24, 26, 4); P.line([[16, 10], [16, 27]]); },
  helm: P => { P.shape([[6, 22], [7, 12], [16, 6], [25, 12], [26, 22]], '#dcdcd8'); P.line([[6, 22], [26, 22]]); P.line([[16, 7], [16, 22]]); P.hatch(7, 10, 15, 21, 4); },
};

function buildIcons() {
  for (const id of Object.keys(ITEMS)) ICONS[id] = iconCanvas(ICON_DRAW[id], ITEMS[id].rare);
}
