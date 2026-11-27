'use strict';
/* =========================================================
   공책 마을 — 게임 데이터
   ---------------------------------------------------------
   이 파일은 "기획자용"입니다. 코드를 몰라도
   숫자나 문장을 바꿔 보면서 게임이 어떻게 달라지는지
   실험해 볼 수 있어요. (따옴표와 쉼표만 지우지 마세요!)
   ========================================================= */

const CONFIG = {
  START_MONEY: 15,         // 시작할 때 가진 돈
  DEBT: 300,               // 황영감에게 진 빚
  LAST_DAY: 30,            // 빚을 갚아야 하는 날
  FOOD_COST: 2,            // 하루 밥값
  LIVING_RATE: 0.12,       // 마을 사람들이 30냥 넘게 가진 돈 중 매일 살림에 쓰는 비율

  ORE_PRICE_MINE: 3,       // 운반꾼이 광부에게 주는 광석 1개 값
  ORE_PRICE_SMITHY: 5,     // 대장간이 운반꾼에게 주는 광석 1개 값
  PEDDLER_ORE_PRICE: 1,    // 대장간이 없을 때 떠돌이 행상이 광석을 사 가는 값
  ORE_PER_TOOL: 2,         // 연장 1개를 만드는 데 드는 광석
  TOOL_PRICE_WHOLESALE: 14,// 상인이 대장간에서 떼 오는 연장 값
  TOOL_PRICE_MARKET: 24,   // 장터에서 연장이 팔리는 기본 값
  MARKET_DEMAND: 3,        // 하루에 연장을 사러 오는 손님 (여기에 0~1명이 더해짐)

  MINE_PILE_CAP: 30,       // 광석 더미가 쌓일 수 있는 최대치
  SMITHY_ORE_CAP: 16,      // 대장간 창고에 둘 수 있는 광석 최대치
  WORKER_WAGE: 4,          // 주인이 아닌 일꾼이 받는 하루 품삯

  REBUILD_COST: 100,       // 불탄 건물을 다시 짓는 비용
  REBUILD_DAYS: 3,         // 다시 짓는 데 걸리는 날
  RUIN_PRICE: 60,          // 불탄 자리를 사들이는 값
  FINE: 40,                // 도둑질 벌금 (방화는 두 배)

  GIFT_COST: 5,            // 선물 값
  LOAN_AMOUNT: 20,         // NPC에게 빌릴 수 있는 돈
  LOAN_DAYS: 7,            // 빌린 돈을 갚아야 하는 기한
};

const SLOTS = ['morning', 'afternoon', 'night'];
const SLOT_NAMES = { morning: '오전', afternoon: '오후', night: '밤' };

/* 지도 위 장소. x, y, w, h 는 공책 지도에서의 위치와 크기 */
const LOCATIONS = {
  mine:   { name: '광산',     x: 20,  y: 20,  w: 250, h: 235,
            desc: '마을 뒷산의 광산. 캔 광석은 더미에 쌓였다가 운반꾼이 대장간으로 날라 간다.' },
  smithy: { name: '대장간',   x: 300, y: 20,  w: 230, h: 235,
            desc: '광석 두 개를 녹이면 연장 하나가 나온다. 마을 돈이 도는 심장.' },
  inn:    { name: '여관',     x: 560, y: 20,  w: 240, h: 235,
            desc: '밥을 먹고 술을 마시고, 소문이 오가는 곳. 밤이면 사람들이 모인다.' },
  homes:  { name: '마을 집들', x: 20,  y: 300, w: 250, h: 235,
            desc: '마을 사람들의 집. 당신은 빈 헛간을 빌려 잔다.' },
  market: { name: '장터',     x: 300, y: 300, w: 230, h: 235,
            desc: '금자네 가게가 대장간에서 떼 온 연장을 판다. 연장이 모자라면 값이 오른다.' },
  chief:  { name: '촌장 집',  x: 560, y: 300, w: 240, h: 235,
            desc: '마을의 다툼과 범죄는 이곳에서 판가름 난다.' },
};

/* 소유하고, 불태우고, 사들일 수 있는 건물 */
const BUILDINGS = {
  smithy: { name: '대장간',     location: 'smithy', owner: 'musoe',  workers: ['musoe', 'boknam'] },
  stall:  { name: '금자네 가게', location: 'market', owner: 'geumja', workers: ['geumja'] },
  inn:    { name: '여관',       location: 'inn',    owner: 'hwang',  workers: ['hwang'] },
};

