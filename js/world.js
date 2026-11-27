'use strict';
/* =========================================================
   world.js — 세계 상태와 시뮬레이션
   플레이어가 없어도 마을은 여기서 돌아간다.
   ========================================================= */

let W = null; // 지금 진행 중인 세계

const R = {
  chance: p => Math.random() < p,
  int: (a, b) => a + Math.floor(Math.random() * (b - a + 1)),
  pick: arr => arr[Math.floor(Math.random() * arr.length)],
  shuffle: arr => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  },
};

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

/* 한국어 조사: josa('철수', '이/가') → '철수가' */
function josa(word, pair) {
  const [withFinal, withoutFinal] = pair.split('/');
  const code = word.charCodeAt(word.length - 1) - 0xAC00;
  if (code < 0 || code > 11171) return word + withoutFinal;
  const final = code % 28;
  if (pair === '으로/로' && final === 8) return word + withoutFinal;
  return word + (final ? withFinal : withoutFinal);
}

/* ---------- 세계 만들기 ---------- */

function createWorld(playerName) {
  const w = {
    day: 1, slot: 'morning', over: false, ending: null, endingData: null,
    player: {
      id: 'player', name: playerName, money: CONFIG.START_MONEY, debt: CONFIG.DEBT,
      location: 'homes', hunger: 0, convictions: 0, loans: [], knows: {},
      skills: { mining: 0, hauling: 0, smithing: 0, trading: 0, hunting: 0 },
      stats: { arson: 0, theft: 0, lies: 0, gifts: 0, confessed: 0, kills: 0 },
      hp: 30, maxHp: 30,
      inv: [{ id: 'pickaxe', n: 1 }, { id: 'bread', n: 2 }],
      equip: { weapon: 'club', head: null, body: 'rags' },
      map: PLAYER_BED.map, x: PLAYER_BED.x, y: PLAYER_BED.y, dir: 'left',
    },
    npcs: {}, buildings: {},
    minePile: { cheolsu: 4, deokbae: 2 },
    market: { demandLeft: 0, priceMult: 1 },
    crimes: [], log: [], story: [], today: null,
    time: DAY_START, herbsTaken: {}, monsters: [],
    legends: loadLegends(),
  };
  for (const d of NPCS) {
    w.npcs[d.id] = Object.assign({}, d, {
      schedule: Object.assign({}, d.schedule),
      mood: 60, brokeDays: 0, left: false,
      rel: { player: 0 }, knows: {}, memories: [],
    });
  }
  for (const [a, b, v] of NPC_RELATIONS) w.npcs[a].rel[b] = v;
  for (const [id, b] of Object.entries(BUILDINGS)) {
    w.buildings[id] = Object.assign({ id }, b, {
      workers: b.workers.slice(), status: 'ok', ore: 0, tools: 0, burntDay: 0, rebuildLeft: 0,
    });
  }
  w.buildings.smithy.ore = 6;
  w.buildings.smithy.tools = 4;
  w.buildings.stall.tools = 3;
  return w;
}

