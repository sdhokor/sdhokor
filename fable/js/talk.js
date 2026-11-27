'use strict';
/* ===== 대화: [말의 뜻 해석] → [엔진 판정] → [판정에 맞는 대사] =====
   기획서의 구조 그대로이되, 생성형 AI 자리에 '낱말 해석기'를 임시로 끼워 두었다.
   parseIntent()만 AI 호출로 바꾸면 나머지 판정·기억·경제 연결은 그대로 쓸 수 있다. */

const INTENTS = [
  ['threat', '협박', /죽|내놔|가만 ?안|불 ?지|부숴|부술|협박|혼나|다친다|각오|털어/],
  ['insult', '욕', /바보|멍청|꺼져|못생|쓰레기|닥쳐|한심|재수/],
  ['deny', '발뺌', /내가 안|내가 한 게 아|아니야|아닙니다|아니에요|모르는 일|오해|누명|안 했/],
  ['fine', '벌금', /벌금/],
  ['apologize', '사과', /미안|죄송|사과|잘못했|용서/],
  ['order', '주문', /별철검|특별한 칼|주문/],
  ['haggle', '흥정', /깎|싸게|비싸|흥정|에누리|할인/],
  ['gift', '선물', /선물|줄게|드릴게|받아|드립니다|드릴 게|주고 싶/],
  ['trade', '거래', /사고|살게|살래|팔|거래|물건|가게|얼마|사러|구경/],
  ['job', '일거리', /일거리|도와|도울|부탁|심부름|할 일|맡겨|일 좀|일 없|일자리/],
  ['rumor', '소문', /소문|소식|무슨 일|별일|이야기 좀|새로운 일/],
  ['flatter', '칭찬', /멋|최고|대단|훌륭|좋아해|예쁘|존경|솜씨|반했/],
  ['ask', '근황', /누구|뭐 ?해|어때|요즘|잘 지내|근황|하는 일|직업|어떻게 지내/],
  ['bye', '작별', /잘 ?가|안녕히|또 봐|다음에|이만|갈게/],
  ['greet', '인사', /안녕|반가|처음 뵙|좋은 아침|여보세요|계세요/],
];
function parseIntent(text) { for (const [id, , re] of INTENTS) if (re.test(text)) return id; return 'unknown'; }
function intentName(id) { const f = INTENTS.find(i => i[0] === id); return f ? f[1] : '?'; }

