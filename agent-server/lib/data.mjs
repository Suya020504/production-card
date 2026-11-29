import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '..', 'data');

export const AGG = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'public_aggregate.json'), 'utf-8'));
export const VAL = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'public_validation.json'), 'utf-8'));
const LNK_RAW = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'public_linkage.json'), 'utf-8'));
export const LNK = Object.fromEntries(Object.entries(LNK_RAW).filter(([k]) => k !== 'sales'));
export const DEEP = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'public_deep_stats.json'), 'utf-8'));

export const D = AGG.types;
export const KW = AGG.kw;
export const Q2 = AGG.q2 || [];
export const BASE_K1 = KW.ALL.k1.prod;
export const BASE_K3 = KW.ALL.k3.prod;
export const BASE_K5 = KW.ALL.k5.prod;

export const GS = { '즉석섭취식품': '즉석섭취', '즉석조리식품': '즉석조리', '신선편의식품': '신선편의', '간편조리세트': '간편조리세트' };
export function nm(t) {
  if (t === '간편조리세트') return '밀키트';
  const m = t.match(/^(.+)\((.+)\)$/);
  if (!m) return t;
  return m[2] === '기타' ? GS[m[1]] + ' 기타' : m[2];
}
export const SLUG = {
  '즉석섭취식품(도시락)': 'dosirak', '즉석섭취식품(김밥)': 'gimbap', '즉석섭취식품(햄버거)': 'burger',
  '즉석섭취식품(선식)': 'seonsik', '즉석섭취식품(기타)': 'ready-etc', '신선편의식품(샐러드)': 'salad',
  '신선편의식품(절단과일)': 'cut-fruit', '신선편의식품(새싹채소)': 'sprout', '신선편의식품(기타)': 'fresh-etc',
  '즉석조리식품(국)': 'guk', '즉석조리식품(탕)': 'tang', '즉석조리식품(수프)': 'soup',
  '즉석조리식품(순대)': 'sundae', '즉석조리식품(기타)': 'cook-etc', '간편조리세트': 'mealkit',
};

export const ALIAS = [
  [/밀키트|간편조리/, '간편조리세트'],
  [/김밥/, '즉석섭취식품(김밥)'],
  [/도시락/, '즉석섭취식품(도시락)'],
  [/햄버거|버거/, '즉석섭취식품(햄버거)'],
  [/선식/, '즉석섭취식품(선식)'],
  [/샐러드/, '신선편의식품(샐러드)'],
  [/과일/, '신선편의식품(절단과일)'],
  [/새싹/, '신선편의식품(새싹채소)'],
  [/순대/, '즉석조리식품(순대)'],
  [/수프|스프/, '즉석조리식품(수프)'],
  [/(?<![설사])탕(?!후루|수육)/, '즉석조리식품(탕)'],
  [/(?<![가-힣])국(?=$|[^가-힣]|[은는이가과와을를의도만]|류|물)/, '즉석조리식품(국)'],
  [/즉석조리|레토르트|볶음밥/, '즉석조리식품(기타)'],
  [/즉석섭취|샌드위치/, '즉석섭취식품(기타)'],
  [/신선편의|세척 ?채소|깐 ?채소/, '신선편의식품(기타)'],
];

export const KWA = [
  [/저당|무당|제로|무설탕/, '저당·무당·제로'],
  [/단백|프로틴/, '고단백·프로틴'],
  [/비건|식물성|대체육/, '비건·식물성'],
  [/칼로리|곤약|라이트/, '저칼로리·라이트'],
  [/저염|나트륨/, '저염·저나트륨'],
  [/글루텐/, '글루텐프리'],
  [/마라/, '마라'],
  [/로제/, '로제'],
  [/그릭/, '그릭'],
  [/탕후루/, '탕후루'],
  [/두바이/, '두바이'],
];

export const REFUSE = /매출|가격|얼마에|업체명|회사|브랜드|추천|뭐 만들|무엇을 만들|예측|전망|망할|성공할/;
export const ASK_DEEP = /소비기한|유통기한|폐업|영업기간|시도|지역|기존\s*업체|신규\s*업체|q2|Q2|상담|브리핑|보고서|업체.*지속|구조|회전|코호트|연도별|추이|진단/;
export const CAVEAT = '생산 확인은 판매 성과나 단종의 증거가 아닙니다.';

export function resolveTypeName(input) {
  if (!input) return null;
  const exact = D.find(d => d.t === input || SLUG[d.t] === input || nm(d.t) === input);
  if (exact) return exact.t;
  const hit = ALIAS.find(([r]) => r.test(input));
  return hit ? hit[1] : null;
}

