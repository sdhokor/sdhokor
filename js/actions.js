'use strict';
/* =========================================================
   actions.js — 플레이어가 할 수 있는 행동
   행동 하나를 하면 시간이 흐른다 (오전 → 오후 → 밤).
   can()  : 할 수 없으면 이유를 돌려준다
   run()  : 실제로 일어나는 일
   ========================================================= */

const DAY = ['morning', 'afternoon'];
const NIGHT = ['night'];
const ANY = ['morning', 'afternoon', 'night'];

function P() { return W.player; }
function B(id) { return W.buildings[id]; }

/* 남의 건물에서 도둑질할 때 공통 */
function stealMoney(buildingId) {
  const b = B(buildingId);
  const owner = actor(b.owner);
  const amount = Math.min(40, Math.floor(owner.money * 0.25));
  owner.money -= amount;
  P().money += amount;
  P().stats.theft++;
  commitCrime('player', 'theft', buildingId, amount);
  log(`${b.name}에서 몰래 ${amount}냥을 챙겼다. 심장이 쿵쾅거렸다.`, 'player');
}

function arson(buildingId) {
  const b = B(buildingId);
  burnBuilding(b);
  P().stats.arson++;
  commitCrime('player', 'arson', buildingId);
  log(`${b.name}에 불을 질렀다. 불길이 밤하늘을 붉게 물들였다.`, 'fire');
  remember(`한밤중에 ${b.name}에 불을 질렀다.`);
}

function ownerBlocksYou(b) {
  const o = W.npcs[b.owner];
  return o && (o.rel.player || 0) <= -20;
}

