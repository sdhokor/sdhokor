'use strict';
/* ===== 화면 UI: 상단 표시줄 · 가방 · 장비 · 대화 · 거래 · 일지 · 마을 ===== */
const $ = id => document.getElementById(id);
const ME_LOOK = { hat: 'me', me: 1 };
const UI = { cur: null, st: {}, toasts: [], hudSig: '', hintTxt: '' };

function toast(t, cls) { UI.toasts.push({ t, cls: cls || '', until: performance.now() + 3200 }); if (UI.toasts.length > 2) UI.toasts.shift(); renderToast(); }
function renderToast() { const now = performance.now(); UI.toasts = UI.toasts.filter(x => x.until > now); $('toast').innerHTML = UI.toasts.map(x => `<div class="${x.cls}">${x.t}</div>`).join(''); }
function setHint(t) { if (t !== UI.hintTxt) { UI.hintTxt = t; $('hint').innerHTML = t; $('hint').style.display = t ? 'block' : 'none'; } }
function setTip(t) { $('tip').innerHTML = t || ''; $('tip').style.display = t ? 'block' : 'none'; }
function pips(rel) { const t = tierOf(rel); let s = ''; for (let i = 1; i <= 5; i++) s += `<i class="${i <= t ? 'on' : ''}"></i>`; return `<span class="pips${t === 0 ? ' foe' : ''}">${s}</span>`; }
function itemName(id) { const it = ITEMS[id]; return it.rare ? `<span style="color:${it.rare}">${it.n}</span>` : it.n; }

function updateHud() {
  const P = S.player, ph = phaseOf(S.gauge);
  const sig = [S.day, ph, Math.round(S.gauge * 2), P.hp, P.coins, P.title, S.tasks.map(t => t.from + (t.prog || 0) + (t.item ? count(t.item) : '')).join(), G.area].join('|');
  if (sig === UI.hudSig) return; UI.hudSig = sig;
  $('h-day').textContent = `${S.day}일째`; $('h-phase').textContent = PHASES[ph]; $('h-area').textContent = AREAS[G.area].n;
  $('pc').style.width = Math.max(0, S.gauge) + '%'; $('pencil').className = S.gauge <= 12 ? 'low' : '';
  $('h-hp').style.width = (P.hp / P.maxhp * 100) + '%'; $('h-hpn').textContent = P.hp;
  $('h-coin').textContent = P.coins; $('h-title').textContent = P.title;
  $('tasks').innerHTML = S.tasks.map(t => {
    const who = NPCS[t.from].n;
    if (t.type === 'fetch') { const c = count(t.item); return `<div class="${c >= t.n ? 'done' : ''}">${who}${iconImg(t.item, 20)}${Math.min(c, t.n)}/${t.n}</div>`; }
    if (t.type === 'hunt') return `<div class="${t.prog >= t.n ? 'done' : ''}">${who}${iconImg('fang', 20)}${Math.min(t.prog, t.n)}/${t.n}</div>`;
    return `<div>${who}${iconImg('parcel', 20)}→ ${NPCS[t.to].n}</div>`;
  }).join('');
}

/* ---------- 창 열고 닫기 ---------- */
function openWin(name, st) { UI.cur = name; UI.st = st || {}; G.held = []; setHint(''); renderWin(); }
function closeWin() { UI.cur = null; UI.st = {}; $('wins').innerHTML = ''; $('wins').className = ''; UI.hudSig = ''; }
function renderWin() {
  const w = $('wins'); w.className = UI.cur ? 'on' : '';
  const f = { gear: gearHTML, talk: talkHTML, trade: tradeHTML, menu: menuHTML, book: bookHTML, town: townHTML, summary: summaryHTML }[UI.cur];
  w.innerHTML = f ? f() : '';
  const cur = w.querySelector('.row.cur'); if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
  UI.hudSig = '';
}