export function evidence(q) {
  const ts0 = ALIAS.filter(([r]) => r.test(q)).map(a => a[1]);
  const grp = t => t.split('(')[0];
  const ETC_WORD = {
    '즉석섭취식품(기타)': /샌드위치|즉석섭취\s*기타/,
    '즉석조리식품(기타)': /레토르트|볶음밥|즉석조리\s*기타/,
    '신선편의식품(기타)': /세척 ?채소|깐 ?채소|신선편의\s*기타/,
  };
  const ts = ts0.filter(t => !t.endsWith('(기타)') || (ETC_WORD[t] && ETC_WORD[t].test(q)) || !ts0.some(u => u !== t && grp(u) === grp(t)));
  const ks = KWA.filter(([r]) => r.test(q)).map(a => a[1]);
  const ev = { 유형: [], 키워드: [] };

  D.filter(d => ts.includes(d.t)).forEach(d => {
    const o = { 식품유형: d.t, 대분류: d.g, 번호수: d.nos };
    ['k1', 'k2', 'k3'].forEach((k, i) => {
      const v = d.k[k];
      if (v && !v.suppressed) {
        o[(i + 1) + '년뒤'] = {
          대상: v.n, 업체: v.firms, 생산확인율: v.prod, 구간: [v.lo, v.hi],
          생산량0: v.zero, 번호만없음: +(v.same + v.oth).toFixed(1),
          업체보고없음: v.abs, 연속생산률: v.cont, 누락상한: v.upper,
        };
      }
    });
    if (d.k.k5 && !d.k.k5.suppressed) {
      o['5년뒤'] = { 대상: d.k.k5.n, 업체: d.k.k5.firms, 생산확인율: d.k.k5.prod, 구간: [d.k.k5.lo, d.k.k5.hi] };
    }
    const u = LNK.V5.upper_k3[d.t];
    if (u) o['목록반영상한'] = u.upper_listed;
    const cl = LNK.closure.k3_by_type[d.t];
    if (cl) o['폐업비중'] = cl.abs_closed;
    const sh = DEEP.shelf_life_by_coarse_type[d.g];
    if (sh) {
      o['소비기한_중앙일수'] = sh.median_days;
      o['소비기한_7일이내비율'] = sh.buckets_pct['7일 이하(초단기)'] ?? 0;
      o['소비기한_6개월초과비율'] = sh.buckets_pct['6개월 초과(장기)'] ?? 0;
    }
    if (d.fl && d.fl[1] && d.fl[1][2] != null) {
      o['업체_3년지속률'] = d.fl[1][2];
      o['업체_3년대상'] = d.fl[0][2];
    }
    ev.유형.push(o);
  });

  ks.forEach(g => {
    const v = KW[g];
    ev.키워드.push({
      키워드: g, 번호수: v.n, 새번호_2017: v.bf[0], 새번호_2025: v.bf[8],
      확인율1년: v.k1.prod, 확인율3년: v.k3.n >= 100 ? v.k3.prod : null, 대상3년: v.k3.n,
    });
  });
  if (ks.length) ev.키워드.push({ 키워드: '전체 식품(기준선)', 확인율1년: BASE_K1, 확인율3년: BASE_K3 });
  return ev;
}

const fmt = n => n == null ? '·' : Number(n).toLocaleString('ko-KR');
const f1 = v => v == null ? '·' : Number(v).toFixed(1);