/* ---------- 시간: 하루는 06:00에 시작해 24:00에 끝난다 ---------- */
const DAY_START = 6 * 60, DUSK = 18 * 60, NOON = 12 * 60, DAY_END = 24 * 60;
function slotOf(t) { return t < NOON ? 'morning' : t < DUSK ? 'afternoon' : 'night'; }
function clockText(t) {
  const h = Math.floor(t / 60), m = t % 60;
  const ap = h < 12 ? '오전' : '오후';
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${ap} ${hh}:${String(m).padStart(2, '0')}`;
}

function startDay() {
  W.time = DAY_START;
  W.slot = 'morning';
  W.player.location = 'homes';
  Object.assign(W.player, { map: PLAYER_BED.map, x: PLAYER_BED.x, y: PLAYER_BED.y, dir: 'left' });
  W.herbsTaken = {};
  spawnMonsters();
  W.market.demandLeft = CONFIG.MARKET_DEMAND + R.int(0, 1);
  const d = W.npcs.deokbae;
  W.today = {
    talked: {}, rumorAsked: {}, gifted: {}, accused: {},
    playerOreSold: 0, playerOreIncome: 0,
    deokbaeGambles: !d.left && d.money > 0 && R.chance(0.4),
  };
}

/* ---------- 작은 도우미들 ---------- */

function actor(id) { return id === 'player' ? W.player : W.npcs[id]; }
function nameOf(id) { return id === 'player' ? W.player.name : W.npcs[id].name; }
function activeNpcs() { return Object.values(W.npcs).filter(n => !n.left); }

function log(text, kind = 'player') { W.log.push({ day: W.day, slot: W.slot, text, kind }); }
function remember(text) { W.story.push({ day: W.day, text }); }

function transfer(from, to, amount) {
  amount = Math.max(0, Math.min(amount, from.money));
  from.money -= amount;
  to.money += amount;
  return amount;
}

function changeRel(npc, otherId, delta) {
  npc.rel[otherId] = clamp((npc.rel[otherId] || 0) + delta, -100, 100);
}

function workplaceOf(npc) {
  return Object.values(W.buildings).find(b => b.workers.includes(npc.id)) || null;
}
function buildingAt(loc) {
  return Object.values(W.buildings).find(b => b.location === loc) || null;
}

/* NPC가 특정 시간대에 어디 있는지 */
function npcLocation(npc, slot) {
  if (npc.left) return null;
  if (npc.id === 'deokbae' && slot === 'afternoon' && W.today && W.today.deokbaeGambles) return 'inn';
  let loc = npc.schedule[slot];
  const work = workplaceOf(npc);
  if (work && work.status !== 'ok' && slot !== 'night' && loc === work.location) loc = npc.idle || 'homes';
  if (npc.job === 'hauler' && slot === 'afternoon' && W.buildings.smithy.status !== 'ok') loc = 'inn';
  if (loc === 'inn' && W.buildings.inn.status !== 'ok') loc = 'homes';
  return loc;
}
function npcsAt(loc, slot = W.slot) {
  return Object.values(W.npcs).filter(n => npcLocation(n, slot) === loc);
}

/* ---------- 광석 더미 ---------- */

function pileTotal() { return Object.values(W.minePile).reduce((a, b) => a + b, 0); }
function addOre(owner, n) { if (n > 0) W.minePile[owner] = (W.minePile[owner] || 0) + n; }

/* 더미에서 광석을 가져간다. 남의 광석이면 값을 치른다. */
function takeOre(n, payer, price) {
  let taken = 0, paid = 0, progress = true;
  const owners = R.shuffle(Object.keys(W.minePile));
  while (taken < n && progress) {
    progress = false;
    for (const o of owners) {
      if (taken >= n) break;
      if (!W.minePile[o]) continue;
      if (o !== payer.id) {
        if (payer.money < price) continue;
        payer.money -= price;
        actor(o).money += price;
        paid += price;
        if (o === 'player') { W.today.playerOreSold++; W.today.playerOreIncome += price; }
      }
      W.minePile[o]--;
      taken++;
      progress = true;
    }
  }
  for (const o of Object.keys(W.minePile)) if (!W.minePile[o]) delete W.minePile[o];
  return { taken, paid };
}

function toolPrice() { return Math.round(CONFIG.TOOL_PRICE_MARKET * W.market.priceMult); }

/* ---------- 일터 ---------- */

function canWork(n, b) {
  if (!n || n.left || b.status !== 'ok') return false;
  if (b.owner === n.id) return true;
  if ((n.rel[b.owner] || 0) < -30) return false;   // 미운 주인 밑에서는 일하지 않는다
  return actor(b.owner).money >= CONFIG.WORKER_WAGE;
}
function payWage(n, b) {
  if (b.owner !== n.id) transfer(actor(b.owner), n, CONFIG.WORKER_WAGE);
}

/* =========================================================
   낮: 하루 일과 (오후 행동이 끝난 뒤 한 번 돈다)
   광부 → 운반꾼 → 대장장이 → 상인 → 장터 손님
   ========================================================= */
function simulateWorkday() {
  const t = W.today;
  const smithy = W.buildings.smithy, stall = W.buildings.stall, inn = W.buildings.inn;

  // 1) 광부
  let minersIdle = false;
  for (const n of activeNpcs()) {
    if (n.job !== 'miner') continue;
    if (n.id === 'deokbae' && t.deokbaeGambles) {
      const lost = Math.min(n.money, R.int(3, 8));
      n.money -= lost;
      if (inn.status === 'ok') actor(inn.owner).money += lost;
      continue;
    }
    const room = CONFIG.MINE_PILE_CAP - pileTotal();
    if (room <= 0) { n.mood -= 6; minersIdle = true; continue; }
    addOre(n.id, Math.min(n.power, room));
  }
  if (minersIdle) log('광석 더미가 꽉 차서 광부들이 곡괭이를 내려놓았다. 캐 봐야 사 갈 사람이 없다.', 'world');

  // 2) 운반꾼
  const suni = W.npcs.suni;
  if (!suni.left) {
    if (smithy.status !== 'ok') {
      suni.mood -= 5;
    } else {
      const owner = actor(smithy.owner);
      // 주인이 돈이 없으면 외상으로라도 대 준다. 대신 서운함이 쌓인다.
      const trusts = (suni.rel[smithy.owner] || 0) > -30;
      const want = trusts ? Math.min(suni.power, CONFIG.SMITHY_ORE_CAP - smithy.ore) : 0;
      const { taken } = want > 0 ? takeOre(want, suni, CONFIG.ORE_PRICE_MINE) : { taken: 0 };
      if (taken > 0) {
        smithy.ore += taken;
        const due = taken * CONFIG.ORE_PRICE_SMITHY;
        const paid = transfer(owner, suni, due);
        if (paid < due) {
          changeRel(suni, smithy.owner, -3);
          suni.mood -= 2;
          log(`대장간 주인이 돈이 없어 순이에게 광석 값 ${due - paid}냥을 외상으로 달았다.`, 'world');
        } else if (smithy.owner === 'player') {
          log(`순이가 당신 대장간에 광석 ${taken}개를 대고 ${paid}냥을 받아 갔다.`, 'world');
        }
      } else if (!trusts) {
        log(`순이는 외상만 쌓인 대장간에 더는 광석을 대지 않겠다고 했다.`, 'world');
      } else if (smithy.ore >= CONFIG.SMITHY_ORE_CAP) {
        log('대장간 창고가 광석으로 가득 차서 순이가 빈손으로 돌아갔다.', 'world');
      }
    }
  }
  // 대장간이 없으면 떠돌이 행상이 헐값에 광석을 조금 사 간다
  if (smithy.status !== 'ok' && pileTotal() > 0) {
    const peddler = { id: 'peddler', money: 999 };
    const { taken } = takeOre(4, peddler, CONFIG.PEDDLER_ORE_PRICE);
    if (taken) log(`떠돌이 행상이 광석 ${taken}개를 헐값(${CONFIG.PEDDLER_ORE_PRICE}냥)에 사 갔다. 대장간이 있을 때의 3분의 1 값이다.`, 'world');
  }
  if (t.playerOreSold > 0) {
    log(`누군가 당신이 캐 둔 광석 ${t.playerOreSold}개를 날라 가고 ${t.playerOreIncome}냥을 쳐 주었다.`, 'world');
    t.playerOreSold = 0; t.playerOreIncome = 0;
  }

  // 3) 대장장이
  let made = 0;
  for (const id of smithy.workers) {
    const n = W.npcs[id];
    if (!canWork(n, smithy)) continue;
    let m = 0;
    while (m < n.power && smithy.ore >= CONFIG.ORE_PER_TOOL) {
      smithy.ore -= CONFIG.ORE_PER_TOOL;
      smithy.tools++;
      m++;
    }
    if (m > 0) { payWage(n, smithy); made += m; }
  }
  if (smithy.status === 'ok' && made === 0) log('대장간 화덕이 하루 종일 식어 있었다.', 'world');

  // 4) 상인
  const g = W.npcs.geumja;
  if (canWork(g, stall)) {
    const buyer = actor(stall.owner);
    if (smithy.status === 'ok') {
      const n = Math.min(g.power, smithy.tools, Math.floor(buyer.money / CONFIG.TOOL_PRICE_WHOLESALE));
      if (n > 0) {
        smithy.tools -= n;
        stall.tools += n;
        transfer(buyer, actor(smithy.owner), n * CONFIG.TOOL_PRICE_WHOLESALE);
      }
    }
    const sold = Math.min(stall.tools, W.market.demandLeft);
    if (sold > 0) {
      stall.tools -= sold;
      W.market.demandLeft -= sold;
      actor(stall.owner).money += sold * toolPrice();
    }
    payWage(g, stall);
  }

  // 5) 장터 정산: 못 산 손님이 많으면 값이 오르고, 물건이 남으면 내린다
  const unmet = W.market.demandLeft;
  const before = toolPrice();
  if (unmet > 0) W.market.priceMult = Math.min(1.8, W.market.priceMult + 0.08 * unmet);
  else W.market.priceMult = Math.max(0.7, W.market.priceMult - (stall.tools > 4 ? 0.08 : 0.03));
  const after = toolPrice();
  if (unmet > 0) log(`장터에서 연장을 사려던 손님 ${unmet}명이 빈손으로 돌아갔다.`, 'world');
  if (Math.abs(after - before) >= 2) log(`연장 값이 ${before}냥에서 ${after}냥으로 ${after > before ? '올랐다' : '내렸다'}.`, 'world');

  // 6) 낮 동안 같은 곳에 있던 사람끼리 수다
  for (const slot of ['morning', 'afternoon']) {
    for (const loc of Object.keys(LOCATIONS)) gossip(npcsAt(loc, slot), 0.3);
  }
  clampAll();
}

/* =========================================================
   밤: 범죄, 밥값, 소문, 수사, 재건, 떠나는 사람
   ========================================================= */
function simulateNight() {
  npcMischief();
  discoverCrimes();
  payFood();

  const inn = W.buildings.inn;
  if (inn.status === 'ok') {
    const group = npcsAt('inn', 'night');
    gossip(group, 0.6);
    if (W.player.location === 'inn') playerOverhear(group, 0.6);
  }

  investigate();
  rebuildTick();
  loanTick();
  departures();
  clampAll();

  if (W.player.convictions >= 2) endGame('banished');
  else if (W.player.hunger >= 5) endGame('collapse');
  else if (W.day >= CONFIG.LAST_DAY) endGame(W.player.debt <= 0 ? 'free' : 'debt');
}

function clampAll() {
  for (const n of Object.values(W.npcs)) {
    n.mood = clamp(n.mood, 0, 100);
    for (const k of Object.keys(n.rel)) n.rel[k] = clamp(n.rel[k], -100, 100);
  }
}

/* ---------- 범죄 ---------- */

function crimeDesc(c) {
  const b = W.buildings[c.building];
  return c.type === 'arson' ? `${b.name} 화재` : `${b.name} 도둑질`;
}

/* NPC가 범인을 알게 된다 → 범인을 미워하게 된다 */
function learnPerp(npc, crime, how) {
  if (npc.knows[crime.id] || npc.id === crime.perp) return false;
  npc.knows[crime.id] = true;
  let drop;
  if (npc.id === crime.victim) drop = crime.type === 'arson' ? 70 : 45;
  else drop = crime.severity * (1 + Math.max(0, npc.rel[crime.victim] || 0) / 50);
  changeRel(npc, crime.perp, -Math.round(drop));
  npc.memories.push({ day: W.day, text: `${crimeDesc(crime)}의 범인이 ${josa(nameOf(crime.perp), '이라는/라는')} 걸 ${how}.` });
  return true;
}

function commitCrime(perpId, type, buildingId, amount = 0) {
  const b = W.buildings[buildingId];
  const loc = b.location, slot = W.slot;
  const crime = {
    id: W.crimes.length + 1, day: W.day, slot, type, building: buildingId,
    victim: b.owner, perp: perpId, amount,
    severity: type === 'arson' ? 40 : 20,
    reports: {}, suspicion: {}, age: 0, resolved: false, accused: null, discovered: false,
  };
  W.crimes.push(crime);

  const witnesses = [];
  for (const n of npcsAt(loc, slot)) {
    if (n.id !== perpId && R.chance(slot === 'night' ? 0.75 : 0.6)) witnesses.push(n);
  }
  if (slot === 'night' && loc !== 'inn') {
    for (const n of npcsAt('inn', 'night')) {
      if (n.id !== perpId && !witnesses.includes(n) && R.chance(0.12)) witnesses.push(n);
    }
  }
  for (const n of witnesses) learnPerp(n, crime, '직접 봤다');
  crime.witnessCount = witnesses.length;

  if (perpId !== 'player') {
    const pl = W.player.location;
    if (pl === loc || (slot === 'night' && pl === 'inn' && R.chance(0.12))) {
      W.player.knows[crime.id] = true;
      log(`${josa(nameOf(perpId), '이/가')} ${b.name}에서 수상한 짓을 하는 걸 똑똑히 봤다.`, 'rumor');
    }
  }
  return crime;
}

function burnBuilding(b) {
  b.status = 'burnt';
  b.ore = 0;
  b.tools = 0;
  b.burntDay = W.day;
  const o = W.npcs[b.owner];
  if (o) o.mood -= 40;
}

/* 덕배는 궁하면 사고를 친다 */
function npcMischief() {
  const d = W.npcs.deokbae;
  if (d.left) return;
  if (d.brokeDays >= 2 && R.chance(0.4)) {
    const targets = ['inn', 'stall'].filter(id => W.buildings[id].status === 'ok' && W.buildings[id].owner !== 'deokbae');
    if (!targets.length) return;
    const b = W.buildings[R.pick(targets)];
    const owner = actor(b.owner);
    const amount = Math.min(30, Math.floor(owner.money * 0.2));
    if (amount < 3) return;
    owner.money -= amount;
    d.money += amount;
    commitCrime('deokbae', 'theft', b.id, amount);
  } else if ((d.rel.musoe || 0) <= -60 && W.buildings.smithy.status === 'ok'
             && W.buildings.smithy.owner === 'musoe' && R.chance(0.2)) {
    commitCrime('deokbae', 'arson', 'smithy');
    burnBuilding(W.buildings.smithy);
  }
}

function discoverCrimes() {
  for (const c of W.crimes) {
    if (c.discovered) continue;
    c.discovered = true;
    const b = W.buildings[c.building];
    if (c.type === 'arson') {
      log(`${b.name}에 불이 났다! 마을 사람들이 밤새 물을 날랐지만 소용없었다.`, 'fire');
      remember(`${josa(b.name, '이/가')} 불타 잿더미가 되었다.`);
    } else {
      const what = c.amount ? `돈 ${c.amount}냥` : '연장';
      log(`${b.name}에서 ${what}이 감쪽같이 사라졌다는 이야기가 돌았다.`, 'public');
    }
    const v = W.npcs[c.victim];
    if (v) v.mood -= c.type === 'arson' ? 10 : 15;
    if (c.perp === 'player') {
      if (c.witnessCount > 0 && R.chance(0.7)) log('(운영자 메모: 누군가 당신을 본 것 같다…)', 'memo');
      else if (c.witnessCount === 0) log('(운영자 메모: 아무도 못 본 것 같다. 아마도.)', 'memo');
    }
  }
}

/* ---------- 밥값 ---------- */

function payFood() {
  const inn = W.buildings.inn;
  const innOwner = inn.status === 'ok' ? actor(inn.owner) : null;
  for (const p of [...activeNpcs(), W.player]) {
    if (p.money >= CONFIG.FOOD_COST) {
      p.money -= CONFIG.FOOD_COST;
      if (innOwner && innOwner !== p) innOwner.money += CONFIG.FOOD_COST;
      if (p === W.player) p.hunger = 0;
      else { p.brokeDays = 0; if (p.mood < 60) p.mood += 4; }
    } else if (p === W.player) {
      p.hunger++;
      log(`돈이 없어 저녁을 굶었다. (배고픔 ${p.hunger}/5)`, 'player');
    } else {
      p.brokeDays++;
      p.mood -= 10;
    }
    // 살림살이: 넉넉한 사람일수록 많이 쓴다 (마을 밖으로 나가는 돈)
    if (p !== W.player) p.money -= Math.floor(Math.max(0, p.money - 30) * CONFIG.LIVING_RATE);
  }
  // 마을 기금: 촌장이 형편이 되는 사람에게서 1냥씩 걷는다 (재건할 때 쓴다)
  const chief = W.npcs.yoon;
  if (!chief.left) for (const n of activeNpcs()) if (n !== chief && n.money >= 20) { n.money -= 1; chief.money += 1; }
  // 굶는 덕배는 잘사는 무쇠를 점점 더 미워한다
  const d = W.npcs.deokbae;
  if (!d.left && d.brokeDays > 0) changeRel(d, 'musoe', -4);
}

/* ---------- 소문 ---------- */

function gossip(group, factor) {
  if (group.length < 2) return;
  for (const c of W.crimes) {
    for (const a of group) {
      if (!a.knows[c.id]) continue;
      for (const b of group) {
        if (b === a || b.knows[c.id] || b.id === c.perp) continue;
        let p = a.gossip * factor;
        if ((a.rel[c.perp] || 0) > 40) p *= 0.3; // 좋아하는 사람 일은 덮어 준다
        if (R.chance(p)) learnPerp(b, c, `${a.name}에게서 들었다`);
      }
    }
  }
}

function playerOverhear(group, factor) {
  let heard = 0;
  for (const a of group) {
    for (const c of W.crimes) {
      if (!a.knows[c.id] || W.player.knows[c.id] || c.perp === 'player') continue;
      if (R.chance(a.gossip * factor)) {
        W.player.knows[c.id] = true;
        log(`${josa(a.name, '이/가')} 목소리를 낮췄다. "${crimeDesc(c)} 말이야… ${josa(nameOf(c.perp), '이/가')} 그랬대."`, 'rumor');
        heard++;
      }
    }
  }
  return heard;
}

/* ---------- 촌장의 수사 ---------- */

function investigate() {
  const chief = W.npcs.yoon;
  if (chief.left) return;
  for (const c of W.crimes) {
    if (c.resolved) continue;
    c.age++;
    const add = (id, v) => { c.suspicion[id] = (c.suspicion[id] || 0) + v; };

    // 범인을 아는 사람이 촌장에게 알린다
    for (const n of activeNpcs()) {
      if (!n.knows[c.id] || c.reports[n.id] || n.id === c.perp) continue;
      const fond = (n.rel[c.perp] || 0) > 30;
      if (R.chance(n.honesty * (fond ? 0.2 : 0.6))) {
        c.reports[n.id] = true;
        add(c.perp, 45);
      }
    }
    // 평판에 따른 의심
    if (!W.npcs.deokbae.left && c.victim !== 'deokbae') add('deokbae', 6);
    if (c.victim !== 'player' && (chief.rel.player || 0) < 20) add('player', W.player.convictions > 0 ? 12 : 5);
    // 피해자와 사이가 나쁜 사람
    const victim = W.npcs[c.victim];
    if (victim) {
      for (const [id, v] of Object.entries(victim.rel)) {
        if (v < -25 && id !== c.victim && (id === 'player' || !W.npcs[id].left)) add(id, 4);
      }
    }

    const ranked = Object.entries(c.suspicion)
      .filter(([id]) => id !== c.victim && (id === 'player' || !W.npcs[id].left))
      .sort((a, b) => b[1] - a[1]);
    const top = ranked[0];
    if (top && c.age >= 2 && top[1] >= 45) accuse(c, top[0]);
    else if (c.age >= 7) {
      c.resolved = true;
      log(`${crimeDesc(c)}의 범인은 끝내 잡히지 않았다.`, 'public');
    }
  }
}

function accuse(c, id) {
  c.resolved = true;
  c.accused = id;
  const fine = c.type === 'arson' ? CONFIG.FINE * 2 : CONFIG.FINE;
  const s = actor(id);
  const paid = transfer(s, actor(c.victim), fine);
  const name = nameOf(id);
  log(`윤촌장이 ${crimeDesc(c)}의 범인으로 ${josa(name, '을/를')} 지목했다. 벌금 ${fine}냥.`, 'public');
  for (const n of activeNpcs()) if (n.id !== id) changeRel(n, id, -12);

  const innocent = c.perp !== id;
  if (id === 'player') {
    W.player.convictions++;
    if (paid < fine) {
      W.player.debt += fine - paid;
      log(`벌금이 모자라 남은 ${fine - paid}냥이 황영감 빚에 얹혔다.`, 'player');
    }
    remember(`${crimeDesc(c)}의 범인으로 지목되어 벌금을 물었다${innocent ? ' — 억울하게도' : ''}.`);
    if (W.player.convictions === 1) log('(운영자 메모: 한 번 더 지목되면 마을에서 쫓겨난다.)', 'memo');
  } else {
    const n = W.npcs[id];
    n.mood -= 30;
    changeRel(n, 'yoon', -25);
    if (innocent) changeRel(n, c.victim, -20); // 억울한 사람은 피해자도 원망한다
    if (paid < fine) n.brokeDays += 2;
    if (innocent) {
      if (c.perp === 'player') {
        c.framed = true;
        remember(`자신이 저지른 ${crimeDesc(c)}의 벌을 ${josa(name, '이/가')} 대신 받았다.`);
        log(`(운영자 메모: ${josa(name, '은/는')} 하지 않은 일로 벌을 받았다. 진짜 범인은 당신이다.)`, 'memo');
      } else if (W.player.knows[c.id]) {
        log(`(운영자 메모: 진짜 범인이 ${josa(nameOf(c.perp), '이라는/라는')} 걸 당신은 안다.)`, 'memo');
      }
    }
  }
}

/* ---------- 재건 ---------- */

function startRebuild(b, how) {
  b.status = 'rebuilding';
  b.rebuildLeft = CONFIG.REBUILD_DAYS;
  log(`${how} ${josa(b.name, '을/를')} 다시 짓기 시작했다.`, 'public');
}

function rebuildTick() {
  for (const b of Object.values(W.buildings)) {
    if (b.status === 'rebuilding') {
      b.rebuildLeft--;
      if (b.rebuildLeft <= 0) {
        b.status = 'ok';
        log(`${josa(b.name, '이/가')} 다시 문을 열었다.`, 'public');
        remember(`${josa(b.name, '이/가')} 다시 세워졌다.`);
      }
      continue;
    }
    if (b.status !== 'burnt' || b.owner === 'player') continue;
    const o = W.npcs[b.owner];
    if (o && !o.left && o.money >= CONFIG.REBUILD_COST + 30) { // 다시 열고 굴릴 돈은 남겨 둔다
      o.money -= CONFIG.REBUILD_COST;
      startRebuild(b, `${josa(o.name, '이/가')} 모아 둔 돈으로`);
      continue;
    }
    // 나흘이 지나도 못 지으면 촌장이 마을 돈을 걷는다
    if (W.day - b.burntDay >= 4 && !W.npcs.yoon.left) {
      const plan = [];
      for (const n of activeNpcs()) plan.push([n, Math.floor(n.money * (n.id === 'yoon' ? 0.8 : 0.3))]);
      plan.push([W.player, Math.floor(W.player.money * 0.1)]);
      const total = plan.reduce((s, [, v]) => s + v, 0);
      if (total >= CONFIG.REBUILD_COST) {
        let need = CONFIG.REBUILD_COST;
        for (const [p, v] of plan) {
          const take = Math.min(v, need);
          p.money -= take;
          need -= take;
          if (p === W.player && take > 0) {
            log(`윤촌장이 재건 비용을 걷으러 왔다. 당신도 ${take}냥을 냈다.`, 'player');
            for (const n of activeNpcs()) changeRel(n, 'player', 3);
          }
          if (need <= 0) break;
        }
        startRebuild(b, '윤촌장이 마을 사람들에게 돈을 걷어');
      }
    }
  }
}

/* ---------- 빌린 돈 ---------- */

function loanTick() {
  for (const loan of W.player.loans) {
    if (loan.repaid || loan.defaulted || W.day <= loan.due) continue;
    loan.defaulted = true;
    const n = W.npcs[loan.from];
    changeRel(n, 'player', -35);
    log(`${josa(n.name, '은/는')} 빌려준 돈을 끝내 돌려받지 못했다며 이를 갈았다.`, 'public');
    remember(`${n.name}에게 빌린 돈을 갚지 않았다.`);
  }
}

/* ---------- 떠나는 사람 ---------- */

function departures() {
  for (const n of activeNpcs()) {
    if (n.brokeDays >= 4 && n.mood < 30) {
      n.left = true;
      log(`${josa(n.name, '이/가')} 짐을 싸서 마을을 떠났다. 아무도 배웅하지 않았다.`, 'public');
      remember(`${n.jobName} ${josa(n.name, '이/가')} 살길을 찾아 마을을 떠났다.`);
    }
  }
}

/* ---------- 숲의 짐승들: 매일 아침 새로 나타난다 ---------- */
const MONSTERS = {
  wolf:     { name: '늑대',   hp: 10, atk: 3, def: 0, drops: [['pelt', 1]] },
  boar:     { name: '멧돼지', hp: 16, atk: 5, def: 1, drops: [['meat', 2]], passive: true },
  wolfking: { name: '늑대왕', hp: 40, atk: 8, def: 2, drops: [['fang', 1], ['pelt', 2]], rare: true },
};
function spawnMonsters() {
  const list = ['wolf', 'wolf', 'wolf', 'boar', 'boar'];
  if (R.chance(0.25)) list.push('wolfking');
  const taken = new Set();
  W.monsters = list.map(type => {
    const p = findFree('forest', R.int(2, 17), R.int(5, 11), taken);
    taken.add(p.x + ',' + p.y);
    return { type, x: p.x, y: p.y, hp: MONSTERS[type].hp, cool: 2, angry: !MONSTERS[type].passive };
  });
}