/* ---------- 가방 + 장비 ---------- */
function openGear(which, mode, cb) {
  if (UI.cur === 'gear' && !mode) { const s = UI.st; s[which] = !s[which]; if (!s.bag && !s.eq) return closeWin(); s.focus = s[which] ? which : (s.bag ? 'bag' : 'eq'); return renderWin(); }
  openWin('gear', { bag: which === 'bag', eq: which === 'eq', focus: which, ci: 0, ei: 0, mode: mode || null, cb: cb || null });
}
function gearHTML() {
  const s = UI.st, P = S.player; let h = '';
  if (s.bag) {
    let g = ''; for (let i = 0; i < 24; i++) { const it = P.inv[i]; g += `<div class="slot${i === s.ci && s.focus === 'bag' ? ' cur' : ''}${it && ITEMS[it.id].rare ? ' rare' : ''}" data-a="bag" data-i="${i}">${it ? iconImg(it.id, 36) + (it.n > 1 ? `<b>${it.n}</b>` : '') : ''}</div>`; }
    const it = P.inv[s.ci], d = it ? ITEMS[it.id] : null;
    const title = s.mode === 'gift' ? '무엇을 건넬까' : s.mode === 'stall' ? '가판대에 올릴 물건' : '가방';
    const keys = s.mode ? 'Enter 고르기 · Esc 그만' : (d ? (d.k === 'food' ? 'Enter 먹기' : slotOf(it.id) ? 'Enter 장착' : '') + (d.k !== 'quest' ? ' · X 버리기' : '') : '');
    h += `<div class="win bag${s.focus === 'bag' ? ' focus' : ''}"><h3>${title}<small>I</small></h3><div class="grid">${g}</div>
      <div class="info">${d ? `<b>${itemName(it.id)}</b><span>${d.d || ''}</span>` : '<span>&nbsp;</span>'}</div><div class="keys">${keys || '&nbsp;'}</div></div>`;
  }
  if (s.eq) {
    const pos = { weapon: [10, 78], head: [86, 4], body: [162, 78], shield: [162, 150], feet: [86, 172], acc: [10, 150] };
    let sl = ''; SLOTS.forEach(([k, label], i) => { const id = P.eq[k]; sl += `<div class="slot es${i === s.ei && s.focus === 'eq' ? ' cur' : ''}${id && ITEMS[id].rare ? ' rare' : ''}" style="left:${pos[k][0]}px;top:${pos[k][1]}px" data-a="eq" data-i="${i}">${id ? iconImg(id, 36) : ''}<em>${label}</em></div>`; });
    const k = SLOTS[s.ei][0], id = P.eq[k];
    const por = portraitCanvas(ME_LOOK, 64, 5, { weapon: P.eq.weapon, head: P.eq.head, shield: P.eq.shield }).toDataURL();
    h += `<div class="win eq${s.focus === 'eq' ? ' focus' : ''}"><h3>장비<small>E</small></h3><div class="doll"><img class="por" src="${por}" width="64" height="70">${sl}</div>
      <div class="stat">공격 <b>${atkOf()}</b> · 방어 <b>${defOf()}</b></div>
      <div class="info">${id ? `<b>${itemName(id)}</b><span>${ITEMS[id].d || ''}</span>` : `<span>${SLOTS[s.ei][1]} — 비어 있음</span>`}</div><div class="keys">${[id ? 'Enter 벗기' : '', s.bag ? 'Tab 가방으로' : ''].filter(Boolean).join(' · ') || '&nbsp;'}</div></div>`;
  }
  return h;
}
function bagUse() {
  const s = UI.st, P = S.player, it = P.inv[s.ci]; if (!it) return;
  if (s.mode) { const cb = s.cb, id = it.id; return cb(id); }
  const d = ITEMS[it.id], slot = slotOf(it.id);
  if (d.k === 'food') { if (P.hp >= P.maxhp) return toast('체력이 가득하다.'); takeItem(it.id, 1); P.hp = Math.min(P.maxhp, P.hp + d.heal); toast(`${d.n}${josa(d.n, '을', '를')} 먹었다. 체력 +${d.heal}`, 'good'); }
  else if (slot) { const old = P.eq[slot], id = it.id; takeItem(id, 1); P.eq[slot] = id; if (old) addItem(old, 1); toast(`${d.n} 장착`); }
  else toast(d.d || d.n);
  if (s.ci >= P.inv.length) s.ci = Math.max(0, P.inv.length - 1);
  renderWin();
}
function gearKey(e) {
  const s = UI.st, k = e.key;
  if (k === 'Escape') return closeWin();
  if (!s.mode && (k === 'i' || k === 'I' || k === 'ㅑ')) return openGear('bag');
  if (!s.mode && (k === 'e' || k === 'E' || k === 'ㄷ')) return openGear('eq');
  if (k === 'Tab' && s.bag && s.eq) { s.focus = s.focus === 'bag' ? 'eq' : 'bag'; return renderWin(); }
  const d = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 }[k];
  if (s.focus === 'bag') {
    if (d !== undefined) { let x = s.ci % 6, y = Math.floor(s.ci / 6); x = clamp(x + DX[d], 0, 5); y = clamp(y + DY[d], 0, 3); s.ci = y * 6 + x; return renderWin(); }
    if (k === 'Enter' || k === ' ' || k === 'z') return bagUse();
    if ((k === 'x' || k === 'X' || k === 'ㅌ') && !s.mode) { const it = S.player.inv[s.ci]; if (it && ITEMS[it.id].k !== 'quest') { takeItem(it.id, 1); toast(`${ITEMS[it.id].n}${josa(ITEMS[it.id].n, '을', '를')} 버렸다.`); renderWin(); } }
  } else {
    if (d === 1 || d === 2) { s.ei = (s.ei + 1) % 6; return renderWin(); }
    if (d === 3 || d === 0) { s.ei = (s.ei + 5) % 6; return renderWin(); }
    if (k === 'Enter' || k === ' ' || k === 'z') { const sl = SLOTS[s.ei][0], id = S.player.eq[sl]; if (id) { if (addItem(id, 1)) { S.player.eq[sl] = null; toast(`${ITEMS[id].n}${josa(ITEMS[id].n, '을', '를')} 벗었다.`); } else toast('가방이 가득 찼다.', 'bad'); renderWin(); } }
  }
}