const LN = {
  greet: [['자네와는 할 말이 없네.', '꺼져.', '…저리 가세요.'], ['흠, 자네인가.', '뭐냐.', '아… 네.'], ['처음 보는 얼굴이군.', '못 보던 얼굴인데.', '어서 오세요.'],
    ['왔는가.', '왔냐.', '또 오셨네요.'], ['자네 왔구먼, 반갑네.', '어, 왔구나!', '기다렸어요!'], ['자네를 보니 든든하네.', '형제, 왔나!', '제일 반가운 얼굴이에요.']],
  m_crime: ['자네가 한 짓, 다 보았네.', '네놈 짓인 거 다 봤다.', '…다 봤어요. 그날 일.'],
  m_heard: ['자네 소문, 다 들었네.', '네 얘기 다 들었다.', '소문… 들었어요.'],
  m_suspect: ['…자네를 두고 말이 많네.', '네 얘기가 돌더라.', '요즘 소문이 좀…'],
  m_threat: ['또 겁주러 왔는가.', '또 협박이냐.', '또… 무섭게 하실 건가요.'],
  m_gift: ['지난번 {i}, 고마웠네.', '저번 {i}, 잘 썼다.', '주신 {i}, 잘 받았어요.'],
  m_helped: ['지난번엔 덕을 봤네.', '저번엔 고마웠다.', '지난번엔 고마웠어요.'],
  m_rescue: ['몸은 좀 괜찮은가?', '살아났구나. 조심해라.', '몸은 괜찮으세요? 놀랐어요.'],
  m_repair: ['자네가 고쳐 준 걸 잊지 않았네.', '고쳐 준 거, 안 잊는다.', '고쳐 주신 은혜 잊지 않을게요.'],
  jobless: ['일터가 저 꼴이니 손을 놓고 있네.', '일터가 잿더미다. 뭘 하겠냐.', '일터가 없어져서… 막막해요.'],
  hungry: ['빵 구경을 못 한 지 며칠일세.', '배가 고파서 힘이 안 난다.', '요즘 빵이 없어서 굶고 있어요.'],
  tools: ['연장이 죄다 닳았네. 대장간이 돌아야지.', '연장이 다 닳았다. 쇠가 모자라.', '연장이 닳아서 일이 더뎌요.'],
  danger: ['숲에 늑대가 들끓어 걱정일세.', '늑대 때문에 숲 깊이 못 간다.', '숲에 늑대가 많아 무서워요.'],
  rumor0: ['별일 없는 게 좋은 걸세.', '별일 없다.', '요즘은 조용해요.'],
  rumorP: ['소문에 말이네, ', '들었냐? ', '그거 들으셨어요? '],
  cold: ['자네와 나눌 얘기는 없네.', '너랑 할 얘기 없다.', '드릴 말씀 없어요.'],
  t_no: ['자네에겐 안 파네.', '너한텐 안 판다.', '당신께는 안 팔아요.'],
  t_none: ['나는 장사꾼이 아닐세.', '난 파는 거 없다.', '저는 파는 게 없어요.'],
  t_ruin: ['가게가 없는데 무얼 팔겠나.', '가게가 저 꼴인데 뭘 파냐.', '가게가 무너져서 못 팔아요.'],
  t_open: ['보게나.', '골라 봐.', '천천히 보세요.'],
  j_fetch: ['{i} {n}개만 구해 주게.', '{i} {n}개 구해 와라. 값은 쳐준다.', '{i} {n}개만 구해 주실래요?'],
  j_deliver: ['이 꾸러미를 {to}에게 전해 주게.', '이걸 {to}한테 갖다줘라.', '이 꾸러미, {to} 님께 전해 주세요.'],
  j_hunt: ['숲 짐승 {n}마리만 잡아 주게.', '숲 짐승 {n}마리만 잡아 와라.', '숲 짐승 {n}마리만 쫓아 주세요.'],
  j_wait: ['아직인가? 기다리고 있네.', '아직이냐.', '아직 기다리고 있어요.'],
  j_done: ['수고했네. 받게나.', '잘했다. 받아라.', '고마워요! 여기요.'],
  j_no: ['자네에겐 맡길 일이 없네.', '너한테 맡길 일 없다.', '부탁드릴 게 없어요.'],
  j_none: ['오늘은 더 부탁할 게 없네.', '오늘은 됐다.', '오늘은 괜찮아요.'],
  j_got: ['오, 기다리던 꾸러미로군. 수고비일세.', '왔구나. 수고비다.', '어머, 꾸러미! 수고비 받으세요.'],
  g_like: ['이런 귀한 걸! 고맙네.', '오, 이거 좋지. 고맙다.', '어머, 제가 좋아하는 거예요!'],
  g_ok: ['고맙게 받겠네.', '받아 두지.', '고마워요.'],
  h_ok: ['허허, 오늘만 깎아 주지.', '쳇, 오늘만이다.', '오늘만 조금 깎아 드릴게요.'],
  h_fail: ['그 값엔 안 되네.', '안 돼. 제값 내라.', '그건 곤란해요.'],
  h_again: ['더는 안 되네.', '더는 안 깎는다.', '더는 안 돼요.'],
  f_ok: ['허허, 듣기 싫지 않구먼.', '…뭐, 나쁘진 않군.', '어머, 고마워요.'],
  f_fail: ['입에 발린 소리는 됐네.', '아부는 됐다.', '말씀만 감사해요.'],
  a_ok: ['…알겠네. 두고 보겠네.', '…다신 그러지 마라.', '…네, 알겠어요.'],
  a_none: ['사과할 일이 있었던가?', '뭘 사과해?', '무슨 일 있었나요?'],
  a_fine: ['말로 될 일이 아닐세. 벌금부터 내게.', '말로 때울 생각 마라. 촌장한테 벌금부터 내.', '말로는… 촌장님께 벌금부터 내세요.'],
  th_ok: ['아, 알겠네… 이걸 받고 가게.', '칫… 가져가라.', '드, 드릴게요! 해치지 마세요.'],
  th_fail: ['어디서 행패인가!', '해 봐라. 누가 다치나 보자.', '그런 말엔 안 넘어가요!'],
  d_ok: ['내가 괜한 사람을 의심했군.', '…네가 아니었나.', '제가 오해했나 봐요.'],
  d_fail: ['글쎄, 믿기 어렵네.', '거짓말 마라.', '…못 믿겠어요.'],
  d_seen: ['내 눈으로 똑똑히 보았네.', '내 눈으로 봤다.', '제 눈으로 봤는걸요.'],
  d_none: ['무슨 소리인가?', '무슨 소리냐.', '무슨 말씀이세요?'],
  insult: ['말버릇이 고약하군.', '뭐라고?', '…너무해요.'],
  bye: ['살펴 가게.', '가라.', '또 오세요.'],
  unknown: ['무슨 말인지 모르겠네.', '뭔 소리냐.', '무슨 말씀인지 잘…'],
  fine_no: ['낼 벌금은 없네.', '', ''], fine_ok: ['받았네. 다들 조금은 누그러질 걸세.', '', ''], fine_poor: ['{n}닢일세. 돈이 모자라군.', '', ''],
};
const JOBLINE = {
  chief: '마을이 조용하면 그게 제일이지.', smith: '쇠만 넉넉하면 못 만들 게 없다.', miner: '돌산 깊은 데선 가끔 금이 나온다.',
  lumber: '숲 서쪽 깊은 곳엔 밤새 피는 꽃이 있다.', carp: '판자만 있으면 무너진 집도 이틀이면 세운다.', farmer: '밀이 잘 여물었네. 단비네 빵집으로 갈 걸세.',
  baker: '보리 아저씨 밀로 아침마다 빵을 구워요.', herb: '달꽃을 찾으면 꼭 보여 주세요.', merch: '뭐든 삽니다. 값은 제가 정하지만요.',
};
function say(id, key, vars) { let s = LN[key][NPCS[id].tone] || LN[key][0]; if (vars) for (const k in vars) s = s.replace('{' + k + '}', vars[k]); return s; }

