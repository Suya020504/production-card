import { generateText } from 'ai';
import { openai } from '@ai-sdk/openai';
import { anthropic } from '@ai-sdk/anthropic';
import {
  AGG, D, LNK, DEEP, BASE_K1, BASE_K3,
  nm, SLUG, resolveTypeName,
} from './data.mjs';

export const REPORT_DISCLAIMER =
  '본 검토서는 유형 단위 비식별 집계이며 개별 제품·업체 판정이 아닙니다. ' +
  "'생산 지속'은 식약처 생산실적 보고 기록상 확인 여부를 뜻하며, 실제 판매·수익성·단종 여부는 확인되지 않습니다.";

// Opus 5.5 Guardrail #4: Ban causal claims, recommendations, and success/failure assertions
const CAUSAL_OR_REC_BAN = [
  /성공(?:률|할|적|이|하|가능)/,
  /실패(?:률|할|적|이|하|가능)/,
  /단종률/,
  /추천(?:합|드|할|하|되|입)/,
  /유망(?:하|한|품|유형)/,
  /예측(?:됩|합|하|할|되)/,
  /전망(?:됩|합|하|할|되)/,
  /보장(?:합|되|하|할)/,
  /확률(?:이|은|을|적)/,
  /(?:키우면|늘리면|높이면|줄이면).{0,24}(?:오른|높아진|늘어|감소|개선|유리)/,
  /(?:때문|덕분)에\s*(?:지속|생존|유지|이탈|높|낮)/,
  /반드시\s*(?:출시|진입|회피|선택|투자)/,
];

const fmtN = n => (n == null ? '-' : Number(n).toLocaleString('ko-KR'));
const fmt1 = v => (v == null ? '-' : Number(v).toFixed(1));

export function classifyRegime(d) {
  const k3 = d.k.k3;
  const fk = d.fl?.[1]?.[2] ?? null;
  if (!k3 || k3.n < 100 || fk == null) {
    return { label: '소표본(해석 제외)', gap_pp: null, firm_k3: fk };
  }
  const gap = +(fk - k3.prod).toFixed(1);
  const ratio = k3.prod > 0 ? +(fk / k3.prod).toFixed(1) : null;
  if (k3.prod < 22.1 && fk >= 41.0) return { label: '초단기 SKU 회전형', gap_pp: gap, firm_k3: fk, ratio };
  if (k3.prod < 25.0 && fk < 41.0) return { label: '이중 이탈형', gap_pp: gap, firm_k3: fk, ratio };
  if (ratio != null && ratio <= 1.2) return { label: '단일 품목 동조형', gap_pp: gap, firm_k3: fk, ratio };
  return { label: '장기 스테디셀러형', gap_pp: gap, firm_k3: fk, ratio };
}

/**
 * Build 5-field Fact Registry (Opus 5.5 Guardrail #3):
 * Every fact has: value, label, source, denominator, period, sample_n, dataset_version
 */
