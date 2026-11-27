'use strict';
/* =========================================================
   game.js — 키보드로 걷는 RPG 화면
   한 화면 = 지도 한 장. 가장자리로 걸어 나가면 옆 지도.
   Space: 앞에 있는 사람에게 말 걸기 / 사물 조사 / 공격
   I: 가방·장비   J: 일지   P: 사람들   Esc: 닫기
   ========================================================= */

const SCALE = 2;
const STEP_MS = 140;
const TIME = { step: 1, mapChange: 10, talk: 5, mine: 30, herb: 20, attack: 3 };
const MAP_TO_LOC = { mine: 'mine', street: 'smithy', inn: 'inn', homes: 'homes', square: 'market', forest: 'forest' };

const G = {
  started: false, ui: null, dayOver: false, endReason: null,
  menu: null, talk: null, sel: 0, invSel: null,
  ents: [], held: [], lastStep: 0, lastAI: 0, lastWander: 0,
  toasts: [], logSeen: 0, floats: [], staticCv: null, staticDirty: true,
  rx: 0, ry: 0,
};
let cv, ctx;
const $ = s => document.querySelector(s);
function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

/* =========================================================
   시간
   ========================================================= */
function spendTime(min) {
  if (!min || G.dayOver) return;
  const before = W.time, slotBefore = W.slot;
  W.time = Math.min(DAY_END, W.time + min);
  if (before < DUSK && W.time >= DUSK) {
    simulateWorkday();
    log('해가 졌다. 사람들이 일을 마치고 흩어진다.', 'time');
  }
  W.slot = slotOf(W.time);
  if (W.slot !== slotBefore) { placeNpcs(); }
  G.staticDirty = true;
  if (W.time >= DAY_END) endDay('late');
}

function endDay(reason) {
  if (G.dayOver) return;
  G.dayOver = true;
  G.endReason = reason;
  if (W.time < DUSK) simulateWorkday();
  W.slot = 'night';
  W.player.location = MAP_TO_LOC[W.player.map];
  if (reason === 'late') log('자정이 넘도록 돌아다니다 길바닥에서 잠들었다.', 'player');
  if (reason === 'faint') {
    const lost = Math.floor(W.player.money * 0.3);
    W.player.money -= lost;
    log(`숲에서 쓰러졌다. 누군가 헛간으로 옮겨 주었다. 주머니에서 ${lost}냥이 사라졌다.`, 'player');
    remember('숲에서 짐승에게 당해 쓰러졌다.');
  }
  simulateNight();
  closeBox();
  closeOverlay();
  showNightPage();
}

function nextDay() {
  if (W.over) { showEnding(); return; }
  W.day++;
  startDay();
  const p = W.player;
  p.hp = G.endReason === 'sleep' ? p.maxHp : Math.max(10, Math.floor(p.maxHp * 0.6));
  G.dayOver = false;
  closeModal();
  enterMap(p.map);
  toast(`${W.day}일째 아침. 빚 갚을 날까지 ${CONFIG.LAST_DAY - W.day}일.`, 'time');
}

/* =========================================================
   지도 들어가기, 사람 배치
   ========================================================= */
function enterMap(mapId) {
  W.player.map = mapId;
  W.player.location = MAP_TO_LOC[mapId];
  G.rx = W.player.x; G.ry = W.player.y;
  placeNpcs();
  G.staticDirty = true;
}

function placeNpcs() {
  const mapId = W.player.map;
  const taken = new Set([W.player.x + ',' + W.player.y]);
  const old = Object.fromEntries(G.ents.map(e => [e.id, e]));
  G.ents = [];
  for (const [loc, m] of Object.entries(LOC_TO_MAP)) {
    if (m !== mapId) continue;
    npcsAt(loc, W.slot).forEach((n, i) => {
      const spot = LOC_SPOTS[loc][i % LOC_SPOTS[loc].length];
      const p = findFree(mapId, spot[0], spot[1], taken);
      taken.add(p.x + ',' + p.y);
      const prev = old[n.id];
      G.ents.push({ id: n.id, x: p.x, y: p.y, hx: p.x, hy: p.y, rx: prev ? prev.rx : p.x, ry: prev ? prev.ry : p.y });
    });
  }
}

function occupied(x, y) {
  if (W.player.x === x && W.player.y === y) return 'player';
  const e = G.ents.find(e => e.x === x && e.y === y);
  if (e) return e;
  if (W.player.map === 'forest') {
    const m = W.monsters.find(m => m.hp > 0 && m.x === x && m.y === y);
    if (m) return m;
  }
  return null;
}

/* =========================================================
   이동
   ========================================================= */
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

function frontTile() {
  const [dx, dy] = DIRS[W.player.dir];
  return { x: W.player.x + dx, y: W.player.y + dy };
}

function tryStep(dir) {
  const p = W.player;
  p.dir = dir;
  const [dx, dy] = DIRS[dir];
  const nx = p.x + dx, ny = p.y + dy;
  if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) return;
  const exit = exitAt(p.map, nx, ny);
  if (exit && !isBlockedTile(p.map, nx, ny)) {
    const a = arrivalPoint(p.map, exit.to, nx, ny);
    p.x = a.x; p.y = a.y;
    spendTime(TIME.mapChange);
    if (G.dayOver) return;
    enterMap(exit.to);
    toast(MAPS[exit.to].name, 'place');
    return;
  }
  const who = occupied(nx, ny);
  if (who && who.type) { attack(who); return; }   // 짐승에게 부딪히면 공격
  if (who || isBlockedTile(p.map, nx, ny)) return;
  p.x = nx; p.y = ny;
  spendTime(TIME.step);
}

/* =========================================================
   조사하기 (Space)
   ========================================================= */
function frontTarget() {
  const p = W.player, f = frontTile();
  const who = occupied(f.x, f.y);
  if (who && who !== 'player') {
    if (who.type) return { kind: 'monster', m: who, label: `공격: ${MONSTERS[who.type].name}` };
    return { kind: 'npc', id: who.id, label: `말 걸기: ${W.npcs[who.id].name}` };
  }
  const t = tileAt(p.map, f.x, f.y);
  if (t === 'o') return { kind: 'vein', label: '광석 캐기 (30분)' };
  if (t === 'h' && !W.herbsTaken[`${p.map}:${f.x},${f.y}`]) return { kind: 'herb', x: f.x, y: f.y, label: '약초 캐기 (20분)' };
  if (t === 'p') return { kind: 'menu', id: 'pile', label: `광석 더미 (${pileTotal()}/${CONFIG.MINE_PILE_CAP})` };
  if (t === 'w') return { kind: 'well', label: '우물' };
  const s = structureAt(p.map, f.x, f.y);
  if (s && s !== 'house') return { kind: 'menu', id: s, label: structureTitle(s) };
  return null;
}