/* 말을 걸었을 때 첫마디: 기억이 먼저 나온다 */
function greeting(id) {
  const n = S.npcs[id]; let m;
  if (recall(id, 'crime')) return say(id, 'm_crime');
  if (recall(id, 'heard', 3)) return say(id, 'm_heard');
  if (recall(id, 'suspect', 3)) return say(id, 'm_suspect');
  if (recall(id, 'threat', 2)) return say(id, 'm_threat');
  if (recall(id, 'rescue', 1)) return say(id, 'm_rescue');
  if (recall(id, 'repair', 3)) return say(id, 'm_repair');
  if ((m = recall(id, 'gift', 2))) return say(id, 'm_gift', { i: ITEMS[m.v].n });
  if (recall(id, 'helped', 2)) return say(id, 'm_helped');
  return LN.greet[tierOf(n.rel)][NPCS[id].tone];
}
function stateLine(id) {
  const n = S.npcs[id], d = NPCS[id];
  if (S.bld[d.bld].st !== 'ok') return say(id, 'jobless');
  if (n.hungry) return say(id, 'hungry');
  if (S.vtools === 0 && d.gather) return say(id, 'tools');
  if (S.threat >= 6 && (id === 'lumber' || id === 'herb')) return say(id, 'danger');
  return JOBLINE[id];
}
function taskFor(id) { return S.tasks.find(t => t.from === id); }
function taskText(t) { return t.type === 'fetch' ? `${ITEMS[t.item].n} ${t.n}` : t.type === 'hunt' ? `사냥 ${Math.min(t.prog, t.n)}/${t.n}` : `→ ${NPCS[t.to].n}`; }