const ACTIONS = [
  /* ---------- 광산 ---------- */
  {
    id: 'mine', loc: 'mine', slots: DAY, label: '광석 캐기',
    desc: () => `광석 ${2 + Math.min(2, Math.floor(P().skills.mining / 6))}개를 캐서 더미에 쌓는다. 운반꾼이 가져갈 때 1개당 ${CONFIG.ORE_PRICE_MINE}냥을 받는다.`,
    can: () => pileTotal() >= CONFIG.MINE_PILE_CAP ? '광석 더미가 꽉 찼다. 팔리기 전엔 캐 봐야 소용없다.' : null,
    run() {
      const n = Math.min(2 + Math.min(2, Math.floor(P().skills.mining / 6)), CONFIG.MINE_PILE_CAP - pileTotal());
      addOre('player', n);
      P().skills.mining++;
      log(`광산에서 하루 반나절 곡괭이질을 해 광석 ${n}개를 캤다.`);
      if (P().skills.mining === 6) log('(운영자 메모: 곡괭이가 손에 붙었다. 이제 한 번에 더 많이 캔다.)', 'memo');
    },
  },
  {
    id: 'haul', loc: 'mine', slots: DAY, label: '광석 날라 팔기',
    desc: () => `더미에서 광석을 사서(${CONFIG.ORE_PRICE_MINE}냥) 대장간에 판다(${CONFIG.ORE_PRICE_SMITHY}냥). 내가 캔 광석은 공짜. 순이의 일감을 뺏는 셈이다.`,
    can() {
      const s = B('smithy');
      if (s.status !== 'ok') return '대장간이 없으니 광석을 팔 곳이 없다.';
      if (pileTotal() === 0) return '광석 더미가 비어 있다.';
      if (s.ore >= CONFIG.SMITHY_ORE_CAP) return '대장간 창고가 꽉 찼다.';
      if (!W.minePile.player && P().money < CONFIG.ORE_PRICE_MINE) return '광석을 살 돈이 없다.';
      if (s.owner !== 'player' && actor(s.owner).money < CONFIG.ORE_PRICE_SMITHY) return '대장간 주인이 광석을 살 돈이 없다.';
      return null;
    },
    run() {
      const s = B('smithy');
      const owner = actor(s.owner);
      const cap = 4 + Math.floor(P().skills.hauling / 5);
      const afford = s.owner === 'player' ? cap : Math.floor(owner.money / CONFIG.ORE_PRICE_SMITHY);
      const want = Math.min(cap, CONFIG.SMITHY_ORE_CAP - s.ore, afford);
      const { taken, paid } = takeOre(want, P(), CONFIG.ORE_PRICE_MINE);
      s.ore += taken;
      const income = s.owner === 'player' ? 0 : transfer(owner, P(), taken * CONFIG.ORE_PRICE_SMITHY);
      P().skills.hauling++;
      changeRel(W.npcs.suni, 'player', -4);
      log(`광석 ${taken}개를 대장간까지 날랐다. 광부들에게 ${paid}냥을 치르고 ${income}냥을 받았다.`);
    },
  },

  /* ---------- 대장간 ---------- */
  {
    id: 'smith', loc: 'smithy', slots: DAY, label: '대장간 일 돕기',
    desc: () => B('smithy').owner === 'player'
      ? '내 대장간에서 직접 망치를 든다. 만든 연장은 내 것.'
      : `광석 2개로 연장을 만든다. 연장 1개당 품삯 5냥.`,
    can() {
      const s = B('smithy');
      if (s.status !== 'ok') return '대장간이 없다.';
      if (s.ore < CONFIG.ORE_PER_TOOL) return '녹일 광석이 없다.';
      if (s.owner !== 'player') {
        if (ownerBlocksYou(s)) return `${josa(nameOf(s.owner), '이/가')} 당신을 대장간에 들이지 않는다.`;
        if (actor(s.owner).money < 5) return '대장간 주인이 품삯 줄 돈이 없다.';
      }
      return null;
    },
    run() {
      const s = B('smithy');
      const n = 1 + (P().skills.smithing >= 5 ? 1 : 0);
      let m = 0;
      while (m < n && s.ore >= CONFIG.ORE_PER_TOOL) { s.ore -= CONFIG.ORE_PER_TOOL; s.tools++; m++; }
      P().skills.smithing++;
      if (s.owner === 'player') {
        log(`내 대장간에서 연장 ${m}개를 두드려 만들었다.`);
      } else {
        const wage = transfer(actor(s.owner), P(), 5 * m);
        changeRel(W.npcs[s.owner], 'player', 2);
        log(`${nameOf(s.owner)} 옆에서 망치를 들어 연장 ${m}개를 만들고 품삯 ${wage}냥을 받았다.`);
      }
      if (P().skills.smithing === 5) log('(운영자 메모: 망치질이 늘었다. 이제 한 번에 두 개를 만든다.)', 'memo');
    },
  },
  {
    id: 'steal_smithy', loc: 'smithy', slots: ANY, label: '연장 훔치기', crime: true,
    desc: '대장간에서 연장을 몰래 챙긴다. 밤이 더 안전하다.',
    can: () => B('smithy').status !== 'ok' ? '훔칠 게 없다.' : (B('smithy').tools === 0 ? '대장간에 연장이 하나도 없다.' : null),
    run() {
      const s = B('smithy');
      const n = Math.min(2, s.tools);
      s.tools -= n;
      P().tools += n;
      P().stats.theft++;
      commitCrime('player', 'theft', 'smithy');
      log(`대장간에서 연장 ${n}개를 몰래 품에 넣었다.`);
    },
  },
  {
    id: 'arson_smithy', loc: 'smithy', slots: NIGHT, label: '대장간에 불 지르기', crime: true,
    desc: '대장간을 잿더미로 만든다. 마을 전체가 흔들린다.',
    can: () => B('smithy').status !== 'ok' ? '이미 불탄 자리다.' : (B('smithy').owner === 'player' ? '내 건물이다.' : null),
    run() { arson('smithy'); },
  },

  /* ---------- 장터 ---------- */
  {
    id: 'trade', loc: 'market', slots: DAY, label: '연장 떼다 팔기',
    desc: () => `대장간에서 연장을 ${CONFIG.TOOL_PRICE_WHOLESALE}냥에 떼서 장터에서 ${toolPrice()}냥에 판다. 금자의 손님을 뺏는 셈이다.`,
    can() {
      const s = B('smithy');
      if (s.status !== 'ok') return '대장간이 없어 떼 올 연장이 없다.';
      if (s.tools === 0) return '대장간에 남은 연장이 없다.';
      if (W.market.demandLeft === 0) return '오늘 장터 손님은 이미 다 왔다 갔다.';
      if (P().money < CONFIG.TOOL_PRICE_WHOLESALE) return `밑천이 모자란다. (${CONFIG.TOOL_PRICE_WHOLESALE}냥 필요)`;
      return null;
    },
    run() {
      const s = B('smithy');
      const cap = 2 + Math.floor(P().skills.trading / 4);
      const n = Math.min(cap, s.tools, W.market.demandLeft, Math.floor(P().money / CONFIG.TOOL_PRICE_WHOLESALE));
      s.tools -= n;
      transfer(P(), actor(s.owner), n * CONFIG.TOOL_PRICE_WHOLESALE);
      W.market.demandLeft -= n;
      const price = toolPrice();
      P().money += n * price;
      P().skills.trading++;
      changeRel(W.npcs.geumja, 'player', -3 * n);
      log(`연장 ${n}개를 떼다가 하나에 ${price}냥씩 팔았다. 남은 돈 ${n * (price - CONFIG.TOOL_PRICE_WHOLESALE)}냥.`);
    },
  },
  {
    id: 'sell_tools', loc: 'market', slots: DAY, label: '가진 연장 팔기',
    desc: () => `가진 연장을 판다. 손님이 있으면 ${toolPrice()}냥, 없으면 떠돌이 장사꾼에게 반값.`,
    can: () => P().tools === 0 ? '팔 연장이 없다.' : null,
    run() {
      let total = 0;
      const n = P().tools;
      for (let i = 0; i < n; i++) {
        if (W.market.demandLeft > 0) { W.market.demandLeft--; total += toolPrice(); }
        else total += Math.floor(toolPrice() / 2);
      }
      P().tools = 0;
      P().money += total;
      log(`연장 ${n}개를 팔아 ${total}냥을 손에 쥐었다.`);
    },
  },
  {
    id: 'steal_stall', loc: 'market', slots: ANY, label: '가게 돈궤 털기', crime: true,
    desc: '금자네 가게 돈궤에서 돈을 훔친다.',
    can: () => B('stall').status !== 'ok' ? '털 가게가 없다.' : (B('stall').owner === 'player' ? '내 가게다.' : (actor(B('stall').owner).money < 12 ? '돈궤가 거의 비었다.' : null)),
    run() { stealMoney('stall'); },
  },
  {
    id: 'arson_stall', loc: 'market', slots: NIGHT, label: '가게에 불 지르기', crime: true,
    desc: '금자네 가게를 태운다. 연장을 팔 곳이 사라진다.',
    can: () => B('stall').status !== 'ok' ? '이미 불탄 자리다.' : (B('stall').owner === 'player' ? '내 건물이다.' : null),
    run() { arson('stall'); },
  },

  /* ---------- 여관 ---------- */
  {
    id: 'listen', loc: 'inn', slots: DAY, label: '귀동냥하기',
    desc: '여관 구석에 앉아 오가는 이야기를 엿듣는다.',
    can: () => B('inn').status !== 'ok' ? '여관이 없다.' : null,
    run() {
      const heard = playerOverhear(activeNpcs(), 0.25);
      const n = R.pick(activeNpcs());
      log(`여관 구석에서 귀를 기울였다. ${josa(n.name, '이/가')} 누군가에게 하는 말이 들렸다. "${rumorText(n, true)}"`, 'rumor');
      if (!heard) log('(운영자 메모: 소문은 밤에, 술자리에서 더 잘 돈다.)', 'memo');
    },
  },
  {
    id: 'inn_work', loc: 'inn', slots: DAY, label: '여관 허드렛일',
    desc: '장작을 패고 설거지를 한다. 품삯 4냥. 빚쟁이에게 일 시키는 걸 황영감은 좋아한다.',
    can() {
      const b = B('inn');
      if (b.status !== 'ok') return '여관이 없다.';
      if (b.owner === 'player') return '내 여관이다.';
      if (ownerBlocksYou(b)) return `${josa(nameOf(b.owner), '이/가')} 당신에게 일을 맡기지 않는다.`;
      if (actor(b.owner).money < 4) return '품삯 줄 돈이 없단다.';
      return null;
    },
    run() {
      const b = B('inn');
      const wage = transfer(actor(b.owner), P(), 4);
      changeRel(W.npcs[b.owner], 'player', 1);
      log(`여관 뒤뜰에서 장작을 패고 품삯 ${wage}냥을 받았다.`);
    },
  },
  {
    id: 'drink', loc: 'inn', slots: NIGHT, label: '술 마시며 어울리기',
    desc: () => `2냥. 여관에 모인 사람들과 친해지고, 소문을 듣는다.`,
    can: () => B('inn').status !== 'ok' ? '여관이 없다.' : (P().money < 2 ? '술값이 없다.' : null),
    run() {
      transfer(P(), actor(B('inn').owner), 2);
      const group = npcsAt('inn', 'night');
      for (const n of group) changeRel(n, 'player', 3);
      log(group.length
        ? `${josa(group.map(n => n.name).join(', '), '과/와')} 술잔을 기울였다.`
        : '혼자 술을 마셨다. 여관이 썰렁했다.');
    },
  },
  {
    id: 'steal_inn', loc: 'inn', slots: ANY, label: '여관 돈궤 털기', crime: true,
    desc: '황영감의 돈궤에서 돈을 훔친다. 그 돈으로 빚을 갚을 수도…',
    can: () => B('inn').status !== 'ok' ? '털 여관이 없다.' : (actor(B('inn').owner).money < 12 ? '돈궤가 거의 비었다.' : null),
    run() { stealMoney('inn'); },
  },
  {
    id: 'arson_inn', loc: 'inn', slots: NIGHT, label: '여관에 불 지르기', crime: true,
    desc: '여관을 태운다. 술자리에 있던 사람들이 다 볼 수도 있다.',
    can: () => B('inn').status !== 'ok' ? '이미 불탄 자리다.' : null,
    run() { arson('inn'); },
  },

  /* ---------- 마을 집들 ---------- */
  {
    id: 'rest', loc: 'homes', slots: DAY, label: '빈둥거리기',
    desc: '헛간에 누워 시간을 보낸다. 아무 일도 일어나지 않는다.',
    run() { log('헛간 지붕의 구멍으로 하늘을 보며 반나절을 보냈다.'); },
  },
  {
    id: 'sleep', loc: 'homes', slots: NIGHT, label: '일찍 잠자기',
    desc: '헛간에서 잠을 청한다.',
    run() { log('일찍 잠자리에 들었다. 멀리서 개 짖는 소리가 들렸다.'); },
  },

  /* ---------- 촌장 집 ---------- */
  {
    id: 'chores', loc: 'chief', slots: DAY, label: '마을 일 거들기',
    desc: '울타리를 고치고 우물을 친다. 마을 기금에서 3냥. 촌장의 눈에 든다.',
    can: () => W.npcs.yoon.left ? '촌장이 없다.' : null,
    run() {
      const chief = W.npcs.yoon;
      changeRel(chief, 'player', 6);
      const pay = transfer(chief, P(), 3);
      log(`윤촌장의 부탁으로 마을 울타리를 고쳤다. 촌장이 고개를 끄덕이며 마을 기금에서 ${pay}냥을 쥐여 주었다.`);
    },
  },
];

