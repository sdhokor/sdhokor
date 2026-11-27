'use strict';
/* =========================================================
   ui.js — 화면 그리기와 클릭 처리
   ========================================================= */

const UI = { tab: 'here', talk: null, stack: [], curOpts: [], convo: [], flash: [], started: false };

const $ = s => document.querySelector(s);
function esc(s) {
  return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

function renderAll() {
  renderHeader();
  renderMap();
  renderPanel();
}

/* ---------- 머리말 ---------- */

function renderHeader() {
  const p = W.player;
  $('#top').innerHTML = `
    <h1>공책 마을</h1>
    <div class="stats">
      <span class="stat day">${W.day}일째 · ${SLOT_NAMES[W.slot]}</span>
      <span class="stat">돈 <b>${p.money}</b>냥</span>
      <span class="stat">빚 <b>${p.debt}</b>냥 <small>(${Math.max(0, CONFIG.LAST_DAY - W.day)}일 남음)</small></span>
      ${p.tools ? `<span class="stat">연장 ${p.tools}개</span>` : ''}
      ${p.hunger ? `<span class="stat warn">배고픔 ${p.hunger}/5</span>` : ''}
      ${p.convictions ? `<span class="stat warn">전과 ${p.convictions}번</span>` : ''}
    </div>`;
}

/* ---------- 공책 지도 ---------- */

const MAP_DEFS = `
<defs>
  <filter id="pencil" x="-5%" y="-5%" width="110%" height="110%">
    <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="3" result="n"/>
    <feDisplacementMap in="SourceGraphic" in2="n" scale="2.6" xChannelSelector="R" yChannelSelector="G"/>
  </filter>
  <pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <line x1="0" y1="0" x2="0" y2="6" class="hatch-line"/>
  </pattern>
  <pattern id="char" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(-30)">
    <line x1="0" y1="0" x2="0" y2="4" class="char-line"/>
  </pattern>
</defs>`;

function center(id) { const L = LOCATIONS[id]; return [L.x + L.w / 2, L.y + L.h / 2]; }
function road(a, b) {
  const [x1, y1] = center(a), [x2, y2] = center(b);
  const mx = (x1 + x2) / 2 + (y2 - y1) * 0.08, my = (y1 + y2) / 2 + (x1 - x2) * 0.08;
  return `<path d="M${x1},${y1} Q${mx},${my} ${x2},${y2}"/>`;
}
const ROADS = [['mine', 'smithy'], ['smithy', 'inn'], ['smithy', 'market'], ['homes', 'market'],
  ['market', 'chief'], ['mine', 'homes'], ['inn', 'chief']];

function house(x, y, w, h) {
  const r = h * 0.42;
  return `<rect x="${x}" y="${y + r}" width="${w}" height="${h - r}" class="ink paper"/>
    <path d="M${x - 6},${y + r} L${x + w / 2},${y} L${x + w + 6},${y + r} Z" class="ink hatch"/>
    <rect x="${x + w / 2 - 7}" y="${y + h - 20}" width="14" height="20" class="ink paper"/>
    <rect x="${x + 8}" y="${y + r + 8}" width="12" height="10" class="ink paper"/>`;
}
function flames(x, y, w) {
  let s = '';
  for (let i = 0; i < 3; i++) {
    const fx = x + w * (0.25 + i * 0.25), fh = 26 + (i % 2) * 12;
    s += `<path d="M${fx - 9},${y} C${fx - 12},${y - fh * 0.5} ${fx - 2},${y - fh * 0.6} ${fx},${y - fh} C${fx + 3},${y - fh * 0.55} ${fx + 12},${y - fh * 0.45} ${fx + 9},${y} Z" class="fire"/>`;
  }
  return s;
}
function ruins(x, y, w, h) {
  return `<rect x="${x}" y="${y + h * 0.55}" width="${w}" height="${h * 0.45}" class="ink char"/>
    <path d="M${x},${y + h * 0.55} L${x + 10},${y + h * 0.3} M${x + w},${y + h * 0.55} L${x + w - 14},${y + h * 0.25} M${x + w * 0.4},${y + h * 0.55} L${x + w * 0.5},${y + h * 0.35}" class="ink"/>
    ${flames(x, y + h * 0.55, w)}`;
}
function scaffold(x, y, w, h) {
  let s = `<rect x="${x}" y="${y + h * 0.4}" width="${w}" height="${h * 0.6}" class="ink paper dashed"/>`;
  for (let i = 0; i <= 3; i++) s += `<line x1="${x + i * w / 3}" y1="${y + h * 0.2}" x2="${x + i * w / 3}" y2="${y + h}" class="ink"/>`;
  s += `<line x1="${x}" y1="${y + h * 0.5}" x2="${x + w}" y2="${y + h * 0.5}" class="ink"/>`;
  return s;
}
function buildingSketch(b, x, y, w, h, extra = '') {
  if (b.status === 'burnt') return ruins(x, y, w, h);
  if (b.status === 'rebuilding') return scaffold(x, y, w, h);
  return house(x, y, w, h) + extra;
}

const SKETCH = {
  mine(L) {
    const x = L.x, y = L.y + 30;
    let s = `<path d="M${x + 90},${y + 135} L${x + 135},${y + 45} L${x + 165},${y + 95} L${x + 195},${y + 35} L${x + 240},${y + 135}" class="ink hatch-soft"/>
      <path d="M${x + 175},${y + 135} v-22 a14,14 0 0 1 28,0 v22" class="ink dark"/>`;
    const n = Math.min(16, Math.ceil(pileTotal() / 2));
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / 6), col = i % 6;
      s += `<circle cx="${x + 26 + col * 10 + row * 5}" cy="${y + 128 - row * 8}" r="4.5" class="ink ore"/>`;
    }
    return s;
  },
  smithy(L) {
    const b = W.buildings.smithy, x = L.x + 120, y = L.y + 68;
    const smoke = b.status === 'ok' && b.ore >= CONFIG.ORE_PER_TOOL
      ? `<path d="M${x + 76},${y - 4} q6,-8 0,-16 q-6,-8 0,-16" class="ink smoke"/>` : '';
    return buildingSketch(b, x, y, 90, 95,
      `<rect x="${x + 70}" y="${y + 4}" width="12" height="26" class="ink paper"/>${smoke}`);
  },
  inn(L) {
    const b = W.buildings.inn, x = L.x + 115, y = L.y + 60;
    return buildingSketch(b, x, y, 100, 105,
      `<line x1="${x}" y1="${y + 74}" x2="${x + 100}" y2="${y + 74}" class="ink"/>
       <rect x="${x - 26}" y="${y + 58}" width="20" height="24" class="ink paper"/>
       <text x="${x - 16}" y="${y + 76}" class="sign">酒</text>`);
  },
  homes(L) {
    const x = L.x, y = L.y + 28;
    return house(x + 110, y + 50, 44, 50) + house(x + 170, y + 34, 50, 56) + house(x + 130, y + 100, 48, 40);
  },
  market(L) {
    const b = W.buildings.stall, x = L.x + 110, y = L.y + 74;
    if (b.status !== 'ok') return buildingSketch(b, x, y, 100, 80);
    let goods = '';
    for (let i = 0; i < Math.min(6, b.tools); i++) goods += `<path d="M${x + 12 + i * 14},${y + 52} l6,-14 l2,0 l-4,14 z" class="ink dark"/>`;
    return `<rect x="${x}" y="${y}" width="100" height="22" class="ink hatch"/>
      <path d="M${x},${y + 22} q10,10 20,0 q10,10 20,0 q10,10 20,0 q10,10 20,0 q10,10 20,0" class="ink paper"/>
      <line x1="${x + 4}" y1="${y + 22}" x2="${x + 4}" y2="${y + 82}" class="ink"/>
      <line x1="${x + 96}" y1="${y + 22}" x2="${x + 96}" y2="${y + 82}" class="ink"/>
      <rect x="${x}" y="${y + 52}" width="100" height="14" class="ink paper"/>${goods}`;
  },
  chief(L) {
    const x = L.x + 105, y = L.y + 66;
    return house(x, y, 90, 90) +
      `<line x1="${x + 104}" y1="${y + 90}" x2="${x + 104}" y2="${y - 6}" class="ink"/>
       <path d="M${x + 104},${y - 6} l24,8 l-24,8 z" class="ink hatch"/>`;
  },
};