/* ---------- 대화 ---------- */
function talkChips(id) { // 번호는 누구에게나 같은 자리
  const d = NPCS[id], n = S.npcs[id], no = !d.sells;
  const c = [['ask', '근황'], ['rumor', '소문'], ['trade', '거래', no], ['job', '일거리'], ['gift', '선물'], ['haggle', '흥정', no], ['flatter', '칭찬'], ['apologize', '사과'], ['threat', '협박']];
  if (id === 'chief' && S.fine > 0) c.push(['fine', `벌금 ${S.fine}닢`]);
  if (id === 'smith' && tierOf(n.rel) >= 3) c.push(['order', '별철검 주문']);
  if (n.mem.some(m => m.t === 'suspect' || m.t === 'heard' || m.t === 'crime')) c.push(['deny', '발뺌']);
  return c;
}
function openTalk(id) {
  const del = checkDelivery(id), r = del || { line: greeting(id), tag: '', cls: '' };
  if (!S.today.met.includes(id)) S.today.met.push(id);
  const n = S.npcs[id]; if (!n.d.greet) { n.d.greet = 1; spend(1); }
  openWin('talk', { id, line: r.line, tag: r.tag, cls: r.cls, ci: 0, heard: '' });
}
function talkHTML() {
  const s = UI.st, d = NPCS[s.id], n = S.npcs[s.id], chips = talkChips(s.id);
  const por = portraitCanvas(d.look, 72, hashStr(s.id)).toDataURL();
  return `<div class="win talk"><div class="who"><img src="${por}" width="72" height="79"><div><b>${d.n}</b><span>${d.job}</span><div>${pips(n.rel)} <small>${TIERS[tierOf(n.rel)]}</small></div></div></div>
    <div class="say">${s.heard ? `<div class="heard">나: “${s.heard}” <i>→ ${s.heardAs}</i></div>` : ''}<p>“${s.line}”</p>${s.tag ? `<div class="tag ${s.cls}">${s.tag}</div>` : ''}</div>
    <div class="chips">${chips.map((c, i) => `<span class="chip${i === s.ci ? ' cur' : ''}${c[2] ? ' dis' : ''}" data-a="chip" data-i="${i}">${i < 10 ? `<kbd>${(i + 1) % 10}</kbd>` : '&nbsp;'}${c[1]}</span>`).join('')}</div>
    <div class="type"><input id="say" maxlength="40" autocomplete="off" placeholder="T — 하고 싶은 말을 직접 써 보세요 (예: 좀 깎아 주세요)"></div>
    <div class="keys">숫자·←→ Enter 고르기 · T 직접 말하기 · Esc 그만</div></div>`;
}
function doTalk(intent, typed) {
  const s = UI.st, id = s.id, r = talk(id, intent);
  if (r.open === 'close') return closeWin();
  if (r.open === 'trade') return openWin('trade', { id, col: 0, i: [0, 0] });
  if (r.open === 'gift') {
    if (!S.player.inv.length) { s.line = '…'; s.tag = '건넬 물건이 없다'; s.cls = ''; return renderWin(); }
    return openGear('bag', 'gift', item => { const g = giveGift(id, item); openWin('talk', { id, line: g.line, tag: g.tag, cls: g.cls, ci: 0, heard: '' }); });
  }
  s.line = r.line; s.tag = r.tag; s.cls = r.cls; s.heard = typed || ''; s.heardAs = typed ? intentName(intent) === '?' ? '알 수 없음' : intentName(intent) : '';
  renderWin();
}
function talkKey(e) {
  const s = UI.st, k = e.key, inp = $('say'), chips = talkChips(s.id);
  if (document.activeElement === inp) {
    if (e.isComposing || e.keyCode === 229) return;
    if (k === 'Escape') { inp.blur(); return; }
    if (k === 'Enter') { const v = inp.value.trim(); if (v) doTalk(parseIntent(v), v); else inp.blur(); }
    return 'pass';
  }
  if (k === 'Escape') return closeWin();
  if (k === 't' || k === 'T' || k === 'ㅅ' || k === 'Tab' || k === '/') { inp.focus(); return; }
  if (k === 'ArrowRight' || k === 'ArrowDown') { s.ci = (s.ci + 1) % chips.length; return renderWin(); }
  if (k === 'ArrowLeft' || k === 'ArrowUp') { s.ci = (s.ci + chips.length - 1) % chips.length; return renderWin(); }
  if (k === 'Enter' || k === ' ' || k === 'z') return doTalk(chips[s.ci][0]);
  if (/^[0-9]$/.test(k)) { const i = (parseInt(k) + 9) % 10; if (chips[i]) { s.ci = i; doTalk(chips[i][0]); } }
}

