'use strict';
/* ===== 세계 상태와 시뮬레이션 (경제 · 인물 · 하루 마감 · 일지) ===== */
let S = null;
const SAVE_KEY = 'gongchaek-rpg-fable-v1';

function newToday() { return { acts: {}, notes: [], met: [], rels: {}, earn: 0, spent: 0 }; }
function newGame() {
  const seed = (Math.random() * 1e9) | 0, r = mulberry(seed);
  S = {
    v: 1, seed, day: 1, gauge: 100,
    player: { area: 'village', x: 12, y: 8, dir: 2, hp: 20, maxhp: 20, coins: 40, inv: [], title: '떠돌이',
      eq: { weapon: 'club', head: null, body: 'cloth', shield: null, feet: null, acc: null } },
    objs: genObjects(r), bld: {}, npcs: {},
    stock: { wood: 10, stone: 8, ore: 5, ingot: 3, plank: 5, wheat: 10, bread: 12, herb: 5, potion: 3, meat: 2, axe: 2, pickaxe: 2, hammer: 1, flint: 2, club: 1, sword: 1, helm: 1, strawhat: 2, cloth: 1, leather: 1, shield: 1, shoes: 2, boots: 1 },
    vtools: 4, threat: 1, events: [], journal: [], today: newToday(), tasks: [], fine: 0, crimeToday: null, stall: [],
    stats: { chop: 0, mine: 0, herb: 0, hunt: 0, earn: 0, deliver: 0, build: 0, crime: 0, gift: 0 }, titles: [], flags: { tut: 0, week: 0 }, kills: 0,
  };
  for (const k in BLDS) S.bld[k] = { st: BLDS[k].lot ? 'lot' : 'ok', owner: BLDS[k].owner || null, repair: 0 };
  for (const k of NPC_IDS) {
    const d = NPCS[k], tr = {}; for (const t in d.tr) tr[t] = clamp(d.tr[t] + Math.floor(r() * 3) - 1, 0, 10);
    const [x, y] = doorOf(d.bld);
    S.npcs[k] = { area: BLDS[d.bld].area, x, y, rel: 0, mem: [], mood: 6, hungry: 0, jobless: 0, gone: false, d: {}, tr, askI: 0 };
  }
  addItem('bread', 2);
  S.prosper = S.prosper0 = calcProsper();
  return S;
}
function saveGame() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { } }
function loadGame() { try { const t = localStorage.getItem(SAVE_KEY); if (!t) return false; const o = JSON.parse(t); if (!o || o.v !== 1) return false; S = o; return true; } catch (e) { return false; } }
function hasSave() { try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; } }

/* ---------- 가방 ---------- */
function count(id) { const s = S.player.inv.find(i => i.id === id); return s ? s.n : 0; }
function has(id) { return count(id) > 0 || Object.values(S.player.eq).includes(id); }
function addItem(id, n) {
  n = n || 1; const inv = S.player.inv, s = inv.find(i => i.id === id);
  if (s) { s.n += n; return true; }
  if (inv.length >= 24) return false;
  inv.push({ id, n }); return true;
}
function takeItem(id, n) { n = n || 1; const inv = S.player.inv, i = inv.findIndex(s => s.id === id); if (i < 0 || inv[i].n < n) return false; inv[i].n -= n; if (inv[i].n <= 0) inv.splice(i, 1); return true; }
function atkOf() { const e = S.player.eq; return 1 + (e.weapon ? ITEMS[e.weapon].atk || 0 : 0) + (e.acc ? ITEMS[e.acc].atk || 0 : 0); }
function defOf() { let d = 0; for (const k in S.player.eq) { const id = S.player.eq[k]; if (id) d += ITEMS[id].def || 0; } return d; }
function act(k, n) { S.today.acts[k] = (S.today.acts[k] || 0) + (n || 1); if (k in S.stats) S.stats[k] += (n || 1); }
function note(t) { if (!S.today.notes.includes(t)) S.today.notes.push(t); }
function worldEvent(t) { S.events.push({ d: S.day, t }); if (S.events.length > 40) S.events.shift(); }