function statusLine(id) {
  const b = buildingAt(id);
  if (b && b.status === 'burnt') return '불탄 자리';
  if (b && b.status === 'rebuilding') return `다시 짓는 중 (${b.rebuildLeft}일)`;
  switch (id) {
    case 'mine': return `광석 더미 ${pileTotal()}/${CONFIG.MINE_PILE_CAP}${W.minePile.player ? ` · 내 것 ${W.minePile.player}` : ''}`;
    case 'smithy': return `광석 ${b.ore} · 연장 ${b.tools}`;
    case 'market': return `연장 ${toolPrice()}냥 · 재고 ${b.tools}`;
    case 'inn': return `밥 ${CONFIG.FOOD_COST}냥 · 술 2냥`;
    case 'chief': {
      const n = W.crimes.filter(c => c.discovered && !c.resolved).length;
      return n ? `조사 중인 사건 ${n}건` : '조용하다';
    }
  }
  return '';
}

function drawLocation(id, L) {
  const here = UI.started && W.player.location === id;
  const b = buildingAt(id);
  const burnt = b && b.status === 'burnt';
  let g = `<g class="loc ${here ? 'here' : ''}" data-loc="${id}">
    <rect class="box" x="${L.x}" y="${L.y}" width="${L.w}" height="${L.h}" rx="8"/>
    <g filter="url(#pencil)">${SKETCH[id](L)}</g>
    <text class="loc-name" x="${L.x + 14}" y="${L.y + 32}">${L.name}${b && b.owner === 'player' ? ' (내 것)' : ''}</text>
    <text class="loc-status ${burnt ? 'burnt' : ''}" x="${L.x + 14}" y="${L.y + 54}">${esc(statusLine(id))}</text>`;

  const marks = npcsAt(id).map(n => ({ id: n.id, name: n.name }));
  if (here) marks.unshift({ id: 'player', name: '나' });
  marks.forEach((m, i) => {
    const mx = L.x + 26 + i * 46, my = L.y + L.h - 58;
    const me = m.id === 'player';
    g += `<g class="person ${me ? 'me' : ''}" ${me ? '' : `data-talk="${m.id}"`} style="animation-delay:-${(i * 0.37).toFixed(2)}s">
      <circle cx="${mx}" cy="${my}" r="7"/>
      <path d="M${mx},${my + 7} v12 M${mx - 7},${my + 12} h14 M${mx},${my + 19} l-5,8 M${mx},${my + 19} l5,8"/>
      <text x="${mx}" y="${my + 44}">${esc(m.name)}</text>
    </g>`;
  });
  return g + '</g>';
}