function interact() {
  const t = frontTarget();
  if (!t) return;
  if (t.kind === 'npc') openTalk(t.id);
  else if (t.kind === 'monster') attack(t.m);
  else if (t.kind === 'vein') { if (mineVein()) spendTime(TIME.mine); }
  else if (t.kind === 'herb') { gatherHerb(t.x, t.y); spendTime(TIME.herb); }
  else if (t.kind === 'well') toast('시원한 우물물을 마셨다.', 'world');
  else if (t.kind === 'menu') openMenu(t.id);
}

function structureTitle(id) {
  const st = STRUCTURES[id];
  const b = st.building && W.buildings[st.building];
  if (!b) return st.name;
  if (b.status === 'burnt') return `${st.name} (불탄 자리)`;
  if (b.status === 'rebuilding') return `${st.name} (공사 중 ${b.rebuildLeft}일)`;
  return st.name + (b.owner === 'player' ? ' (내 것)' : '');
}
function structureInfo(id) {
  const st = STRUCTURES[id];
  const b = st.building && W.buildings[st.building];
  if (id === 'pile') return `쌓인 광석 ${pileTotal()}/${CONFIG.MINE_PILE_CAP}${W.minePile.player ? ` · 내 것 ${W.minePile.player}` : ''}`;
  if (!b) return '';
  const owner = b.owner === 'player' ? '나' : nameOf(b.owner);
  if (id === 'smithy' && b.status === 'ok') return `주인 ${owner} · 광석 ${b.ore} · 연장 ${b.tools}`;
  if (id === 'stall' && b.status === 'ok') return `주인 ${owner} · 연장 시세 ${toolPrice()}냥`;
  return `주인 ${owner}`;
}

/* =========================================================
   전투
   ========================================================= */
function attack(m) {
  const T = MONSTERS[m.type];
  const dmg = Math.max(1, playerAtk() - T.def + R.int(-1, 1));
  m.hp -= dmg;
  m.angry = true;
  addFloat(m.x, m.y, `-${dmg}`, '#2b2b2b');
  spendTime(TIME.attack);
  if (m.hp <= 0) {
    W.player.stats.kills++;
    W.player.skills.hunting++;
    const got = [];
    for (const [id, n] of T.drops) { invAdd(id, n); got.push(`${ITEMS[id].name} ${n}`); }
    log(`${josa(T.name, '을/를')} 쓰러뜨렸다. (${got.join(', ')})`, T.rare ? 'rare' : 'player');
    if (T.rare) remember('숲의 늑대왕을 쓰러뜨렸다.');
  }
}

function monstersAct() {
  const p = W.player;
  const night = W.slot === 'night' ? 2 : 0;
  for (const m of W.monsters) {
    if (m.hp <= 0) continue;
    const T = MONSTERS[m.type];
    const dx = p.x - m.x, dy = p.y - m.y, dist = Math.abs(dx) + Math.abs(dy);
    if (m.cool > 0) m.cool--;
    if (dist === 1 && m.angry) {
      if (m.cool <= 0) {
        const dmg = Math.max(1, T.atk + night - playerDef() + R.int(-1, 1));
        p.hp -= dmg;
        m.cool = 3;
        addFloat(p.x, p.y, `-${dmg}`, '#b5321b');
        if (p.hp <= 0) { p.hp = 0; endDay('faint'); return; }
      }
      continue;
    }
    let step = null;
    if (m.angry && dist <= 4) {
      const opts = Math.abs(dx) >= Math.abs(dy)
        ? [[Math.sign(dx), 0], [0, Math.sign(dy) || 1]]
        : [[0, Math.sign(dy)], [Math.sign(dx) || 1, 0]];
      step = opts.find(([sx, sy]) => canMonsterGo(m.x + sx, m.y + sy));
    } else if (R.chance(0.25)) {
      step = R.pick(Object.values(DIRS));
      if (!canMonsterGo(m.x + step[0], m.y + step[1])) step = null;
    }
    if (step) { m.x += step[0]; m.y += step[1]; }
  }
}
function canMonsterGo(x, y) {
  if (x < 1 || y < 1 || x > COLS - 2 || y > ROWS - 2) return false;
  return !isBlockedTile('forest', x, y) && !occupied(x, y);
}

function addFloat(x, y, text, color) { G.floats.push({ x, y, text, color, t: performance.now() }); }

/* =========================================================
   메뉴 상자 (건물) / 대화 상자 (사람)
   ========================================================= */
function openMenu(id) {
  const opts = MENUS[id]();
  if (!opts.length) { toast(`${structureTitle(id)}: 지금은 볼일이 없다.`, 'world'); return; }
  G.ui = 'menu';
  G.menu = { id, stack: [] };
  G.sel = 0;
  renderBox();
}

function openTalk(id) {
  const n = W.npcs[id];
  G.ui = 'talk';
  G.talk = { id, line: greeting(n), stack: [] };
  G.sel = 0;
  spendTime(TIME.talk);
  if (G.dayOver) return;
  renderBox();
}

function currentOptions() {
  if (G.ui === 'menu') return G.menu.stack.length ? G.menu.stack[G.menu.stack.length - 1] : MENUS[G.menu.id]();
  if (G.ui === 'talk') {
    const raw = G.talk.stack.length ? G.talk.stack[G.talk.stack.length - 1] : talkOptions(W.npcs[G.talk.id]);
    return raw.map(o => ({ ...o, time: o.sub ? 0 : TIME.talk, can: () => o.disabled || null }));
  }
  return [];
}

