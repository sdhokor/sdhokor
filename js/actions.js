'use strict';
/* =========================================================
   actions.js — 건물·사물 앞에서 Space를 누르면 뜨는 메뉴
   time : 걸리는 시간(분). 하루 게이지가 그만큼 닳는다.
   can(): 할 수 없으면 짧은 이유를 돌려준다
   run(): 실제로 일어나는 일
   ========================================================= */

function P() { return W.player; }
function B(id) { return W.buildings[id]; }
const isNight = () => W.slot === 'night';

function ownerBlocksYou(b) {
  const o = W.npcs[b.owner];
  return o && (o.rel.player || 0) <= -20;
}

function stealMoney(buildingId) {
  const b = B(buildingId);
  const owner = actor(b.owner);
  const amount = Math.min(40, Math.floor(owner.money * 0.25));
  owner.money -= amount;
  P().money += amount;
  P().stats.theft++;
  commitCrime('player', 'theft', buildingId, amount);
  log(`${b.name}에서 몰래 ${amount}냥을 챙겼다.`);
}

function arson(buildingId) {
  const b = B(buildingId);
  burnBuilding(b);
  P().stats.arson++;
  commitCrime('player', 'arson', buildingId);
  log(`${b.name}에 불을 질렀다.`, 'fire');
  remember(`한밤중에 ${b.name}에 불을 질렀다.`);
}

/* 불탄 건물: 사들이기 / 다시 짓기 */
function ruinOptions(bid) {
  const b = B(bid);
  if (b.status !== 'burnt') return [];
  if (b.owner === 'player') {
    return [{
      label: `다시 짓기 (${CONFIG.REBUILD_COST}냥)`, time: 60,
      can: () => P().money < CONFIG.REBUILD_COST ? '돈이 모자란다' : null,
      run() {
        P().money -= CONFIG.REBUILD_COST;
        startRebuild(b, '당신이');
        remember(`${josa(b.name, '을/를')} 내 돈으로 다시 짓기 시작했다.`);
      },
    }];
  }
  return [{
    label: `불탄 자리 사들이기 (${CONFIG.RUIN_PRICE}냥)`, time: 30,
    can: () => P().money < CONFIG.RUIN_PRICE ? '돈이 모자란다' : null,
    run() {
      const o = W.npcs[b.owner];
      const knows = W.crimes.some(c => c.building === bid && c.type === 'arson' && c.perp === 'player' && o.knows[c.id]);
      if (knows) {
        changeRel(o, 'player', -10);
        log(`${o.name}: "불 지른 놈이 땅까지 먹겠다고?"`);
      } else if (o.money < 60 || (o.rel.player || 0) >= 20) {
        transfer(P(), o, CONFIG.RUIN_PRICE);
        b.owner = 'player';
        o.mood -= 10;
        log(`불탄 ${josa(b.name, '이/가')} 이제 당신 것이다.`);
        remember(`잿더미가 된 ${josa(b.name, '을/를')} ${o.name}에게서 사들였다.`);
      } else {
        log(`${o.name}: "아직은 팔 생각 없네."`);
      }
    },
  }];
}

function crimeOptions(bid, stealLabel, stealRun, stealCan) {
  const b = B(bid);
  if (b.status !== 'ok' || b.owner === 'player') return [];
  const opts = [{ label: stealLabel, time: 20, crime: true, can: stealCan, run: stealRun }];
  if (isNight()) opts.push({ label: '불 지르기', time: 30, crime: true, run: () => arson(bid) });
  return opts;
}

/* =========================================================
   건물별 메뉴
   ========================================================= */