function renderMap() {
  const roads = ROADS.map(([a, b]) => road(a, b)).join('');
  const locs = Object.entries(LOCATIONS).map(([id, L]) => drawLocation(id, L)).join('');
  $('#map').innerHTML = `${MAP_DEFS}<g class="road" filter="url(#pencil)">${roads}</g>${locs}`;
}

/* ---------- 오른쪽 패널 ---------- */

function renderPanel() {
  document.querySelectorAll('[data-tab]').forEach(t => t.classList.toggle('on', t.dataset.tab === UI.tab));
  let h = '';
  if (UI.tab === 'here') h = UI.talk ? renderTalk() : renderHere();
  else if (UI.tab === 'people') h = renderPeople();
  else h = renderJournal();
  $('#panel-body').innerHTML = h;
}

function entryHTML(e) { return `<p class="k-${e.kind}">${esc(e.text)}</p>`; }

function renderHere() {
  const loc = W.player.location, L = LOCATIONS[loc];
  const b = buildingAt(loc);
  let h = `<h2>${L.name}</h2><p class="desc">${esc(L.desc)}</p>`;
  if (b) h += `<p class="facts">주인: ${b.owner === 'player' ? '<b>나</b>' : esc(nameOf(b.owner))} · ${esc(statusLine(loc))}</p>`;
  if (UI.flash.length) h += `<div class="flash">${UI.flash.map(entryHTML).join('')}</div>`;

  const ppl = npcsAt(loc);
  h += '<h3>여기 있는 사람</h3>';
  h += ppl.length
    ? `<div class="people">${ppl.map(n => `<button class="chip" data-talk="${n.id}">${esc(n.name)}<small>${esc(n.jobName)}</small></button>`).join('')}</div>
       <p class="muted small">말을 거는 데는 시간이 들지 않는다.</p>`
    : `<p class="muted">아무도 없다.${W.slot === 'night' ? ' 밤에는 다들 집이나 여관에 있다.' : ''}</p>`;

  const acts = actionsHere();
  h += `<h3>${SLOT_NAMES[W.slot]}에 할 일 <small class="muted">(하나 하면 시간이 흐른다)</small></h3><div class="actions">`;
  for (const a of acts) {
    const why = actionBlocked(a);
    h += `<button class="act ${a.crime ? 'crime' : ''}" data-act="${a.id}" ${why ? 'disabled' : ''}>
      <span class="lbl">${esc(a.label)}</span><span class="d">${esc(why || actionDesc(a))}</span></button>`;
  }
  if (!acts.length) h += '<p class="muted">여기선 지금 할 일이 없다. 지도에서 다른 곳을 눌러 보자.</p>';
  return h + '</div>';
}