/* 판정. 반환: {line, tag, cls, open} */
function talk(id, intent) {
  const n = S.npcs[id], d = NPCS[id], tier = tierOf(n.rel), R = (line, tag, cls, open) => ({ line, tag: tag || '', cls: cls || '', open: open || null });
  if (!S.today.met.includes(id)) S.today.met.push(id);
  const cost = () => spend(1.5);
  switch (intent) {
    case 'greet': if (!n.d.greet) { n.d.greet = 1; if (tier >= 2) addRel(id, 1); } return R(LN.greet[tierOf(n.rel)][d.tone]);
    case 'ask': cost(); return R(tier === 0 ? say(id, 'cold') : stateLine(id));
    case 'rumor': {
      cost(); if (tier <= 1) return R(say(id, 'cold'));
      const ev = S.events.filter(e => S.day - e.d <= 2); if (!ev.length) return R(say(id, 'rumor0'));
      n.d.ri = (n.d.ri || 0) + 1; return R(say(id, 'rumorP') + ev[(ev.length - n.d.ri % ev.length) % ev.length].t);
    }
    case 'trade':
      if (!d.sells) return R(say(id, 't_none'));
      if (tier === 0) return R(say(id, 't_no'), '거절', 'bad');
      if (S.bld[d.bld].st !== 'ok') return R(say(id, 't_ruin'));
      return R(say(id, 't_open'), '', '', 'trade');
    case 'job': return doJob(id, R);
    case 'gift': return tier === 0 && recall(id, 'crime') && S.fine > 0 ? R(say(id, 'a_fine')) : R('…', '', '', 'gift');
    case 'haggle': {
      if (!d.sells) return R(say(id, 't_none'));
      if (n.d.hag) return R(say(id, 'h_again'));
      cost(); n.d.hag = 1; const ch = 35 + n.rel * 0.5 - n.tr.greed * 4 + n.mood * 2;
      if (Math.random() * 100 < ch) { n.d.disc = 0.85; return R(say(id, 'h_ok'), '흥정 성공 · 오늘 15% 싸게', 'good'); }
      addRel(id, -1); return R(say(id, 'h_fail'), '흥정 실패', 'bad');
    }
    case 'flatter':
      if (n.d.flat) return R(say(id, 'f_fail'));
      cost(); n.d.flat = 1;
      if (tier === 0 || (n.tr.sus >= 7 && n.rel < 15)) return R(say(id, 'f_fail'), '통하지 않았다', 'bad');
      addRel(id, 2 + Math.round(n.tr.warm / 4)); return R(say(id, 'f_ok'), '호감 ▲', 'good');
    case 'apologize': {
      const g = recall(id, 'crime') || recall(id, 'heard', 5) || recall(id, 'threat', 5) || recall(id, 'insult', 5);
      if (!g) return R(say(id, 'a_none'));
      if ((g.t === 'crime' || g.t === 'heard') && S.fine > 0) return R(say(id, 'a_fine'), '', 'bad');
      if (n.d.apol) return R(say(id, 'a_ok'));
      cost(); n.d.apol = 1; addRel(id, 6 + n.tr.warm); return R(say(id, 'a_ok'), '조금 누그러졌다', 'good');
    }
    case 'threat': {
      cost(); remember(id, 'threat'); act('threat');
      const power = atkOf() * 7 + 10, resist = n.tr.brave * 8 + 8 + rnd(16);
      d.friends.forEach(f => addRel(f, -6));
      if (power > resist) {
        addRel(id, -25); const c = 6 + n.tr.greed + rnd(8); S.player.coins += c; n.d.disc = 0.7;
        worldEvent(`${d.n}${josa(d.n, '이', '가')} 떠돌이에게 협박을 당했다.`); note(`${d.n}${josa(d.n, '을', '를')} 겁주어 ${c}닢을 뜯어냈다.`);
        return R(say(id, 'th_ok'), `협박 성공 · ${c}닢`, 'good');
      }
      addRel(id, -15); note(`${d.n}${josa(d.n, '을', '를')} 협박했지만 통하지 않았다.`);
      return R(say(id, 'th_fail'), '협박 실패 · 담력에 눌렸다', 'bad');
    }
    case 'deny': {
      if (recall(id, 'crime')) return R(say(id, 'd_seen'), '직접 본 사람이다', 'bad');
      const i = n.mem.findIndex(m => m.t === 'suspect' || m.t === 'heard'); if (i < 0) return R(say(id, 'd_none'));
      if (n.d.deny) return R(say(id, 'd_fail'));
      cost(); n.d.deny = 1; const heard = n.mem[i].t === 'heard';
      if (Math.random() * 100 < (heard ? 25 : 60) - n.tr.sus * 4 + n.rel * 0.5) { n.mem.splice(i, 1); addRel(id, 12); return R(say(id, 'd_ok'), '발뺌 성공', 'good'); }
      addRel(id, -4); return R(say(id, 'd_fail'), '발뺌 실패', 'bad');
    }
    case 'insult': cost(); addRel(id, -8); remember(id, 'insult'); return R(say(id, 'insult'), '호감 ▼', 'bad');
    case 'fine': {
      if (id !== 'chief') return R(say(id, 'unknown'));
      if (!S.fine) return R(LN.fine_no[0]);
      if (S.player.coins < S.fine) return R(LN.fine_poor[0].replace('{n}', S.fine), '', 'bad');
      S.player.coins -= S.fine; S.today.spent += S.fine; note(`벌금 ${S.fine}닢을 냈다.`); S.fine = 0;
      NPC_IDS.forEach(k => { if (alive(k)) addRel(k, 15); }); return R(LN.fine_ok[0], '벌금 납부 · 모두 조금 누그러졌다', 'good');
    }
    case 'order': {
      if (id !== 'smith') return R(say(id, 'unknown'));
      if (S.bld.smithy.st !== 'ok') return R(say(id, 't_ruin'));
      if (tier < 3) return R('아는 사이도 아닌데 내 역작을 맡기라고?', '무쇠와 더 친해져야 한다', 'bad');
      if (count('gold') < 1 || count('ingot') < 2) return R('금덩이 하나, 철괴 둘. 가져오면 만들어 주마.', '', '');
      takeItem('gold', 1); takeItem('ingot', 2); addItem('starsword', 1); note('무쇠가 별철검을 벼려 주었다.'); worldEvent('무쇠가 푸른빛 도는 검을 벼렸다고 한다.');
      return R('금이라… 내 평생의 칼을 만들어 주마. 받아라.', '별철검을 얻었다', 'good');
    }
    case 'bye': return R(say(id, 'bye'), '', '', 'close');
  }
  return R(say(id, 'unknown'), '알아듣지 못했다', '');
}