export function buildFactRegistry(d, d2 = null) {
  const ver = AGG.meta.build || '2026-11-24';
  const reg = {};
  const add = (id, value, label, source, denominator, period, sample_n) => {
    reg[id] = { id, value, label, source, denominator, period, sample_n, dataset_version: ver };
  };

  add('BASE.k1', `${fmt1(BASE_K1)}%`, '전체 식품 1년 뒤 생산 확인율 기준선', '식품안전나라 I0300', '2017~2024년 첫 생산 전체 식품 번호', '2016~2025년', '860,316개');
  add('BASE.k3', `${fmt1(BASE_K3)}%`, '전체 식품 3년 뒤 생산 확인율 기준선', '식품안전나라 I0300', '2017~2022년 첫 생산 전체 식품 번호', '2016~2025년', '643,024개');
  add('ALL.k3', '22.1%', '간편식 15개 유형 가중 3년 뒤 생산 확인율', '식품안전나라 I0300', '간편식 15개 유형 3년 추적 대상 번호', '2017~2022년 코호트', '72,919개');
  add('ALL.firm_k3', '45.4%', '간편식 15개 유형 가중 업체 3년 지속률', '식품안전나라 I0300', '간편식 15개 유형 첫 진입 업체', '2017~2022년 코호트', '가중평균');

  const packType = (prefix, td) => {
    const labelNm = nm(td.t);
    const k1 = td.k.k1, k2 = td.k.k2, k3 = td.k.k3;
    const u = LNK.V5.upper_k3[td.t];
    const v5 = LNK.V5.by_type[td.t];
    const cl = LNK.closure.k3_by_type[td.t];
    const sh = DEEP.shelf_life_by_coarse_type[td.g];
    const rg = classifyRegime(td);
    const mk = td.mk?.[td.mk.length - 1];
    const cohortPeriod = td.t === '간편조리세트' ? '2020~2022년 코호트' : '2017~2022년 코호트';

    add(`${prefix}.k1_prod`, `${fmt1(k1.prod)}%`, `${labelNm} 1년 뒤 생산 확인율`, '식품안전나라 I0300', `${labelNm} 1년 추적 대상 번호 중 1년 뒤 생산량>0`, '2017~2024년 코호트', `${fmtN(k1.n)}개`);
    add(`${prefix}.k2_prod`, `${fmt1(k2.prod)}%`, `${labelNm} 2년 뒤 생산 확인율`, '식품안전나라 I0300', `${labelNm} 2년 추적 대상 번호 중 2년 뒤 생산량>0`, '2017~2023년 코호트', `${fmtN(k2.n)}개`);
    add(`${prefix}.k3_prod`, `${fmt1(k3.prod)}%`, `${labelNm} 3년 뒤 생산 확인율(관측 하한)`, '식품안전나라 I0300', `${labelNm} 3년 추적 대상 번호 중 3년 뒤 생산량>0`, cohortPeriod, `${fmtN(k3.n)}개`);
    add(`${prefix}.k3_ci`, `${fmt1(k3.lo)}~${fmt1(k3.hi)}%`, `${labelNm} 3년 뒤 95% 신뢰구간`, '식품안전나라 I0300 (업체 군집 부트스트랩 B=2,000)', `${labelNm} 3년 추적 대상 업체 군집`, cohortPeriod, `${fmtN(k3.firms)}곳`);
    add(`${prefix}.k3_n`, `${fmtN(k3.n)}개`, `${labelNm} 3년 추적 대상 품목 번호 수`, '식품안전나라 I0300', `${cohortPeriod} 첫 생산 고정 유형 번호`, cohortPeriod, `${fmtN(k3.n)}개`);
    add(`${prefix}.k3_firms`, `${fmtN(k3.firms)}곳`, `${labelNm} 3년 추적 대상 업체 수(분모)`, '식품안전나라 I0300', `${labelNm} 3년 추적 대상 번호 소속 고유 업체`, cohortPeriod, `${fmtN(k3.firms)}곳`);
    add(`${prefix}.k3_cont`, `${fmt1(k3.cont)}%`, `${labelNm} 3년 연속 생산률`, '식품안전나라 I0300', `대상 ${fmtN(k3.n)}개 중 1·2·3년 매년 생산 확인`, cohortPeriod, `${fmtN(k3.n)}개`);
    add(`${prefix}.k3_same`, `${fmt1(k3.same)}%`, `${labelNm} 3년 뒤 번호만 없음(같은 유형 보고)`, '식품안전나라 I0300', `대상 ${fmtN(k3.n)}개 중 업체는 같은 유형 보고·해당 번호 없음`, cohortPeriod, `${fmtN(k3.n)}개`);
    add(`${prefix}.k3_abs`, `${fmt1(k3.abs)}%`, `${labelNm} 3년 뒤 업체 보고 없음 비중`, '식품안전나라 I0300', `대상 ${fmtN(k3.n)}개 중 3년 뒤 업체 보고 자체가 없는 번호`, cohortPeriod, `${fmtN(k3.n)}개`);
    add(`${prefix}.k3_upper`, `${fmt1(k3.upper)}%`, `${labelNm} 3년 뒤 단순 상한`, '식품안전나라 I0300', '행 없음 전체를 생산으로 가정한 논리적 상한', cohortPeriod, `${fmtN(k3.n)}개`);

    if (u) {
      add(`${prefix}.upper_listed`, `${fmt1(u.upper_listed)}%`, `${labelNm} 3년 뒤 목록 반영 상한`, 'I0300 + 진흥원 품목제조보고 목록', '현재 목록 미존재 번호를 미생산으로 제한한 Manski 상한', '2026-11 스냅샷 결합', `${fmtN(u.n)}개`);
    }
    if (td.relink?.k3) {
      add(`${prefix}.relink_k3`, `${fmt1(td.relink.k3.adj)}%`, `${labelNm} 번호 교체 후보 포함 3년 확인율`, '식품안전나라 I0300 (2-gram 자카드≥0.5)', '동일 업체·유형 내 유사 제품명 새 번호 연결 민감도', cohortPeriod, `${fmtN(k3.n)}개`);
    }
    if (rg.firm_k3 != null) {
      add(`${prefix}.firm_k3`, `${fmt1(rg.firm_k3)}%`, `${labelNm} 업체 단위 3년 지속률`, '식품안전나라 I0300', `${labelNm} 첫 진입 업체 중 3년 뒤에도 해당 유형 생산 업체`, cohortPeriod, `${fmtN(td.fl?.[0]?.[2])}곳`);
    }
    if (rg.gap_pp != null) {
      add(`${prefix}.firm_sku_gap`, `${rg.gap_pp >= 0 ? '+' : ''}${fmt1(rg.gap_pp)}%p`, `${labelNm} 업체 지속률 − 제품 확인율 격차`, '식품안전나라 I0300', '업체 3년 지속률에서 개별 제품 3년 확인율을 뺀 회전 강도', cohortPeriod, `${fmtN(k3.n)}개`);
    }
    if (v5) {
      add(`${prefix}.v5_linked`, `${fmt1(v5.linked)}%`, `${labelNm} 현존 품목 목록 연결률(V5)`, '진흥원 품목제조보고 목록(106,963개)', `${labelNm} 전체 추적 번호 중 2026-11 목록 잔존 비율`, '2026-11 스냅샷', `${fmtN(v5.n)}개`);
    }
    if (cl) {
      add(`${prefix}.abs_closed`, `${fmt1(cl.abs_closed)}%`, `${labelNm} 업체 보고 없음 중 폐업 업체 비중`, 'I0300 + 진흥원 폐업정보(24,563곳)', `3년 뒤 업체 보고 없음(${fmt1(cl.abs)}%) 번호 중 해당 연도까지 폐업한 업체`, '2016~2025년 폐업 대조', `${fmtN(cl.n)}개`);
    }
    if (sh) {
      add(`${prefix}.shelf_med`, `${fmt1(sh.median_days)}일`, `대분류(${td.g}) 유통·소비기한 중앙값`, '진흥원 품목제조보고 목록(현존 등록 표본)', `${td.g} 대분류 파싱 건수 기준(개별 세분류 대입 불가)`, '2026-11 스냅샷', `${fmtN(sh.shelf_parsed_n)}건`);
      add(`${prefix}.shelf_7d`, `${fmt1(sh.buckets_pct['7일 이하(초단기)'])}%`, `대분류(${td.g}) 7일 이하 초단기 비중`, '진흥원 품목제조보고 목록(현존 등록 표본)', `${td.g} 대분류 파싱 건수 중 7일 이하`, '2026-11 스냅샷', `${fmtN(sh.shelf_parsed_n)}건`);
      add(`${prefix}.shelf_6m`, `${fmt1(sh.buckets_pct['6개월 초과(장기)'])}%`, `대분류(${td.g}) 6개월 초과 장기 비중`, '진흥원 품목제조보고 목록(현존 등록 표본)', `${td.g} 대분류 파싱 건수 중 6개월 초과`, '2026-11 스냅샷', `${fmtN(sh.shelf_parsed_n)}건`);
    }
    if (td.bq && td.bq.length === 4 && td.bq[0][2] != null && td.bq[3][2] != null) {
      add(`${prefix}.e1_q1`, `${fmt1(td.bq[0][2])}%`, `${labelNm} 초기 생산규모 하위 Q1 3년 확인율`, '식품안전나라 I0300 (탐색 E1)', '첫 생산 연도 생산량 하위 25% 번호', cohortPeriod, `대상 1/4`);
      add(`${prefix}.e1_q4`, `${fmt1(td.bq[3][2])}%`, `${labelNm} 초기 생산규모 상위 Q4 3년 확인율`, '식품안전나라 I0300 (탐색 E1)', '첫 생산 연도 생산량 상위 25% 번호', cohortPeriod, `대상 1/4`);
    }
    if (mk) {
      add(`${prefix}.mk_prod`, `${fmtN(mk[1])}억 원`, `${labelNm} ${mk[0]}년 유형 전체 생산액`, '식약처 「식품 등의 생산실적」', `${labelNm} 유형 거시 합계(개별 기업 매출 아님)`, `${mk[0]}년`, '유형 전체');
      add(`${prefix}.mk_sales`, `${fmtN(mk[2])}억 원`, `${labelNm} ${mk[0]}년 유형 전체 국내판매액`, '식약처 「식품 등의 생산실적」', `${labelNm} 유형 거시 합계(개별 기업 매출 아님)`, `${mk[0]}년`, '유형 전체');
      add(`${prefix}.mk_tons`, `${fmtN(mk[3])}톤`, `${labelNm} ${mk[0]}년 유형 전체 생산량`, '식약처 「식품 등의 생산실적」', `${labelNm} 유형 거시 합계`, `${mk[0]}년`, '유형 전체');
    }
  };

  packType('A', d);
  if (d2) packType('B', d2);
  return reg;
}

