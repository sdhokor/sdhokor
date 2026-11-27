'use strict';
/* ===== 게임 진행: 입력 · 이동 · 행동 · 전투 · 건물 · 하루 · 그리기 ===== */
const G = {
  area: 'village', held: [], keys: {}, boil: 0, boilT: 0, frozen: true, on: false, t: 0, rt: {}, mons: {}, fx: [], bub: [], burn: {},
  fade: 0, fadeFn: null, ground: null, groundArea: null, solid: {}, night: false, flash: 0, shake: 0, tipT: 0, chatT: 0, bubT: 0,
  pr: { mv: null, atkT: 0, hurtT: 0, lock: 0, stepN: 0 },
};
let cv, ctx;

/* ---------- 지형 판정 ---------- */
function objHere(o) { return !o.re || o.t === 'tree' || o.t === 'wheat'; }
function objSolid(o) { return !o.re ? true : o.t === 'tree'; }
function buildSolid(a) {
  const g = []; for (let y = 0; y < MH; y++) { g.push([]); for (let x = 0; x < MW; x++) g[y].push('#~T='.includes(TILES[a][y][x]) ? 1 : 0); }
  S.objs[a].forEach(o => { if (objSolid(o)) g[o.y][o.x] = 1; });
  for (const k in BLDS) { const b = BLDS[k], st = S.bld[k].st; if (b.area === a && st !== 'lot' && st !== 'mylot') for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) g[y][x] = 1; }
  return g;
}
function dirty() { G.solid = {}; for (const id in G.rt) G.rt[id].path = null; }
function solidAt(a, x, y) { if (x < 0 || y < 0 || x >= MW || y >= MH) return true; const g = G.solid[a] || (G.solid[a] = buildSolid(a)); return !!g[y][x]; }
function npcAt(a, x, y) { for (const id of NPC_IDS) { const n = S.npcs[id]; if (!n.gone && n.area === a && n.x === x && n.y === y) return id; } return null; }
function monAt(a, x, y) { return (G.mons[a] || []).find(m => m.x === x && m.y === y) || null; }
function blocked(a, x, y) { const P = S.player; return solidAt(a, x, y) || !!npcAt(a, x, y) || !!monAt(a, x, y) || (P.area === a && P.x === x && P.y === y); }
function bldAt(a, x, y) { for (const k in BLDS) { const b = BLDS[k]; if (b.area === a && x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h) return k; } return null; }
function bfs(a, sx, sy, tx, ty, av) {
  if (sx === tx && sy === ty) return [];
  const prev = new Int16Array(MW * MH).fill(-1), q = [sy * MW + sx]; prev[q[0]] = q[0];
  for (let h = 0; h < q.length; h++) {
    const c = q[h], cx = c % MW, cy = (c / MW) | 0;
    for (let d = 0; d < 4; d++) {
      const nx = cx + DX[d], ny = cy + DY[d], k = ny * MW + nx;
      if (nx < 0 || ny < 0 || nx >= MW || ny >= MH || prev[k] >= 0) continue;
      if ((solidAt(a, nx, ny) && !(nx === tx && ny === ty)) || (av && nx === av[0] && ny === av[1])) continue;
      prev[k] = c;
      if (nx === tx && ny === ty) { const p = []; let u = k; while (u !== q[0]) { p.unshift([u % MW, (u / MW) | 0]); u = prev[u]; } return p; }
      q.push(k);
    }
  }
  return null;
}

/* ---------- 시간: 연필이 닳는다 ---------- */
function spend(n) {
  if (G.frozen || !G.on) return;
  const p0 = phaseOf(S.gauge); S.gauge = Math.max(0, S.gauge - n); const p1 = phaseOf(S.gauge);
  if (p1 !== p0) { toast(['', '해가 높이 떴다.', '해가 기운다. 사람들이 마을로 모인다.', '어둑해진다. 곧 하루가 끝난다.'][p1]); for (const id in G.rt) G.rt[id].bubCd = 0; }
  if (S.gauge <= 0) G.night = true;
}