/* ---------- 관계 ---------- */
const TIERS = ['원수', '꺼리는 사이', '낯선 사이', '아는 사이', '친구', '단짝'];
function tierOf(rel) { return rel <= -50 ? 0 : rel <= -15 ? 1 : rel < 15 ? 2 : rel < 45 ? 3 : rel < 75 ? 4 : 5; }
function alive(id) { return !S.npcs[id].gone; }
function addRel(id, v) {
  const n = S.npcs[id]; if (n.gone) return;
  const t0 = tierOf(n.rel); n.rel = clamp(n.rel + v, -100, 100); const t1 = tierOf(n.rel);
  if (t1 !== t0) { const msg = `${NPCS[id].n}${josa(NPCS[id].n, '과', '와')} ${TIERS[t1]}${josa(TIERS[t1], '이', '가')} 되었다.`; S.today.rels[id] = t1; if (typeof toast === 'function') toast(msg, t1 > t0 ? 'good' : 'bad'); }
}
function remember(id, type, val) { const n = S.npcs[id]; n.mem.push({ d: S.day, t: type, v: val || null }); if (n.mem.length > 12) n.mem.shift(); }
function recall(id, type, within) { const n = S.npcs[id]; for (let i = n.mem.length - 1; i >= 0; i--) if (n.mem[i].t === type && (!within || S.day - n.mem[i].d <= within)) return n.mem[i]; return null; }
function josa(w, a, b) { const c = w.charCodeAt(w.length - 1); if (c < 0xAC00 || c > 0xD7A3) return a; return (c - 0xAC00) % 28 ? a : b; }

/* ---------- 값 ---------- */
function pmult(id) { const tg = ITEMS[id].tg || 2, s = S.stock[id] || 0; return clamp(Math.sqrt((tg + 1) / (s + 1)), 0.6, 2.2); }
function buyPrice(id, npc) { const n = S.npcs[npc]; let r = 1 - clamp(n.rel, -50, 80) / 400; if (n.d.disc) r *= n.d.disc; return Math.max(1, Math.round(ITEMS[id].p * pmult(id) * r)); }
function sellPrice(id, npc) {
  if (ITEMS[id].k === 'quest') return 0;
  const b = NPCS[npc].buys, rate = b === null ? 0.5 : (b && b.includes(id) ? 0.65 : 0); if (!rate) return 0;
  return Math.max(1, Math.round(ITEMS[id].p * pmult(id) * rate * (1 + clamp(S.npcs[npc].rel, -50, 80) / 400)));
}
function priceTrend(id) { const m = pmult(id); return m > 1.25 ? 1 : m < 0.85 ? -1 : 0; }

function calcProsper() {
  let pop = 0, ok = 0, nb = 0; NPC_IDS.forEach(k => { if (alive(k)) pop++; });
  for (const k in BLDS) if (!BLDS[k].lot) { nb++; if (S.bld[k].st === 'ok') ok++; } else if (S.bld[k].st === 'house' || S.bld[k].st === 'stall') ok += 0.5;
  let sh = 0; const core = ['wood', 'stone', 'ore', 'ingot', 'plank', 'wheat', 'bread', 'herb', 'potion'];
  core.forEach(id => sh += Math.min(1, (S.stock[id] || 0) / ITEMS[id].tg));
  return Math.round(pop / 9 * 40 + Math.min(1.1, ok / nb) * 30 + sh / core.length * 30);
}

/* ---------- 범죄: 방화와 파괴 ---------- */
function crime(kind, bid, area, px, py) {
  const b = BLDS[bid], owner = S.bld[bid].owner, seen = [];
  NPC_IDS.forEach(id => { const n = S.npcs[id]; if (!n.gone && n.area === area && Math.abs(n.x - px) + Math.abs(n.y - py) <= 8) seen.push(id); });
  const what = kind === 'burn' ? '불을 질렀다' : '때려 부쉈다';
  seen.forEach(id => { addRel(id, id === owner ? -70 : -35); remember(id, 'crime', bid); S.npcs[id].d.shout = 1; });
  if (seen.length) { S.fine += 40; worldEvent(`웬 떠돌이가 ${b.n}에 ${what}.`); S.crimeToday = { bid, seen: true, owner }; }
  else { worldEvent(`누군가 ${b.n}에 ${what}. 본 사람은 없다.`); S.crimeToday = { bid, seen: false, owner }; }
  act('crime'); note(`${b.n}에 ${what}.` + (seen.length ? ` ${NPCS[seen[0]].n}${seen.length > 1 ? ' 등이' : josa(NPCS[seen[0]].n, '이', '가')} 보고 있었다.` : ' 아무도 보지 못했다.'));
  return seen;
}

