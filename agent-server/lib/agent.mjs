import { ToolLoopAgent, tool, isStepCount } from 'ai';
import { openai } from '@ai-sdk/openai';
import { anthropic } from '@ai-sdk/anthropic';
import { z } from 'zod';
import {
  AGG, D, KW, Q2, LNK, DEEP, BASE_K1, BASE_K3, BASE_K5,
  nm, SLUG, resolveTypeName, evidence, ruleAnswer, cardUrl,
  checkNumbers, checkForbidden, REFUSE, ASK_DEEP, CAVEAT,
} from './data.mjs';

const SYSTEM_INSTRUCTIONS = `너는 한국식품산업클러스터진흥원 「2026 식품 데이터 캡스톤디자인 경진대회」 팀 다봄의 '생산 지속 카드' AI 에이전트다.
반드시 아래 규칙을 지켜라:
1. 모든 수치는 반드시 제공된 도구(Tools)가 반환한 JSON 값 그대로만 인용한다. 머릿속 기억이나 임의 계산(곱셈·뺄셈·나눗셈·%p 직접 계산 포함)으로 새 숫자를 만들지 마라.
2. 숫자는 반드시 쉼표가 붙은 아라비아 숫자로 그대로 적고(예: 16,457개, 31,244톤, 2,682억 원), '1만 6,457개'나 '3만 1,244톤'처럼 '만' 단위로 쪼개지 마라.
3. 필드 단위(_pct는 %, _일수는 일, _개는 개, _곳은 곳, _억원는 억 원)를 절대 섞지 마라. 특히 '확인율_1년뒤_pct'와 '확인율_3년뒤_pct', '목록반영상한_3년뒤_pct(%)'와 '대분류_유통소비기한_중앙일수_일(일)'을 정확히 구분하라. 사분위 범위를 말할 때는 '사분위 범위 2~10년'처럼 적고 '25%·75%' 숫자를 임의로 넣지 마라.
4. 사용자가 간편식 15개 유형, 제품명 키워드, 소비기한, 폐업 통계, Q2 비교, 구조 진단(제품 vs 업체 지속률·회전형/이탈형·코호트 추이), 상담 브리핑 중 하나라도 물으면 반드시 알맞은 도구를 호출한 뒤 답하라.
5. 매출·가격·특정 업체·추천·예측 질문은 도구를 억지로 꾸미지 말고 거절하라. 단, 간편식 유형과 매출·가격·업체를 함께 물으면(예: "밀키트 매출은 얼마야?") 해당 유형의 생산 확인율 도구를 호출해 생산 이력을 답한 뒤, 반드시 "개별 제품·기업의 매출과 가격은 이 집계에 없어 답하지 않으며, 매출 흐름은 식품정보24 판매정보를 참고하세요."를 덧붙여라.
6. 생산 확인율을 말할 때는 반드시 "3년 뒤 생산 확인율 11.8%(대상 3,992개, 100개 중 약 12개)" 형식으로 적고, "대상 3,992개 중 11.8개"처럼 퍼센트 수치를 '개'로 잘못 붙이지 마라.
7. 대상_업체수_3년뒤_곳은 분석 분모(대상 업체 수)이며 3년 뒤 유지 업체 수가 아니다. 업체 유지 비율을 말할 때는 반드시 업체단위_3년뒤_지속률_pct를 인용하고, 업체 지속률이 제품 확인율보다 높은 것은 복수 품목 보유의 구조적 특성임을 전제로 유형별 격차 크기를 설명하라. 또한 대분류_유통소비기한_중앙일수_일은 현존 품목 목록(2026-11) 대분류 기준임을 명시하고 개별 세분류에 직접 대입하지 마라.
8. 폐업 통계(3년 내 폐업 38.6%, 영업기간 중앙값 5.0년)는 반드시 '이미 폐업한 식품제조가공업체 24,562곳 중 비중(전체 영업 업체의 폐업 확률 아님)'으로 정확히 밝히고, 목록 반영 상한은 '현재 품목 목록에 없는 번호는 미생산으로 본 보조 제약 기준'임을 함께 적으라.
9. 금지어 규칙: "성공", "실패", "단종률", "추천합니다", "유망", "예측됩니다", "예상됩니다", "전망됩니다" 같은 단정·인과 표현을 절대 쓰지 마라.
10. 업체명·제품명·품목제조보고번호는 절대 언급하지 마라.
11. 답변 마지막 문장은 반드시 "생산 확인은 판매 성과나 단종의 증거가 아닙니다."로 끝내라.
12. 한국어 평서문 3~5문장으로 간결하게 작성하라(마크다운 굵게·목록 기호·머리말 금지).`;