const MENUS = {
  smithy() {
    const s = B('smithy');
    if (s.status !== 'ok') return ruinOptions('smithy');
    const ownerNpc = W.npcs[s.owner];
    const shop = id => ({
      label: `${ITEMS[id].name} 사기 (${ITEMS[id].price}냥)`, item: id, time: 10,
      can: () => P().money < ITEMS[id].price ? '돈이 모자란다' : s.tools < 1 ? '쇠가 없다 (연장 재고 0)' : null,
      run() {
        transfer(P(), actor(s.owner), ITEMS[id].price);
        s.tools--;               // 연장 한 벌 만들 쇠를 쓴다
        invAdd(id);
        log(`${josa(ITEMS[id].name, '을/를')} 샀다.`);
      },
    });
    const opts = [
      {
        label: `광석 팔기 (개당 ${CONFIG.ORE_PRICE_SMITHY}냥)`, item: 'ore', time: 10,
        can() {
          if (!invCount('ore')) return '가진 광석이 없다';
          if (s.ore >= CONFIG.SMITHY_ORE_CAP) return '창고가 꽉 찼다';
          if (s.owner !== 'player' && actor(s.owner).money < CONFIG.ORE_PRICE_SMITHY) return '주인이 살 돈이 없다';
          return null;
        },
        run() {
          const owner = actor(s.owner);
          const afford = s.owner === 'player' ? 99 : Math.floor(owner.money / CONFIG.ORE_PRICE_SMITHY);
          const n = Math.min(invCount('ore'), CONFIG.SMITHY_ORE_CAP - s.ore, afford);
          invRemove('ore', n);
          s.ore += n;
          const got = s.owner === 'player' ? 0 : transfer(owner, P(), n * CONFIG.ORE_PRICE_SMITHY);
          P().skills.hauling++;
          changeRel(W.npcs.suni, 'player', -2);
          log(`광석 ${n}개를 넘기고 ${got}냥을 받았다.`);
        },
      },
      {
        label: s.owner === 'player' ? '망치질하기' : '일 돕기 (연장 1개당 5냥)', time: 120,
        can() {
          if (s.ore < CONFIG.ORE_PER_TOOL) return '녹일 광석이 없다';
          if (s.owner !== 'player' && ownerBlocksYou(s)) return `${josa(ownerNpc.name, '이/가')} 들이지 않는다`;
          if (s.owner !== 'player' && actor(s.owner).money < 5) return '품삯 줄 돈이 없다';
          return null;
        },
        run() {
          const n = 1 + (P().skills.smithing >= 5 ? 1 : 0);
          let m = 0;
          while (m < n && s.ore >= CONFIG.ORE_PER_TOOL) { s.ore -= CONFIG.ORE_PER_TOOL; s.tools++; m++; }
          P().skills.smithing++;
          if (s.owner === 'player') { log(`내 대장간에서 연장 ${m}개를 만들었다.`); return; }
          const wage = transfer(actor(s.owner), P(), 5 * m);
          changeRel(ownerNpc, 'player', 2);
          log(`연장 ${m}개를 만들고 ${wage}냥을 받았다.`);
        },
      },
      {
        label: `연장 떼기 (개당 ${CONFIG.TOOL_PRICE_WHOLESALE}냥, 최대 3개)`, item: 'tool', time: 10,
        can: () => s.tools < 1 ? '연장 재고가 없다' : P().money < CONFIG.TOOL_PRICE_WHOLESALE ? '돈이 모자란다' : null,
        run() {
          const n = Math.min(3, s.tools, Math.floor(P().money / CONFIG.TOOL_PRICE_WHOLESALE));
          s.tools -= n;
          transfer(P(), actor(s.owner), n * CONFIG.TOOL_PRICE_WHOLESALE);
          invAdd('tool', n);
          changeRel(W.npcs.geumja, 'player', -2 * n);
          log(`연장 ${n}개를 떼 왔다. 장터에서 팔 수 있다.`);
        },
      },
      shop('sword'),
      shop('helm'),
    ];
    if (invCount('silver')) {
      opts.push({
        label: '은빛 검 맞추기 (은빛 광석 + 60냥)', item: 'silversword', time: 60,
        can: () => P().money < 60 ? '돈이 모자란다' : null,
        run() {
          invRemove('silver');
          transfer(P(), actor(s.owner), 60);
          invAdd('silversword');
          log('은빛 검이 완성되었다.', 'rare');
          remember('은빛 광석으로 은빛 검을 맞췄다.');
        },
      });
    }
    return opts.concat(crimeOptions('smithy', '연장 훔치기',
      () => {
        const n = Math.min(2, s.tools);
        s.tools -= n;
        invAdd('tool', n);
        P().stats.theft++;
        commitCrime('player', 'theft', 'smithy');
        log(`연장 ${n}개를 몰래 챙겼다.`);
      },
      () => s.tools === 0 ? '훔칠 연장이 없다' : null));
  },

  stall() {
    const st = B('stall');
    if (st.status !== 'ok') return ruinOptions('stall');
    const opts = [{
      label: '물건 팔기…', time: 0,
      can: () => sellable().length ? null : '팔 물건이 없다',
      sub: () => sellable().map(id => ({
        label: `${ITEMS[id].name} ×${invCount(id)} (${sellPrice(id)}냥씩)`, item: id, time: 10,
        run() {
          const n = invCount(id);
          let total = 0;
          for (let i = 0; i < n; i++) {
            if (id === 'tool') {
              if (W.market.demandLeft > 0) { W.market.demandLeft--; total += toolPrice(); }
              else total += Math.floor(toolPrice() / 2);
            } else total += sellPrice(id);
          }
          invRemove(id, n);
          P().money += total;
          if (id === 'tool') { P().skills.trading++; changeRel(W.npcs.geumja, 'player', -2); }
          log(`${ITEMS[id].name} ${n}개를 ${total}냥에 팔았다.`);
        },
      })),
    }];
    for (const id of ['bread', 'vest']) {
      opts.push({
        label: `${ITEMS[id].name} 사기 (${ITEMS[id].price}냥)`, item: id, time: 5,
        can: () => P().money < ITEMS[id].price ? '돈이 모자란다' : null,
        run() { transfer(P(), actor(st.owner), ITEMS[id].price); invAdd(id); log(`${josa(ITEMS[id].name, '을/를')} 샀다.`); },
      });
    }
    return opts.concat(crimeOptions('stall', '돈궤 털기', () => stealMoney('stall'),
      () => actor(st.owner).money < 12 ? '돈궤가 거의 비었다' : null));
  },

  inn() {
    const b = B('inn');
    if (b.status !== 'ok') return ruinOptions('inn');
    const opts = [
      {
        label: '밥 먹기 (2냥, 체력 +15)', time: 30,
        can: () => P().money < 2 ? '돈이 모자란다' : null,
        run() { transfer(P(), actor(b.owner), 2); P().hp = Math.min(P().maxHp, P().hp + 15); log('국밥 한 그릇을 비웠다.'); },
      },
      {
        label: '허드렛일 (품삯 4냥)', time: 120,
        can: () => b.owner === 'player' ? '내 여관이다' : ownerBlocksYou(b) ? '일을 맡기지 않는다' : actor(b.owner).money < 4 ? '품삯 줄 돈이 없다' : null,
        run() { const w = transfer(actor(b.owner), P(), 4); changeRel(W.npcs[b.owner], 'player', 1); log(`장작을 패고 ${w}냥을 받았다.`); },
      },
      {
        label: isNight() ? '술 마시며 어울리기 (2냥)' : '귀동냥하기', time: 60,
        can: () => isNight() && P().money < 2 ? '술값이 없다' : null,
        run() {
          if (isNight()) {
            transfer(P(), actor(b.owner), 2);
            const group = npcsAt('inn', 'night');
            for (const n of group) changeRel(n, 'player', 3);
            const heard = playerOverhear(group, 0.6);
            log(group.length ? `${josa(group.map(n => n.name).join(', '), '과/와')} 술잔을 기울였다.` : '혼자 술을 마셨다.');
            if (!heard) log('별다른 소문은 없었다.', 'world');
          } else {
            const heard = playerOverhear(activeNpcs(), 0.25);
            const n = R.pick(activeNpcs());
            log(`${n.name}: "${rumorText(n, true)}"`, 'rumor');
            if (!heard) log('(운영자 메모: 소문은 밤 술자리에서 더 잘 돈다.)', 'memo');
          }
        },
      },
    ];
    return opts.concat(crimeOptions('inn', '돈궤 털기', () => stealMoney('inn'),
      () => actor(b.owner).money < 12 ? '돈궤가 거의 비었다' : null));
  },

  chief() {
    return [{
      label: '마을 일 거들기 (3냥)', time: 120,
      can: () => W.npcs.yoon.left ? '촌장이 없다' : null,
      run() {
        const chief = W.npcs.yoon;
        changeRel(chief, 'player', 6);
        const pay = transfer(chief, P(), 3);
        log(`마을 울타리를 고치고 ${pay}냥을 받았다.`);
      },
    }];
  },

  barn() {
    const opts = [{ label: isNight() ? '잠자기 (하루 끝)' : '일찍 잠자기 (하루 끝)', time: 0, run: () => endDay('sleep') }];
    if (!isNight()) {
      opts.push({ label: '낮잠 (체력 +10)', time: 120, run() { P().hp = Math.min(P().maxHp, P().hp + 10); log('헛간에서 낮잠을 잤다.'); } });
    }
    return opts;
  },

  house() { return []; },

  pile() {
    return [
      {
        label: `가진 광석 쌓기 (나중에 개당 ${CONFIG.ORE_PRICE_MINE}냥)`, item: 'ore', time: 5,
        can: () => !invCount('ore') ? '가진 광석이 없다' : pileTotal() >= CONFIG.MINE_PILE_CAP ? '더미가 꽉 찼다' : null,
        run() {
          const n = Math.min(invCount('ore'), CONFIG.MINE_PILE_CAP - pileTotal());
          invRemove('ore', n);
          addOre('player', n);
          log(`광석 ${n}개를 더미에 쌓았다. 순이가 가져가면 값을 받는다.`);
        },
      },
      {
        label: `더미에서 광석 사기 (개당 ${CONFIG.ORE_PRICE_MINE}냥, 최대 5개)`, item: 'ore', time: 10,
        can: () => !pileTotal() ? '더미가 비었다' : (P().money < CONFIG.ORE_PRICE_MINE && !W.minePile.player) ? '돈이 모자란다' : null,
        run() {
          const { taken, paid } = takeOre(5, P(), CONFIG.ORE_PRICE_MINE);
          invAdd('ore', taken);
          changeRel(W.npcs.suni, 'player', -3);
          log(`광석 ${taken}개를 ${paid}냥에 샀다. 대장간에선 개당 ${CONFIG.ORE_PRICE_SMITHY}냥.`);
        },
      },
    ];
  },
};

function sellable() {
  return W.player.inv.map(s => s.id).filter(id => ['tool', 'herb', 'pelt', 'meat', 'fang', 'silver'].includes(id));
}
function sellPrice(id) { return id === 'tool' ? toolPrice() : ITEMS[id].price; }

/* ---------- 땅 위의 사물 ---------- */
function mineVein() {
  if (!hasItem('pickaxe')) { log('곡괭이가 있어야 캘 수 있다.', 'world'); return false; }
  const held = W.player.equip.weapon === 'pickaxe';
  const n = 1 + (held ? 1 : 0) + (P().skills.mining >= 8 ? 1 : 0);
  invAdd('ore', n);
  P().skills.mining++;
  if (R.chance(0.05)) { invAdd('silver'); log('반짝! 은빛 광석이 나왔다.', 'rare'); remember('광산에서 은빛 광석을 캐냈다.'); }
  log(`광석 ${n}개를 캤다.${held ? '' : ' (곡괭이를 손에 들면 더 캔다)'}`);
  return true;
}
function gatherHerb(x, y) {
  W.herbsTaken[`forest:${x},${y}`] = true;
  invAdd('herb');
  log('약초를 캤다.');
}