function choose(i) {
  const opts = currentOptions();
  const o = opts[i];
  if (!o) return;
  if (o.can && o.can()) return;
  const holder = G.ui === 'menu' ? G.menu : G.talk;
  if (o.sub) { holder.stack.push(o.sub()); G.sel = 0; renderBox(); return; }
  const before = W.log.length;
  const reply = o.run();
  if (G.ui === 'talk' && typeof reply === 'string') G.talk.line = reply;
  if (G.dayOver) return;
  spendTime(o.time || 0);
  if (G.dayOver) return;
  holder.stack = [];
  if (G.ui === 'menu' && (o.time || 0) >= 60) {   // 오래 걸리는 일은 끝나면 상자를 닫는다
    closeBox();
  } else {
    G.sel = Math.min(G.sel, currentOptions().length - 1);
    renderBox();
  }
  G.logSeen = Math.min(G.logSeen, before);
}

function timeLabel(min) {
  if (!min) return '';
  return min >= 60 ? `${min / 60}시간` : `${min}분`;
}

function renderBox() {
  const box = $('#box');
  if (G.ui !== 'menu' && G.ui !== 'talk') { box.hidden = true; return; }
  const opts = currentOptions();
  let head;
  if (G.ui === 'menu') {
    head = `<div class="box-head"><b>${esc(structureTitle(G.menu.id))}</b><span>${esc(structureInfo(G.menu.id))}</span></div>`;
  } else {
    const n = W.npcs[G.talk.id];
    head = `<div class="box-head"><b>${esc(n.name)}</b><span>${esc(n.jobName)} · 나를 ${relWord(n.rel.player || 0)}하게 대함</span></div>
      <p class="line">“${esc(G.talk.line)}”</p>`;
  }
  const list = opts.map((o, i) => {
    const why = o.can ? o.can() : null;
    const icon = o.item ? `<img src="${ICONS[o.item]}" alt="">` : '';
    return `<li class="${i === G.sel ? 'sel' : ''} ${why ? 'off' : ''} ${o.crime ? 'crime' : ''}" data-i="${i}">
      <span class="num">${i + 1}</span>${icon}<span class="lab">${esc(o.label)}</span>
      <span class="meta">${why ? esc(why) : timeLabel(o.time)}</span></li>`;
  }).join('');
  const back = (G.ui === 'menu' ? G.menu.stack : G.talk.stack).length ? '이전' : '닫기';
  box.innerHTML = `${head}<ul class="opts">${list}</ul><div class="box-foot">↑↓ 고르기 · Space 선택 · Esc ${back}</div>`;
  box.hidden = false;
}

function closeBox() {
  G.ui = null; G.menu = null; G.talk = null;
  $('#box').hidden = true;
}
function backBox() {
  const holder = G.ui === 'menu' ? G.menu : G.talk;
  if (holder && holder.stack.length) { holder.stack.pop(); G.sel = 0; renderBox(); }
  else closeBox();
}

/* =========================================================
   가방·장비 / 일지 / 사람들 (겹쳐 뜨는 창)
   ========================================================= */
function openOverlay(kind) {
  G.ui = 'overlay';
  G.overlay = kind;
  renderOverlay();
}
function closeOverlay() {
  if (G.ui === 'overlay') G.ui = null;
  G.overlay = null;
  $('#overlay').hidden = true;
}

function itemTip(id) {
  const it = ITEMS[id];
  const stat = it.atk ? `공격 +${it.atk}` : it.def !== undefined ? `방어 +${it.def}` : it.heal ? `체력 +${it.heal}` : '';
  return `<div class="tip"><img src="${ICONS[id]}" alt=""><div><b class="${it.rare ? 'rare' : ''}">${esc(it.name)}</b>
    <small>${esc(it.kind)}${stat ? ' · ' + stat : ''}</small><p>${esc(it.desc)}</p></div></div>`;
}

function renderOverlay() {
  const ov = $('#overlay');
  const p = W.player;
  let h = '';
  if (G.overlay === 'inv') {
    const slots = ['weapon', 'head', 'body'].map(s => {
      const id = p.equip[s];
      return `<button class="eq" data-unequip="${s}" title="${id ? '눌러서 벗기' : ''}">
        <span>${SLOT_NAMES_KO[s]}</span>${id ? `<img src="${ICONS[id]}" alt="${esc(ITEMS[id].name)}">` : '<i></i>'}
        <small>${id ? esc(ITEMS[id].name) : '비어 있음'}</small></button>`;
    }).join('');
    const cells = [];
    for (let i = 0; i < INV_SIZE; i++) {
      const s = p.inv[i];
      cells.push(s
        ? `<button class="cell ${G.invSel === s.id ? 'sel' : ''} ${ITEMS[s.id].rare ? 'rare' : ''}" data-item="${s.id}"><img src="${ICONS[s.id]}" alt="${esc(ITEMS[s.id].name)}">${s.n > 1 ? `<b>${s.n}</b>` : ''}</button>`
        : '<span class="cell empty"></span>');
    }
    let detail = '<p class="hint">아이템을 누르면 설명이 나온다.</p>';
    if (G.invSel && invCount(G.invSel)) {
      const it = ITEMS[G.invSel];
      detail = itemTip(G.invSel) + `<div class="acts">
        ${it.slot ? `<button data-equip="${G.invSel}">장착</button>` : ''}
        ${it.heal ? `<button data-use="${G.invSel}">먹기</button>` : ''}
        <button data-drop="${G.invSel}">버리기</button></div>`;
    }
    h = `<h2>가방</h2>
      <div class="inv">
        <section><h3>장비</h3><div class="eqs">${slots}</div>
          <dl class="stats"><dt>체력</dt><dd>${p.hp} / ${p.maxHp}</dd><dt>공격</dt><dd>${playerAtk()}</dd><dt>방어</dt><dd>${playerDef()}</dd><dt>돈</dt><dd>${p.money}냥</dd></dl>
        </section>
        <section><h3>소지품 <small>${p.inv.length}/${INV_SIZE}</small></h3><div class="grid">${cells.join('')}</div>${detail}</section>
      </div>`;
  } else if (G.overlay === 'journal') {
    h = '<h2>일지</h2>';
    for (let d = W.day; d >= 1; d--) {
      const es = W.log.filter(e => e.day === d && e.kind !== 'world' && e.kind !== 'time');
      if (!es.length) continue;
      h += `<section class="jday"><h3>${d}일째</h3>${es.map(entryHTML).join('')}</section>`;
    }
  } else if (G.overlay === 'people') {
    h = '<h2>사람들</h2><div class="people">';
    for (const n of Object.values(W.npcs)) {
      const rel = n.rel.player || 0;
      const known = W.crimes.filter(c => c.perp === n.id && p.knows[c.id]).map(crimeDesc);
      h += `<div class="pcard ${n.left ? 'gone' : ''}"><b>${esc(n.name)}</b><small>${esc(n.jobName)}${n.left ? ' · 떠남' : ''}</small>
        <span class="bar"><i style="width:${(rel + 100) / 2}%"></i></span><small>${relWord(rel)} · ${moodWord(n.mood)}</small>
        ${known.length ? `<small class="secret">비밀: ${esc(known.join(', '))}의 범인</small>` : ''}</div>`;
    }
    const sk = p.skills;
    h += `</div><p class="hint">곡괭이질 ${sk.mining} · 나르기 ${sk.hauling} · 망치질 ${sk.smithing} · 장사 ${sk.trading} · 사냥 ${sk.hunting}</p>`;
  }
  ov.innerHTML = `<div class="sheet">${h}<p class="foot">Esc 닫기</p></div>`;
  ov.hidden = false;
}