/* ---------- 불탄 건물: 사들이기와 다시 짓기 (건물마다 만든다) ---------- */
for (const [bid, def] of Object.entries(BUILDINGS)) {
  ACTIONS.push({
    id: 'buy_' + bid, loc: def.location, slots: DAY, label: `불탄 ${def.name} 자리 사들이기`,
    show: () => B(bid).status === 'burnt' && B(bid).owner !== 'player',
    desc: () => `${CONFIG.RUIN_PRICE}냥에 사겠다고 ${nameOf(B(bid).owner)}에게 제안한다. 돈이 궁하면 팔지도 모른다.`,
    can: () => P().money < CONFIG.RUIN_PRICE ? `${CONFIG.RUIN_PRICE}냥이 필요하다.` : null,
    run() {
      const b = B(bid);
      const o = W.npcs[b.owner];
      const suspects = W.crimes.some(c => c.building === bid && c.type === 'arson' && c.perp === 'player' && o.knows[c.id]);
      if (suspects) {
        changeRel(o, 'player', -10);
        log(`${josa(o.name, '이/가')} 당신 얼굴에 침을 뱉었다. "불 지른 놈이 땅까지 먹겠다고?"`);
      } else if (o.money < 60 || (o.rel.player || 0) >= 20) {
        transfer(P(), o, CONFIG.RUIN_PRICE);
        b.owner = 'player';
        o.mood -= 10;
        log(`${josa(o.name, '은/는')} 한참을 망설이다 고개를 끄덕였다. 불탄 ${josa(b.name, '은/는')} 이제 당신 것이다.`);
        remember(`잿더미가 된 ${josa(b.name, '을/를')} ${o.name}에게서 사들였다.`);
      } else {
        log(`${josa(o.name, '은/는')} 고개를 저었다. "아직은 팔 생각 없네."`);
      }
    },
  });
  ACTIONS.push({
    id: 'rebuild_' + bid, loc: def.location, slots: DAY, label: `${def.name} 다시 짓기`,
    show: () => B(bid).status === 'burnt' && B(bid).owner === 'player',
    desc: `${CONFIG.REBUILD_COST}냥을 들여 ${CONFIG.REBUILD_DAYS}일 동안 다시 짓는다. 다 지으면 이익은 주인 몫이다.`,
    can: () => P().money < CONFIG.REBUILD_COST ? `${CONFIG.REBUILD_COST}냥이 필요하다.` : null,
    run() {
      P().money -= CONFIG.REBUILD_COST;
      startRebuild(B(bid), '당신이');
      remember(`${josa(def.name, '을/를')} 내 돈으로 다시 짓기 시작했다.`);
    },
  });
}

function actionsHere() {
  const loc = P().location;
  return ACTIONS.filter(a => a.loc === loc && a.slots.includes(W.slot) && (!a.show || a.show()));
}
function actionBlocked(a) { return a.can ? a.can() : null; }
function actionDesc(a) { return typeof a.desc === 'function' ? a.desc() : a.desc; }