/* ---------- 하루 시작/끝 ---------- */
function resetRuntime() {
  G.rt = {}; NPC_IDS.forEach(id => { const n = S.npcs[id]; G.rt[id] = { px: n.x * TS, py: n.y * TS, mv: null, path: null, key: '', wait: 0, dir: 2, bubCd: 0, wt: null, working: false, step: 0 }; });
  G.pr.mv = null; G.pr.px = S.player.x * TS; G.pr.py = S.player.y * TS; G.area = S.player.area; G.ground = null; G.burn = {}; G.fx = []; G.bub = []; dirty();
}
function spawnMonsters() {
  G.mons = { village: [], farm: [], forest: [], hill: [] };
  const place = (a, k, n, ok) => { for (let i = 0, t = 0; i < n && t < 200; t++) { const x = 1 + rnd(MW - 2), y = 1 + rnd(MH - 2); if (TILES[a][y][x] !== '.' || blocked(a, x, y) || !ok(x, y)) continue; G.mons[a].push({ k, x, y, hp: MONS[k].hp, px: x * TS, py: y * TS, mv: null, cd: 600 + rnd(600), acd: 0, dir: 1, step: 0, hurt: 0, angry: false, seed: rnd(999) }); i++; } };
  place('forest', 'boar', 2, (x, y) => x < 17);
  place('forest', 'wolf', 1 + Math.floor(S.threat / 3), (x, y) => x < 16);
  if (S.day >= 3 && !S.flags.wwolf && Math.random() < 0.55) place('forest', 'wwolf', 1, (x, y) => x < 9 && y > 7);
  place('hill', 'bat', 3, (x, y) => (x < 9 || x > 14) && y < 11);
}
function endDay(how) {
  const P = S.player; G.night = false;
  if (how === 'inn') { P.coins -= 8; S.today.spent += 8; }
  if (how === 'collapse') { const lost = Math.floor(P.coins * 0.3); P.coins -= lost; const best = NPC_IDS.filter(alive).sort((a, b) => S.npcs[b].rel - S.npcs[a].rel)[0]; if (best) { remember(best, 'rescue'); note(`쓰러진 나를 ${NPCS[best].n}${josa(NPCS[best].n, '이', '가')} 업어 왔다.${lost ? ` 주머니에서 ${lost}닢이 사라졌다.` : ''}`); } }
  if (how === 'camp' && P.coins > 10 && Math.random() < 0.3) { const lost = 3 + rnd(Math.floor(P.coins * 0.2)); P.coins -= lost; note(`자는 사이 ${lost}닢을 도둑맞았다.`); }
  simNight(); writeJournal(how);
  S.day++; S.gauge = 100; S.today = newToday();
  P.hp = (how === 'house' || how === 'inn') ? P.maxhp : Math.max(P.hp, Math.ceil(P.maxhp / 2));
  const home = Object.keys(BLDS).find(k => S.bld[k].st === 'house');
  if (how === 'house' && home) { const [x, y] = doorOf(home); P.area = 'village'; P.x = x; P.y = y; }
  else if (how === 'inn' || how === 'collapse') { P.area = 'village'; P.x = 4; P.y = 11; }
  P.dir = 2;
  morning(); resetRuntime(); spawnMonsters();
  if (S.morningNote) { note(S.morningNote); toast(S.morningNote, 'good'); S.morningNote = null; }
  saveGame(); G.fade = 1;
  openBook(S.journal.length - 1, () => { if (S.day === 8 && !S.flags.week) { S.flags.week = 1; openWin('summary'); } });
}
function nightMenu() {
  const P = S.player, home = Object.keys(BLDS).find(k => S.bld[k].st === 'house'), innOk = S.bld.inn.st === 'ok' && alive('merch') && tierOf(S.npcs.merch.rel) > 0;
  const o = [];
  if (home) o.push({ t: '내 집에서 잔다', hint: '체력 모두 회복', fn: () => endDay('house') });
  o.push({ t: '주막에서 묵는다', hint: '8닢 · 체력 모두 회복', dis: !innOk || P.coins < 8, why: !innOk ? '주막이 받아 주지 않는다.' : '돈이 모자라다.', fn: () => endDay('inn') });
  o.push({ t: '길에서 밤을 새운다', hint: '체력 절반만', fn: () => endDay('camp') });
  openMenu('날이 저물었다', '연필이 다 닳았다. 어디서 눈을 붙일까?', o, true);
}

/* ---------- 행동 ---------- */
function facing() { const P = S.player; return [P.x + DX[P.dir], P.y + DY[P.dir]]; }
function targetAt(x, y) {
  const a = G.area, m = monAt(a, x, y); if (m) return { k: 'mon', m };
  const id = npcAt(a, x, y); if (id) return { k: 'npc', id };
  const o = S.objs[a].find(o => o.x === x && o.y === y && objHere(o) && !(o.re)); if (o) return { k: 'obj', o };
  const b = bldAt(a, x, y); if (b) return { k: 'bld', id: b };
  const here = bldAt(a, S.player.x, S.player.y); if (here) return { k: 'bld', id: here };
  return null;
}
const K = t => `<kbd>Space</kbd> ${t}`;
function hintFor(t) {
  if (!t) return '';
  if (t.k === 'mon') return K('공격') + ' · ' + MONS[t.m.k].n;
  if (t.k === 'npc') return K('말 걸기') + ` · ${NPCS[t.id].job} ${NPCS[t.id].n}`;
  if (t.k === 'bld') { const s = S.bld[t.id].st; return K(s === 'lot' ? '빈터 살펴보기' : s === 'ruin' ? `무너진 ${BLDS[t.id].n}` : s === 'house' ? '내 집' : s === 'stall' ? '내 가판대' : s === 'mylot' ? '내 땅' : BLDS[t.id].n); }
  const o = t.o;
  if (o.t === 'tree') return has('axe') ? K('나무 베기') : '도끼가 있어야 벨 수 있다';
  if (o.t === 'rock' || o.t === 'ore') return has('pickaxe') ? K(o.t === 'ore' ? '쇠 캐기' : '돌 캐기') : '곡괭이가 있어야 캘 수 있다';
  if (o.t === 'herb') return K('약초 뜯기'); if (o.t === 'wheat') return K('밀 거두기'); if (o.t === 'moon') return K('달꽃 꺾기');
  if (o.t === 'well') return K('물 마시기'); if (o.t === 'board') return K('마을 현황 보기');
  return '';
}
function fxText(x, y, t, col) { G.fx.push({ x: x * TS + 20, y: y * TS + 6, t, col: col || INK, life: 900, max: 900 }); }
function give(id, n, x, y) { if (!addItem(id, n)) { toast('가방이 가득 찼다.', 'bad'); return false; } fxText(x, y, `+${n} ${ITEMS[id].n}`, ITEMS[id].rare || INK); if (ITEMS[id].rare) toast(`${ITEMS[id].n}${josa(ITEMS[id].n, '을', '를')} 손에 넣었다!`, 'good'); return true; }