/* ---------- 거래 ---------- */
function tradeLists(id) {
  const d = NPCS[id];
  return [d.sells.filter(it => (S.stock[it] || 0) > 0), S.player.inv.filter(it => ITEMS[it.id].k !== 'quest').map(it => it.id)];
}
function tradeHTML() {
  const s = UI.st, id = s.id, [buy, sell] = tradeLists(id), ar = t => t > 0 ? '<i class="up">▲</i>' : t < 0 ? '<i class="dn">▼</i>' : '';
  s.i[0] = clamp(s.i[0], 0, Math.max(0, buy.length - 1)); s.i[1] = clamp(s.i[1], 0, Math.max(0, sell.length - 1));
  const rowsB = buy.map((it, i) => `<div class="row${s.col === 0 && i === s.i[0] ? ' cur' : ''}" data-a="tr0" data-i="${i}">${iconImg(it, 28)}<span>${itemName(it)}</span><em>×${S.stock[it]}</em><b>${buyPrice(it, id)}${ar(priceTrend(it))}</b></div>`).join('') || '<div class="none">다 팔렸다</div>';
  const rowsS = sell.map((it, i) => { const p = sellPrice(it, id); return `<div class="row${s.col === 1 && i === s.i[1] ? ' cur' : ''}${p ? '' : ' dis'}" data-a="tr1" data-i="${i}">${iconImg(it, 28)}<span>${itemName(it)}</span><em>×${count(it)}</em><b>${p || '—'}${p ? ar(priceTrend(it)) : ''}</b></div>`; }).join('') || '<div class="none">팔 물건이 없다</div>';
  return `<div class="win trade"><h3>${NPCS[id].n}의 ${BLDS[NPCS[id].bld].n}<span class="coin">${iconImg('coin', 20)}${S.player.coins}닢</span></h3>
    <div class="cols"><div class="col${s.col === 0 ? ' focus' : ''}"><h4>사기</h4><div class="list">${rowsB}</div></div><div class="col${s.col === 1 ? ' focus' : ''}"><h4>팔기</h4><div class="list">${rowsS}</div></div></div>
    <div class="keys">←→ 사기/팔기 · ↑↓ 고르기 · Enter 한 개 거래 · ▲비쌈 ▼쌈 · Esc 닫기</div></div>`;
}
function tradeDo() {
  const s = UI.st, id = s.id, [buy, sell] = tradeLists(id), P = S.player, n = S.npcs[id];
  if (s.col === 0) {
    const it = buy[s.i[0]]; if (!it) return; const p = buyPrice(it, id);
    if (P.coins < p) return toast('돈이 모자라다.', 'bad');
    if (!addItem(it, 1)) return toast('가방이 가득 찼다.', 'bad');
    P.coins -= p; S.stock[it]--; S.today.spent += p;
  } else {
    const it = sell[s.i[1]]; if (!it) return; const p = sellPrice(it, id);
    if (!p) return toast(`${NPCS[id].n}${josa(NPCS[id].n, '은', '는')} 그건 사지 않는다.`);
    takeItem(it, 1); S.stock[it] = (S.stock[it] || 0) + 1; P.coins += p; S.today.earn += p; S.stats.earn += p;
    if (ITEMS[it].rare) { note(`${ITEMS[it].n}${josa(ITEMS[it].n, '을', '를')} ${NPCS[id].n}에게 팔았다.`); worldEvent(`${NPCS[id].n}${josa(NPCS[id].n, '이', '가')} 귀한 ${ITEMS[it].n}${josa(ITEMS[it].n, '을', '를')} 손에 넣었다.`); }
  }
  if (!n.d.traded) { n.d.traded = 1; addRel(id, 1); spend(1.5); }
  renderWin();
}
function tradeKey(e) {
  const s = UI.st, k = e.key, L = tradeLists(s.id);
  if (k === 'Escape') return openTalkBack(s.id);
  if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'Tab') { s.col = 1 - s.col; return renderWin(); }
  if (k === 'ArrowUp') { s.i[s.col] = Math.max(0, s.i[s.col] - 1); return renderWin(); }
  if (k === 'ArrowDown') { s.i[s.col] = Math.min(L[s.col].length - 1, s.i[s.col] + 1); return renderWin(); }
  if (k === 'Enter' || k === ' ' || k === 'z') return tradeDo();
}
function openTalkBack(id) { openWin('talk', { id, line: ['더 볼일이 있는가?', '더 볼일 있냐.', '더 필요한 건 없으세요?'][NPCS[id].tone], tag: '', cls: '', ci: 0, heard: '' }); }