function doJob(id, R) {
  const n = S.npcs[id], d = NPCS[id], t = taskFor(id), P = S.player;
  if (t) {
    if (t.type === 'fetch' && count(t.item) >= t.n) { takeItem(t.item, t.n); S.stock[t.item] = (S.stock[t.item] || 0) + t.n; return finishTask(t, id, R); }
    if (t.type === 'hunt' && t.prog >= t.n) return finishTask(t, id, R);
    return R(say(id, 'j_wait'), taskText(t));
  }
  if (tierOf(n.rel) <= 1) return R(say(id, 'j_no'), '', 'bad');
  if (n.d.job) return R(say(id, 'j_none'));
  spend(1.5); n.d.job = 1;
  const a = d.asks[n.askI++ % d.asks.length]; let nt;
  if (a[0] === 'fetch') { nt = { from: id, type: 'fetch', item: a[1], n: a[2], reward: Math.round(ITEMS[a[1]].p * a[2] * 1.4) + 5 }; }
  else if (a[0] === 'hunt') { nt = { from: id, type: 'hunt', n: a[1], prog: 0, reward: a[1] * 9 }; }
  else {
    let to = a[1]; if (!to || !alive(to)) to = pick(NPC_IDS.filter(k => k !== id && alive(k)));
    if (!addItem('parcel', 1)) return R('가방이 가득 찼구먼.', '가방이 가득 찼다', 'bad');
    nt = { from: id, type: 'deliver', to, reward: BLDS[NPCS[to].bld].area === BLDS[d.bld].area ? 8 : 14 };
  }
  S.tasks.push(nt);
  const key = 'j_' + nt.type;
  return R(say(id, key, { i: nt.item ? ITEMS[nt.item].n : '', n: nt.n, to: nt.to ? NPCS[nt.to].n : '' }), `부탁 · 사례 ${nt.reward}닢`, 'good');
}
function finishTask(t, id, R) {
  S.tasks.splice(S.tasks.indexOf(t), 1); S.player.coins += t.reward; S.today.earn += t.reward; S.stats.earn += t.reward;
  addRel(t.from, 8); remember(t.from, 'helped'); act(t.type === 'deliver' ? 'deliver' : 'fetch');
  note(`${NPCS[t.from].n}의 부탁을 들어주었다.`);
  return R(say(id, t.type === 'deliver' ? 'j_got' : 'j_done'), `사례 ${t.reward}닢 · 호감 ▲`, 'good');
}
/* 꾸러미를 받을 사람에게 말을 걸면 바로 전달된다 */
function checkDelivery(id) {
  const t = S.tasks.find(t => t.type === 'deliver' && t.to === id); if (!t) return null;
  takeItem('parcel', 1); addRel(id, 4);
  return finishTask(t, id, (line, tag, cls) => ({ line, tag, cls, open: null }));
}
function giveGift(id, item) {
  const n = S.npcs[id], d = NPCS[id], it = ITEMS[item];
  if (it.k === 'quest') return { line: say(id, 'unknown'), tag: '', cls: '' };
  takeItem(item, 1); spend(1.5); const like = d.likes.includes(item);
  let v = clamp(Math.round((2 + it.p / 5) * (like ? 2 : 1) * (1 + n.tr.greed / 20)), 2, 30);
  const today = n.d.gifts = (n.d.gifts || 0) + 1; if (today > 2) v = Math.ceil(v / 3);
  addRel(id, v); remember(id, 'gift', item); act('gift'); S.stock[item] = (S.stock[item] || 0) + (it.rare ? 0 : 1);
  if (item === 'bread' || item === 'meat') n.hungry = 0;
  if (id === 'herb' && item === 'moonflower' && !S.flags.amulet) { S.flags.amulet = 1; addItem('amulet', 1); note('쑥이가 달꽃의 답례로 달빛 부적을 주었다.'); return { line: '달꽃…! 평생 찾던 꽃이에요. 이 부적을 받으세요.', tag: '달빛 부적을 얻었다', cls: 'good' }; }
  return { line: say(id, like ? 'g_like' : 'g_ok'), tag: `호감 ▲${like ? '▲' : ''}`, cls: 'good' };
}