function doAct() {
  const P = S.player, r = G.pr; if (r.lock > 0 || r.mv) return;
  const [fx, fy] = facing(), t = targetAt(fx, fy);
  if (S.flags.tut === 1 && t) { S.flags.tut = 2; G.tipT = 0; }
  if (!t) { r.atkT = 220; r.lock = 260; return; }
  if (t.k === 'npc') { G.rt[t.id].dir = (P.dir + 2) % 4; return openTalk(t.id); }
  if (t.k === 'bld') return bldMenu(t.id);
  if (t.k === 'mon') {
    r.atkT = 220; r.lock = 330; spend(0.5); const m = t.m, dmg = atkOf() + rnd(2);
    m.hp -= dmg; m.hurt = 220; m.angry = true; fxText(m.x, m.y, '-' + dmg); G.shake = 3;
    if (m.hp <= 0) killMon(m); return;
  }
  const o = t.o;
  if (o.t === 'well') { if (S.flags.well === S.day) return toast('오늘은 이미 마셨다.'); S.flags.well = S.day; P.hp = Math.min(P.maxhp, P.hp + 4); spend(1); return toast('시원한 물을 마셨다. 체력 +4', 'good'); }
  if (o.t === 'board') return openWin('town');
  if (o.t === 'tree' || o.t === 'rock' || o.t === 'ore') {
    const tool = o.t === 'tree' ? 'axe' : 'pickaxe';
    if (!has(tool)) return toast(`${ITEMS[tool].n}${josa(ITEMS[tool].n, '이', '가')} 필요하다. 대장간에서 판다.`);
    if (P.inv.length >= 24 && !count(o.t === 'tree' ? 'wood' : 'stone')) return toast('가방이 가득 찼다.', 'bad');
    r.atkT = 220; r.lock = 300; r.tool = tool; spend(1); o.hp--; o.shake = 200; G.shake = 2;
    if (o.hp > 0) return;
    o.re = S.day + REGROW[o.t]; dirty();
    if (o.t === 'tree') { give('wood', 2, o.x, o.y); act('chop'); }
    else if (o.t === 'rock') { give('stone', 2, o.x, o.y); act('mine'); }
    else { give('ore', 1, o.x, o.y); act('mine'); if (Math.random() < 0.07) { if (give('gold', 1, o.x, o.y - 1)) note('돌산에서 금덩이를 캐냈다.'); } }
    return;
  }
  r.lock = 200;
  if (o.t === 'herb') { if (give('herb', 1, o.x, o.y)) { o.re = S.day + REGROW.herb; dirty(); act('herb'); spend(0.7); } }
  else if (o.t === 'moon') { if (give('moonflower', 1, o.x, o.y)) { o.re = 1; dirty(); note('숲 깊은 곳에서 달꽃을 찾았다.'); spend(0.7); } }
  else if (o.t === 'wheat') {
    if (!give('wheat', 1, o.x, o.y)) return; o.re = S.day + REGROW.wheat; dirty(); act('wheat'); spend(0.7);
    const f = S.npcs.farmer;
    if (!f.gone && f.area === 'farm' && tierOf(f.rel) < 4 && Math.abs(f.x - P.x) + Math.abs(f.y - P.y) <= 8) {
      addRel('farmer', S.today.acts.steal ? -1 : -6); if (!S.today.acts.steal) { say2('farmer', '허, 남의 밀을!'); remember('farmer', 'insult'); } act('steal');
    }
  }
}
function killMon(m) {
  const a = G.mons[G.area]; a.splice(a.indexOf(m), 1); act('hunt'); S.kills++;
  if (m.k !== 'bat') S.threat = Math.max(0, S.threat - 1);
  S.tasks.forEach(t => { if (t.type === 'hunt') t.prog++; });
  if (m.k === 'boar') { give('meat', 1, m.x, m.y); if (Math.random() < 0.5) give('hide', 1, m.x, m.y - 1); }
  else if (m.k === 'wolf') { if (Math.random() < 0.65) give('hide', 1, m.x, m.y); if (Math.random() < 0.5) give('fang', 1, m.x, m.y - 1); }
  else if (m.k === 'bat') { if (Math.random() < 0.3) give('fang', 1, m.x, m.y); }
  else if (m.k === 'wwolf') { S.flags.wwolf = 1; give('whitefang', 1, m.x, m.y); note('숲의 흰 늑대를 쓰러뜨렸다.'); worldEvent('숲을 떨게 하던 흰 늑대가 쓰러졌다.'); NPC_IDS.forEach(id => alive(id) && addRel(id, 6)); S.threat = Math.max(0, S.threat - 3); }
}
function say2(id, text) { G.bub = G.bub.filter(b => b.id !== id); G.bub.push({ id, text, until: G.t + 2800 }); }