/* ---------- 선택 메뉴 ---------- */
function openMenu(title, sub, opts, noEsc) { openWin('menu', { title, sub, opts, i: Math.max(0, opts.findIndex(o => !o.dis)), noEsc }); }
function menuHTML() {
  const s = UI.st;
  return `<div class="win menu"><h3>${s.title}</h3>${s.sub ? `<div class="sub">${s.sub}</div>` : ''}
    ${s.opts.map((o, i) => `<div class="row${i === s.i ? ' cur' : ''}${o.dis ? ' dis' : ''}" data-a="menu" data-i="${i}"><span>${o.t}</span>${o.hint ? `<em>${o.hint}</em>` : ''}</div>`).join('')}
    <div class="keys">↑↓ Enter${s.noEsc ? '' : ' · Esc 그만'}</div></div>`;
}
function menuKey(e) {
  const s = UI.st, k = e.key;
  if (k === 'Escape' && !s.noEsc) return closeWin();
  if (k === 'ArrowUp') { s.i = (s.i + s.opts.length - 1) % s.opts.length; return renderWin(); }
  if (k === 'ArrowDown') { s.i = (s.i + 1) % s.opts.length; return renderWin(); }
  if (k === 'Enter' || k === ' ' || k === 'z') { const o = s.opts[s.i]; if (o.dis) return toast(o.why || '지금은 할 수 없다.', 'bad'); closeWin(); o.fn(); }
}