/* NPC가 먼저 건네는 한마디 (말풍선) */
function npcBubble(id) {
  const n = S.npcs[id], d = NPCS[id], T = (a) => a[d.tone];
  if (n.d.shout) { n.d.shout = 0; return T(['이게 무슨 짓인가!', '야, 이놈!', '꺄악! 불이야!']); }
  if (recall(id, 'crime') && S.fine > 0) return T(['저자가 그자일세…', '저놈이다.', '저 사람이에요…']);
  if (S.tasks.some(t => t.type === 'deliver' && t.to === id)) return T(['내게 온 짐인가?', '그거 내 거냐?', '혹시 제 꾸러미예요?']);
  const t = taskFor(id); if (t && ((t.type === 'fetch' && count(t.item) >= t.n) || (t.type === 'hunt' && t.prog >= t.n))) return T(['구해 왔는가!', '오, 구했냐!', '구해 오셨네요!']);
  if (S.bld[d.bld].st !== 'ok') return T(['내 일터가…', '내 일터가…', '어쩌면 좋아…']);
  if (n.hungry) return T(['배가 고프구먼…', '배고프다…', '배고파요…']);
  const tier = tierOf(n.rel);
  if (tier >= 4) return T([`${S.player.title} 양반, 왔는가!`, `어이, ${S.player.title}!`, `${S.player.title} 님, 안녕하세요!`]);
  if (tier >= 2 && !t && !n.d.job && Math.random() < 0.5) return T(['자네, 잠깐 보세.', '어이, 일 좀 할 테냐?', '저기, 부탁이 있는데요.']);
  return null;
}