/* ---------- 건물: 사고 짓고 부수고 태우고 고친다 ---------- */
function rectFree(bid) { const b = BLDS[bid]; for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) if (npcAt(b.area, x, y) || (S.player.x === x && S.player.y === y)) return false; return true; }
function bldMenu(bid) {
  const b = BLDS[bid], bs = S.bld[bid], P = S.player, o = [], ham = has('hammer'), st = bs.st;
  const need = (list) => list.every(([id, n]) => count(id) >= n);
  let title = b.n, sub = '';
  if (st === 'lot') { sub = '주인 없는 땅'; o.push({ t: '이 땅을 산다', hint: `${LOT_PRICE}닢`, dis: P.coins < LOT_PRICE, why: '돈이 모자라다.', fn: () => { P.coins -= LOT_PRICE; S.today.spent += LOT_PRICE; bs.st = 'mylot'; bs.owner = 'me'; clearSpr('b|' + bid); note('마을에 내 땅이 생겼다.'); toast('이제 이 땅은 내 것이다.', 'good'); } }); }
  else if (st === 'mylot') {
    title = '내 땅'; sub = '무엇을 세울까';
    const mk = (kind, cost, g, msg) => () => { if (!rectFree(bid)) return toast('땅 위에 누가 서 있다. 밖에서 지어야 한다.', 'bad'); cost.forEach(([id, n]) => takeItem(id, n)); bs.st = kind; dirty(); spend(g); act('build'); note(msg); worldEvent(kind === 'house' ? '떠돌이가 마을에 집을 짓고 눌러앉았다.' : '떠돌이가 마을에 가판대를 냈다.'); NPC_IDS.forEach(id => alive(id) && addRel(id, 3)); toast(msg, 'good'); G.flash = .6; };
    const hc = [['wood', 8], ['stone', 4]], sc = [['wood', 4]];
    o.push({ t: '집을 짓는다', hint: '나무 8 · 돌 4 · 망치', dis: !ham || !need(hc), why: '재료나 망치가 모자라다.', fn: mk('house', hc, 20, '빈터에 내 집을 지었다.') });
    o.push({ t: '가판대를 세운다', hint: '나무 4 · 망치', dis: !ham || !need(sc), why: '재료나 망치가 모자라다.', fn: mk('stall', sc, 10, '빈터에 가판대를 세웠다.') });
  }
  else if (st === 'house' || st === 'stall') {
    title = st === 'house' ? '내 집' : '내 가판대';
    if (st === 'house') o.push({ t: '잔다', hint: '하루를 마친다', fn: () => endDay('house') });
    else {
      sub = S.stall.length ? S.stall.map(s => `${iconImg(s.id, 22)}${s.n}`).join(' ') : '밤사이 올려 둔 물건이 팔린다';
      o.push({ t: '물건을 올린다', hint: `${S.stall.length}/6`, dis: S.stall.length >= 6 || !P.inv.length, why: '올릴 수 없다.', fn: () => openGear('bag', 'stall', id => { if (ITEMS[id].k === 'quest') return toast('그건 팔 수 없다.'); const n = count(id); takeItem(id, n); const s = S.stall.find(s => s.id === id); if (s) s.n += n; else S.stall.push({ id, n }); toast(`${ITEMS[id].n} ${n}개를 올렸다.`); closeWin(); bldMenu(bid); }) });
      if (S.stall.length) o.push({ t: '물건을 거둔다', fn: () => { S.stall = S.stall.filter(s => !addItem(s.id, s.n)); toast('물건을 거두었다.'); } });
    }
    o.push({ t: '허문다', hint: '망치', dis: !ham, why: '망치가 필요하다.', fn: () => { if (st === 'stall') S.stall.forEach(s => addItem(s.id, s.n)), S.stall = []; bs.st = 'mylot'; dirty(); spend(8); addItem('wood', 2); toast('허물었다.'); } });
  }
  else if (st === 'ok') {
    if (G.burn[bid]) return toast('불타고 있다!', 'bad');
    const ow = bs.owner && alive(bs.owner) ? NPCS[bs.owner] : null; sub = ow ? `${ow.job} ${ow.n}의 일터` : '주인이 떠난 빈 건물';
    if (bid === 'inn' && ow) o.push({ t: '묵는다', hint: '8닢 · 하루를 마친다', dis: P.coins < 8 || tierOf(S.npcs.merch.rel) === 0, why: '받아 주지 않는다.', fn: () => endDay('inn') });
    o.push({ t: '부순다', hint: '망치', dis: !ham, why: '망치가 필요하다.', fn: () => { spend(10); bs.st = 'ruin'; dirty(); G.shake = 10; crime('wreck', bid, G.area, P.x, P.y); } });
    o.push({ t: '불을 지른다', hint: '부싯돌', dis: !has('flint'), why: '부싯돌이 필요하다.', fn: () => { spend(3); G.burn[bid] = 4200; crime('burn', bid, G.area, P.x, P.y); } });
    o.push({ t: '그만둔다', fn: () => { } });
  }
  else if (st === 'ruin') {
    title = '무너진 ' + b.n; sub = bs.repair ? `목수 오동이 고치는 중 · ${bs.repair}일 남음` : '고칠 사람을 기다린다';
    const rc = [['plank', 4], ['stone', 2]];
    o.push({ t: '내 손으로 고친다', hint: '판자 4 · 돌 2 · 망치', dis: !ham || !need(rc), why: '재료나 망치가 모자라다.', fn: () => {
      rc.forEach(([id, n]) => takeItem(id, n)); bs.st = 'ok'; bs.repair = 0; dirty(); spend(15); act('build'); G.flash = .6;
      note(`무너진 ${b.n}${josa(b.n, '을', '를')} 내 손으로 다시 세웠다.`); worldEvent(`떠돌이가 ${b.n}${josa(b.n, '을', '를')} 고쳐 세웠다.`);
      NPC_IDS.forEach(id => { if (!alive(id)) return; addRel(id, id === bs.owner ? 40 : 6); if (id === bs.owner) { remember(id, 'repair'); S.npcs[id].mem = S.npcs[id].mem.filter(m => m.t !== 'crime' || m.v !== bid); } });
    } });
    o.push({ t: '그만둔다', fn: () => { } });
  }
  openMenu(title, sub, o);
}