/* =========================================================
   알림 (화면 아래 짧은 글)
   ========================================================= */
function toast(text, kind = 'player') { G.toasts.push({ text, kind, t: performance.now() }); renderToasts(); }
function pumpLog() {
  while (G.logSeen < W.log.length) {
    const e = W.log[G.logSeen++];
    toast(e.text, e.kind);
  }
}
function renderToasts() {
  const now = performance.now();
  G.toasts = G.toasts.filter(t => now - t.t < 7000).slice(-4);
  $('#toasts').innerHTML = G.toasts.map(t => `<p class="k-${t.kind}" style="opacity:${Math.min(1, (7000 - (now - t.t)) / 1500)}">${esc(t.text)}</p>`).join('');
}

/* =========================================================
   위쪽 상태 표시: 하루 게이지
   ========================================================= */
function renderHud() {
  const p = W.player;
  const left = (DAY_END - W.time) / (DAY_END - DAY_START);
  $('#hud').innerHTML = `
    <div class="day"><b>${W.day}일째</b><span>${clockText(W.time)}</span></div>
    <div class="gauge" title="오늘 남은 시간"><i style="width:${(left * 100).toFixed(1)}%"></i>
      <em style="left:${((NOON - DAY_START) / (DAY_END - DAY_START) * 100).toFixed(1)}%"></em>
      <em style="left:${((DUSK - DAY_START) / (DAY_END - DAY_START) * 100).toFixed(1)}%"></em></div>
    <div class="hp"><span>체력</span><span class="bar"><i style="width:${p.hp / p.maxHp * 100}%"></i></span><span>${p.hp}</span></div>
    <div class="money">${p.money}냥</div>
    <div class="debt">빚 ${p.debt}냥 <small>D-${Math.max(0, CONFIG.LAST_DAY - W.day)}</small></div>`;
}

/* =========================================================
   그리기
   ========================================================= */
function rng(seed) { return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }
function hashStr(s) { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 2147483647; return h || 1; }

function pline(g, x1, y1, x2, y2, r) {
  const j = () => (r() - 0.5) * 1.6;
  g.beginPath();
  g.moveTo(x1 + j(), y1 + j());
  g.quadraticCurveTo((x1 + x2) / 2 + j() * 1.5, (y1 + y2) / 2 + j() * 1.5, x2 + j(), y2 + j());
  g.stroke();
}
function prect(g, x, y, w, h, r, fill) {
  if (fill) { g.fillStyle = fill; g.fillRect(x, y, w, h); }
  pline(g, x, y, x + w, y, r); pline(g, x + w, y, x + w, y + h, r);
  pline(g, x + w, y + h, x, y + h, r); pline(g, x, y + h, x, y, r);
}
function hatch(g, x, y, w, h, gap = 5, color = '#8a8a8a') {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.strokeStyle = color; g.lineWidth = 0.8;
  for (let i = -h; i < w; i += gap) { g.beginPath(); g.moveTo(x + i, y + h); g.lineTo(x + i + h, y); g.stroke(); }
  g.restore();
}
function sketchCircle(g, cx, cy, rad, r, fill) {
  g.beginPath();
  for (let a = 0; a <= Math.PI * 2 + 0.01; a += Math.PI / 8) {
    const rr = rad + (r() - 0.5) * 1.6;
    const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
    a ? g.lineTo(x, y) : g.moveTo(x, y);
  }
  g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  g.stroke();
}

const PAPER = '#fbfaf4', INK = '#2b2b2b', FIRE = '#d9480f';
const STRUCT_BOXES = {};
function structureBoxes(mapId) {
  if (STRUCT_BOXES[mapId]) return STRUCT_BOXES[mapId];
  const m = MAPS[mapId], seen = new Set(), boxes = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const ch = m.rows[y][x];
    if (!m.legend[ch] || seen.has(x + ',' + y)) continue;
    let minX = x, maxX = x, minY = y, maxY = y;
    const q = [[x, y]]; seen.add(x + ',' + y);
    while (q.length) {
      const [cx, cy] = q.pop();
      minX = Math.min(minX, cx); maxX = Math.max(maxX, cx); minY = Math.min(minY, cy); maxY = Math.max(maxY, cy);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy;
        if (tileAt(mapId, nx, ny) === ch && !seen.has(nx + ',' + ny)) { seen.add(nx + ',' + ny); q.push([nx, ny]); }
      }
    }
    boxes.push({ id: m.legend[ch], x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 });
  }
  return (STRUCT_BOXES[mapId] = boxes);
}

function drawFlames(g, x, y, w) {
  g.save(); g.fillStyle = FIRE; g.strokeStyle = '#9c2f06'; g.lineWidth = 1.2;
  for (let i = 0; i < 4; i++) {
    const fx = x + w * (0.15 + i * 0.23), fh = 22 + (i % 2) * 12;
    g.beginPath();
    g.moveTo(fx - 8, y);
    g.bezierCurveTo(fx - 11, y - fh * 0.5, fx - 2, y - fh * 0.6, fx, y - fh);
    g.bezierCurveTo(fx + 3, y - fh * 0.55, fx + 11, y - fh * 0.45, fx + 8, y);
    g.closePath(); g.globalAlpha = 0.85; g.fill(); g.globalAlpha = 1; g.stroke();
  }
  g.restore();
}

