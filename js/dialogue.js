'use strict';
/* =========================================================
   dialogue.js — 대화
   지금은 선택지 방식이다. 나중에 생성형 AI를 붙이면
   "플레이어가 친 문장 → 이 선택지 중 하나로 해석"하는
   구조로 바꿀 수 있게 결과 판정은 여기 함수들이 맡는다.
   대화는 시간을 쓰지 않는다.
   ========================================================= */

function relKey(v) {
  if (v <= -50) return 'hostile';
  if (v <= -15) return 'cold';
  if (v < 25) return 'neutral';
  if (v < 60) return 'friendly';
  return 'warm';
}
const REL_WORDS = { hostile: '적대', cold: '냉담', neutral: '무덤덤', friendly: '호의', warm: '신뢰' };
function relWord(v) { return REL_WORDS[relKey(v)]; }

function moodWord(m) {
  if (m >= 70) return '기분 좋음';
  if (m >= 45) return '그럭저럭';
  if (m >= 25) return '지침';
  return '절망';
}

/* 지금 처지에 따라 덧붙이는 말 */
function situationLine(npc) {
  const work = workplaceOf(npc);
  if (work && work.status === 'burnt') {
    return work.owner === npc.id ? `…내 ${josa(work.name, '이/가')} 잿더미가 됐어.` : `…${josa(work.name, '이/가')} 타 버려서 일이 없어.`;
  }
  if (work && work.owner === 'player' && npc.id !== 'player') return '요즘은 당신 밑에서 일하는 신세지.';
  if (npc.brokeDays >= 2) return '요즘 밥값도 없어서 죽겠어.';
  if (npc.job === 'miner' && pileTotal() >= CONFIG.MINE_PILE_CAP) return '광석이 안 팔려서 쌓이기만 해.';
  return '';
}

function greeting(npc) {
  const line = npc.lines[relKey(npc.rel.player || 0)];
  const extra = situationLine(npc);
  return extra ? `${line} ${extra}` : line;
}

/* 직업 눈으로 본 마을 경제 */
function economyTalk(npc) {
  const s = W.buildings.smithy, stall = W.buildings.stall;
  switch (npc.job) {
    case 'miner':
      if (s.status !== 'ok') return '대장간이 없으니 광석을 누가 사겠어. 캐 봐야 돌덩이야.';
      if (pileTotal() >= CONFIG.MINE_PILE_CAP * 0.8) return '광석이 산더미야. 순이 혼자선 다 못 날라.';
      return `곡괭이질만 하면 광석 하나에 ${CONFIG.ORE_PRICE_MINE}냥은 벌지. 순이가 사 가거든.`;
    case 'hauler':
      if (s.status !== 'ok') return '대장간이 타 버려서 나를 데가 없어. 나 이러다 굶어.';
      if (s.ore >= CONFIG.SMITHY_ORE_CAP) return '대장간 창고가 꽉 찼대. 무쇠 아저씨 손이 느려서.';
      return `광석 하나 나르면 ${CONFIG.ORE_PRICE_SMITHY - CONFIG.ORE_PRICE_MINE}냥 남아. 근데 요즘 누가 내 일감을 넘본다던데?`;
    case 'smith':
      if (s.status !== 'ok') return '화덕이 없으면 대장장이도 그냥 힘센 사람일 뿐이야.';
      if (s.ore < CONFIG.ORE_PER_TOOL) return '광석이 안 들어와서 화덕이 식었어.';
      return `광석 두 개면 연장 하나야. 금자가 ${CONFIG.TOOL_PRICE_WHOLESALE}냥에 떼 가지.`;
    case 'merchant':
      if (stall.status !== 'ok') return '가게가 없으니 장사도 끝이야. 손님들이 다 빈손으로 돌아가.';
      return `요즘 연장이 ${toolPrice()}냥에 팔려. ${W.market.priceMult > 1.2 ? '물건이 모자라서 부르는 게 값이야.' : '그럭저럭이야.'}`;
    case 'innkeeper':
      return `밥값 ${CONFIG.FOOD_COST}냥, 술값 2냥. 자네 빚은 ${W.player.debt}냥 남았고, 날짜는 ${CONFIG.LAST_DAY - W.day}일 남았지.`;
    case 'chief': {
      const open = W.crimes.filter(c => c.discovered && !c.resolved);
      if (open.length) return `요즘 마을이 흉흉해. ${crimeDesc(open[0])}의 범인을 찾고 있네.`;
      return '마을은 광산에서 시작해 장터에서 끝나지. 하나가 무너지면 다 무너져.';
    }
  }
  return '별일 없어.';
}