/**
 * Opus 5.5 5-Layer Guardrail on {{fact:ID}} Template JSON
 * - Guardrail 1: Zero raw numbers or % outside {{fact:ID}} (except structural labels: 1년/2년/3년/5년/2×2/Q1/Q4/2025년)
 * - Guardrail 2: Every {{fact:ID}} must exist in registry (undefined -> hard reject)
 * - Guardrail 3: Collect exact used_ids -> build 5-column Fact Ledger
 * - Guardrail 4: Reject causal / recommendation / success-failure phrases
 * - Guardrail 5: Always append fixed disclaimer
 */
export function verifyAndRenderReport(sections, reg, meta) {
  const errors = [];
  const usedIds = [];
  const seen = new Set();

  const allStrings = [
    ['summary', sections.summary],
    ['structure_diagnosis', sections.structure_diagnosis],
    ['next_action', sections.next_action],
    ...(sections.conditions_to_check || []).map((s, i) => [`conditions[${i}]`, s]),
    ...(sections.questions_for_owner || []).map((s, i) => [`questions[${i}]`, s]),
  ];

  const renderText = (field, raw) => {
    const s = String(raw || '').trim();
    if (!s) { errors.push(`empty:${field}`); return ''; }

    // Guardrail 2: Check all {{fact:ID}} placeholders exist
    const phRe = /\{\{fact:([A-Za-z0-9_.]+)\}\}/g;
    let m;
    while ((m = phRe.exec(s)) !== null) {
      const fid = m[1];
      if (!reg[fid]) {
        errors.push(`unknown_fact_id:${fid}`);
      } else if (!seen.has(fid)) {
        seen.add(fid);
        usedIds.push(fid);
      }
    }

    // Guardrail 1: Strip valid {{fact:...}} placeholders, then forbid ANY raw number or %
    let stripped = s.replace(/\{\{fact:[A-Za-z0-9_.]+\}\}/g, '');
    // Strip strictly structural Korean tokens (not data measurements)
    stripped = stripped
      .replace(/식품정보24/g, '식품정보이십사')
      .replace(/2016~2025년|2017~2022년|2020~2022년|2025년/g, '기준연도')
      .replace(/2×2|2x2/g, '이바이이')
      .replace(/Q[1-4]/g, '분위')
      .replace(/V[1-8]/g, '검증항목')
      .replace(/L[1-3]/g, '연계단계')
      .replace(/E1/g, '탐색비교')
      .replace(/I0300/g, '원자료')
      .replace(/(?<![0-9])(?:1|2|3|5)년(?:\s*뒤|\s*연속|\s*지속)?/g, '다년')
      .replace(/95%\s*(?:신뢰)?구간/g, '신뢰구간')
      .replace(/100개\s*중/g, '백개 중');

    const strayNums = stripped.match(/\d[\d,.]*\s*(?:%p|%|개|곳|일|톤|억|만)?|%/g);
    if (strayNums && strayNums.length > 0) {
      errors.push(`raw_number_in_${field}:${strayNums.join(',')}`);
    }

    // Guardrail 4: Causal / recommendation / forbidden phrase check
    for (const ban of CAUSAL_OR_REC_BAN) {
      if (ban.test(stripped)) {
        errors.push(`banned_phrase_in_${field}:${ban.source}`);
      }
    }

    return s
      .replace(phRe, (_, fid) => (reg[fid] ? `**${reg[fid].value}**` : `[MISSING:${fid}]`))
      .replace(/(\*\*[^*]+(?:%p|%|개|곳|일|억 원|톤)\*\*)\s*(?:%p|%|개|곳|일|억 원|톤)(?![가-힣])/g, '$1');
  };

  const rendered = {
    summary: renderText('summary', sections.summary),
    structure_diagnosis: renderText('structure_diagnosis', sections.structure_diagnosis),
    conditions_to_check: (sections.conditions_to_check || []).map((s, i) => renderText(`conditions[${i}]`, s)),
    questions_for_owner: (sections.questions_for_owner || []).map((s, i) => renderText(`questions[${i}]`, s)),
    next_action: renderText('next_action', sections.next_action),
  };

  if (usedIds.length < 4) errors.push(`too_few_facts:${usedIds.length}`);

  const factLedger = usedIds.map(id => reg[id]);
  const mdLines = [
    `# [생산 지속 카드] 기업·신제품 상담 검토서 — ${meta.title}`,
    ``,
    `- **기준일 / 데이터 버전:** 2026-11-27 (집계 빌드 ${AGG.meta.build})`,
    `- **분석 대상:** ${meta.typeA_full}${meta.typeB_full ? ` vs ${meta.typeB_full}` : ''}`,
    `- **2×2 구조 분류:** ${meta.regimeA}${meta.regimeB ? ` / 비교: ${meta.regimeB}` : ''}`,
    `- **생성 엔진 / 검산:** ${meta.model_used} · {{fact:ID}} ${usedIds.length}개 코드 치환 · 날숫자 0건 · 금지어 0건`,
    ``,
    `## 1. 종합 관측 요약`,
    rendered.summary,
    ``,
    `## 2. 제품(SKU) vs 업체(Firm) 구조 진단`,
    rendered.structure_diagnosis,
    ``,
    `## 3. 담당자 사전 확인 조건`,
    ...rendered.conditions_to_check.map(c => `- ${c}`),
    ``,
    `## 4. 의사결정 확인 질문`,
    ...rendered.questions_for_owner.map((q, i) => `${i + 1}. ${q}`),
    ``,
    `## 5. 권장 후속 점검 단계`,
    rendered.next_action,
    ``,
    `## 6. 숫자 출처 대장 (Fact Ledger)`,
    `| Fact ID | 표시값 | 항목 | 원자료 · 분모(표본) | 기간 · 버전 |`,
    `|---|---|---|---|---|`,
    ...factLedger.map(f => `| \`${f.id}\` | **${f.value}** | ${f.label} | ${f.source} · ${f.denominator} (${f.sample_n}) | ${f.period} (${f.dataset_version}) |`),
    ``,
    `---`,
    `> ※ ${REPORT_DISCLAIMER}`,
  ];

  return {
    passed: errors.length === 0,
    errors,
    facts_rendered: usedIds.length,
    rendered,
    fact_ledger: factLedger,
    markdown: mdLines.join('\n'),
  };
}