function drawStructure(g, b, r) {
  const x = b.x * TILE, y = b.y * TILE, w = b.w * TILE, h = b.h * TILE;
  const st = STRUCTURES[b.id];
  const bd = st.building && W.buildings[st.building];
  g.strokeStyle = INK; g.lineWidth = 1.6;
  if (bd && bd.status === 'burnt') {
    prect(g, x + 4, y + h * 0.45, w - 8, h * 0.55 - 4, r, '#f1efe8');
    hatch(g, x + 4, y + h * 0.45, w - 8, h * 0.55 - 4, 3, '#444');
    pline(g, x + 6, y + h * 0.45, x + 18, y + h * 0.2, r);
    pline(g, x + w - 8, y + h * 0.45, x + w - 22, y + h * 0.15, r);
    drawFlames(g, x + 4, y + h * 0.5, w - 8);
    label(g, `${st.name} (불탄 자리)`, x + w / 2, y + h - 8, FIRE);
    return;
  }
  if (bd && bd.status === 'rebuilding') {
    prect(g, x + 4, y + h * 0.35, w - 8, h * 0.65 - 4, r, PAPER);
    for (let i = 0; i <= 4; i++) pline(g, x + 4 + i * (w - 8) / 4, y + h * 0.15, x + 4 + i * (w - 8) / 4, y + h - 4, r);
    pline(g, x + 4, y + h * 0.6, x + w - 4, y + h * 0.6, r);
    label(g, `${st.name} 공사 중 (${bd.rebuildLeft}일)`, x + w / 2, y + h - 8);
    return;
  }
  if (b.id === 'stall') {
    prect(g, x + 4, y + 6, w - 8, 22, r, PAPER);
    for (let i = 0; i < (w - 8) / 16; i++) if (i % 2 === 0) hatch(g, x + 4 + i * 16, y + 6, 16, 22, 3);
    pline(g, x + 8, y + 28, x + 8, y + h - 6, r); pline(g, x + w - 8, y + 28, x + w - 8, y + h - 6, r);
    prect(g, x + 4, y + h - 36, w - 8, 18, r, PAPER);
    const tools = Math.min(6, W.buildings.stall.tools);
    for (let i = 0; i < tools; i++) pline(g, x + 16 + i * 14, y + h - 34, x + 22 + i * 14, y + h - 46, r);
    label(g, st.name, x + w / 2, y + h - 6);
    return;
  }
  // 일반 집
  const roof = Math.min(h * 0.45, 52);
  prect(g, x + 6, y + roof, w - 12, h - roof - 4, r, PAPER);
  g.beginPath(); g.moveTo(x, y + roof); g.lineTo(x + w / 2, y + 4); g.lineTo(x + w, y + roof); g.closePath();
  g.fillStyle = PAPER; g.fill(); g.stroke();
  g.save(); g.clip(); hatch(g, x, y, w, roof, 5); g.restore();   // 지붕 모양 안에만 빗금
  g.beginPath(); g.moveTo(x, y + roof); g.lineTo(x + w / 2, y + 4); g.lineTo(x + w, y + roof); g.stroke();
  prect(g, x + w / 2 - 8, y + h - 26, 16, 22, r, PAPER);                       // 문
  if (w > 70) { prect(g, x + 14, y + roof + 10, 14, 12, r, PAPER); prect(g, x + w - 28, y + roof + 10, 14, 12, r, PAPER); }
  if (b.id === 'smithy') { prect(g, x + w - 34, y + 2, 12, 26, r, PAPER); }
  if (b.id === 'chief') { pline(g, x + w - 4, y + h - 4, x + w - 4, y - 2, r); g.beginPath(); g.moveTo(x + w - 4, y - 2); g.lineTo(x + w + 14, y + 4); g.lineTo(x + w - 4, y + 10); g.closePath(); g.stroke(); }
  if (b.id !== 'house') label(g, structureTitle(b.id), x + w / 2, y + roof + (h - roof) / 2 - 2);
}

function label(g, text, x, y, color = INK) {
  g.save();
  g.font = '600 12px "Noto Sans KR", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = g.measureText(text).width + 8;
  g.fillStyle = PAPER; g.fillRect(x - w / 2, y - 8, w, 16);
  g.fillStyle = color; g.fillText(text, x, y);
  g.restore();
}

