'use strict';
/* ===== 공책 RPG 프로토타입 — 데이터 (아이템·인물·건물·지도) ===== */
const TS = 40, MW = 24, MH = 14, CW = MW * TS, CH = MH * TS;
const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0]; // 0 위 1 오른쪽 2 아래 3 왼쪽

function mulberry(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function rnd(n) { return Math.floor(Math.random() * n); }
function pick(a) { return a[rnd(a.length)]; }

/* k: mat 재료 / food 먹을 것 / tool 연장 / weapon 무기 / head body shield feet acc 장비 / misc / quest
   p 기준가, tg 마을 적정 재고, rare 색(희귀품만 색연필) */
const ITEMS = {
  wood:    { n: '나무',   p: 4,  k: 'mat',  tg: 12, d: '집과 연장의 재료' },
  stone:   { n: '돌',     p: 3,  k: 'mat',  tg: 8,  d: '단단한 건축 재료' },
  ore:     { n: '철광석', p: 8,  k: 'mat',  tg: 6,  d: '대장간에서 녹인다' },
  ingot:   { n: '철괴',   p: 20, k: 'mat',  tg: 4,  d: '연장과 무기의 재료' },
  plank:   { n: '판자',   p: 10, k: 'mat',  tg: 6,  d: '건물을 고칠 때 쓴다' },
  wheat:   { n: '밀',     p: 3,  k: 'mat',  tg: 10, d: '빵의 재료' },
  bread:   { n: '빵',     p: 6,  k: 'food', tg: 10, heal: 6,  d: '먹으면 체력 +6' },
  herb:    { n: '약초',   p: 5,  k: 'food', tg: 6,  heal: 3,  d: '먹으면 체력 +3' },
  potion:  { n: '물약',   p: 18, k: 'food', tg: 4,  heal: 15, d: '먹으면 체력 +15' },
  meat:    { n: '고기',   p: 7,  k: 'food', tg: 3,  heal: 8,  d: '먹으면 체력 +8' },
  hide:    { n: '가죽',   p: 9,  k: 'mat',  tg: 3,  d: '갑옷과 장화의 재료' },
  fang:    { n: '송곳니', p: 12, k: 'mat',  tg: 2,  d: '사냥의 증표' },
  axe:     { n: '도끼',   p: 30, k: 'tool', tg: 2,  atk: 3, d: '나무를 벤다 · 공격 3' },
  pickaxe: { n: '곡괭이', p: 32, k: 'tool', tg: 2,  atk: 2, d: '돌과 쇠를 캔다 · 공격 2' },
  hammer:  { n: '망치',   p: 24, k: 'tool', tg: 1,  atk: 2, d: '짓고 고치고 부순다 · 공격 2' },
  flint:   { n: '부싯돌', p: 15, k: 'misc', tg: 2,  d: '건물에 불을 붙인다' },
  club:    { n: '몽둥이', p: 10, k: 'weapon', tg: 1, atk: 2, d: '공격 2' },
  sword:   { n: '철검',   p: 70, k: 'weapon', tg: 1, atk: 5, d: '공격 5' },
  strawhat:{ n: '밀짚모자', p: 10, k: 'head', tg: 2, def: 1, d: '방어 1' },
  helm:    { n: '철투구', p: 55, k: 'head', tg: 1, def: 2, d: '방어 2' },
  cloth:   { n: '무명옷', p: 14, k: 'body', tg: 1, def: 1, d: '방어 1' },
  leather: { n: '가죽 갑옷', p: 60, k: 'body', tg: 1, def: 3, d: '방어 3' },
  shield:  { n: '나무 방패', p: 35, k: 'shield', tg: 1, def: 2, d: '방어 2' },
  shoes:   { n: '짚신',   p: 8,  k: 'feet', tg: 2, def: 0, walk: 1, d: '걸어도 하루가 덜 닳는다' },
  boots:   { n: '가죽 장화', p: 34, k: 'feet', tg: 1, def: 1, walk: 1, d: '방어 1 · 걸어도 덜 닳는다' },
  moonflower: { n: '달꽃', p: 80, k: 'food', tg: 1, heal: 20, rare: '#2f6fd6', d: '밤새 핀 귀한 꽃 · 체력 +20' },
  gold:    { n: '금덩이', p: 120, k: 'mat', tg: 1, rare: '#d49a0e', d: '돌산 깊은 곳의 금' },
  starsword: { n: '별철검', p: 300, k: 'weapon', tg: 1, atk: 9, rare: '#1f8fb8', d: '무쇠의 역작 · 공격 9' },
  whitefang: { n: '흰 늑대 송곳니', p: 150, k: 'acc', tg: 1, atk: 2, rare: '#c8372d', d: '장신구 · 공격 +2' },
  amulet:  { n: '달빛 부적', p: 120, k: 'acc', tg: 1, def: 1, slow: 1, rare: '#7b49c9', d: '방어 1 · 하루가 길어진다' },
  parcel:  { n: '꾸러미', p: 0, k: 'quest', d: '누군가에게 전할 짐' },
};
const SLOTS = [['weapon', '무기'], ['head', '머리'], ['body', '몸'], ['shield', '방패'], ['feet', '신발'], ['acc', '장신구']];
function slotOf(id) { const k = ITEMS[id].k; return (k === 'tool' || k === 'weapon') ? 'weapon' : (['head', 'body', 'shield', 'feet', 'acc'].includes(k) ? k : null); }

/* tone 0 하게체(어르신) 1 반말(무뚝뚝) 2 해요체
   tr: warm 온정 greed 욕심 brave 담력 sus 의심 (0~10) */
const NPCS = {
  chief:  { n: '한덕구', job: '촌장',     tone: 0, bld: 'hall',    tr: { warm: 6, greed: 3, brave: 6, sus: 7 }, friends: ['merch', 'baker'], likes: ['potion', 'bread'], eve: [13, 8],
            asks: [['deliver'], ['hunt', 3]], look: { hat: 'gat', beard: 1, coat: 1 } },
  smith:  { n: '무쇠',   job: '대장장이', tone: 1, bld: 'smithy',  tr: { warm: 4, greed: 5, brave: 9, sus: 5 }, friends: ['miner'], likes: ['ore', 'meat', 'gold'], eve: [9, 5],
            sells: ['ingot', 'axe', 'pickaxe', 'hammer', 'sword', 'helm'], buys: ['ore', 'ingot', 'axe', 'pickaxe', 'hammer', 'sword', 'helm', 'gold'],
            asks: [['fetch', 'ore', 3], ['fetch', 'wood', 3]], look: { hat: 'band', apron: 1, beard: 1 } },
  miner:  { n: '돌쇠',   job: '광부',     tone: 1, bld: 'mine',    tr: { warm: 5, greed: 6, brave: 6, sus: 3 }, friends: ['smith'], likes: ['bread', 'meat'], eve: [8, 5],
            sells: ['ore', 'stone'], buys: ['ore', 'stone'], gather: ['ore', 'rock'], tool: 'pickaxe',
            asks: [['fetch', 'bread', 2], ['deliver', 'smith']], look: { hat: 'helmet', coat: 1 } },
  lumber: { n: '장솔',   job: '나무꾼',   tone: 1, bld: 'lumber',  tr: { warm: 6, greed: 3, brave: 7, sus: 4 }, friends: ['carp'], likes: ['meat', 'potion'], eve: [16, 5],
            sells: ['wood'], buys: ['wood'], gather: ['tree'], tool: 'axe',
            asks: [['hunt', 2], ['fetch', 'potion', 1]], look: { hat: 'fur', beard: 1 } },
  carp:   { n: '오동',   job: '목수',     tone: 1, bld: 'carp',    tr: { warm: 5, greed: 4, brave: 5, sus: 4 }, friends: ['lumber'], likes: ['wood', 'bread'], eve: [14, 5],
            sells: ['plank', 'club', 'shield'], buys: ['wood', 'plank', 'club', 'shield'],
            asks: [['fetch', 'wood', 4], ['fetch', 'stone', 3]], look: { hat: 'headband', apron: 1 } },
  farmer: { n: '보리',   job: '농부',     tone: 0, bld: 'farm',    tr: { warm: 7, greed: 2, brave: 3, sus: 5 }, friends: ['baker'], likes: ['potion', 'herb'], eve: [21, 5],
            sells: ['wheat'], buys: ['wheat'], gather: ['wheat'],
            asks: [['deliver', 'baker'], ['fetch', 'herb', 2]], look: { hat: 'satgat' } },
  baker:  { n: '단비',   job: '제빵사',   tone: 2, bld: 'bakery',  tr: { warm: 9, greed: 2, brave: 2, sus: 2 }, friends: ['farmer', 'chief'], likes: ['herb', 'moonflower', 'wheat'], eve: [19, 5],
            sells: ['bread'], buys: ['wheat', 'bread'],
            asks: [['fetch', 'wheat', 4], ['deliver', 'chief']], look: { hat: 'bun', apron: 1 } },
  herb:   { n: '쑥이',   job: '약초꾼',   tone: 2, bld: 'herbhut', tr: { warm: 7, greed: 3, brave: 4, sus: 6 }, friends: ['baker'], likes: ['moonflower', 'bread'], eve: [19, 9],
            sells: ['potion', 'herb'], buys: ['herb', 'potion', 'moonflower'], gather: ['herb'],
            asks: [['fetch', 'herb', 3], ['fetch', 'hide', 1]], look: { hat: 'scarf', basket: 1 } },
  merch:  { n: '만복',   job: '주막 주인', tone: 2, bld: 'inn',    tr: { warm: 5, greed: 9, brave: 3, sus: 5 }, friends: ['chief'], likes: ['gold', 'meat', 'hide'], eve: [3, 11],
            sells: ['flint', 'strawhat', 'cloth', 'leather', 'shoes', 'boots', 'meat'], buys: null /* 무엇이든 산다 */,
            asks: [['fetch', 'hide', 2], ['deliver'], ['fetch', 'meat', 2]], look: { hat: 'cap', belly: 1 } },
};
const NPC_IDS = Object.keys(NPCS);

/* 건물: x,y,w,h 타일. 문앞 자리 = (x+1, y+h) */
const BLDS = {
  hall:    { n: '촌장댁', area: 'village', x: 2,  y: 1, w: 3, h: 2, owner: 'chief',  sign: 'parcel' },
  smithy:  { n: '대장간', area: 'village', x: 6,  y: 1, w: 3, h: 2, owner: 'smith',  sign: 'hammer' },
  carp:    { n: '목공소', area: 'village', x: 14, y: 1, w: 3, h: 2, owner: 'carp',   sign: 'plank' },
  bakery:  { n: '빵집',   area: 'village', x: 19, y: 1, w: 3, h: 2, owner: 'baker',  sign: 'bread' },
  inn:     { n: '주막',   area: 'village', x: 2,  y: 9, w: 3, h: 2, owner: 'merch',  sign: 'potion' },
  lotA:    { n: '빈터',   area: 'village', x: 6,  y: 9, w: 3, h: 2, lot: 1 },
  lotB:    { n: '빈터',   area: 'village', x: 15, y: 9, w: 3, h: 2, lot: 1 },
  herbhut: { n: '약초막', area: 'forest',  x: 3,  y: 2, w: 3, h: 2, owner: 'herb',   sign: 'herb', thatch: 1 },
  lumber:  { n: '벌목막', area: 'forest',  x: 15, y: 2, w: 3, h: 2, owner: 'lumber', sign: 'axe', thatch: 1 },
  mine:    { n: '갱도',   area: 'hill',    x: 10, y: 1, w: 3, h: 2, owner: 'miner',  sign: 'pickaxe', cave: 1 },
  farm:    { n: '농가',   area: 'farm',    x: 4,  y: 2, w: 3, h: 2, owner: 'farmer', sign: 'wheat', thatch: 1 },
};
const LOT_PRICE = 40;
function doorOf(bid) { const b = BLDS[bid]; return [b.x + 1, b.y + b.h]; }

const AREAS = {
  village: { n: '연필골 마을', exits: [
    { x: 0, y: 6, to: 'forest', tx: 22, ty: 6 }, { x: 0, y: 7, to: 'forest', tx: 22, ty: 7 },
    { x: 23, y: 6, to: 'farm', tx: 1, ty: 6 }, { x: 23, y: 7, to: 'farm', tx: 1, ty: 7 },
    { x: 11, y: 0, to: 'hill', tx: 11, ty: 12 }, { x: 12, y: 0, to: 'hill', tx: 12, ty: 12 }] },
  forest: { n: '서쪽 숲', exits: [{ x: 23, y: 6, to: 'village', tx: 1, ty: 6 }, { x: 23, y: 7, to: 'village', tx: 1, ty: 7 }] },
  hill:   { n: '북쪽 돌산', exits: [{ x: 11, y: 13, to: 'village', tx: 11, ty: 1 }, { x: 12, y: 13, to: 'village', tx: 12, ty: 1 }] },
  farm:   { n: '동쪽 밭', exits: [{ x: 0, y: 6, to: 'village', tx: 22, ty: 6 }, { x: 0, y: 7, to: 'village', tx: 22, ty: 7 }] },
};

/* 타일: . 풀  , 길  # 절벽  ~ 물  f 밭흙  T 빽빽한 숲  = 울타리 */
const TILES = (function () {
  const grid = b => { const g = []; for (let y = 0; y < MH; y++) { g.push([]); for (let x = 0; x < MW; x++) g[y].push((x === 0 || y === 0 || x === MW - 1 || y === MH - 1) ? b : '.'); } return g; };
  const rect = (g, x1, y1, x2, y2, c) => { for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) g[y][x] = c; };
  const A = {};
  let g = grid('=');
  rect(g, 0, 6, 23, 7, ','); rect(g, 11, 0, 12, 11, ','); rect(g, 2, 11, 21, 11, ',');
  [3, 7, 15, 20].forEach(x => rect(g, x, 3, x, 5, ','));
  A.village = g;
  g = grid('T');
  rect(g, 3, 6, 23, 7, ','); rect(g, 4, 4, 4, 5, ','); rect(g, 16, 4, 16, 5, ',');
  rect(g, 8, 10, 10, 11, '~'); rect(g, 1, 12, 2, 12, 'T'); rect(g, 21, 1, 22, 1, 'T');
  A.forest = g;
  g = grid('#');
  rect(g, 11, 3, 12, 13, ','); rect(g, 1, 1, 4, 2, '#'); rect(g, 18, 1, 22, 3, '#'); rect(g, 1, 11, 3, 12, '#'); rect(g, 20, 10, 22, 12, '#');
  A.hill = g;
  g = grid('=');
  rect(g, 0, 6, 17, 7, ','); rect(g, 5, 4, 5, 5, ','); rect(g, 19, 0, 21, 13, '~'); rect(g, 3, 9, 16, 12, 'f');
  A.farm = g;
  return A;
})();

