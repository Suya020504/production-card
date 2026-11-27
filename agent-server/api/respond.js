import {
  AGG, D, KW, LNK, DEEP, BASE_K1, BASE_K3,
  nm, SLUG, evidence, ruleAnswer, cardUrl, REFUSE, ASK_DEEP, CAVEAT,
} from '../lib/data.mjs';

export default function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method === 'OPTIONS') return res.status(204).end();

  const body = req.method === 'POST'
    ? (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {}))
    : {};
  const q = String((req.query && (req.query.q || req.query.question)) || body.q || body.question || '').trim();

  if (!q) {
    return res.status(200).json({
      service: '식품정보24 챗봇 연계 표준 규격 API (L2)',
      usage: 'GET /api/respond?q=밀키트는 3년 뒤에 얼마나 남나?',
      examples: [
        '/api/respond?q=밀키트는 3년 뒤에 얼마나 남나?',
        '/api/respond?q=김밥과 순대는 어떻게 다른가?',
        '/api/respond?q=밀키트 소비기한과 목록 반영 상한 알려줘',
        '/api/respond?q=저당·제로 제품은 얼마나 늘었나?',
      ],
    });
  }

  const ev = evidence(q);
  const has = ev.유형.length > 0 || ev.키워드.length > 0 || ASK_DEEP.test(q);
  if (!has) {
    return res.status(200).json({
      status: 'refused',
      reason: REFUSE.test(q) ? '매출·가격·업체·추천·예측은 이 집계에 없습니다.' : '집계에 없는 질문입니다.',
      answer_text: ruleAnswer(ev, q),
      suggest: ['간편식 15개 유형(밀키트, 김밥, 순대 등)으로 묻기', '식품정보24 판매정보(최근 1년 판매 흐름)'],
      source: { dataset: '식품·식품첨가물 생산실적 보고 현황(I0300) · 진흥원 추출 자료', base_year: 2025, build: AGG.meta.build },
    });
  }

  const figures = [];
  ev.유형.forEach(o => {
    [1, 2, 3].forEach(k => {
      const v = o[k + '년뒤'];
      if (v) {
        figures.push({
          type: o.식품유형,
          alias: nm(o.식품유형),
          k,
          value: v.생산확인율,
          unit: '%',
          n_numbers: v.대상,
          n_firms: v.업체,
          ci_95: v.구간,
          upper_listed_k3: k === 3 ? (o['목록반영상한'] ?? null) : null,
        });
      }
    });
  });
  ev.키워드.filter(o => o.번호수).forEach(o => {
    figures.push({
      keyword: o.키워드,
      metric: '새 번호 수',
      y2017: o.새번호_2017,
      y2025: o.새번호_2025,
      k1_pct: o.확인율1년,
      k3_pct: o.확인율3년,
      n_k3: o.대상3년,
    });
  });

  return res.status(200).json({
    status: 'answered',
    query: q,
    intent: {
      types: ev.유형.map(o => o.식품유형),
      keywords: ev.키워드.filter(o => o.번호수).map(o => o.키워드),
      metric: 'k년 뒤 생산 확인율 및 진흥원 대조·심화 집계',
    },
    figures,
    answer_text: ruleAnswer(ev, q),
    caveats: REFUSE.test(q) ? [CAVEAT, '매출·가격·업체·추천·예측은 이 집계에 없습니다.'] : [CAVEAT],
    source: {
      dataset: '식품·식품첨가물 생산실적 보고 현황(I0300) · 진흥원 품목제조보고 목록·폐업정보',
      base_year: 2025,
      build: AGG.meta.build,
      baseline_all_food: { k1_pct: BASE_K1, k3_pct: BASE_K3 },
      verified: 'V1·V2·V3·V4·V5·V7',
    },
    card_url: cardUrl(ev),
  });
}