function renderTalk() {
  const n = W.npcs[UI.talk];
  const opts = UI.stack.length ? UI.stack[UI.stack.length - 1] : talkOptions(n);
  UI.curOpts = opts;
  const rel = n.rel.player || 0;
  let h = `<div class="talk-head">
    <h2>${esc(n.name)} <small>${esc(n.jobName)}</small></h2>
    <p class="rel">나를 대하는 태도: <b>${relWord(rel)}</b> · ${moodWord(n.mood)}</p>
    <p class="muted small">${esc(n.traits.join(' · '))}</p></div>`;
  h += `<div class="convo">${UI.convo.map(c => `<p class="${c.who}"><b>${c.who === 'me' ? '나' : esc(n.name)}</b> ${esc(c.text)}</p>`).join('')}</div>`;
  h += `<div class="opts">${opts.map((o, i) => `<button class="opt" data-opt="${i}" ${o.disabled ? 'disabled' : ''}>${esc(o.label)}${o.disabled ? `<small>${esc(o.disabled)}</small>` : ''}</button>`).join('')}</div>`;
  h += `<button class="back" data-back>${UI.stack.length ? '← 이전으로' : '← 대화 끝내기'}</button>`;
  return h;
}

function renderPeople() {
  const p = W.player;
  let h = '<h2>마을 사람들</h2>';
  for (const n of Object.values(W.npcs)) {
    const rel = n.rel.player || 0;
    const where = n.left ? '마을을 떠났다' : `지금 ${LOCATIONS[npcLocation(n, W.slot)].name}`;
    const known = W.crimes.filter(c => c.perp === n.id && p.knows[c.id]).map(c => `${crimeDesc(c)}의 범인`);
    h += `<div class="card ${n.left ? 'gone' : ''}">
      <h3>${esc(n.name)} <small>${esc(n.jobName)} · ${where}</small></h3>
      <p>태도 <b>${relWord(rel)}</b> <span class="bar"><i style="width:${(rel + 100) / 2}%"></i></span> · ${moodWord(n.mood)}</p>
      <p class="muted small">${esc(n.bio)}</p>
      ${known.length ? `<p class="secret">내가 아는 비밀: ${esc(known.join(', '))}</p>` : ''}
    </div>`;
  }
  const sk = p.skills;
  h += `<h3>내 손에 익은 일</h3><p class="small">곡괭이질 ${sk.mining} · 나르기 ${sk.hauling} · 망치질 ${sk.smithing} · 장사 ${sk.trading}</p>`;
  const loans = p.loans.filter(l => !l.repaid && !l.defaulted);
  if (loans.length) h += `<p class="small warn">갚을 돈: ${loans.map(l => `${nameOf(l.from)} ${l.amount}냥 (${l.due}일째까지)`).join(', ')}</p>`;
  return h;
}