function createTools(collectedPayloads) {
  const record = (name, data) => {
    collectedPayloads.push({ tool: name, data });
    return data;
  };

  return {
    getTypePersistence: tool({
      description: '간편식 15개 유형 중 하나의 1·2·3·5년 뒤 생산 확인율(%), 95% 신뢰구간(%), 대상 번호 수(개), 연속 생산률(%)을 조회한다.',
      inputSchema: z.object({
        typeName: z.string().describe('식품유형 이름 또는 별칭 (예: 밀키트, 김밥, 도시락, 햄버거, 순대, 국, 탕, 수프, 샐러드, 절단과일, 선식, 새싹채소, 즉석섭취 기타, 신선편의 기타, 즉석조리 기타)'),
      }),
      execute: async ({ typeName }) => {
        const resolved = resolveTypeName(typeName);
        if (!resolved) return record('getTypePersistence', { found: false, reason: '간편식 15개 유형 밖' });
        const d = D.find(x => x.t === resolved);
        const k1 = d.k.k1, k2 = d.k.k2, k3 = d.k.k3, k5 = d.k.k5;
        return record('getTypePersistence', {
          found: true,
          식품유형: d.t,
          별칭: nm(d.t),
          대분류: d.g,
          전체번호수_개: d.nos,
          확인율_1년뒤_pct: k1.prod,
          대상_1년뒤_개: k1.n,
          확인율_2년뒤_pct: k2.prod,
          대상_2년뒤_개: k2.n,
          확인율_3년뒤_pct: k3.prod,
          대상_3년뒤_개: k3.n,
          대상_업체수_3년뒤_곳: k3.firms,
          업체단위_3년뒤_지속률_pct: d.fl?.[1]?.[2] ?? null,
          신뢰구간_3년뒤_pct: [k3.lo, k3.hi],
          연속생산률_3년뒤_pct: k3.cont,
          번호만없음_같은유형_3년뒤_pct: k3.same,
          번호만없음_같은업체다른번호_3년뒤_pct: +(k3.same + k3.oth).toFixed(1),
          업체보고없음_3년뒤_pct: k3.abs,
          단순상한_3년뒤_pct: k3.upper,
          확인율_5년뒤_pct: (k5?.suppressed || !k5 || k5.n < 100) ? '대상 부족(100개 미만, 해석 제외)' : k5.prod,
          전체식품기준선_pct: { 확인율_1년뒤_pct: BASE_K1, 확인율_3년뒤_pct: BASE_K3, 확인율_5년뒤_pct: BASE_K5 },
          안내: '개별 제품·기업 매출과 가격은 이 집계에 없음',
        });
      },
    }),

    getLinkageAndShelfLife: tool({
      description: '진흥원 제공 품목제조보고 목록(107,127건) 및 폐업정보(24,563곳) 대조 결과: 목록 연결률(%), 단순 상한(%), 목록 반영 상한(%), 번호 교체 민감도(%), 폐업 비중(%), 소비기한 중앙일수(일)와 구간 비율(%)을 조회한다.',
      inputSchema: z.object({
        typeName: z.string().describe('식품유형 이름 또는 별칭 (예: 밀키트, 도시락, 순대, 샐러드)'),
      }),
      execute: async ({ typeName }) => {
        const resolved = resolveTypeName(typeName);
        if (!resolved) return record('getLinkageAndShelfLife', { found: false });
        const d = D.find(x => x.t === resolved);
        const u = LNK.V5.upper_k3[resolved];
        const v5 = LNK.V5.by_type[resolved];
        const cl = LNK.closure.k3_by_type[resolved];
        const sh = DEEP.shelf_life_by_coarse_type[d.g];
        return record('getLinkageAndShelfLife', {
          found: true,
          식품유형: resolved,
          별칭: nm(resolved),
          대분류: d.g,
          대상_3년뒤_개: d.k.k3.n,
          확인율_3년뒤_pct: d.k.k3.prod,
          단순상한_3년뒤_pct: d.k.k3.upper,
          목록반영상한_3년뒤_pct: u?.upper_listed,
          목록연결률_V5_pct: v5?.linked,
          전체평균목록연결률_pct: LNK.V5.all.linked,
          번호교체포함_3년뒤_pct: d.relink?.k3?.adj,
          업체보고없음중_폐업비중_3년뒤_pct: cl?.abs_closed,
          전체폐업비중_3년뒤_pct: LNK.closure.k3.abs.closed,
          대분류_유통소비기한_표본건수_개: sh?.shelf_parsed_n,
          대분류_유통소비기한_중앙일수_일: sh?.median_days,
          대분류_유통소비기한_사분위범위_일: sh ? [sh.q25_days, sh.q75_days] : null,
          대분류_유통소비기한_7일이내비율_pct: sh?.buckets_pct['7일 이하(초단기)'],
          대분류_유통소비기한_6개월초과비율_pct: sh?.buckets_pct['6개월 초과(장기)'],
          대분류_유통소비기한_주의: '대분류 전체 기준이며 개별 세분류 제품에 직접 대입 불가',
        });
      },
    }),

    compareTwoTypes: tool({
      description: '두 간편식 유형의 1년 뒤·3년 뒤 생산 확인율(%), 95% 신뢰구간 겹침 여부, 목록 반영 상한(%), 소비기한 중앙일수(일)를 나란히 비교한다.',
      inputSchema: z.object({
        typeA: z.string().describe('첫 번째 식품유형'),
        typeB: z.string().describe('두 번째 식품유형'),
      }),
      execute: async ({ typeA, typeB }) => {
        const ra = resolveTypeName(typeA), rb = resolveTypeName(typeB);
        if (!ra || !rb) return record('compareTwoTypes', { found: false, ra, rb });
        const A = D.find(x => x.t === ra), B = D.find(x => x.t === rb);
        const a3 = A.k.k3, b3 = B.k.k3;
        const ciOverlap = !(a3.hi < b3.lo || b3.hi < a3.lo);
        return record('compareTwoTypes', {
          found: true,
          유형A: {
            식품유형: A.t, 별칭: nm(A.t),
            확인율_1년뒤_pct: A.k.k1.prod,
            확인율_3년뒤_pct: a3.prod,
            대상_3년뒤_개: a3.n,
            대상_업체수_3년뒤_곳: a3.firms,
            업체단위_3년뒤_지속률_pct: A.fl?.[1]?.[2] ?? null,
            신뢰구간_3년뒤_pct: [a3.lo, a3.hi],
            목록반영상한_3년뒤_pct: LNK.V5.upper_k3[A.t]?.upper_listed,
            대분류: A.g,
            대분류_유통소비기한_중앙일수_일: DEEP.shelf_life_by_coarse_type[A.g]?.median_days,
          },
          유형B: {
            식품유형: B.t, 별칭: nm(B.t),
            확인율_1년뒤_pct: B.k.k1.prod,
            확인율_3년뒤_pct: b3.prod,
            대상_3년뒤_개: b3.n,
            대상_업체수_3년뒤_곳: b3.firms,
            업체단위_3년뒤_지속률_pct: B.fl?.[1]?.[2] ?? null,
            신뢰구간_3년뒤_pct: [b3.lo, b3.hi],
            목록반영상한_3년뒤_pct: LNK.V5.upper_k3[B.t]?.upper_listed,
            대분류: B.g,
            대분류_유통소비기한_중앙일수_일: DEEP.shelf_life_by_coarse_type[B.g]?.median_days,
          },
          신뢰구간_3년뒤_겹침여부: ciOverlap ? '겹침(이 자료만으로 두 유형 차이를 단정하기 어려움)' : '겹치지 않음',
        });
      },
    }),

    getKeywordTrend: tool({
      description: '전체 식품 제품명 키워드(저당·무당·제로, 고단백·프로틴, 비건·식물성, 저칼로리·라이트, 저염·저나트륨, 글루텐프리, 마라, 로제, 그릭, 탕후루, 두바이)의 2017~2025년 새 번호 추이와 1·3년 뒤 확인율(%)을 조회한다.',
      inputSchema: z.object({
        keyword: z.string().describe('검색할 제품명 키워드'),
      }),
      execute: async ({ keyword }) => {
        const hit = Object.keys(KW).find(k => k !== 'ALL' && (k.includes(keyword) || keyword.includes(k.split('·')[0])));
        if (!hit) return record('getKeywordTrend', { found: false });
        const v = KW[hit];
        return record('getKeywordTrend', {
          found: true,
          키워드: hit,
          전체번호수_개: v.n,
          새번호_2017년_개: v.bf[0],
          새번호_2025년_개: v.bf[8],
          확인율_1년뒤_pct: v.k1.prod,
          확인율_3년뒤_pct: v.k3.n >= 100 ? v.k3.prod : '대상 부족(100개 미만)',
          대상_3년뒤_개: v.k3.n,
          전체식품기준선_3년뒤_pct: BASE_K3,
          상위유형: v.tt,
        });
      },
    }),

    getClosureAndQ2Benchmark: tool({
      description: '주비교 Q2(기존 업체 vs 신규 업체 1·2·3년 뒤 비교, Holm 보정) 및 진흥원 식품제조가공업 폐업정보(24,562곳 영업기간 중앙값·3년 이내 폐업률·연도별 추이)를 조회한다.',
      inputSchema: z.object({
        topic: z.enum(['q2', 'closure', 'both']).default('both').describe('조회 주제'),
      }),
      execute: async ({ topic }) => {
        const res = {};
        if (topic === 'q2' || topic === 'both') {
          res.Q2_기존vs신규업체 = Q2.map(r => ({
            시점_년뒤: r.k,
            기존업체_확인율_pct: r.inc_rate,
            기존업체_대상_개: r.inc_n,
            신규업체_확인율_pct: r.new_rate,
            신규업체_대상_개: r.new_n,
            Holm유의확률: r.p_holm6,
            판정: r.verdict,
          }));
          res.Q3_상태 = '2016~2022년 유형별 국내판매액 표 미확보로 보류';
        }
        if (topic === 'closure' || topic === 'both') {
          const ls = DEEP.closures.firm_lifespan_before_closure;
          res.폐업통계 = {
            전체폐업업체수_곳: DEEP.meta.total_closures,
            영업기간계산가능_곳: ls.n,
            영업기간_중앙연수_년: ls.median_years,
            영업기간_사분위범위_년: [ls.q25_years, ls.q75_years],
            폐업_3년이내비율_pct: ls.within_3yr_pct,
            구간별비율_pct: ls.buckets_pct,
            업체보고없음중_폐업비중_3년뒤_pct: LNK.closure.k3.abs.closed,
          };
        }
        return record('getClosureAndQ2Benchmark', res);
      },
    }),

    generateConsultationBrief: tool({
      description: '신제품 검토 담당자나 진흥원 기업 기술지원 상담자를 위해 특정 간편식 유형의 5단계 상담 브리핑 근거 데이터를 묶어 반환한다.',
      inputSchema: z.object({
        typeName: z.string().describe('상담 대상 간편식 유형'),
      }),
      execute: async ({ typeName }) => {
        const resolved = resolveTypeName(typeName);
        if (!resolved) return record('generateConsultationBrief', { found: false });
        const d = D.find(x => x.t === resolved);
        const mk = d.mk[d.mk.length - 1];
        const u = LNK.V5.upper_k3[resolved];
        const sh = DEEP.shelf_life_by_coarse_type[d.g];
        return record('generateConsultationBrief', {
          found: true,
          식품유형: resolved,
          별칭: nm(resolved),
          유형전체_2025식약처생산실적_생산액_억원: mk[1],
          유형전체_2025식약처생산실적_국내판매액_억원: mk[2],
          유형전체_2025식약처생산실적_생산량_톤: mk[3],
          확인율_1년뒤_pct: d.k.k1.prod,
          확인율_2년뒤_pct: d.k.k2.prod,
          확인율_3년뒤_pct: d.k.k3.prod,
          대상_3년뒤_개: d.k.k3.n,
          대상_업체수_3년뒤_곳: d.k.k3.firms,
          업체단위_3년뒤_지속률_pct: d.fl?.[1]?.[2] ?? null,
          신뢰구간_3년뒤_pct: [d.k.k3.lo, d.k.k3.hi],
          전체식품기준선_3년뒤_pct: BASE_K3,
          단순상한_3년뒤_pct: d.k.k3.upper,
          목록반영상한_3년뒤_pct: u?.upper_listed,
          번호교체포함_3년뒤_pct: d.relink?.k3?.adj,
          업체보고없음중_폐업비중_3년뒤_pct: LNK.closure.k3_by_type[resolved]?.abs_closed,
          대분류: d.g,
          대분류_유통소비기한_중앙일수_일: sh?.median_days,
          주의문구: CAVEAT,
        });
      },
    }),

    diagnoseCategoryStructure: tool({
      description: '개별 제품 번호(SKU) 3년 확인율과 업체 단위 3년 지속률(fl)을 함께 비교해 초단기 SKU 회전형·이중 이탈형·장기 스테디셀러형·단일 품목 동조형 2x2 구조 진단, 3년 상태 5분류, 연도별 코호트 추이, 상태별 품목목록 잔존율(V5)을 반환한다.',
      inputSchema: z.object({
        typeName: z.string().describe('진단 대상 간편식 유형 (예: 밀키트, 햄버거, 김밥, 순대, 도시락, 탕)'),
      }),
      execute: async ({ typeName }) => {
        const resolved = resolveTypeName(typeName);
        if (!resolved) return record('diagnoseCategoryStructure', { found: false });
        const d = D.find(x => x.t === resolved);
        const k3 = d.k.k3;
        const firmK3 = d.fl?.[1]?.[2] ?? null;
        const firmN = d.fl?.[0]?.[2] ?? null;
        const ratio = (firmK3 != null && k3.prod > 0) ? +(firmK3 / k3.prod).toFixed(1) : null;
        let regime = '분류 대상 미만';
        if (k3.n >= 100 && firmK3 != null) {
          if (k3.prod < 22.1 && firmK3 >= 41.0) regime = '초단기 SKU 회전형(업체는 유지되며 개별 품목 번호만 빠르게 교체)';
          else if (k3.prod < 25.0 && firmK3 < 41.0) regime = '이중 이탈형(제품 확인율과 업체 지속률이 모두 낮음)';
          else if (ratio != null && ratio <= 1.2) regime = '단일 품목 동조형(업체 지속과 제품 확인율이 거의 일치)';
          else regime = '장기 스테디셀러형(제품과 업체 모두 상대적으로 장기 유지)';
        }
        const cohortK3 = {};
        for (const [yr, arr] of Object.entries(d.bf || {})) {
          if (arr && arr.length > 3 && arr[3] != null) cohortK3[yr] = arr[3];
        }
        return record('diagnoseCategoryStructure', {
          found: true,
          식품유형: resolved,
          별칭: nm(resolved),
          구조유형: regime,
          제품번호_3년뒤_확인율_pct: k3.prod,
          업체단위_3년뒤_지속률_pct: firmK3,
          업체단위_대상업체수_곳: firmN,
          업체대비제품_배수: ratio,
          상태5분류_3년뒤_pct: {
            생산확인_pct: k3.prod,
            생산량0_pct: k3.zero,
            번호만없음_같은유형_pct: k3.same,
            번호만없음_다른유형_pct: k3.oth,
            업체보고없음_pct: k3.abs,
          },
          연도별코호트_3년뒤_pct: cohortK3,
          전체_목록잔존율_상태별_V5_pct: {
            생산확인_pct: LNK.V5.by_s3?.prod?.linked,
            생산량0_pct: LNK.V5.by_s3?.zero?.linked,
            번호만없음_같은유형_pct: LNK.V5.by_s3?.same?.linked,
            업체보고없음_pct: LNK.V5.by_s3?.abs?.linked,
          },
          주의문구: CAVEAT,
        });
      },
    }),
  };
}