/* 마을 사람들
   power   : 하루 일하는 양 (광부=캐는 광석, 운반꾼=나르는 광석, 대장장이=만드는 연장, 상인=떼 오는 연장)
   honesty : 범죄를 보면 촌장에게 알릴 확률에 영향 (0~1)
   gossip  : 소문을 퍼뜨리는 정도 (0~1)
   idle    : 일터가 불타면 대신 가 있는 곳 */
const NPCS = [
  {
    id: 'cheolsu', name: '철수', job: 'miner', jobName: '광부', power: 3, money: 25,
    traits: ['성실함', '세 아이의 아버지'], honesty: 0.8, gossip: 0.2, idle: 'homes',
    schedule: { morning: 'mine', afternoon: 'mine', night: 'homes' },
    bio: '이 광산에서만 스무 해를 일했다. 말수는 적지만 거짓말은 하지 않는다.',
    lines: {
      hostile: '애들 앞에서 너랑 말 섞기 싫다.',
      cold: '…할 말 있으면 빨리 해. 일해야 돼.',
      neutral: '새로 온 사람이지? 광산 일은 힘들어도 정직해.',
      friendly: '왔어? 곡괭이 들 거면 내 옆자리 비워 둘게.',
      warm: '네 덕에 요즘 살맛 난다. 우리 애들도 네 얘기를 해.',
    },
  },
  {
    id: 'deokbae', name: '덕배', job: 'miner', jobName: '광부', power: 2, money: 8,
    traits: ['게으름', '노름꾼', '질투'], honesty: 0.3, gossip: 0.5, idle: 'inn',
    schedule: { morning: 'mine', afternoon: 'mine', night: 'inn' },
    bio: '노름빚에 쫓긴다. 잘나가는 무쇠를 유독 미워한다.',
    lines: {
      hostile: '꺼져. 너 같은 놈 때문에 일이 꼬이는 거야.',
      cold: '뭘 봐? 돈 없으면 말 걸지 마.',
      neutral: '광산 일? 그거 바보들이나 하는 거지. 한 판 걸면 금방인데.',
      friendly: '야, 너 좀 아는 놈이네. 술 한잔 사면 좋은 얘기 해 주지.',
      warm: '이 마을에서 내 편은 너뿐이야. 진짜로.',
    },
  },
  {
    id: 'suni', name: '순이', job: 'hauler', jobName: '운반꾼', power: 5, money: 30,
    traits: ['수다쟁이', '부지런함'], honesty: 0.6, gossip: 0.9, idle: 'inn',
    schedule: { morning: 'mine', afternoon: 'smithy', night: 'inn' },
    bio: '광산과 대장간 사이를 하루 종일 오간다. 마을 소문은 전부 순이를 거친다.',
    lines: {
      hostile: '너랑은 얘기 안 해. 소문 다 들었거든.',
      cold: '흥, 바빠. 광석 날라야 하거든.',
      neutral: '어머, 새 얼굴! 나 순이야. 이 마을 소식은 다 나한테 모여.',
      friendly: '왔구나! 오늘 들은 얘기 있는데, 들을래?',
      warm: '너한테만 하는 얘긴데… 아니 진짜 너한테만이야!',
    },
  },
  {
    id: 'musoe', name: '무쇠', job: 'smith', jobName: '대장장이', power: 2, money: 70,
    traits: ['자존심', '장인 정신'], honesty: 0.7, gossip: 0.2, idle: 'smithy',
    schedule: { morning: 'smithy', afternoon: 'smithy', night: 'homes' },
    bio: '대장간 주인. 아버지에게 물려받은 화덕을 목숨처럼 여긴다.',
    lines: {
      hostile: '내 대장간에서 나가.',
      cold: '쇠는 거짓말을 안 하지. 사람은 하고.',
      neutral: '연장이 필요하면 금자한테 가. 난 만들기만 해.',
      friendly: '손이 괜찮네. 망치 한번 잡아 볼 텐가?',
      warm: '자네라면 내 기술을 물려줘도 아깝지 않겠어.',
    },
  },
  {
    id: 'boknam', name: '복남', job: 'smith', jobName: '견습 대장장이', power: 1, money: 10,
    traits: ['소심함', '착함'], honesty: 0.9, gossip: 0.3, idle: 'homes',
    schedule: { morning: 'smithy', afternoon: 'smithy', night: 'homes' },
    bio: '무쇠의 아들. 아버지처럼 되고 싶지만 아직 망치가 무겁다.',
    lines: {
      hostile: '저, 저한테 왜 그러셨어요…',
      cold: '아, 아버지가 낯선 사람이랑 얘기하지 말랬어요.',
      neutral: '안녕하세요… 저는 복남이에요. 아직 견습이에요.',
      friendly: '오셨어요? 오늘은 칼날을 한 번도 안 망쳤어요!',
      warm: '저도 언젠가 당신처럼 되고 싶어요.',
    },
  },
  {
    id: 'geumja', name: '금자', job: 'merchant', jobName: '상인', power: 4, money: 90,
    traits: ['욕심', '눈치'], honesty: 0.4, gossip: 0.6, idle: 'inn',
    schedule: { morning: 'smithy', afternoon: 'market', night: 'inn' },
    bio: '아침엔 대장간에서 연장을 떼고, 오후엔 장터에서 판다. 셈이 빠르다.',
    lines: {
      hostile: '도둑놈한테 팔 물건은 없어.',
      cold: '살 거 아니면 비켜. 손님 가려.',
      neutral: '물건이든 소문이든, 값만 맞으면 다 거래하지.',
      friendly: '장사 수완 있네? 같이 한몫 잡아 볼까.',
      warm: '우리 사이에 무슨 셈이야. 필요한 거 있으면 말해.',
    },
  },
  {
    id: 'hwang', name: '황영감', job: 'innkeeper', jobName: '여관 주인·대부업자', power: 0, money: 150,
    traits: ['인색함', '집요함'], honesty: 0.5, gossip: 0.7, idle: 'homes',
    schedule: { morning: 'inn', afternoon: 'inn', night: 'inn' },
    bio: '여관 주인이자 마을의 돈줄. 당신에게 빚 250냥을 받아야 한다.',
    lines: {
      hostile: '빚쟁이 주제에 말이 많구먼. 날짜나 지켜.',
      cold: '이자는 날짜를 기다려 주지 않네.',
      neutral: '어서 오게. 빚 갚을 돈은 모였나?',
      friendly: '허허, 자넨 그래도 성실한 편이야.',
      warm: '자네 같은 사람만 있으면 내가 왜 이리 깐깐하겠나.',
    },
  },
  {
    id: 'yoon', name: '윤촌장', job: 'chief', jobName: '촌장', power: 0, money: 80,
    traits: ['공정함', '완고함'], honesty: 1.0, gossip: 0.1, idle: 'chief',
    schedule: { morning: 'chief', afternoon: 'market', night: 'chief' },
    bio: '마을의 규칙을 지키는 사람. 증거가 모이면 범인을 지목한다. 틀릴 때도 있다.',
    lines: {
      hostile: '마을의 질서를 어지럽힌 자와는 할 말 없네.',
      cold: '나는 자네를 지켜보고 있네.',
      neutral: '이 마을엔 규칙이 있네. 지키면 자네도 마을 사람이지.',
      friendly: '자네 같은 일꾼이 마을에 와 줘서 다행이네.',
      warm: '언젠가 이 마을을 맡아 줄 사람이 필요하다네.',
    },
  },
];

/* 처음부터 있는 관계: [누가, 누구를, 얼마나 좋아하는지(-100~100)] */
const NPC_RELATIONS = [
  ['deokbae', 'musoe', -30], ['musoe', 'deokbae', -20],
  ['boknam', 'musoe', 60],   ['musoe', 'boknam', 40],
  ['cheolsu', 'deokbae', 20], ['deokbae', 'cheolsu', 10],
  ['geumja', 'musoe', 10],   ['musoe', 'geumja', 5],
  ['suni', 'cheolsu', 20],   ['cheolsu', 'suni', 15], ['suni', 'boknam', 20],
  ['yoon', 'deokbae', -15],
  ['hwang', 'deokbae', -25], ['deokbae', 'hwang', -30],
  ['cheolsu', 'hwang', -15], ['suni', 'hwang', -10], ['geumja', 'hwang', -10],
];