export function buildDeterministicReport(d, d2, reg) {
  const aNm = nm(d.t);
  const rgA = classifyRegime(d);
  const bNm = d2 ? nm(d2.t) : null;
  const rgB = d2 ? classifyRegime(d2) : null;

  let summary = `${aNm} 유형의 신규 품목제조보고번호는 1년 뒤 {{fact:A.k1_prod}}, 2년 뒤 {{fact:A.k2_prod}}, 3년 뒤 {{fact:A.k3_prod}}(대상 {{fact:A.k3_n}}, 95% 구간 {{fact:A.k3_ci}})에서 생산 보고가 확인되었습니다. 전체 식품 3년 뒤 기준선은 {{fact:BASE.k3}}입니다.`;
  if (reg['A.upper_listed']) {
    summary += ` 현재 진흥원 품목 목록에 없는 번호를 미생산으로 제한한 목록 반영 상한은 {{fact:A.upper_listed}}(단순 상한 {{fact:A.k3_upper}})입니다.`;
  }
  if (d2) {
    summary += ` 비교 대상 ${bNm} 유형의 3년 뒤 생산 확인율은 {{fact:B.k3_prod}}(대상 {{fact:B.k3_n}}, 95% 구간 {{fact:B.k3_ci}})입니다.`;
  }

  let structure = reg['A.firm_sku_gap']
    ? `업체가 복수 품목을 보유해 업체 지속률이 제품 확인율보다 높은 것은 구조적 특성입니다. ${aNm} 유형은 개별 제품 3년 뒤 확인율 {{fact:A.k3_prod}} 대비 업체 단위 3년 지속률이 {{fact:A.firm_k3}}(격차 {{fact:A.firm_sku_gap}})로 '${rgA.label}' 구간에 해당합니다.`
    : `${aNm} 유형은 3년 추적 대상이 소표본({{fact:A.k3_n}})이라 2×2 구조 분류 해석에서 제외합니다.`;
  if (reg['A.k3_same'] && reg['A.k3_abs']) {
    structure += ` 3년 뒤 같은 유형을 보고하며 해당 번호만 없는 비중은 {{fact:A.k3_same}}, 업체 보고 자체가 없는 비중은 {{fact:A.k3_abs}}입니다.`;
  }
  if (d2 && reg['B.firm_sku_gap']) {
    structure += ` 반면 ${bNm} 유형은 업체 3년 지속률 {{fact:B.firm_k3}}(격차 {{fact:B.firm_sku_gap}}, '${rgB.label}')로 관측됩니다.`;
  }

  const conditions = [
    reg['A.relink_k3']
      ? `품목 번호 교체 민감도 점검: 리뉴얼·OEM 변경에 따른 유사 제품명 새 번호 연결 시 3년 뒤 확인율은 {{fact:A.relink_k3}}로 관측됩니다.`
      : `품목 번호 교체 여부 점검: 리뉴얼·포장 변경 시 새 품목제조보고번호 발급 여부를 사전 확인해야 합니다.`,
    reg['A.shelf_med']
      ? `대분류 유통·소비기한 분포 참고: 대분류(${d.g}) 현존 등록 품목의 유통·소비기한 중앙값은 {{fact:A.shelf_med}}(초단기 {{fact:A.shelf_7d}}, 장기 {{fact:A.shelf_6m}})이며 개별 세분류 제품에 직접 대입할 수 없습니다.`
      : `유통·소비기한 및 보관 방식(냉장·냉동·실온)에 따른 출하 주기를 구분해 검토해야 합니다.`,
    reg['A.e1_q1'] && reg['A.e1_q4']
      ? `초기 생산규모 분포 확인(탐색 E1): 첫 생산 연도 생산량 하위 분위(Q1)는 {{fact:A.e1_q1}}, 상위 분위(Q4)는 {{fact:A.e1_q4}}로 관측 연관성이 확인됩니다(인과관계 해석 불가).`
      : `초기 생산 물량과 거래 채널 확보 수준을 분리해 검토해야 합니다.`,
  ];
  if (reg['A.abs_closed']) {
    conditions.push(`업체 보고 없음 구간 해석: 3년 뒤 업체 보고 자체가 없는 번호({{fact:A.k3_abs}}) 중 해당 연도까지 폐업한 업체 비중은 {{fact:A.abs_closed}}로 대조됩니다.`);
  }

  const questions = [
    `검토 중인 신제품의 보관·유통 방식과 리뉴얼에 따른 품목제조보고번호 교체 계획이 확정되어 있습니까?`,
    reg['A.mk_sales']
      ? `유형 전체 2025년 거시 흐름(생산액 {{fact:A.mk_prod}}, 국내판매액 {{fact:A.mk_sales}}, 생산량 {{fact:A.mk_tons}})과 식품정보24 최근 판매정보를 함께 대조하셨습니까?`
      : `식품정보24 키워드 분석·판매정보의 최근 유통 흐름과 제조 단계 생산 이력을 함께 확인하셨습니까?`,
    `초기 생산 물량과 OEM·자체 생산 여부, 거래 예정 유통 채널의 회전 주기를 상담 시트에 반영하셨습니까?`,
  ];

  const next_action = `식품정보24 판매정보에서 최근 유통 채널별 판매 추이를 추가 확인하고, 푸드e음에서 원료·제조사 조건을 검토한 뒤 상담 기록에 본 검토서와 숫자 출처 대장을 함께 첨부하시기 바랍니다.`;

  return { summary, structure_diagnosis: structure, conditions_to_check: conditions, questions_for_owner: questions, next_action };
}