export function ruleAnswer(ev, q) {
  if (REFUSE.test(q) && !ev.유형.length && !ev.키워드.length) {
    return '이 서비스는 매출·가격·업체·추천·예측에는 답하지 않습니다. 볼 수 있는 것은 유형별·키워드별로 제품 번호가 몇 해 뒤에도 생산 보고되는 비율입니다. 매출 흐름은 식품정보24 판매정보를 보세요.';
  }
  const L = [];
  ev.유형.forEach(o => {
    const a = o['1년뒤'], c = o['3년뒤'];
    L.push(`${nm(o.식품유형)}: 첫 생산 1년 뒤 ${a ? f1(a.생산확인율) + '%' : '-'}, 3년 뒤 ${c ? f1(c.생산확인율) + '%(100개 중 약 ' + Math.round(c.생산확인율) + '개, 대상 ' + fmt(c.대상) + '개, 95% 구간 ' + f1(c.구간[0]) + '~' + f1(c.구간[1]) + '%)' : '대상 부족'}의 번호에서 생산이 확인됐습니다.`);
    if (/소비기한|유통기한/.test(q) && o['소비기한_중앙일수'] != null) {
      L.push(`${o.대분류}의 진흥원 품목 목록 소비기한 중앙값은 ${f1(o['소비기한_중앙일수'])}일(7일 이하 ${f1(o['소비기한_7일이내비율'])}%, 6개월 초과 ${f1(o['소비기한_6개월초과비율'])}%)입니다.`);
    }
    if (/누락|상한|폐업|목록/.test(q) && c && o['목록반영상한'] != null) {
      L.push(`행 없음 번호를 모두 생산으로 보면 상한 ${f1(c.누락상한)}%이고, 진흥원 품목 목록 잔존 번호만 생산으로 보면 ${f1(o['목록반영상한'])}%입니다.`);
    }
    if (/업체.*지속|구조|회전|진단/.test(q) && o['업체_3년지속률'] != null) {
      L.push(`업체 단위 3년 지속률은 ${f1(o['업체_3년지속률'])}%(대상 업체 ${fmt(o['업체_3년대상'])}곳)입니다.`);
    }
  });
  if (ev.유형.length >= 2) {
    const a = ev.유형[0]['3년뒤'], b = ev.유형[1]['3년뒤'];
    if (a && b) {
      const over = !(a.구간[1] < b.구간[0] || b.구간[1] < a.구간[0]);
      L.push(`두 유형의 3년 뒤 95% 구간은 ${over ? '겹쳐 이 자료만으로 차이를 단정하기 어렵습니다.' : '겹치지 않습니다.'}`);
    }
  }
  ev.키워드.forEach(o => {
    if (o.번호수) {
      L.push(`제품명에 '${o.키워드}'가 붙은 새 번호는 ${fmt(o.새번호_2017)}개(2017년)에서 ${fmt(o.새번호_2025)}개(2025년)가 됐고, 3년 뒤 확인율은 ${o.확인율3년 == null ? '대상 부족' : o.확인율3년 + '%'}입니다. 전체 식품은 ${BASE_K3}%입니다.`);
    }
  });
  if (!L.length && /폐업|영업기간/.test(q)) {
    const ls = DEEP.closures.firm_lifespan_before_closure;
    L.push(`진흥원 식품제조가공업 폐업정보(${fmt(ls.n)}곳) 기준 허가에서 폐업까지 영업기간 중앙값은 ${f1(ls.median_years)}년이며, 전체 폐업의 ${f1(ls.within_3yr_pct)}%가 허가 후 3년 이내에 폐업했습니다. 3년 뒤 업체 보고 없음 번호 중 ${f1(LNK.closure.k3.abs.closed)}%는 해당 연도까지 폐업한 업체입니다.`);
  }
  if (!L.length && /기존\s*업체|신규\s*업체|q2|Q2/.test(q)) {
    const q2k3 = Q2.find(x => x.k === 3);
    if (q2k3) L.push(`주비교 Q2(15개 유형 합계)에서 3년 뒤 생산 확인율은 기존 업체 번호 ${f1(q2k3.inc_rate)}%(대상 ${fmt(q2k3.inc_n)}개), 신규 업체 번호 ${f1(q2k3.new_rate)}%(대상 ${fmt(q2k3.new_n)}개)로 Holm 보정 유의확률 ${q2k3.p_holm6.toFixed(3)}이며 '${q2k3.verdict}' 판정입니다.`);
  }
  if (L.length && REFUSE.test(q)) {
    L.push('매출·가격·업체·추천·예측은 이 집계에 없어 답하지 않습니다. 매출 흐름은 식품정보24 판매정보를 보세요.');
  }
  return L.length
    ? L.join('\n') + '\n' + CAVEAT
    : '집계에 없는 질문입니다. 간편식 15개 유형(밀키트, 김밥, 도시락, 순대, 국, 탕 등)이나 제품명 키워드(저당·제로, 고단백, 비건, 마라, 로제 등), 소비기한·폐업·Q2 비교로 물어 주세요.';
}

export function cardUrl(ev) {
  const ts = ev.유형.map(o => SLUG[o.식품유형]);
  if (ts.length >= 2) return `#compare-${ts[0]}--${ts[1]}`;
  if (ts.length === 1) return `#type-${ts[0]}`;
  if (ev.키워드.length) return '#keywords';
  return '#data';
}