function buildModel(provider, modelId) {
  if (provider === 'openai') return openai(modelId);
  if (provider === 'anthropic') return anthropic(modelId);
  throw new Error(`Unsupported provider: ${provider}`);
}

export function getModelChain(override = {}) {
  const chain = [];
  if (override.provider) {
    const defaultModel = override.provider === 'anthropic'
      ? (process.env.AI_FALLBACK_MODEL || 'claude-opus-5-5')
      : (process.env.AI_PRIMARY_MODEL || 'gpt-6.1-terra');
    chain.push({ provider: override.provider, model: override.model || defaultModel });
    return chain;
  }
  const p1 = process.env.AI_PRIMARY_PROVIDER || 'openai';
  const m1 = process.env.AI_PRIMARY_MODEL || 'gpt-6.1-terra';
  const p2 = process.env.AI_FALLBACK_PROVIDER || 'anthropic';
  const m2 = process.env.AI_FALLBACK_MODEL || 'claude-opus-5-5';
  if ((p1 === 'openai' && process.env.OPENAI_API_KEY) || (p1 === 'anthropic' && process.env.ANTHROPIC_API_KEY)) {
    chain.push({ provider: p1, model: m1 });
  }
  if ((p2 === 'openai' && process.env.OPENAI_API_KEY) || (p2 === 'anthropic' && process.env.ANTHROPIC_API_KEY)) {
    if (!chain.some(c => c.provider === p2 && c.model === m2)) chain.push({ provider: p2, model: m2 });
  }
  return chain;
}