function drawStatic() {
  if (!G.staticCv) { G.staticCv = document.createElement('canvas'); G.staticCv.width = COLS * TILE * SCALE; G.staticCv.height = ROWS * TILE * SCALE; }
  const g = G.staticCv.getContext('2d');
  const mapId = W.player.map;
  const r = rng(hashStr(mapId));
  g.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.fillStyle = PAPER; g.fillRect(0, 0, COLS * TILE, ROWS * TILE);
  g.strokeStyle = '#e1e7ee'; g.lineWidth = 1;
  for (let y = 16; y < ROWS * TILE; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(COLS * TILE, y); g.stroke(); }
  g.strokeStyle = INK; g.lineWidth = 1.5;

  for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
    const t = MAPS[mapId].rows[ty][tx], x = tx * TILE, y = ty * TILE;
    g.strokeStyle = INK; g.lineWidth = 1.5;
    if (t === 'T') {
      pline(g, x + 16, y + 30, x + 16, y + 20, r);
      sketchCircle(g, x + 16, y + 13, 11, r, PAPER);
      hatch(g, x + 8, y + 6, 14, 14, 4);
    } else if (t === '#') {
      g.beginPath(); g.ellipse(x + 16, y + 18, 14, 11, 0, 0, Math.PI * 2);  // 둥근 바위
      g.fillStyle = '#efeee8'; g.fill(); g.stroke();
      g.save(); g.clip(); hatch(g, x + 2, y + 18, 28, 12, 3); g.restore();
      pline(g, x + 9, y + 13, x + 14, y + 10, r);
    } else if (t === 'o') {
      g.beginPath(); g.moveTo(x + 3, y + 26); g.lineTo(x + 7, y + 9); g.lineTo(x + 18, y + 4); g.lineTo(x + 28, y + 12); g.lineTo(x + 29, y + 27); g.closePath();
      g.fillStyle = '#e7e6e0'; g.fill(); g.stroke();
      g.fillStyle = INK; for (const [a, b] of [[12, 14], [20, 19], [15, 22], [22, 11]]) { g.beginPath(); g.arc(x + a, y + b, 1.8, 0, 7); g.fill(); }
    } else if (t === 'w') {
      sketchCircle(g, x + 16, y + 16, 12, r, PAPER); sketchCircle(g, x + 16, y + 16, 6, r, '#d6d6d0');
    } else if (t === 'h' && !W.herbsTaken[`${mapId}:${tx},${ty}`]) {
      pline(g, x + 16, y + 28, x + 16, y + 12, r);
      for (const [a, b, c, d] of [[16, 20, 8, 14], [16, 16, 24, 10], [16, 13, 12, 6]]) { g.beginPath(); g.moveTo(x + a, y + b); g.quadraticCurveTo(x + (a + c) / 2 - 3, y + b - 6, x + c, y + d); g.quadraticCurveTo(x + (a + c) / 2 + 3, y + b - 1, x + a, y + b); g.stroke(); }
    } else if (t === 'p') {
      const n = Math.min(10, Math.ceil(pileTotal() / 3));
      for (let i = 0; i < n; i++) { const row = i < 6 ? 0 : 1, col = row ? i - 6 : i; sketchCircle(g, x + 6 + col * 9 + row * 6 + (tx % 2 ? -10 : 0), y + 24 - row * 8, 4.5, r, '#d8d8d2'); }
    }
  }
  for (const b of structureBoxes(mapId)) drawStructure(g, b, r);
  if (MAPS[mapId].rows.some(row => row.includes('p'))) {
    const py = MAPS[mapId].rows.findIndex(row => row.includes('p')), px = MAPS[mapId].rows[py].indexOf('p');
    label(g, `광석 더미 ${pileTotal()}`, px * TILE + TILE, py * TILE - 6);
  }
  G.staticDirty = false;
}

function drawPerson(g, rx, ry, opts, t) {
  const x = rx * TILE, y = ry * TILE;
  const bob = G.started ? Math.sin(t / 300 + (opts.phase || 0)) * 1.2 : 0;
  const cx = x + 16, top = y + 2 + bob;
  g.strokeStyle = INK; g.lineWidth = 1.6;
  g.beginPath(); g.arc(cx, top + 7, 5.5, 0, Math.PI * 2);
  g.fillStyle = opts.me ? INK : PAPER; g.fill(); g.stroke();
  g.beginPath();
  g.moveTo(cx, top + 12.5); g.lineTo(cx, top + 21);
  g.moveTo(cx - 6, top + 16); g.lineTo(cx + 6, top + 16);
  const sw = opts.walking ? Math.sin(t / 70) * 3 : 0;
  g.moveTo(cx, top + 21); g.lineTo(cx - 4 + sw, top + 28);
  g.moveTo(cx, top + 21); g.lineTo(cx + 4 - sw, top + 28);
  g.stroke();
  if (opts.me && W.player.equip.weapon) { g.beginPath(); g.moveTo(cx + 6, top + 16); g.lineTo(cx + 11, top + 9); g.stroke(); }
  if (opts.name) {
    g.save(); g.font = '500 10px "Noto Sans KR", sans-serif'; g.textAlign = 'center';
    g.fillStyle = 'rgba(251,250,244,0.85)'; const w = g.measureText(opts.name).width + 6; g.fillRect(cx - w / 2, y + 30, w, 12);
    g.fillStyle = INK; g.fillText(opts.name, cx, y + 39); g.restore();
  }
  if (opts.mark) {
    g.save(); g.font = '700 13px "Noto Sans KR", sans-serif'; g.textAlign = 'center';
    g.fillStyle = PAPER; g.fillRect(cx + 4, top - 8, 12, 14); g.strokeRect(cx + 4, top - 8, 12, 14);
    g.fillStyle = INK; g.fillText(opts.mark, cx + 10, top + 3); g.restore();
  }
}