const nums = s => (String(s).match(/\d[\d,]*(?:\.\d+)?/g) || []).map(x => parseFloat(x.replace(/,/g, '')));

export function collectAllowedNumbers(payloads) {
  const rate = new Set([BASE_K1, BASE_K3, BASE_K5, 95, 100]);
  const cnt = new Set([15, 100]);
  const days = new Set([6, 7, 8, 30, 180, 360]);
  const all = new Set([0, 1, 2, 3, 4, 5, 15, 95, 100, BASE_K1, BASE_K3, BASE_K5]);

  const walk = (o, k = '') => {
    if (o == null) return;
    if (Array.isArray(o)) { o.forEach(x => walk(x, k)); return; }
    if (typeof o === 'object') {
      for (const [kk, v] of Object.entries(o)) walk(v, kk);
      return;
    }
    if (typeof o === 'number' && Number.isFinite(o)) {
      all.add(o);
      if (/율|률|구간|비중|비율|상한|pct|rate|prod|zero|same|oth|abs|cont|lo|hi|upper|linked|closed|within|match|adj|diff|p_holm/i.test(k)) {
        rate.add(o);
      } else if (/일수|days|사분위_일|소비기한.*일/i.test(k)) {
        days.add(o);
      } else if (/대상|업체|번호|건|곳|연수|years|count|firms|nos|n$|_n$|sales|prod_eok|억원|tons|톤|mk/i.test(k)) {
        cnt.add(o);
      }
      if (o <= 100 && !Number.isInteger(o) && !/일수|days|years|연수/i.test(k)) rate.add(o);
    } else if (typeof o === 'string') {
      nums(o).forEach(n => all.add(n));
    }
  };
  walk(payloads, '');
  return { rate, cnt, days, all };
}

export function checkNumbers(text, payloads, q = '') {
  const S = collectAllowedNumbers(payloads);
  const qn = new Set(nums(q));
  const bad = [];
  let count = 0;
  const near = (set, n) => set.has(n) || (Number.isInteger(n) && [...set].some(v => !Number.isInteger(v) && Math.round(v) === n));

  for (const m of String(text).matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(%p|%|개월|개|곳|건|일|년|억|만|톤)?/g)) {
    const n = parseFloat(m[1].replace(/,/g, ''));
    const u = m[2] || '';
    count++;
    if (qn.has(n)) continue;
    let ok = false;
    if (u === '%p') {
      ok = S.rate.has(n) || S.all.has(n) || S.all.has(-n);
    } else if (u === '억' || u === '톤') {
      ok = S.all.has(n) || S.cnt.has(n);
    } else if (u === '만') {
      ok = false; // disallow invented/split 만 grouping (force exact Arabic numerals like 16,457개)
    } else if (u === '%') {
      ok = near(S.rate, n) || n === 95 || n === 100;
    } else if (u === '개' || u === '곳' || u === '건') {
      ok = Number.isInteger(n) && (S.cnt.has(n) || S.all.has(n) || n === 100 || near(S.rate, n));
    } else if (u === '일') {
      ok = near(S.days, n);
    } else if (u === '개월') {
      ok = [1, 3, 6, 12, 24, 36].includes(n) || near(S.all, n);
    } else if (u === '년') {
      ok = (n >= 2016 && n <= 2026) || (n >= 1 && n <= 10) || near(S.all, n);
    } else {
      ok = near(S.all, n) || (n >= 2016 && n <= 2026) || [0, 1, 2, 3, 4, 5, 6, 7, 10, 15, 95, 100].includes(n);
    }
    if (!ok) bad.push(`${m[1]}${u}`);
  }
  return { count, bad };
}

// Prohibited-claim guardrail: blocks claiming success/failure/recommendation/prediction unless explicitly negated
const FORBIDDEN_PATTERNS = [
  { label: '추천 단정', re: /(?:을|를|이|가)?\s*추천(?:합니다|드립|해요|할 만)/ },
  { label: '성공/실패 단정', re: /(?:성공|실패)(?:률|할 것|합니다|했|확률|가능성)/ },
  { label: '단종 단정', re: /단종(?:률|됐|되었|될 것|됩니다)/ },
  { label: '예측·예상 단정', re: /(?:예측됩니다|전망됩니다|예상됩니다|예상된다|뜰 것|망할 것)/ },
];

export function checkForbidden(text) {
  const hits = [];
  for (const { label, re } of FORBIDDEN_PATTERNS) {
    if (re.test(text)) hits.push(label);
  }
  return hits;
}