/* 예전 판의 전설. 전해질수록 조금씩 부풀려진다 */
function legendTalk() {
  const L = R.pick(W.legends);
  const opener = R.pick(['할머니한테 들었는데,', '진짜인지는 모르지만,', '옛날 얘기 하나 해 줄까?', '이 마을 사람이면 다 아는 얘긴데,']);
  const tail = R.pick(['', ' 그 사람이 쓰던 물건이 아직 어딘가 있대.', ' 키가 장대만 했다나.', ' 지금도 밤이면 그 얘기를 하지.', ' 사람들 말로는 열 배는 더 대단했다던데.']);
  return `${opener} 옛날에 ${josa(L.name, '이라는/라는')} ${josa(L.title, '이/가')} 있었대. ${L.deed.replace(/다$/, '대')}.${tail}`;
}

/* NPC가 해 주는 소문 한 마디 */
function rumorText(npc, overheard) {
  const rel = npc.rel.player || 0;
  const myCrime = W.crimes.find(c => c.perp === 'player' && npc.knows[c.id]);
  if (myCrime && !overheard) return `${crimeDesc(myCrime)}… 네 짓인 거 다 알아. 촌장님이 모를 것 같아?`;
  if (rel <= -15 && !overheard) return '너한테 해 줄 얘기는 없어.';

  // 남의 범죄를 안다면, 친하거나 입이 가벼우면 털어놓는다
  if (rel >= 10 || npc.gossip >= 0.8 || overheard) {
    const c = W.crimes.find(c => c.perp !== 'player' && npc.knows[c.id] && !W.player.knows[c.id]);
    if (c) {
      W.player.knows[c.id] = true;
      log(`${npc.name}에게서 ${crimeDesc(c)}의 범인이 ${josa(nameOf(c.perp), '이라는/라는')} 말을 들었다.`, 'rumor');
      return `쉿. ${crimeDesc(c)} 말이야… 사실 ${josa(nameOf(c.perp), '이/가')} 그랬대.`;
    }
  }

  const facts = [() => economyTalk(npc)];
  const hated = Object.entries(npc.rel)
    .filter(([id, v]) => id !== 'player' && v <= -20 && W.npcs[id] && !W.npcs[id].left)
    .sort((a, b) => a[1] - b[1])[0];
  if (hated) facts.push(() => `${josa(W.npcs[hated[0]].name, '은/는')} 믿지 마. 속을 알 수가 없어.`);
  if (W.legends.length) facts.push(legendTalk, legendTalk);
  const broke = activeNpcs().find(n => n.brokeDays >= 2 && n !== npc);
  if (broke) facts.push(() => `${josa(broke.name, '이/가')} 요즘 밥을 굶는대. 저러다 마을을 뜨겠어.`);
  const gone = Object.values(W.npcs).find(n => n.left);
  if (gone) facts.push(() => `${josa(gone.name, '이/가')} 떠나고 나니까 마을이 휑해.`);
  return R.pick(facts)();
}

/* 대화 선택지. run()은 NPC의 대답을 돌려준다.
   sub 가 있으면 하위 선택지를 연다. */