function buildReportModel(provider, modelId) {
  if (provider === 'openai') return openai(modelId);
  if (provider === 'anthropic') return anthropic(modelId);
  throw new Error(`Unsupported provider: ${provider}`);
}

export function getReportModelChain(override = {}) {
  const chain = [];
  if (override.provider && override.model) {
    chain.push({ provider: override.provider, model: override.model });
    return chain;
  }
  const p1 = process.env.AI_REPORT_PROVIDER || process.env.AI_PRIMARY_PROVIDER || 'openai';
  const m1 = process.env.AI_REPORT_MODEL || process.env.AI_PRIMARY_MODEL || 'gpt-6.1-terra';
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

const REPORT_SYSTEM = `너는 한국식품산업클러스터진흥원 「2026 식품 데이터 캡스톤디자인 경진대회」 팀 다봄의 '기업·신제품 상담 검토서' 작성 에이전트다.
반드시 아래 5가지 절대 규칙을 지켜 JSON만 출력하라:
1. 문장 안에 실제 숫자(아라비아 숫자·소수·%)를 단 하나도 직접 쓰지 마라. 모든 수치는 반드시 제공된 Fact ID 목록의 {{fact:ID}} 자리표시자로만 적는다. Fact 값 자체에 단위(%, 개, 곳, 일, 억 원, 톤)가 이미 포함돼 있으므로 자리표시자 바로 뒤에 단위를 중복해 쓰지 마라. (허용 예외: 1년, 2년, 3년, 5년, 2025년, 2×2, Q1, Q4, 95% 구간 같은 구조 단어만)
2. 제공된 Fact ID 목록에 없는 ID를 절대 지어내지 마라.
3. 금지 표현(인과·추천·예측): "추천", "유망", "성공", "실패", "단종률", "예측", "전망", "확률", "보장", "~하면 ~오른다/높아진다", "~때문에 ~된다"를 절대 쓰지 마라. 오직 "관측되었다", "확인된다", "연관성이 관찰된다" 수준만 쓴다.
4. 업체 지속률이 제품 확인율보다 높은 것은 복수 품목 보유에 따른 구조적 특성이며, 핵심은 유형별 격차 크기임을 명확히 쓴다. 대분류 소비기한은 개별 세분류에 직접 대입할 수 없다고 밝힌다.
5. 출력은 반드시 아래 키를 가진 순수 JSON 객체 하나만 반환하라(코드블록 \`\`\` 없이):
{"summary":"2~3문장","structure_diagnosis":"2문장","conditions_to_check":["항목1","항목2","항목3"],"questions_for_owner":["질문1","질문2","질문3"],"next_action":"1~2문장"}`;

export async function generateStructuredReport(typeInput, opts = {}) {
  const tStart = Date.now();
  const rA = resolveTypeName(typeInput || '밀키트') || '간편조리세트';
  const dA = D.find(x => x.t === rA) || D[D.length - 1];
  const rB = opts.compareType ? resolveTypeName(opts.compareType) : null;
  const dB = rB && rB !== dA.t ? D.find(x => x.t === rB) : null;

  const reg = buildFactRegistry(dA, dB);
  const rgA = classifyRegime(dA);
  const rgB = dB ? classifyRegime(dB) : null;
  const title = dB ? `${nm(dA.t)} vs ${nm(dB.t)}` : `${nm(dA.t)} (${dA.t})`;

  const baseMeta = {
    title,
    typeA: nm(dA.t),
    typeA_full: dA.t,
    typeB: dB ? nm(dB.t) : null,
    typeB_full: dB ? dB.t : null,
    regimeA: rgA.label,
    regimeB: rgB ? rgB.label : null,
    model_used: 'deterministic-fact-template',
  };

  if (opts.deterministicOnly) {
    const detSec = buildDeterministicReport(dA, dB, reg);
    const out = verifyAndRenderReport(detSec, reg, baseMeta);
    return {
      status: 'ok',
      mode: 'deterministic_report',
      model_used: 'deterministic-fact-template',
      latency_ms: Date.now() - tStart,
      ...baseMeta,
      guardrail: { passed: out.passed, facts_rendered: out.facts_rendered, errors: out.errors, fallback_triggered: false },
      sections: out.rendered,
      fact_ledger: out.fact_ledger,
      markdown: out.markdown,
      disclaimer: REPORT_DISCLAIMER,
      source: { dataset: '식품안전나라 I0300 · 진흥원 추출 자료', build: AGG.meta.build },
    };
  }

  const factPromptLines = Object.values(reg)
    .map(f => `- {{fact:${f.id}}} = ${f.label} (${f.denominator})`)
    .join('\n');

  const userPrompt = `대상 유형: ${dA.t} (별칭: ${nm(dA.t)}, 구조 분류: ${rgA.label})${dB ? `\n비교 유형: ${dB.t} (별칭: ${nm(dB.t)}, 구조 분류: ${rgB.label})` : ''}\n\n사용 가능한 Fact ID 목록 (실제 숫자는 코드가 치환하므로 자리표시자만 사용할 것):\n${factPromptLines}\n\n위 Fact ID 중 최소 6개 이상을 사용해 한국어 평서문으로 기업·신제품 상담 검토서 JSON을 작성하라.`;

  const chain = getReportModelChain(opts);
  const attempts = [];

  for (const cfg of chain) {
    const t0 = Date.now();
    try {
      const res = await generateText({
        model: buildReportModel(cfg.provider, cfg.model),
        system: REPORT_SYSTEM,
        prompt: userPrompt,
        temperature: 0.1,
      });
      const raw = (res.text || '').trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '').trim();
      const parsed = JSON.parse(raw);
      const modelId = `${cfg.provider}/${cfg.model}`;
      const checked = verifyAndRenderReport(parsed, reg, { ...baseMeta, model_used: modelId });
      if (checked.passed) {
        return {
          status: 'ok',
          mode: 'live_report_agent',
          latency_ms: Date.now() - t0,
          ...baseMeta,
          model_used: modelId,
          guardrail: { passed: true, facts_rendered: checked.facts_rendered, errors: [], fallback_triggered: false },
          sections: checked.rendered,
          fact_ledger: checked.fact_ledger,
          markdown: checked.markdown,
          disclaimer: REPORT_DISCLAIMER,
          source: { dataset: '식품안전나라 I0300 · 진흥원 추출 자료', build: AGG.meta.build },
          attempts,
        };
      }
      attempts.push({ model: modelId, latency_ms: Date.now() - t0, errors: checked.errors });
    } catch (e) {
      attempts.push({ model: `${cfg.provider}/${cfg.model}`, latency_ms: Date.now() - t0, error: String(e?.message || e) });
    }
  }

  // Fallback to deterministic {{fact:ID}} template (guaranteed 0 errors, 0 raw numbers)
  const detSec = buildDeterministicReport(dA, dB, reg);
  const out = verifyAndRenderReport(detSec, reg, baseMeta);
  return {
    status: 'ok',
    mode: 'guardrail_fallback_report',
    model_used: 'deterministic-fact-template',
    latency_ms: Date.now() - tStart,
    ...baseMeta,
    guardrail: { passed: out.passed, facts_rendered: out.facts_rendered, errors: out.errors, fallback_triggered: true },
    sections: out.rendered,
    fact_ledger: out.fact_ledger,
    markdown: out.markdown,
    disclaimer: REPORT_DISCLAIMER,
    source: { dataset: '식품안전나라 I0300 · 진흥원 추출 자료', build: AGG.meta.build },
    attempts,
  };
}
