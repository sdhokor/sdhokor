'use strict';
/* =========================================================
   maps.js — 한 화면에 한 장씩 보이는 지도들
   글자 하나가 칸 하나 (가로 20칸 × 세로 13칸)
     .  땅        T  나무     #  바위
     o  광맥(캐기) p  광석 더미  h  약초(캐기)   w  우물
     대문자 = 건물 (legend 참고)
   가장자리의 뚫린 칸(.)을 밟으면 옆 지도로 넘어간다.
   ========================================================= */

const TILE = 32, COLS = 20, ROWS = 13;

const MAPS = {
  homes: {
    name: '마을 집들',
    rows: [
      'TTTTTTTTTTTTTTTTTTTT',
      'T..................T',
      'T.HHH....HHH...HHH.T',
      'T.HHH....HHH...HHH.T',
      'T..................T',
      'T..................T',
      'T...................',
      'T..................T',
      'T..RRRR.....HHH....T',
      'T..RRRR.....HHH....T',
      'T..RRRR............T',
      'T.......w..........T',
      'TTTTTTTTTTTTTTTTTTTT',
    ],
    legend: { H: 'house', R: 'barn' },
    exits: [{ side: 'E', to: 'square' }],
  },
  square: {
    name: '마을 광장',
    rows: [
      'TTTTTTTTT..TTTTTTTTT',
      'T..................T',
      'T..SSSSS.....CCCCC.T',
      'T..SSSSS.....CCCCC.T',
      'T..SSSSS.....CCCCC.T',
      'T............CCCCC.T',
      '....................',
      'T..................T',
      'T........w.........T',
      'T..................T',
      'T..................T',
      'T..................T',
      'TTTTTTTTT..TTTTTTTTT',
    ],
    legend: { S: 'stall', C: 'chief' },
    exits: [{ side: 'N', to: 'street' }, { side: 'W', to: 'homes' }, { side: 'E', to: 'inn' }, { side: 'S', to: 'forest' }],
  },
  street: {
    name: '대장간 거리',
    rows: [
      '####TTTTT..TTTTT####',
      '#..................#',
      '#..MMMMMM..........#',
      '#..MMMMMM..........#',
      '#..MMMMMM..........#',
      '#..MMMMMM..........#',
      '#..................#',
      '#..............TT..#',
      '#..................#',
      '#...T..............#',
      '#..................#',
      '#..................#',
      'TTTTTTTTT..TTTTTTTTT',
    ],
    legend: { M: 'smithy' },
    exits: [{ side: 'N', to: 'mine' }, { side: 'S', to: 'square' }],
  },
  mine: {
    name: '광산',
    rows: [
      '####################',
      '#oo....oo....oo..oo#',
      '#o..............o..#',
      '#....oo.....oo.....#',
      '#..................#',
      '#.oo.......o....oo.#',
      '#..................#',
      '#......pp..........#',
      '#..o...........o...#',
      '#..................#',
      '#.oo............oo.#',
      '#..................#',
      '#########..#########',
    ],
    legend: {},
    exits: [{ side: 'S', to: 'street' }],
  },
  inn: {
    name: '여관 거리',
    rows: [
      'TTTTTTTTTTTTTTTTTTTT',
      'T..................T',
      'T.....IIIIIIII.....T',
      'T.....IIIIIIII.....T',
      'T.....IIIIIIII.....T',
      'T.....IIIIIIII.....T',
      '...................T',
      'T..................T',
      'T..................T',
      'T...w..............T',
      'T..................T',
      'T..................T',
      'TTTTTTTTTTTTTTTTTTTT',
    ],
    legend: { I: 'inn' },
    exits: [{ side: 'W', to: 'square' }],
  },
  forest: {
    name: '숲길',
    rows: [
      'TTTTTTTTT..TTTTTTTTT',
      'T....T.....h....T..T',
      'T.h......TT......h.T',
      'T....TT.......T....T',
      'TT.........h.......T',
      'T....h...TTT....T..T',
      'T..T..........h....T',
      'T.......T...T......T',
      'T.h..TT.........TT.T',
      'T........h.........T',
      'T..T.....T....h....T',
      'T.....h.......T....T',
      'TTTTTTTTTTTTTTTTTTTT',
    ],
    legend: {},
    exits: [{ side: 'N', to: 'square' }],
    wild: true,
  },
};