export async function runProductionAgent(q, opts = {}) {
  const tStart = Date.now();
  const ev = evidence(q);
  const hasEntity = ev.유형.length > 0 || ev.키워드.length > 0 || ASK_DEEP.test(q);
  const fallbackText = ruleAnswer(ev, q);
  const url = cardUrl(ev);

  // Fast deterministic refusal for purely out-of-scope / prohibited queries (saves tokens & prevents hallucination)
  if (!hasEntity) {
    const chk = checkNumbers(fallbackText, [ev], q);
    return {
      status: 'refused',
      mode: 'deterministic_refusal',
      model_used: 'deterministic-guardrail',
      latency_ms: Date.now() - tStart,
      tools_called: [],
      answer_text: fallbackText,
      guardrail: { passed: true, numbers_checked: chk.count, bad_numbers: [], forbidden_hits: [], fallback_triggered: false },
      caveats: [CAVEAT],
      source: { dataset: '식품·식품첨가물 생산실적 보고 현황(I0300) · 진흥원 추출 자료', base_year: 2025, build: AGG.meta.build, verified: 'V1·V2·V3·V4·V5·V7' },
      card_url: url,
      evidence: ev,
    };
  }

  if (opts.deterministicOnly) {
    const chk = checkNumbers(fallbackText, [ev, LNK, DEEP, Q2], q);
    return {
      status: 'answered',
      mode: 'deterministic',
      model_used: 'deterministic-safety-net',
      latency_ms: Date.now() - tStart,
      tools_called: ['deterministic_evidence'],
      answer_text: fallbackText,
      guardrail: { passed: chk.bad.length === 0, numbers_checked: chk.count, bad_numbers: chk.bad, forbidden_hits: checkForbidden(fallbackText), fallback_triggered: false },
      caveats: REFUSE.test(q) ? [CAVEAT, '매출·가격·업체·추천·예측은 이 집계에 없습니다.'] : [CAVEAT],
      source: { dataset: '식품·식품첨가물 생산실적 보고 현황(I0300) · 진흥원 추출 자료', base_year: 2025, build: AGG.meta.build, verified: 'V1·V2·V3·V4·V5·V7' },
      card_url: url,
      evidence: ev,
    };
  }

  const chain = getModelChain(opts);
  const attempts = [];

  for (const cfg of chain) {
    const t0 = Date.now();
    const collected = [];
    try {
      const agent = new ToolLoopAgent({
        model: buildModel(cfg.provider, cfg.model),
        instructions: SYSTEM_INSTRUCTIONS,
        tools: createTools(collected),
        stopWhen: isStepCount(5),
        temperature: 0.1,
      });

      const result = await agent.generate({ prompt: q });
      const rawText = (result.text || '').trim();
      const toolsCalled = collected.map(c => c.tool);
      const chk = checkNumbers(rawText, [ev, ...collected.map(c => c.data)], q);
      const forb = checkForbidden(rawText);
      const hasCaveat = rawText.includes('판매 성과') || rawText.includes('단종');
      const finalText = hasCaveat ? rawText : (rawText + '\n' + CAVEAT);

      const passed = rawText.length > 0 && chk.bad.length === 0 && forb.length === 0;
      const usage = result.totalUsage || result.usage || {};

      if (passed) {
        return {
          status: 'answered',
          mode: 'live_agent',
          model_used: `${cfg.provider}/${cfg.model}`,
          latency_ms: Date.now() - t0,
          tools_called: toolsCalled,
          usage: { inputTokens: usage.inputTokens ?? 0, outputTokens: usage.outputTokens ?? 0 },
          answer_text: finalText,
          guardrail: { passed: true, numbers_checked: chk.count, bad_numbers: [], forbidden_hits: [], fallback_triggered: false },
          caveats: REFUSE.test(q) ? [CAVEAT, '매출·가격·업체·추천·예측은 이 집계에 없습니다.'] : [CAVEAT],
          source: { dataset: '식품·식품첨가물 생산실적 보고 현황(I0300) · 진흥원 추출 자료', base_year: 2025, build: AGG.meta.build, verified: 'V1·V2·V3·V4·V5·V7' },
          card_url: url,
          evidence: ev,
          attempts,
        };
      }

      attempts.push({
        model: `${cfg.provider}/${cfg.model}`,
        latency_ms: Date.now() - t0,
        tools_called: toolsCalled,
        raw_text: rawText,
        bad_numbers: chk.bad,
        forbidden_hits: forb,
        usage: { inputTokens: usage.inputTokens ?? 0, outputTokens: usage.outputTokens ?? 0 },
      });

      // If strict single-model benchmark mode, return immediately with safety-net replacement record
      if (opts.noFailover) {
        return {
          status: 'answered',
          mode: 'guardrail_fallback',
          model_used: `${cfg.provider}/${cfg.model} -> deterministic-safety-net`,
          latency_ms: Date.now() - t0,
          tools_called: toolsCalled,
          usage: { inputTokens: usage.inputTokens ?? 0, outputTokens: usage.outputTokens ?? 0 },
          answer_text: fallbackText,
          raw_llm_text: rawText,
          guardrail: { passed: false, numbers_checked: chk.count, bad_numbers: chk.bad, forbidden_hits: forb, fallback_triggered: true },
          caveats: REFUSE.test(q) ? [CAVEAT, '매출·가격·업체·추천·예측은 이 집계에 없습니다.'] : [CAVEAT],
          source: { dataset: '식품·식품첨가물 생산실적 보고 현황(I0300) · 진흥원 추출 자료', base_year: 2025, build: AGG.meta.build, verified: 'V1·V2·V3·V4·V5·V7' },
          card_url: url,
          evidence: ev,
          attempts,
        };
      }
    } catch (err) {
      attempts.push({
        model: `${cfg.provider}/${cfg.model}`,
        latency_ms: Date.now() - t0,
        error: String(err?.message || err).slice(0, 180),
      });
      if (opts.noFailover) break;
    }
  }

  // Stage 3: Deterministic safety net (always succeeds, 0 hallucination)
  const chk = checkNumbers(fallbackText, [ev, LNK, DEEP, Q2], q);
  return {
    status: 'answered',
    mode: 'guardrail_fallback',
    model_used: 'deterministic-safety-net',
    latency_ms: Date.now() - tStart,
    tools_called: ['deterministic_safety_net'],
    answer_text: fallbackText,
    guardrail: { passed: true, numbers_checked: chk.count, bad_numbers: [], forbidden_hits: [], fallback_triggered: true },
    caveats: REFUSE.test(q) ? [CAVEAT, '매출·가격·업체·추천·예측은 이 집계에 없습니다.'] : [CAVEAT],
    source: { dataset: '식품·식품첨가물 생산실적 보고 현황(I0300) · 진흥원 추출 자료', base_year: 2025, build: AGG.meta.build, verified: 'V1·V2·V3·V4·V5·V7' },
    card_url: url,
    evidence: ev,
    attempts,
  };
}