/* ---------- 갱신 ---------- */
function moveTick(e, rt, dt) { if (!rt.mv) return false; rt.mv.t += dt; const k = Math.min(1, rt.mv.t / rt.mv.dur); rt.px = (rt.mv.fx + (e.x - rt.mv.fx) * k) * TS; rt.py = (rt.mv.fy + (e.y - rt.mv.fy) * k) * TS; if (k >= 1) { rt.mv = null; return true; } return false; }
function travel(ex) {
  G.pr.lock = 400; G.fade = 0.01; G.fadeFn = () => {
    const P = S.player; P.area = ex.to; P.x = ex.tx; P.y = ex.ty; G.area = ex.to; G.pr.px = P.x * TS; G.pr.py = P.y * TS; G.ground = null; G.bub = []; G.fx = [];
    spend(5); G.fx.push({ title: AREAS[ex.to].n, life: 1800, max: 1800 });
  };
}
function updPlayer(dt) {
  const P = S.player, r = G.pr;
  r.lock -= dt; if (r.atkT > 0) r.atkT -= dt; else r.tool = null; if (r.hurtT > 0) r.hurtT -= dt;
  if (moveTick(P, r, dt)) {
    const f = P.eq.feet; spend(f && ITEMS[f].walk ? 0.05 : 0.1);
    const ex = AREAS[G.area].exits.find(e => e.x === P.x && e.y === P.y); if (ex) return travel(ex);
  }
  if (!r.mv && r.lock <= 0 && G.held.length && G.fade === 0) {
    const d = G.held[G.held.length - 1]; P.dir = d; const nx = P.x + DX[d], ny = P.y + DY[d];
    if (!blocked(G.area, nx, ny)) { r.mv = { fx: P.x, fy: P.y, t: 0, dur: 145 }; P.x = nx; P.y = ny; r.stepN++; }
  }
}
function npcGoal(id) {
  const n = S.npcs[id], d = NPCS[id], rt = G.rt[id], ph = phaseOf(S.gauge), b = BLDS[d.bld], door = doorOf(d.bld);
  rt.working = false;
  if (ph === 2 && d.eve) return { a: 'village', x: d.eve[0], y: d.eve[1] };
  if (ph === 1 && d.gather && S.bld[d.bld].st === 'ok') {
    if (!rt.wt || G.t > rt.wt.until || n.area !== b.area) {
      rt.wt = null; const c = S.objs[b.area].filter(o => d.gather.includes(o.t) && !o.re);
      for (let i = 0; i < 6 && c.length && !rt.wt; i++) { const o = pick(c); for (let k = 0; k < 4; k++) { const x = o.x + DX[k], y = o.y + DY[k]; if (!solidAt(b.area, x, y)) { rt.wt = { x, y, ox: o.x, oy: o.y, until: G.t + 9000 + rnd(6000) }; break; } } }
    }
    if (rt.wt) { if (n.area === b.area && n.x === rt.wt.x && n.y === rt.wt.y && !rt.mv) { rt.working = true; const dx = rt.wt.ox - n.x, dy = rt.wt.oy - n.y; rt.dir = dx > 0 ? 1 : dx < 0 ? 3 : dy > 0 ? 2 : 0; } return { a: b.area, x: rt.wt.x, y: rt.wt.y }; }
  }
  return { a: b.area, x: door[0], y: door[1] };
}
function updNpc(id, dt) {
  const n = S.npcs[id], rt = G.rt[id]; if (n.gone || !rt) return;
  if (rt.mv) { moveTick(n, rt, dt); return; }
  const g = npcGoal(id); let tx = g.x, ty = g.y, ex = null;
  if (g.a !== n.area) { const to = n.area === 'village' ? g.a : 'village'; ex = AREAS[n.area].exits.find(e => e.to === to); tx = ex.x; ty = ex.y; }
  if (n.x === tx && n.y === ty) {
    if (ex) { n.area = ex.to; n.x = ex.tx; n.y = ex.ty; rt.px = n.x * TS; rt.py = n.y * TS; rt.path = null; }
    return;
  }
  const key = n.area + tx + ',' + ty;
  if (!rt.path || rt.key !== key || !rt.path.length) { rt.path = bfs(n.area, n.x, n.y, tx, ty); rt.key = key; if (!rt.path) { rt.path = null; return; } }
  const [nx, ny] = rt.path[0], P = S.player;
  if (solidAt(n.area, nx, ny)) { rt.path = null; return; }
  if (P.area === n.area && P.x === nx && P.y === ny) { if ((rt.wait += dt) > 900 && !(nx === tx && ny === ty)) { rt.wait = 0; rt.path = bfs(n.area, n.x, n.y, tx, ty, [P.x, P.y]); } return; } // 길을 막고 서 있으면 돌아서 간다
  if ((npcAt(n.area, nx, ny) || monAt(n.area, nx, ny)) && (rt.wait += dt) < 900) return;
  rt.wait = 0; rt.path.shift(); rt.dir = nx > n.x ? 1 : nx < n.x ? 3 : ny > n.y ? 2 : 0;
  rt.mv = { fx: n.x, fy: n.y, t: 0, dur: 300 }; n.x = nx; n.y = ny; rt.step++;
}
function updMons(dt) {
  const P = S.player, list = G.mons[G.area] || [];
  list.forEach(m => {
    if (m.hurt > 0) m.hurt -= dt; m.acd -= dt;
    if (m.mv) { moveTick(m, m, dt); return; }
    m.cd -= dt; if (m.cd > 0) return;
    const D = MONS[m.k], dx = P.x - m.x, dy = P.y - m.y, dist = Math.abs(dx) + Math.abs(dy), hunt = (D.aggro && dist <= D.aggro) || (m.angry && dist <= 8);
    if (hunt && dist === 1) {
      m.dir = dx > 0 ? 1 : dx < 0 ? 3 : dy > 0 ? 2 : 0;
      if (m.acd <= 0) { m.acd = 1000; m.cd = 300; const dmg = Math.max(1, D.atk - defOf() + rnd(3) - 1); P.hp -= dmg; G.pr.hurtT = 300; G.shake = 6; fxText(P.x, P.y, '-' + dmg, '#c8372d'); m.lunge = 160; if (P.hp <= 0) { P.hp = 0; G.dead = true; } }
      return;
    }
    let dirs = [];
    if (hunt) { const hx = dx > 0 ? 1 : 3, vy = dy > 0 ? 2 : 0; dirs = Math.abs(dx) >= Math.abs(dy) ? [hx, vy] : [vy, hx]; if (dx === 0) dirs = [vy, 1, 3]; if (dy === 0) dirs = [hx, 0, 2]; }
    else if (Math.random() < 0.5) dirs = [rnd(4)]; else { m.cd = 500 + rnd(700); return; }
    for (const d of dirs) {
      const nx = m.x + DX[d], ny = m.y + DY[d];
      if (blocked(G.area, nx, ny) || nx <= 0 || ny <= 0 || nx >= MW - 1 || ny >= MH - 1 || (!hunt && TILES[G.area][ny][nx] === ',')) continue;
      m.dir = d; m.mv = { fx: m.x, fy: m.y, t: 0, dur: D.spd * (hunt ? 1 : 1.5) }; m.x = nx; m.y = ny; m.step++; break;
    }
    m.cd = hunt ? 40 : 300 + rnd(900);
  });
}
function updBubbles(dt) {
  const P = S.player; G.bubT -= dt; G.chatT -= dt;
  if (G.bubT <= 0) {
    G.bubT = 500;
    for (const id of NPC_IDS) {
      const n = S.npcs[id], rt = G.rt[id]; if (n.gone || n.area !== G.area || G.t < rt.bubCd) continue;
      if (Math.abs(n.x - P.x) + Math.abs(n.y - P.y) > 3 && !n.d.shout) continue;
      const t = npcBubble(id); rt.bubCd = G.t + (t ? 26000 : 9000);
      if (t) { say2(id, t); if (!rt.mv && !rt.working) { const dx = P.x - n.x, dy = P.y - n.y; rt.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0); } break; }
    }
  }
  if (G.chatT <= 0) {
    G.chatT = 3500 + rnd(3000);
    const here = NPC_IDS.filter(id => alive(id) && S.npcs[id].area === G.area && !G.rt[id].mv);
    for (const a of here) for (const b of here) {
      if (a >= b) continue; const A = S.npcs[a], B = S.npcs[b];
      if (Math.abs(A.x - B.x) + Math.abs(A.y - B.y) > 2 || G.bub.some(x => x.id === a || x.id === b)) continue;
      const ruin = Object.keys(BLDS).find(k => S.bld[k].st === 'ruin');
      const topic = ruin ? `${BLDS[ruin].n}${josa(BLDS[ruin].n, '이', '가')} 저 꼴이라니…` : (S.stock.bread || 0) < 4 ? '빵이 동났다던데…' : S.threat >= 6 ? '숲에 늑대가…' : S.vtools === 0 ? '연장이 다 닳았어.' : pick(['날이 좋군.', '하하하.', '그래서 말이지…', '요즘 어떤가?', '밀이 잘됐다지.']);
      const w = Math.random() < .5 ? a : b; say2(w, topic); G.rt[a].dir = B.x > A.x ? 1 : B.x < A.x ? 3 : B.y > A.y ? 2 : 0; G.rt[b].dir = (G.rt[a].dir + 2) % 4; return;
    }
  }
}
function update(dt) {
  G.t += dt;
  if (!G.frozen) { G.boilT += dt; if (G.boilT > 240) { G.boilT = 0; G.boil = (G.boil + 1) % 3; } }
  if (G.flash > 0) G.flash = Math.max(0, G.flash - dt / 600); if (G.shake > 0) G.shake = Math.max(0, G.shake - dt / 30);
  if (G.fade > 0) { // 화면 전환
    if (G.fadeFn) { G.fade += dt / 160; if (G.fade >= 1) { G.fade = 1; G.fadeFn(); G.fadeFn = null; } } else G.fade = Math.max(0, G.fade - dt / 220);
  }
  G.fx.forEach(f => f.life -= dt); G.fx = G.fx.filter(f => f.life > 0); G.bub = G.bub.filter(b => b.until > G.t);
  for (const a in S.objs) S.objs[a].forEach(o => { if (o.shake > 0) o.shake -= dt; });
  renderToast();
  if (UI.cur || !G.on) return;
  if (G.frozen) { if (G.held.length) wake(); return; }
  if (G.dead) { G.dead = false; toast('눈앞이 캄캄해졌다…', 'bad'); return endDay('collapse'); }
  if (G.night && !G.pr.mv && G.fade === 0) return nightMenu();
  // 가만히 있어도 연필은 조금씩 닳는다
  spend(dt / 1000 * (S.player.eq.acc && ITEMS[S.player.eq.acc].slow ? 0.14 : 0.2));
  updPlayer(dt); NPC_IDS.forEach(id => updNpc(id, dt)); updMons(dt); updBubbles(dt);
  for (const k in G.burn) { G.burn[k] -= dt; if (G.burn[k] <= 0) { delete G.burn[k]; S.bld[k].st = 'ruin'; dirty(); G.shake = 8; } }
  // 짧은 길잡이
  const tut = S.flags.tut;
  if (tut >= 1 && tut < 4) { G.tipT += dt; if ((tut === 2 || tut === 3) && G.tipT > 9000) { S.flags.tut++; G.tipT = 0; } }
  setTip(tut === 1 ? '<kbd>Space</kbd> 눈앞의 사람·나무·건물에게 행동한다' : tut === 2 ? '위의 <b>연필</b>이 오늘 하루다 — 걷고, 일하고, 말할 때마다 닳는다' : tut === 3 ? '<kbd>I</kbd> 가방 <kbd>E</kbd> 장비 <kbd>J</kbd> 일지 <kbd>M</kbd> 마을' : '');
  const [fx, fy] = facing(); setHint(G.pr.mv ? UI.hintTxt : hintFor(targetAt(fx, fy)));
}
function wake() { G.frozen = false; S.flags.tut = 1; G.flash = 1; G.tipT = 0; toast('그림이 숨을 쉬기 시작했다.', 'good'); }