/* ---------- 일지 ---------- */
function openBook(page, after) { openWin('book', { page: page === undefined ? S.journal.length : page, after: after || null }); }
function bookHTML() {
  const s = UI.st, J = S.journal, last = s.page >= J.length;
  let L, R, head;
  if (last) {
    const t = S.today; head = `${S.day}일째 <small>쓰는 중</small>`;
    const rl = Object.keys(t.rels).map(id => `${NPCS[id].n} — ${TIERS[t.rels[id]]}`), all = t.notes.concat(rl);
    L = (all.length ? all : ['아직 적을 만한 일이 없다.']).slice(-8).map(x => `<p>${x}</p>`).join('');
    R = '<h4>부탁받은 일</h4>' + (S.tasks.map(t => `<p>${NPCS[t.from].n} — ${taskText(t)}</p>`).join('') || '<p class="dim">없음</p>') + (S.fine ? `<p>촌장에게 낼 벌금 ${S.fine}닢</p>` : '');
  } else {
    const e = J[s.page]; head = `${e.day}일째 <small>${e.title}의 하루</small>`;
    L = e.lines.map(x => `<p>${x}</p>`).join('');
    R = '<h4>그날 세상은</h4>' + (e.news.map(x => `<p>${x}</p>`).join('') || '<p class="dim">조용한 하루였다.</p>');
  }
  return `<div class="win book"><div class="page"><h3>${head}</h3>${L}</div><div class="page"><h3>&nbsp;</h3>${R}</div>
    <div class="keys">${s.after ? 'Enter — 아침을 맞는다' : `◀ ▶ 넘기기 (${s.page + 1}/${J.length + 1}) · Esc 덮기`}</div></div>`;
}
function bookKey(e) {
  const s = UI.st, k = e.key;
  if (s.after) { if (k === 'Enter' || k === ' ' || k === 'Escape' || k === 'z') { const f = s.after; closeWin(); f(); } return; }
  if (k === 'Escape' || k === 'j' || k === 'J' || k === 'ㅓ') return closeWin();
  if (k === 'ArrowLeft') { s.page = Math.max(0, s.page - 1); return renderWin(); }
  if (k === 'ArrowRight') { s.page = Math.min(S.journal.length, s.page + 1); return renderWin(); }
}