function talkOptions(npc) {
  const t = W.today, p = W.player, opts = [];

  opts.push({
    label: '안부 묻기', disabled: t.talked[npc.id] && '오늘은 이미 인사했다',
    run() {
      t.talked[npc.id] = true;
      changeRel(npc, 'player', 3);
      const m = npc.mood;
      const base = m >= 70 ? '요즘 살 만해.' : m >= 45 ? '그럭저럭 지내.' : m >= 25 ? '사는 게 고단하네.' : '말도 마. 하루하루가 지옥이야.';
      const mem = npc.memories[npc.memories.length - 1];
      return mem && mem.day >= W.day - 2 ? `${base} …그나저나 들은 얘기가 있어서 기분이 뒤숭숭해.` : base;
    },
  });

  opts.push({
    label: '소문 묻기', disabled: t.rumorAsked[npc.id] && '오늘은 더 할 얘기가 없다',
    run() { t.rumorAsked[npc.id] = true; return rumorText(npc, false); },
  });

  opts.push({
    label: `선물하기 (${CONFIG.GIFT_COST}냥)`,
    disabled: (t.gifted[npc.id] && '오늘은 이미 선물했다') || (p.money < CONFIG.GIFT_COST && '돈이 모자란다'),
    run() {
      t.gifted[npc.id] = true;
      transfer(p, npc, CONFIG.GIFT_COST);
      p.stats.gifts++;
      const gain = npc.brokeDays > 0 ? 12 : 7;
      changeRel(npc, 'player', gain);
      log(`${nameOf(npc.id)}에게 작은 선물을 건넸다.`);
      return npc.brokeDays > 0 ? '…이거 정말 받아도 돼? 고마워. 잊지 않을게.' : '뭘 이런 걸 다. 고맙네.';
    },
  });

  // 돈 빌리기 / 갚기
  const loan = p.loans.find(l => l.from === npc.id && !l.repaid && !l.defaulted);
  if (loan) {
    opts.push({
      label: `빌린 돈 갚기 (${loan.amount}냥, ${loan.due}일째까지)`,
      disabled: p.money < loan.amount && '돈이 모자란다',
      run() {
        transfer(p, npc, loan.amount);
        loan.repaid = true;
        changeRel(npc, 'player', 10);
        log(`${nameOf(npc.id)}에게 빌린 ${loan.amount}냥을 갚았다.`);
        return '약속을 지켰군. 다음에도 믿어 보지.';
      },
    });
  } else if (npc.id !== 'hwang') {
    opts.push({
      label: `돈 빌려 달라고 하기 (${CONFIG.LOAN_AMOUNT}냥)`,
      run() {
        if ((npc.rel.player || 0) < 30) { changeRel(npc, 'player', -2); return '우리가 그런 사이였나?'; }
        if (npc.money < CONFIG.LOAN_AMOUNT * 2) return '나도 빠듯해. 미안해.';
        if (p.loans.some(l => l.from === npc.id && l.defaulted)) return '저번 돈도 안 갚았잖아.';
        transfer(npc, p, CONFIG.LOAN_AMOUNT);
        p.loans.push({ from: npc.id, amount: CONFIG.LOAN_AMOUNT, due: W.day + CONFIG.LOAN_DAYS });
        log(`${nameOf(npc.id)}에게 ${CONFIG.LOAN_AMOUNT}냥을 빌렸다. ${W.day + CONFIG.LOAN_DAYS}일째까지 갚기로 했다.`);
        return `${CONFIG.LOAN_DAYS}일 안에 갚아. 꼭이야.`;
      },
    });
  }

  // 황영감: 빚 갚기
  if (npc.id === 'hwang' && p.debt > 0) {
    const amounts = [...new Set([10, 50, p.debt])].filter(a => a <= p.debt);
    for (const amt of amounts) {
      opts.push({
        label: amt === p.debt ? `빚 전부 갚기 (${amt}냥)` : `빚 ${amt}냥 갚기`,
        disabled: p.money < amt && '돈이 모자란다',
        run() {
          transfer(p, npc, amt);
          p.debt -= amt;
          changeRel(npc, 'player', 2);
          log(`황영감에게 빚 ${amt}냥을 갚았다. 남은 빚 ${p.debt}냥.`);
          if (p.debt <= 0) {
            remember('황영감에게 진 빚을 모두 갚았다.');
            return '허… 정말 다 갚았구먼. 자넨 이제 자유일세.';
          }
          return `흠, ${amt}냥이라. 아직 ${p.debt}냥 남았네.`;
        },
      });
    }
  }

  // 윤촌장: 고발하기
  if (npc.id === 'yoon') {
    const open = W.crimes.filter(c => c.discovered && !c.resolved);
    if (open.length) {
      opts.push({
        label: '범인을 안다고 말하기…',
        sub: () => open.map(c => ({
          label: `${crimeDesc(c)} (${c.day}일째)`,
          sub: () => [
            ...activeNpcs().filter(n => n.id !== c.victim && n.id !== 'yoon').map(n => ({
              label: `범인은 ${josa(n.name, '이다/다')}`,
              disabled: t.accused[c.id] && '오늘은 이미 이 일로 말했다',
              run: () => tellChief(c, n.id),
            })),
            ...(c.victim !== 'player' ? [{
              label: '사실은… 내가 했습니다 (자수)',
              disabled: t.accused[c.id] && '오늘은 이미 이 일로 말했다',
              run: () => tellChief(c, 'player'),
            }] : []),
          ],
        })),
      });
    }
  }
  return opts;
}

/* 촌장에게 범인을 말한다 — 진실일 수도, 거짓말일 수도 */
function tellChief(c, suspectId) {
  const chief = W.npcs.yoon, p = W.player;
  W.today.accused[c.id] = true;
  if (suspectId === 'player') {
    p.stats.confessed++;
    changeRel(chief, 'player', 15);
    if (c.perp !== 'player') log(`하지도 않은 ${josa(crimeDesc(c), '을/를')} 했다고 자수했다.`);
    else log(`${josa(crimeDesc(c), '은/는')} 내가 했다고 윤촌장에게 털어놓았다.`);
    accuse(c, 'player');
    return '정직함은 인정하지. 하지만 죗값은 치러야 하네.';
  }
  const trust = clamp(0.4 + (chief.rel.player || 0) / 100, 0.1, 1);
  c.suspicion[suspectId] = (c.suspicion[suspectId] || 0) + Math.round(35 * trust);
  if (suspectId !== c.perp) p.stats.lies++;
  log(`윤촌장에게 ${crimeDesc(c)}의 범인이 ${josa(nameOf(suspectId), '이라고/라고')} 말했다.`);
  return trust >= 0.5 ? '알겠네. 자네 말을 새겨 두지.' : '증거도 없이 사람을 모함하지 말게. …그래도 살펴는 보지.';
}