/* ---------- 하루의 끝: 세계가 스스로 굴러간다 ---------- */
function simNight() {
  const st = S.stock, ev = t => worldEvent(t), add = (id, n) => st[id] = Math.max(0, (st[id] || 0) + n);
  const works = id => alive(id) && S.bld[NPCS[id].bld].st === 'ok';
  const toolsOk = S.vtools > 0, danger = S.threat >= 6;
  const g = n => toolsOk ? n : Math.ceil(n / 2);
  // 채집꾼
  if (works('miner')) { add('ore', g(4)); add('stone', g(3)); }
  if (works('lumber')) add('wood', danger ? 2 : g(5));
  if (works('farmer')) add('wheat', g(10));
  if (works('herb')) { add('herb', danger ? 1 : 3); if (st.herb >= 2 && (st.potion || 0) < 4) { add('herb', -2); add('potion', 1); } }
  // 장인
  if (works('smith')) {
    const n = Math.min(2, Math.floor((st.ore || 0) / 2)); add('ore', -n * 2); add('ingot', n);
    if (st.ingot >= 1 && S.vtools < 6) { add('ingot', -1); S.vtools = Math.min(6, S.vtools + 3); }
    const make = ['axe', 'pickaxe', 'hammer', 'sword', 'helm'].find(id => (st[id] || 0) < ITEMS[id].tg);
    if (make && st.ingot >= 1 && st.wood >= 1) { add('ingot', -1); add('wood', -1); add(make, 1); }
  }
  S.vtools = Math.max(0, S.vtools - 1);
  if (S.vtools === 0 && toolsOk) ev('연장이 닳아 마을 일손이 느려졌다.');
  if (works('carp')) {
    if ((st.plank || 0) < 8) { const n = Math.min(2, Math.floor((st.wood || 0) / 2)); add('wood', -n * 2); add('plank', n); }
    const make = ['club', 'shield'].find(id => (st[id] || 0) < 1); if (make && st.wood >= 2) { add('wood', -2); add(make, 1); }
  }
  if (works('baker')) { const n = Math.min(st.wheat || 0, 10); add('wheat', -n); add('bread', n); }
  if (works('merch')) {
    ['wood', 'stone', 'ore', 'ingot', 'plank', 'wheat', 'herb', 'hide', 'meat', 'fang', 'bread'].forEach(id => { const tg = ITEMS[id].tg; if ((st[id] || 0) > tg * 2) st[id] = Math.round(tg * 1.6); });
    ['flint', 'strawhat', 'cloth', 'shoes'].forEach(id => { if ((st[id] || 0) < ITEMS[id].tg) add(id, 1); });
    if ((st.hide || 0) >= 2 && !(st.leather > 0)) { add('hide', -2); add('leather', 1); } else if ((st.hide || 0) >= 1 && !(st.boots > 0)) { add('hide', -1); add('boots', 1); }
    if ((st.bread || 0) < 3) { add('bread', 3); ev('만복이 이웃 마을에서 빵을 조금 들여왔다.'); }
  }
  // 수리: 목수가 판자로 무너진 건물을 다시 세운다
  for (const k in BLDS) { const bs = S.bld[k]; if (bs.repair > 0) { bs.repair--; if (bs.repair === 0 && bs.st === 'ruin') { bs.st = 'ok'; ev(`오동이 ${BLDS[k].n}${josa(BLDS[k].n, '을', '를')} 다시 세웠다.`); } } }
  if (alive('carp')) {
    const ruins = Object.keys(BLDS).filter(k => !BLDS[k].lot && S.bld[k].st === 'ruin' && !S.bld[k].repair && (k === 'carp' || alive(S.bld[k].owner)));
    const tgt = ruins.includes('carp') ? 'carp' : ruins[0];
    if (tgt && (works('carp') || tgt === 'carp')) { if ((st.plank || 0) >= 4 && (st.stone || 0) >= 2) { add('plank', -4); add('stone', -2); S.bld[tgt].repair = 2; ev(`오동이 ${BLDS[tgt].n} 수리를 시작했다.`); } else if (!S.bld[tgt].told) { S.bld[tgt].told = 1; ev(`판자가 모자라 ${BLDS[tgt].n}${josa(BLDS[tgt].n, '을', '를')} 고치지 못하고 있다.`); } }
  }
  // 끼니
  const eaters = NPC_IDS.filter(alive); let fed = Math.min(eaters.length, st.bread || 0); add('bread', -fed);
  const order = eaters.slice().sort(() => Math.random() - .5); let starving = 0;
  order.forEach((id, i) => { const n = S.npcs[id]; if (i < fed) n.hungry = 0; else { n.hungry++; starving++; } });
  if (starving) ev(`빵이 모자라 ${starving}명이 끼니를 걸렀다.`);
  // 실직 · 기분 · 이주
  NPC_IDS.forEach(id => {
    const n = S.npcs[id]; if (n.gone) return;
    if (S.bld[NPCS[id].bld].st !== 'ok') n.jobless++; else n.jobless = 0;
    n.mood = clamp(6 - (n.hungry ? 2 : 0) - (n.jobless ? 3 : 0) - (S.vtools === 0 ? 1 : 0) - (danger ? 1 : 0) + (S.prosper > 85 ? 1 : 0), 0, 10);
    if (n.jobless >= 4 || n.hungry >= 3) {
      n.gone = true; ev(`${NPCS[id].job} ${NPCS[id].n}${josa(NPCS[id].n, '이', '가')} ${n.jobless >= 4 ? '일터를 잃고' : '굶주림 끝에'} 마을을 떠났다.`);
      S.tasks = S.tasks.filter(t => t.from !== id && t.to !== id);
    }
    n.d = {};
  });
  // 소문: 범죄는 하룻밤 사이에 퍼진다
  const cr = S.crimeToday;
  if (cr) {
    NPC_IDS.forEach(id => {
      const n = S.npcs[id]; if (n.gone || n.mem.some(m => m.t === 'crime' && m.d === S.day)) return;
      if (cr.seen) { addRel(id, NPCS[id].friends.includes(cr.owner) ? -25 : -15); remember(id, 'heard', cr.bid); }
      else if (n.rel < 15 && Math.random() < n.tr.sus / 12) { addRel(id, -12); remember(id, 'suspect', cr.bid); }
    });
    S.crimeToday = null;
  }
  // 가판대
  let stallEarn = 0;
  S.stall.forEach(s => { const room = Math.max(0, ITEMS[s.id].tg * 2 - (st[s.id] || 0)), n = Math.min(s.n, Math.ceil(s.n / 2) + 1, room); if (n > 0) { const pr = Math.max(1, Math.round(ITEMS[s.id].p * pmult(s.id) * 0.9)); stallEarn += pr * n; s.n -= n; add(s.id, n); } });
  S.stall = S.stall.filter(s => s.n > 0);
  if (stallEarn) { S.player.coins += stallEarn; S.stats.earn += stallEarn; S.morningNote = `가판대에서 밤사이 ${stallEarn}닢어치가 팔렸다.`; }
  // 숲의 위협
  S.threat = clamp(S.threat + 1, 0, 9);
  if (S.threat === 6) ev('숲에 늑대가 늘어 나무꾼과 약초꾼이 깊이 들어가지 못한다.');
  const p0 = S.prosper; S.prosper = calcProsper();
  if (S.prosper <= p0 - 8) ev('마을이 눈에 띄게 기울었다.'); else if (S.prosper >= p0 + 8) ev('마을에 활기가 돌았다.');
}