/* ---------- 마을 현황 ---------- */
function townHTML() {
  const cards = NPC_IDS.map(id => {
    const d = NPCS[id], n = S.npcs[id], bs = S.bld[d.bld];
    const por = portraitCanvas(d.look, 44, hashStr(id)).toDataURL();
    let badge = '';
    if (n.gone) badge = '<u class="bad">떠남</u>'; else if (bs.st !== 'ok') badge = `<u class="bad">${bs.repair ? '일터 수리 중' : '일터 잃음'}</u>`; else if (n.hungry) badge = '<u class="bad">굶주림</u>';
    return `<div class="card${n.gone ? ' gone' : ''}"><img src="${por}" width="44" height="48"><div><b>${d.n}</b><span>${d.job}</span><div>${n.gone ? '' : pips(n.rel)}${badge}</div></div></div>`;
  }).join('');
  const goods = ['wood', 'stone', 'ore', 'ingot', 'plank', 'wheat', 'bread', 'herb', 'potion'].map(id => { const t = priceTrend(id); return `<span class="gd">${iconImg(id, 24)}${S.stock[id] || 0}${t > 0 ? '<i class="up">▲</i>' : t < 0 ? '<i class="dn">▼</i>' : ''}</span>`; }).join('');
  const pr = calcProsper(), pop = NPC_IDS.filter(alive).length;
  return `<div class="win town"><h3>연필골 마을<small>M</small></h3><div class="cards">${cards}</div>
    <div class="pros">번영 <div class="bar"><i style="width:${Math.min(100, pr)}%"></i></div><b>${pr}</b> · 주민 <b>${pop}</b>명 · 연장 ${S.vtools > 0 ? '넉넉' : '<u class="bad">부족</u>'} · 숲 ${S.threat >= 6 ? '<u class="bad">위험</u>' : '평온'}</div>
    <div class="goods">${goods}</div><div class="keys">창고 재고 · ▲모자라 비쌈 ▼남아서 쌈 · Esc 닫기</div></div>`;
}
function summaryHTML() {
  const s = S.stats, pop = NPC_IDS.filter(alive).length;
  const best = NPC_IDS.filter(alive).sort((a, b) => S.npcs[b].rel - S.npcs[a].rel)[0], worst = NPC_IDS.filter(alive).sort((a, b) => S.npcs[a].rel - S.npcs[b].rel)[0];
  const d = S.prosper - S.prosper0;
  return `<div class="win summary"><h4>이레의 기록</h4><h2>${epithet()}</h2>
    <div class="days">${S.titles.slice(0, 7).map((t, i) => `<span><em>${i + 1}</em>${t}</span>`).join('')}</div>
    <p>마을 번영 ${S.prosper0} → <b>${S.prosper}</b> (${d >= 0 ? '+' : ''}${d}) · 주민 ${pop}/9명</p>
    <p>가장 가까운 이 <b>${best ? NPCS[best].n : '—'}</b> · 가장 먼 이 <b>${worst ? NPCS[worst].n : '—'}</b></p>
    <p>번 돈 ${s.earn}닢 · 벤 나무 ${s.chop} · 캔 바위 ${s.mine} · 잡은 짐승 ${s.hunt}</p>
    <p class="dim">정식판에서는 이 삶이 다음 세이브의 ‘전설’로 남습니다.</p><div class="keys">Enter — 계속 살아가기</div></div>`;
}

/* ---------- 키 · 클릭 ---------- */
function uiKey(e) {
  const f = { gear: gearKey, talk: talkKey, trade: tradeKey, menu: menuKey, book: bookKey }[UI.cur];
  if (f) return f(e);
  if (UI.cur === 'town') { if (['Escape', 'm', 'M', 'ㅡ', 'Enter'].includes(e.key)) closeWin(); return; }
  if (UI.cur === 'summary') { if (e.key === 'Enter' || e.key === 'Escape') closeWin(); return; }
}
function uiClick(ev) {
  const el = ev.target.closest('[data-a]'); if (!el) return; const a = el.dataset.a, i = +el.dataset.i, s = UI.st;
  if (a === 'bag') { s.focus = 'bag'; if (s.ci === i) bagUse(); else { s.ci = i; renderWin(); } }
  else if (a === 'eq') { s.focus = 'eq'; if (s.ei === i) gearKey({ key: 'Enter' }); else { s.ei = i; renderWin(); } }
  else if (a === 'chip') { s.ci = i; doTalk(talkChips(s.id)[i][0]); }
  else if (a === 'tr0' || a === 'tr1') { const c = a === 'tr0' ? 0 : 1; if (s.col === c && s.i[c] === i) tradeDo(); else { s.col = c; s.i[c] = i; renderWin(); } }
  else if (a === 'menu') { s.i = i; menuKey({ key: 'Enter' }); }
}
