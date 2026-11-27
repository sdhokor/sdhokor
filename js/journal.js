'use strict';
/* =========================================================
   journal.js — 운영자의 일지, 결말, 전설
   ========================================================= */

const LEGEND_KEY = 'notebook-village-legends';

function loadLegends() {
  try {
    const raw = localStorage.getItem(LEGEND_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) { return []; }
}
function saveLegend(L) {
  try {
    const list = loadLegends();
    list.push(L);
    localStorage.setItem(LEGEND_KEY, JSON.stringify(list.slice(-10)));
  } catch (e) { /* 저장이 안 되는 환경이면 조용히 넘어간다 */ }
}

/* 어떤 사람으로 기억될까 */
function chooseTitle() {
  const p = W.player, s = p.stats, sk = p.skills;
  const framed = W.crimes.filter(c => c.framed).length;
  const unpunishedArson = W.crimes.some(c => c.type === 'arson' && c.perp === 'player' && c.accused !== 'player');
  const owned = Object.values(W.buildings).filter(b => b.owner === 'player');

  if (W.ending === 'banished') return { title: '마을에서 쫓겨난 자', deed: '두 번이나 죄인으로 지목되어 마을에서 쫓겨났다' };
  if (framed > 0) return { title: '누명을 씌운 자', deed: '자기 죄를 다른 사람에게 뒤집어씌우고도 태연했다' };
  if (unpunishedArson) return { title: '들키지 않은 방화범', deed: '마을에 불을 지르고도 끝내 잡히지 않았다' };
  if (s.arson > 0) return { title: '불을 지른 자', deed: '마을에 불을 질렀다가 벌을 받았다' };
  if (owned.length) return { title: `${owned[0].name}의 새 주인`, deed: `잿더미가 된 ${josa(owned[0].name, '을/를')} 사들여 제 것으로 만들었다` };
  if (s.kills >= 8) return { title: '숲의 사냥꾼', deed: `숲의 짐승을 ${s.kills}마리나 쓰러뜨렸다` };
  if (s.gifts >= 8) return { title: '인심 좋은 나그네', deed: '가진 것이 없으면서도 마을 사람들에게 늘 무언가를 나눠 주었다' };
  const best = Object.entries(sk).sort((a, b) => b[1] - a[1])[0];
  const T = {
    mining: ['부지런한 광부', '빚을 지고 와서 곡괭이 하나로 버텼다'],
    hauling: ['발 빠른 운반꾼', '광산과 대장간 사이 길을 누구보다 많이 오갔다'],
    smithing: ['망치를 든 나그네', '떠돌이였지만 대장간 화덕 앞을 지켰다'],
    trading: ['수완 좋은 장사꾼', '빈손으로 와서 연장 장사로 돈을 굴렸다'],
  };
  if (best && best[1] >= 5) return { title: T[best[0]][0], deed: T[best[0]][1] };
  return { title: '이름 없는 나그네', deed: '조용히 왔다가 조용히 떠났다' };
}

function endGame(kind) {
  if (W.over) return;
  W.over = true;
  W.ending = kind;
  const p = W.player;
  const { title, deed } = chooseTitle();

  const OUT = {
    free: `서른 날째 밤, ${josa(p.name, '은/는')} 마지막 빚까지 갚고 자유의 몸이 되었다.`,
    debt: `서른 날이 지났지만 빚은 ${p.debt}냥이 남아 있었다. 황영감의 사람들이 ${josa(p.name, '을/를')} 마을 밖으로 끌어냈다.`,
    banished: `${josa(p.name, '은/는')} 두 번이나 죄인으로 지목되었다. 윤촌장은 ${josa(p.name, '을/를')} 마을에서 내쫓았다.`,
    collapse: `며칠을 굶은 끝에 ${josa(p.name, '은/는')} 길가에 쓰러졌다. 아무도 그 이름을 몰랐다.`,
  };

  const npcs = Object.values(W.npcs);
  const friend = npcs.filter(n => !n.left).sort((a, b) => (b.rel.player || 0) - (a.rel.player || 0))[0];
  const enemy = npcs.slice().sort((a, b) => (a.rel.player || 0) - (b.rel.player || 0))[0];
  const people = [];
  if (friend && (friend.rel.player || 0) >= 25) people.push(`${josa(friend.name, '은/는')} ${josa(p.name, '을/를')} 끝까지 믿어 준 사람이었다.`);
  if (enemy && (enemy.rel.player || 0) <= -30) people.push(`${josa(enemy.name, '은/는')} 그 이름만 들어도 얼굴을 찌푸렸다.`);
  const gone = npcs.filter(n => n.left);
  if (gone.length) people.push(`그 사이 ${josa(gone.map(n => n.name).join(', '), '이/가')} 마을을 떠났다.`);

  W.endingData = {
    title, deed,
    intro: `${josa(p.name, '은/는')} 빚 ${CONFIG.DEBT}냥을 지고 이 마을에 흘러들어 왔다.`,
    story: W.story.slice(-10),
    people,
    outcome: OUT[kind],
    day: W.day,
  };
  saveLegend({ name: p.name, title, deed, at: Date.now() });
}