function renderJournal() {
  let h = '<h2>일지</h2>';
  for (let d = W.day; d >= 1; d--) {
    const es = W.log.filter(e => e.day === d);
    if (!es.length) continue;
    h += `<section class="jday"><h3>${d}일째</h3>${es.map(entryHTML).join('')}</section>`;
  }
  return h;
}

/* ---------- 모달 (밤의 일지, 결말, 시작) ---------- */

function openModal(html) { const m = $('#modal'); m.innerHTML = `<div class="sheet">${html}</div>`; m.hidden = false; m.scrollTop = 0; }
function closeModal() { $('#modal').hidden = true; }

function showNightPage() {
  const es = W.log.filter(e => e.day === W.day);
  openModal(`<h2>${W.day}일째 밤 — 운영자의 일지</h2>
    <div class="diary">${es.length ? es.map(entryHTML).join('') : '<p>조용한 하루였다.</p>'}</div>
    <p class="sign">— 운영자</p>
    <button class="big" data-next>${W.over ? '이야기의 끝으로' : '다음 날 아침으로'}</button>`);
}

function showEnding() {
  const e = W.endingData;
  openModal(`<h2>${esc(W.player.name)}의 이야기</h2>
    <p class="legend-title">「${esc(e.title)}」</p>
    <p>${esc(e.intro)}</p>
    ${e.story.length ? `<ul class="story">${e.story.map(s => `<li><small>${s.day}일째</small> ${esc(s.text)}</li>`).join('')}</ul>` : ''}
    ${e.people.map(t => `<p>${esc(t)}</p>`).join('')}
    <p class="outcome">${esc(e.outcome)}</p>
    <p class="muted small">이 이야기는 다음에 이 마을을 찾는 사람에게 전설로 전해집니다. 조금씩 부풀려져서.</p>
    <button class="big" data-restart>새로운 인생 시작하기</button>`);
}

function showIntro() {
  const legends = loadLegends();
  const last = legends[legends.length - 1];
  openModal(`<h2>공책 마을</h2>
    <p class="lead">어릴 적 공책 귀퉁이에 그리던 마을. 이번엔 당신이 그 안에 들어갑니다.</p>
    <p>당신은 여관 주인 황영감에게 <b>빚 ${CONFIG.DEBT}냥</b>을 진 떠돌이입니다. <b>${CONFIG.LAST_DAY}일</b> 안에 갚지 못하면 끌려갑니다.</p>
    <ul>
      <li>지도에서 장소를 누르면 그곳으로 갑니다. 이동과 대화에는 시간이 들지 않습니다.</li>
      <li>행동을 하나 하면 시간이 흐릅니다. 오전 → 오후 → 밤.</li>
      <li>마을은 당신 없이도 돌아갑니다. 광석 → 운반 → 대장간 → 장터.</li>
      <li>정직하게 일해도, 훔치거나 불을 질러도 됩니다. 다만 마을 사람들은 기억합니다.</li>
    </ul>
    ${last ? `<p class="legend-note">이 마을엔 예전에 「${esc(last.title)}」 ${esc(last.name)}의 이야기가 전해집니다.</p>` : ''}
    <label class="name">이름 <input id="pname" maxlength="8" value="나그네" autocomplete="off"></label>
    <button class="big" data-start>그림 속으로 들어가기</button>`);
}