/* 아침: 자원이 다시 자라고 사람들이 제자리로 간다 */
function morning() {
  for (const a in S.objs) S.objs[a].forEach(o => { if (o.re && S.day >= o.re) { o.re = 0; o.hp = (o.t === 'tree' || o.t === 'rock' || o.t === 'ore') ? 3 : 1; } });
  S.objs.forest = S.objs.forest.filter(o => o.t !== 'moon' || !o.re);
  if (!S.objs.forest.some(o => o.t === 'moon') && Math.random() < 0.4) {
    for (let i = 0; i < 60; i++) { const x = 1 + rnd(9), y = 8 + rnd(5); if (TILES.forest[y][x] === '.' && !S.objs.forest.some(o => o.x === x && o.y === y)) { S.objs.forest.push({ t: 'moon', x, y, hp: 1, re: 0, v: 0 }); break; } }
  }
  NPC_IDS.forEach(id => { const n = S.npcs[id]; if (n.gone) return; const d = NPCS[id], [x, y] = doorOf(d.bld); n.area = BLDS[d.bld].area; n.x = x; n.y = y; });
}

/* ---------- 일지 ---------- */
function jobTitle() {
  const a = S.today.acts, c = [
    [(a.crime || 0) * 50, '무법자'], [(a.chop || 0) * 3, '나무꾼'], [(a.mine || 0) * 3, '광부'], [(a.herb || 0) * 3, '약초꾼'], [(a.hunt || 0) * 5, '사냥꾼'],
    [(a.deliver || 0) * 9, '배달부'], [(a.build || 0) * 25, '목수'], [S.today.earn * 0.35, '장사꾼'], [(a.wheat || 0) * 2.5, '농사꾼'], [(a.steal || 0) * 6, '밭도둑'], [(a.fetch || 0) * 8, '심부름꾼']];
  c.sort((x, y) => y[0] - x[0]); return c[0][0] > 0 ? c[0][1] : '떠돌이';
}
function writeJournal(how) {
  const t = S.today, a = t.acts, L = [];
  if (a.chop) L.push(`나무 ${a.chop}그루를 베었다.`);
  if (a.mine) L.push(`돌산에서 ${a.mine}번 바위를 깼다.`);
  if (a.herb) L.push(`약초를 ${a.herb}포기 뜯었다.`);
  if (a.wheat) L.push(`밀을 ${a.wheat}단 거두었다${a.steal ? ' — 주인 눈앞에서.' : '.'}`);
  if (a.hunt) L.push(`짐승 ${a.hunt}마리를 잡았다.`);
  if (t.earn || t.spent) L.push(`${t.earn ? t.earn + '닢을 벌고 ' : ''}${t.spent ? t.spent + '닢을 썼다.' : '한 푼도 쓰지 않았다.'}`);
  if (t.met.length) { const names = t.met.slice(0, 3).map(id => NPCS[id].n).join(', '); L.push(`${names}${t.met.length > 3 ? ' 등' : ''}${josa(NPCS[t.met[Math.min(2, t.met.length - 1)]].n, '과', '와')} 말을 섞었다.`); }
  t.notes.forEach(n => L.push(n));
  // 관계 변화는 사람마다 마지막 결과만, 같은 결과끼리 묶어 한 줄로 적는다
  const by = {}; for (const id in t.rels) (by[t.rels[id]] = by[t.rels[id]] || []).push(NPCS[id].n);
  Object.keys(by).sort((a, b) => b - a).forEach(k => { const ns = by[k], last = ns[ns.length - 1]; L.push(`${ns.slice(0, 3).join(', ')}${ns.length > 3 ? ' 등' : ''}${josa(last, '과', '와')} ${TIERS[k]}${josa(TIERS[k], '이', '가')} 되었다.`); });
  L.push({ house: '내 집 지붕 아래에서 잠들었다.', inn: '주막 방에서 하루를 닫았다.', camp: '길바닥에서 밤이슬을 맞았다.', collapse: '쓰러진 채로 하루가 끝났다.' }[how]);
  const title = jobTitle(); S.player.title = title; S.titles.push(title);
  const news = S.events.filter(e => e.d === S.day).map(e => e.t);
  S.journal.push({ day: S.day, title, lines: L.slice(0, 9), news: news.slice(0, 5) });
}
function epithet() {
  const s = S.stats, pop = NPC_IDS.filter(alive).length;
  const best = NPC_IDS.filter(alive).sort((a, b) => S.npcs[b].rel - S.npcs[a].rel)[0];
  if (s.crime >= 2 || pop <= 5) return '마을을 기울게 한 자';
  if (s.crime === 1) return '불씨를 품은 떠돌이';
  if (s.build >= 2) return '연필골을 일으킨 목수';
  const c = [[s.chop * 3, '숲을 누빈 나무꾼'], [s.mine * 3, '돌산의 광부'], [s.herb * 3, '풀을 아는 약초꾼'], [s.hunt * 6, '늑대 잡는 사냥꾼'], [s.deliver * 12, '발 빠른 배달부'], [s.earn * 0.3, '셈 밝은 장사꾼'], [s.gift * 8, '인심 좋은 이웃']];
  c.sort((x, y) => y[0] - x[0]);
  return c[0][0] > 8 ? c[0][1] : (best && S.npcs[best].rel >= 45 ? `${NPCS[best].n}의 벗` : '스쳐 간 떠돌이');
}