/* ---------- 그리기 ---------- */
function render() {
  ctx.setTransform(SC, 0, 0, SC, 0, 0);
  const a = G.area, P = S.player, boil = G.boil;
  if (!G.ground || G.groundArea !== a) { G.ground = G.ground || document.createElement('canvas'); G.ground.width = CW * SC; G.ground.height = CH * SC; const g = G.ground.getContext('2d'); g.setTransform(SC, 0, 0, SC, 0, 0); drawGround(g, a); G.groundArea = a; }
  const sx = G.shake ? (Math.random() - .5) * G.shake : 0, sy = G.shake ? (Math.random() - .5) * G.shake : 0;
  ctx.drawImage(G.ground, sx, sy, CW, CH);
  ctx.save(); ctx.translate(sx, sy);
  const L = [];
  for (const k in BLDS) {
    const b = BLDS[k]; if (b.area !== a) continue; const st = S.bld[k].st, c = bldSprite(k, st, boil);
    const fn = () => ctx.drawImage(c, b.x * TS - B_OX, b.y * TS - B_OY, c._w, c._h);
    if (st === 'lot' || st === 'mylot') fn(); else L.push({ y: (b.y + b.h) * TS - 2, fn });
    if (G.burn[k]) L.push({ y: (b.y + b.h) * TS - 1, fn: () => drawFire(b) });
    if (S.bld[k].repair && st === 'ruin') L.push({ y: (b.y + b.h) * TS, fn: () => { const p = new Pen(ctx, 5 + boil, .6); const x = b.x * TS + 8, y = b.y * TS + 6; p.w = 2; p.line(x, y + 70, x, y); p.line(x + 100, y + 70, x + 100, y); p.line(x - 4, y + 20, x + 104, y + 20); p.line(x - 4, y + 46, x + 104, y + 46); p.line(x, y + 46, x + 100, y + 20); } });
  }
  S.objs[a].forEach(o => {
    if (!objHere(o)) return; o._st = o.re ? (o.t === 'tree' ? 'stump' : 'stubble') : null;
    const c = objSprite(o, boil), ox = o.shake > 0 ? Math.sin(o.shake / 18) * 2.5 : 0;
    L.push({ y: (o.y + 1) * TS - (o._st === 'stubble' ? 30 : 0), fn: () => ctx.drawImage(c, o.x * TS - OBJ_OX + ox, o.y * TS - OBJ_OY, c._w, c._h) });
  });
  NPC_IDS.forEach(id => {
    const n = S.npcs[id], rt = G.rt[id]; if (n.gone || n.area !== a) return; const d = NPCS[id];
    L.push({ y: rt.py + TS - 1, fn: () => drawChar(ctx, rt.px, rt.py - 4, d.look, rt.dir, rt.mv ? 1 + rt.step % 2 : 0, hashStr(id) + boil * 31, rt.working && d.tool ? { weapon: d.tool, swing: (Math.sin(G.t / 130) + 1) / 2 } : null) });
  });
  (G.mons[a] || []).forEach(m => L.push({ y: m.py + TS - 1, fn: () => drawMon(ctx, m.px, m.py - 2, m.k, m.dir, m.step % 2, m.seed + boil * 17, m.hurt > 0) }));
  const r = G.pr, sw = r.atkT > 0 ? 1 - r.atkT / 220 : 0;
  L.push({ y: r.py + TS, fn: () => { if (r.hurtT > 0 && Math.floor(r.hurtT / 60) % 2) return; drawChar(ctx, r.px, r.py - 4, ME_LOOK, P.dir, r.mv ? 1 + r.stepN % 2 : 0, 77 + boil * 31, { weapon: r.tool || P.eq.weapon, head: P.eq.head, shield: P.eq.shield, swing: sw }); } });
  L.sort((p, q) => p.y - q.y).forEach(o => o.fn());
  // 말풍선
  ctx.font = '500 12.5px "Noto Sans KR","Malgun Gothic",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  G.bub.forEach(b => {
    const n = S.npcs[b.id], rt = G.rt[b.id]; if (!rt || n.gone || n.area !== a) return;
    const w = ctx.measureText(b.text).width + 16, x = clamp(rt.px + 20, w / 2 + 4, CW - w / 2 - 4), y = rt.py - 24;
    ctx.fillStyle = PAPER; ctx.strokeStyle = INK; ctx.lineWidth = 1.3; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x - w / 2, y - 12, w, 24, 8); else ctx.rect(x - w / 2, y - 12, w, 24); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(rt.px + 15, y + 11.4); ctx.lineTo(rt.px + 20, y + 18); ctx.lineTo(rt.px + 25, y + 11.4); ctx.fillStyle = PAPER; ctx.fill(); ctx.stroke();
    ctx.fillStyle = PAPER; ctx.fillRect(rt.px + 15.6, y + 10, 8.8, 2); ctx.fillStyle = INK; ctx.fillText(b.text, x, y + 1);
  });
  // 떠오르는 글자
  G.fx.forEach(f => {
    const k = f.life / f.max;
    if (f.title) { ctx.globalAlpha = Math.min(1, k * 3, (1 - k) * 6); ctx.font = '700 30px "Noto Serif KR","Batang",serif'; ctx.fillStyle = INK; ctx.fillText(f.title, CW / 2, 70); ctx.globalAlpha = 1; return; }
    ctx.globalAlpha = Math.min(1, k * 2); ctx.font = '700 14px "Noto Sans KR","Malgun Gothic",sans-serif'; ctx.lineWidth = 3; ctx.strokeStyle = PAPER; ctx.strokeText(f.t, f.x, f.y - (1 - k) * 22); ctx.fillStyle = f.col; ctx.fillText(f.t, f.x, f.y - (1 - k) * 22); ctx.globalAlpha = 1;
  });
  ctx.restore();
  // 저녁 · 밤
  const dark = clamp((40 - S.gauge) / 40, 0, 1) * 0.34; if (dark > 0) { ctx.fillStyle = `rgba(34,32,52,${dark})`; ctx.fillRect(0, 0, CW, CH); }
  if (G.frozen && G.on) { ctx.fillStyle = 'rgba(250,246,234,.35)'; ctx.fillRect(0, 0, CW, CH); }
  if (G.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${G.flash * .8})`; ctx.fillRect(0, 0, CW, CH); }
  if (G.fade > 0) { ctx.fillStyle = `rgba(250,246,234,${G.fade})`; ctx.fillRect(0, 0, CW, CH); }
}
function drawFire(b) {
  const p = new Pen(ctx, (G.t / 90) | 0, 1.5), x0 = b.x * TS, y0 = b.y * TS, W = b.w * TS, H = b.h * TS;
  for (let i = 0; i < 7; i++) {
    const x = x0 + 8 + i * (W - 16) / 6, h = 26 + p.r() * 30, y = y0 + H - 12 - p.r() * 50;
    p.ink('#d8571f', 1.6); p.blob([[x - 8, y], [x - 5, y - h * .5], [x, y - h], [x + 4, y - h * .45], [x + 8, y]], 'rgba(240,150,40,.55)');
    p.ink('#e8a520', 1.2); p.blob([[x - 4, y], [x, y - h * .5], [x + 4, y]], 'rgba(250,215,90,.7)');
  }
  p.ink(GRAY, 1.2); for (let i = 0; i < 3; i++) { const x = x0 + 20 + i * 38, y = y0 - 10 - p.r() * 14; p.stroke([[x, y], [x + 6, y - 10], [x - 3, y - 20], [x + 5, y - 32]]); }
}

/* ---------- 입력 ---------- */
const DIRKEY = { ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3 };
function vkey(e) { const typing = document.activeElement && document.activeElement.tagName === 'INPUT'; let key = e.key; if (!typing && e.code) { if (/^Key[A-Z]$/.test(e.code)) key = e.code[3].toLowerCase(); else if (/^Digit\d$/.test(e.code)) key = e.code[5]; else if (e.code === 'Space') key = ' '; } return { key, isComposing: e.isComposing, keyCode: e.keyCode }; }
function onKeyDown(e) {
  if (!G.on) return titleKey(e);
  if (UI.cur) { const r = uiKey(vkey(e)); if (r !== 'pass') e.preventDefault(); return; }
  const d = DIRKEY[e.code];
  if (d !== undefined) { e.preventDefault(); if (G.frozen) wake(); if (!G.held.includes(d)) G.held.push(d); return; }
  if (e.repeat) return;
  if (G.frozen) return;
  if (e.code === 'Space' || e.code === 'KeyZ' || e.code === 'Enter') { e.preventDefault(); doAct(); }
  else if (e.code === 'KeyI') openGear('bag'); else if (e.code === 'KeyE') openGear('eq');
  else if (e.code === 'KeyJ') openBook(); else if (e.code === 'KeyM') openWin('town');
  if (UI.cur) { G.held = []; if (S.flags.tut === 3) S.flags.tut = 4; }
}
function onKeyUp(e) { const d = DIRKEY[e.code]; if (d !== undefined) G.held = G.held.filter(x => x !== d); }

/* ---------- 시작 ---------- */
let titleI = 0;
function showTitle() {
  const sv = hasSave(); titleI = sv ? 1 : 0;
  $('title').style.display = 'flex';
  $('title').innerHTML = `<div class="tbox"><h1>공책 RPG</h1><h2>연필골의 이레</h2>
    <p>당신은 이 세계의 주인공이 아니다.<br>하지만 당신의 삶은 이 마을의 역사가 될 수 있다.</p>
    <div class="tbtn"><span data-t="0">새 이야기</span><span data-t="1" class="${sv ? '' : 'dis'}">이어 쓰기</span></div>
    <small>방향키 이동 · Space 행동 · I 가방 · E 장비 · J 일지 · M 마을</small></div>`;
  drawTitleSel();
}
function drawTitleSel() { $('title').querySelectorAll('[data-t]').forEach(el => el.classList.toggle('cur', +el.dataset.t === titleI)); }
function titleKey(e) {
  if (e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'ArrowUp' || e.code === 'ArrowDown') { if (hasSave()) titleI = 1 - titleI; drawTitleSel(); e.preventDefault(); }
  if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); startGame(titleI === 1); }
}
function startGame(cont) {
  if (!(cont && loadGame())) newGame();
  G.frozen = !S.flags.tut; G.night = S.gauge <= 0; G.dead = false; G.held = [];
  resetRuntime(); spawnMonsters(); G.on = true; G.fade = 1; UI.hudSig = '';
  $('title').style.display = 'none';
  setTip(G.frozen ? '방향키를 누르면 <b>그림이 깨어난다</b>' : '');
}
function fit() { const s = Math.min(window.innerWidth / 960, window.innerHeight / 610); $('stage').style.transform = `translate(-50%,-50%) scale(${s})`; }
let lastT = 0;
function loop(t) {
  const dt = Math.min(50, t - lastT || 16); lastT = t;
  if (G.on) { try { update(dt); render(); updateHud(); } catch (err) { console.error(err); } }
  requestAnimationFrame(loop);
}
window.addEventListener('DOMContentLoaded', () => {
  cv = $('cv'); cv.width = CW * SC; cv.height = CH * SC; ctx = cv.getContext('2d');
  window.addEventListener('keydown', onKeyDown); window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => { G.held = []; }); window.addEventListener('resize', fit);
  $('wins').addEventListener('click', uiClick);
  $('title').addEventListener('click', e => { const el = e.target.closest('[data-t]'); if (el && !el.classList.contains('dis')) startGame(el.dataset.t === '1'); });
  $('pcoin').src = iconURL('coin');
  fit(); showTitle(); requestAnimationFrame(loop);
});