/* 건물 이름 (불탈 수 있는 건물은 world의 BUILDINGS와 같은 id) */
const STRUCTURES = {
  house: { name: '남의 집' },
  barn: { name: '내 헛간' },
  stall: { name: '금자네 가게', building: 'stall' },
  chief: { name: '촌장 집' },
  smithy: { name: '대장간', building: 'smithy' },
  inn: { name: '여관', building: 'inn' },
};

/* NPC의 일정(location id)이 어느 지도의 어디쯤인지 */
const LOC_TO_MAP = { mine: 'mine', smithy: 'street', inn: 'inn', homes: 'homes', market: 'square', chief: 'square' };
const LOC_SPOTS = {
  mine:   [[4, 4], [14, 6], [10, 9], [6, 9], [15, 9]],
  smithy: [[11, 3], [11, 5], [13, 7], [8, 8], [15, 4]],
  inn:    [[9, 8], [5, 8], [12, 8], [15, 9], [7, 10]],
  homes:  [[6, 5], [11, 5], [15, 5], [9, 11], [14, 11]],
  market: [[5, 6], [3, 7], [8, 6]],
  chief:  [[15, 7], [12, 7], [17, 8]],
};
const PLAYER_BED = { map: 'homes', x: 7, y: 9 };

function tileAt(mapId, x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
  return MAPS[mapId].rows[y][x];
}
function structureAt(mapId, x, y) {
  const t = tileAt(mapId, x, y);
  return t && MAPS[mapId].legend[t] ? MAPS[mapId].legend[t] : null;
}
function isBlockedTile(mapId, x, y) {
  const t = tileAt(mapId, x, y);
  if (t === null) return true;
  if (t === 'h') return !(W && W.herbsTaken[`${mapId}:${x},${y}`]) ; // 캐고 나면 지나갈 수 있다
  return t !== '.';
}
/* 지도 가장자리의 출구 */
function exitAt(mapId, x, y) {
  const m = MAPS[mapId];
  for (const e of m.exits) {
    if ((e.side === 'N' && y === 0) || (e.side === 'S' && y === ROWS - 1) ||
        (e.side === 'W' && x === 0) || (e.side === 'E' && x === COLS - 1)) return e;
  }
  return null;
}
/* 다른 지도로 넘어갔을 때 나타날 자리 */
const OPPOSITE = { N: 'S', S: 'N', E: 'W', W: 'E' };
function arrivalPoint(fromMap, toMap, x, y) {
  const back = MAPS[toMap].exits.find(e => e.to === fromMap);
  const side = back ? back.side : OPPOSITE['N'];
  if (side === 'N') return { x, y: 1 };
  if (side === 'S') return { x, y: ROWS - 2 };
  if (side === 'W') return { x: 1, y };
  return { x: COLS - 2, y };
}

/* 막힌 칸이면 가까운 빈 칸을 찾는다 */
function findFree(mapId, x, y, taken = new Set()) {
  for (let r = 0; r < 6; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx < 1 || ny < 1 || nx > COLS - 2 || ny > ROWS - 2) continue;
      if (!isBlockedTile(mapId, nx, ny) && !taken.has(nx + ',' + ny)) return { x: nx, y: ny };
    }
  }
  return { x, y };
}

/* 지도 글자 수 검사 (실수 방지) */
for (const [id, m] of Object.entries(MAPS)) {
  if (m.rows.length !== ROWS || m.rows.some(r => r.length !== COLS)) console.error('지도 크기가 맞지 않음:', id);
}