function drawMonster(g, m, t) {
  const T = MONSTERS[m.type];
  const x = m.rx * TILE, y = m.ry * TILE;
  const big = m.type === 'wolfking' ? 1.25 : 1;
  const cx = x + 16, cy = y + 19 + Math.sin(t / 200 + m.x) * 0.8;
  g.save(); g.translate(cx, cy); g.scale(big, big);
  g.strokeStyle = INK; g.lineWidth = 1.5; g.fillStyle = PAPER;
  if (m.type === 'boar') {
    g.beginPath(); g.ellipse(0, 0, 11, 7.5, 0, 0, 7); g.fill(); g.stroke();
    hatch(g, -10, -7, 20, 14, 4);
    g.beginPath(); g.moveTo(10, -2); g.lineTo(15, 1); g.moveTo(10, 2); g.lineTo(14, 4); g.stroke();
    for (const lx of [-6, -2, 3, 7]) { g.beginPath(); g.moveTo(lx, 6); g.lineTo(lx, 10); g.stroke(); }
  } else {
    g.beginPath(); g.ellipse(-1, 1, 10, 5.5, 0, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(8, -2); g.lineTo(15, 0); g.lineTo(9, 4); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(9, -2); g.lineTo(10, -7); g.lineTo(12, -1); g.stroke();
    g.beginPath(); g.moveTo(-10, 0); g.quadraticCurveTo(-15, -4, -16, -8); g.stroke();
    for (const lx of [-7, -3, 3, 6]) { g.beginPath(); g.moveTo(lx, 5); g.lineTo(lx, 10); g.stroke(); }
    g.fillStyle = m.type === 'wolfking' ? '#c0281a' : INK;
    g.beginPath(); g.arc(11, 0, 1.3, 0, 7); g.fill();
  }
  g.restore();
  if (m.hp < T.hp) {
    g.strokeStyle = INK; g.lineWidth = 1; g.strokeRect(x + 4, y + 1, 24, 4);
    g.fillStyle = INK; g.fillRect(x + 4, y + 1, 24 * Math.max(0, m.hp) / T.hp, 4);
  }
}

function render(t) {
  const g = ctx;
  g.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  if (G.staticDirty) drawStatic();
  g.drawImage(G.staticCv, 0, 0, COLS * TILE, ROWS * TILE);
  g.lineCap = 'round'; g.lineJoin = 'round';

  if (W.player.map === 'forest') for (const m of W.monsters) if (m.hp > 0) drawMonster(g, m, t);
  for (const e of G.ents) {
    const n = W.npcs[e.id];
    let mark = null;
    if ((n.rel.player || 0) <= -50) mark = '…';
    else if (!W.today.rumorAsked[n.id] && W.crimes.some(c => n.knows[c.id] && !W.player.knows[c.id] && c.perp !== 'player')) mark = '!';
    drawPerson(g, e.rx, e.ry, { name: n.name, phase: e.x, walking: Math.abs(e.rx - e.x) + Math.abs(e.ry - e.y) > 0.05, mark }, t);
  }
  const p = W.player;
  if (G.started) drawPerson(g, G.rx, G.ry, { me: true, name: '나', walking: Math.abs(G.rx - p.x) + Math.abs(G.ry - p.y) > 0.05 }, t);

  // 앞에 있는 것 표시
  const tgt = G.started && !G.ui && !G.dayOver ? frontTarget() : null;
  const pr = $('#prompt');
  if (tgt) {
    const f = frontTile();
    g.save(); g.strokeStyle = INK; g.setLineDash([3, 3]); g.lineWidth = 1.2;
    g.strokeRect(f.x * TILE + 2, f.y * TILE + 2, TILE - 4, TILE - 4); g.restore();
    pr.textContent = `Space · ${tgt.label}`;
    pr.hidden = false;
  } else pr.hidden = true;

  // 떠오르는 숫자
  const now = performance.now();
  G.floats = G.floats.filter(f => now - f.t < 900);
  for (const f of G.floats) {
    const k = (now - f.t) / 900;
    g.save(); g.globalAlpha = 1 - k; g.fillStyle = f.color; g.font = '700 14px "Noto Sans KR", sans-serif'; g.textAlign = 'center';
    g.fillText(f.text, f.x * TILE + 16, f.y * TILE - 2 - k * 14); g.restore();
  }

  // 저녁이 되면 종이가 어두워진다
  if (W.time > 16 * 60) {
    const k = Math.min(1, (W.time - 16 * 60) / (8 * 60));
    g.fillStyle = `rgba(30,34,48,${(k * 0.38).toFixed(3)})`;
    g.fillRect(0, 0, COLS * TILE, ROWS * TILE);
  }
}

/* =========================================================
   매 프레임
   ========================================================= */
let lastHud = 0;
function loop(t) {
  if (G.started && !W.over) {
    const p = W.player;
    const lerp = (a, b) => a + (b - a) * 0.35;
    G.rx = lerp(G.rx, p.x); G.ry = lerp(G.ry, p.y);
    for (const e of G.ents) { e.rx = lerp(e.rx, e.x); e.ry = lerp(e.ry, e.y); }
    for (const m of W.monsters) { if (m.rx === undefined) { m.rx = m.x; m.ry = m.y; } m.rx = lerp(m.rx, m.x); m.ry = lerp(m.ry, m.y); }

    if (!G.ui && !G.dayOver) {
      if (G.held.length && t - G.lastStep > STEP_MS) { G.lastStep = t; tryStep(G.held[G.held.length - 1]); }
      if (t - G.lastWander > 1600) { G.lastWander = t; wander(); }
      if (p.map === 'forest' && t - G.lastAI > 480) { G.lastAI = t; monstersAct(); }
    }
    pumpLog();
  }
  render(t);
  if (t - lastHud > 120) { lastHud = t; renderHud(); renderToasts(); }
  requestAnimationFrame(loop);
}

function wander() {
  const e = R.pick(G.ents);
  if (!e) return;
  const [dx, dy] = R.pick(Object.values(DIRS));
  const nx = e.x + dx, ny = e.y + dy;
  if (Math.abs(nx - e.hx) > 2 || Math.abs(ny - e.hy) > 2) return;
  if (isBlockedTile(W.player.map, nx, ny) || occupied(nx, ny) || exitAt(W.player.map, nx, ny)) return;
  e.x = nx; e.y = ny;
}

/* =========================================================
   입력
   ========================================================= */
const KEYMAP = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right' };

function onKey(e) {
  if (e.target.tagName === 'INPUT') { if (e.key === 'Enter') startGame(); return; }
  const k = e.key;
  if (!$('#modal').hidden) {
    if (k === ' ' || k === 'Enter') { e.preventDefault(); const b = $('#modal [data-next], #modal [data-restart]'); if (b) b.click(); }
    return;
  }
  if (!G.started || W.over) return;
  if (G.ui === 'menu' || G.ui === 'talk') {
    const n = currentOptions().length;
    if (k === 'ArrowUp' || k === 'w' || k === 'W') { G.sel = (G.sel + n - 1) % n; renderBox(); }
    else if (k === 'ArrowDown' || k === 's' || k === 'S') { G.sel = (G.sel + 1) % n; renderBox(); }
    else if (k === ' ' || k === 'Enter' || k === 'e' || k === 'E') choose(G.sel);
    else if (k === 'Escape' || k === 'Backspace') backBox();
    else if (/^[1-9]$/.test(k)) choose(+k - 1);
    e.preventDefault();
    return;
  }
  if (G.ui === 'overlay') {
    if (k === 'Escape' || k === 'i' || k === 'I' || k === 'j' || k === 'J' || k === 'p' || k === 'P') closeOverlay();
    e.preventDefault();
    return;
  }
  if (KEYMAP[k]) {
    e.preventDefault();
    const d = KEYMAP[k];
    if (!G.held.includes(d)) { G.held.push(d); if (performance.now() - G.lastStep > STEP_MS) { G.lastStep = performance.now(); tryStep(d); } }
    return;
  }
  if (k === ' ' || k === 'Enter' || k === 'e' || k === 'E') { e.preventDefault(); interact(); }
  else if (k === 'i' || k === 'I') openOverlay('inv');
  else if (k === 'j' || k === 'J') openOverlay('journal');
  else if (k === 'p' || k === 'P') openOverlay('people');
}
function onKeyUp(e) { const d = KEYMAP[e.key]; if (d) G.held = G.held.filter(x => x !== d); }

function onClick(e) {
  const t = e.target.closest('[data-i],[data-item],[data-equip],[data-use],[data-drop],[data-unequip],[data-start],[data-next],[data-restart],[data-pad],[data-open]');
  if (!t) return;
  const d = t.dataset;
  if ('start' in d) return startGame();
  if ('next' in d) return nextDay();
  if ('restart' in d) return location.reload();
  if (!G.started || W.over) return;
  if ('i' in d) { G.sel = +d.i; choose(+d.i); return; }
  if ('item' in d) { G.invSel = d.item; return renderOverlay(); }
  if ('equip' in d) { equipItem(d.equip); G.invSel = null; return renderOverlay(); }
  if ('unequip' in d) { unequip(d.unequip); return renderOverlay(); }
  if ('use' in d) { if (useItem(d.use)) toast(`${josa(ITEMS[d.use].name, '을/를')} 먹었다.`); if (!invCount(d.use)) G.invSel = null; return renderOverlay(); }
  if ('drop' in d) { invRemove(d.drop, invCount(d.drop)); G.invSel = null; return renderOverlay(); }
  if ('open' in d) { if (G.ui === 'overlay') closeOverlay(); else if (!G.ui) openOverlay(d.open); return; }
  if ('pad' in d) {
    if (G.ui === 'menu' || G.ui === 'talk') {
      if (d.pad === 'up') { G.sel = Math.max(0, G.sel - 1); renderBox(); }
      else if (d.pad === 'down') { G.sel = Math.min(currentOptions().length - 1, G.sel + 1); renderBox(); }
      else if (d.pad === 'act') choose(G.sel);
      else if (d.pad === 'back') backBox();
      return;
    }
    if (G.ui === 'overlay') { closeOverlay(); return; }
    if (d.pad === 'act') interact();
    else if (d.pad === 'back') return;
    else tryStep(d.pad);
  }
}

/* =========================================================
   모달: 시작, 밤의 일지, 결말
   ========================================================= */
function openModal(html) { const m = $('#modal'); m.innerHTML = `<div class="sheet">${html}</div>`; m.hidden = false; m.scrollTop = 0; }
function closeModal() { $('#modal').hidden = true; }
function entryHTML(e) { return `<p class="k-${e.kind}">${esc(e.text)}</p>`; }

function showNightPage() {
  const all = W.log.filter(e => e.day === W.day);
  const important = all.filter(e => !['world', 'time'].includes(e.kind));
  const world = all.filter(e => e.kind === 'world').slice(-3);
  openModal(`<h2>${W.day}일째 밤</h2>
    <div class="diary">${important.length ? important.map(entryHTML).join('') : '<p>조용한 하루였다.</p>'}
    ${world.length ? `<div class="worldnote">${world.map(entryHTML).join('')}</div>` : ''}</div>
    <p class="sign">— 운영자의 일지</p>
    <button class="big" data-next>${W.over ? '이야기의 끝으로' : '다음 날 아침 (Space)'}</button>`);
}

function showEnding() {
  const e = W.endingData;
  openModal(`<h2>${esc(W.player.name)}의 이야기</h2>
    <p class="legend-title">「${esc(e.title)}」</p>
    <p>${esc(e.intro)}</p>
    ${e.story.length ? `<ul class="story">${e.story.map(s => `<li><small>${s.day}일째</small> ${esc(s.text)}</li>`).join('')}</ul>` : ''}
    ${e.people.map(t => `<p>${esc(t)}</p>`).join('')}
    <p class="outcome">${esc(e.outcome)}</p>
    <p class="hint">이 이야기는 다음 판의 마을 사람들에게 전설로 전해집니다.</p>
    <button class="big" data-restart>새로운 인생 시작하기</button>`);
}

function showIntro() {
  const legends = loadLegends();
  const last = legends[legends.length - 1];
  openModal(`<h2>공책 마을</h2>
    <p class="lead">빚 <b>${CONFIG.DEBT}냥</b>을 진 떠돌이가 되어 <b>${CONFIG.LAST_DAY}일</b>을 살아 보세요.</p>
    <div class="keys-help">
      <span><kbd>←↑↓→</kbd> 걷기</span><span><kbd>Space</kbd> 말 걸기 · 조사 · 공격</span>
      <span><kbd>I</kbd> 가방</span><span><kbd>J</kbd> 일지</span><span><kbd>P</kbd> 사람들</span>
    </div>
    <p class="hint">걷고, 일하고, 이야기하고, 싸울 때마다 하루 게이지가 닳습니다.</p>
    ${last ? `<p class="legend-note">이 마을엔 「${esc(last.title)}」 ${esc(last.name)}의 이야기가 전해집니다.</p>` : ''}
    <label class="name">이름 <input id="pname" maxlength="8" value="나그네" autocomplete="off"></label>
    <button class="big" data-start>그림 속으로 들어가기</button>`);
}

function startGame() {
  const name = ($('#pname') && $('#pname').value.trim()) || '나그네';
  W = createWorld(name);
  startDay();
  if (W.legends.length) {
    const L = W.legends[W.legends.length - 1];
    log(`(운영자 메모: 이 마을엔 예전에 ${josa(L.name, '이라는/라는')} ${josa(L.title, '이/가')} 살았다는 이야기가 전해진다.)`, 'memo');
  }
  log(`${josa(name, '은/는')} 빚 ${CONFIG.DEBT}냥을 지고 이 마을에 왔다.`, 'public');
  G.started = true;
  G.logSeen = 0;
  closeModal();
  document.body.classList.remove('frozen');
  document.body.classList.add('waking');
  setTimeout(() => document.body.classList.remove('waking'), 1500);
  enterMap(W.player.map);
  toast('헛간 앞. 마을 광장은 오른쪽으로.', 'place');
}

/* =========================================================
   시작
   ========================================================= */
window.addEventListener('DOMContentLoaded', () => {
  cv = $('#cv');
  cv.width = COLS * TILE * SCALE;
  cv.height = ROWS * TILE * SCALE;
  ctx = cv.getContext('2d');
  buildIcons();
  W = createWorld('나그네');
  startDay();
  enterMap(W.player.map);
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => { G.held = []; });
  document.addEventListener('click', onClick);
  if (document.fonts) document.fonts.ready.then(() => { G.staticDirty = true; });
  showIntro();
  requestAnimationFrame(loop);
});