/* 새 게임마다 자원 배치를 다르게 흩뿌린다 */
function genObjects(r) {
  const O = { village: [], forest: [], hill: [], farm: [] };
  const used = (a, x, y) => O[a].some(o => o.x === x && o.y === y);
  const nearBld = (a, x, y) => Object.keys(BLDS).some(k => { const b = BLDS[k]; return b.area === a && x >= b.x - 1 && x <= b.x + b.w && y >= b.y - 1 && y <= b.y + b.h + 1; });
  const put = (a, t, x, y) => O[a].push({ t, x, y, hp: t === 'tree' ? 3 : (t === 'rock' || t === 'ore') ? 3 : 1, re: 0, v: Math.floor(r() * 3) });
  const scatter = (a, t, n, ok) => {
    let tries = 0;
    while (n > 0 && tries++ < 900) {
      const x = 1 + Math.floor(r() * (MW - 2)), y = 1 + Math.floor(r() * (MH - 2));
      if (TILES[a][y][x] !== '.' || used(a, x, y) || nearBld(a, x, y)) continue;
      if (ok && !ok(x, y)) continue;
      // 길 바로 옆은 비워 두어 통로가 막히지 않게 한다
      let adjPath = false; for (let d = 0; d < 4; d++) { const c = (TILES[a][y + DY[d]] || [])[x + DX[d]]; if (c === ',') adjPath = true; }
      if (adjPath && r() < 0.7) continue;
      put(a, t, x, y); n--;
    }
  };
  put('village', 'well', 20, 9); put('village', 'board', 13, 5);
  [[5, 1], [10, 1], [13, 1], [18, 1], [22, 3], [1, 9], [22, 10], [10, 9], [12, 12]].forEach(([x, y]) => put('village', 'tree', x, y));
  put('village', 'herb', 1, 12);
  scatter('forest', 'tree', 30); scatter('forest', 'herb', 9); scatter('forest', 'rock', 3);
  scatter('hill', 'rock', 12); scatter('hill', 'ore', 9); scatter('hill', 'tree', 3); scatter('hill', 'herb', 2);
  for (let x = 3; x <= 16; x++) { put('farm', 'wheat', x, 9); put('farm', 'wheat', x, 11); }
  scatter('farm', 'tree', 5, (x, y) => x < 18); scatter('farm', 'herb', 3, (x, y) => x < 18);
  return O;
}
const REGROW = { tree: 3, rock: 3, ore: 2, herb: 2, wheat: 2, moon: 99 };

const MONS = {
  boar:  { n: '멧돼지', hp: 8,  atk: 3, aggro: 0, spd: 420 },
  wolf:  { n: '늑대',   hp: 10, atk: 4, aggro: 5, spd: 330 },
  bat:   { n: '박쥐',   hp: 5,  atk: 2, aggro: 4, spd: 280 },
  wwolf: { n: '흰 늑대', hp: 26, atk: 6, aggro: 6, spd: 300 },
};
const PHASES = ['아침', '낮', '저녁', '밤'];
function phaseOf(g) { return g > 75 ? 0 : g > 40 ? 1 : g > 12 ? 2 : 3; }