/* ---------- 게임 흐름 ---------- */

function startGame() {
  const name = ($('#pname').value || '').trim() || '나그네';
  W = createWorld(name);
  startDay();
  if (W.legends.length) {
    const L = W.legends[W.legends.length - 1];
    log(`(운영자 메모: 이 마을엔 예전에 ${josa(L.name, '이라는/라는')} ${josa(L.title, '이/가')} 살았다는 이야기가 전해진다.)`, 'memo');
  }
  log(`${josa(name, '은/는')} 빚 ${CONFIG.DEBT}냥을 지고 이 마을에 왔다. 그림 속 세계가 움직이기 시작했다.`, 'public');
  UI.started = true;
  UI.flash = W.log.slice();
  closeModal();
  document.body.classList.remove('frozen');
  document.body.classList.add('waking');
  setTimeout(() => document.body.classList.remove('waking'), 1600);
  renderAll();
}

function moveTo(loc) {
  W.player.location = loc;
  UI.talk = null;
  UI.stack = [];
  UI.flash = [];
  UI.tab = 'here';
  renderAll();
}

function openTalk(id) {
  const n = W.npcs[id];
  const loc = npcLocation(n, W.slot);
  if (loc && loc !== W.player.location) W.player.location = loc;
  UI.tab = 'here';
  UI.talk = id;
  UI.stack = [];
  UI.convo = [{ who: 'npc', text: greeting(n) }];
  renderAll();
}

function doAction(id) {
  const a = ACTIONS.find(x => x.id === id);
  if (!a || actionBlocked(a)) return;
  const before = W.log.length;
  W.player.location = a.loc;
  a.run();
  if (W.slot === 'morning') {
    W.slot = 'afternoon';
  } else if (W.slot === 'afternoon') {
    simulateWorkday();
    W.slot = 'night';
    log('— 해가 졌다. 사람들이 일을 마치고 흩어진다. —', 'time');
  } else {
    simulateNight();
    renderAll();
    showNightPage();
    return;
  }
  UI.flash = W.log.slice(before);
  renderAll();
}

function nextDay() {
  if (W.over) { showEnding(); return; }
  W.day++;
  startDay();
  UI.talk = null;
  UI.stack = [];
  UI.flash = [{ kind: 'time', text: `— ${W.day}일째 아침이 밝았다. 빚 갚을 날까지 ${CONFIG.LAST_DAY - W.day}일. —` }];
  UI.tab = 'here';
  closeModal();
  renderAll();
}

document.addEventListener('click', e => {
  const t = e.target.closest('[data-start],[data-restart],[data-next],[data-tab],[data-talk],[data-loc],[data-act],[data-opt],[data-back]');
  if (!t) return;
  const d = t.dataset;
  if ('start' in d) return startGame();
  if ('restart' in d) return location.reload();
  if ('next' in d) return nextDay();
  if (!UI.started || W.over) return;
  if ('tab' in d) { UI.tab = d.tab; return renderPanel(); }
  if ('talk' in d) return openTalk(d.talk);
  if ('loc' in d) return moveTo(d.loc);
  if ('act' in d) return doAction(d.act);
  if ('opt' in d) {
    const o = UI.curOpts[+d.opt];
    if (!o || o.disabled) return;
    if (o.sub) UI.stack.push(o.sub());
    else {
      UI.convo.push({ who: 'me', text: o.label });
      UI.convo.push({ who: 'npc', text: o.run() });
      UI.stack = [];
    }
    return renderAll();
  }
  if ('back' in d) {
    if (UI.stack.length) UI.stack.pop();
    else UI.talk = null;
    return renderAll();
  }
});

document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.id === 'pname') startGame();
});

/* 처음 열면: 그림처럼 멈춘 세계 */
window.addEventListener('DOMContentLoaded', () => {
  W = createWorld('나그네');
  startDay();
  renderAll();
  showIntro();
});
