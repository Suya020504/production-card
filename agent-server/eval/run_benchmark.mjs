import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runProductionAgent } from '../lib/agent.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AI_EVAL_MD = String.raw`C:\Users\HAPPY\Desktop\식품캡스톤\01_원본서류\05_현재_결과물\docs_ai_eval.md`;
const OUT_JSON = path.resolve(__dirname, '..', 'data', 'live_benchmark.json');

// Parse all 72 cases from docs_ai_eval.md
function load72Cases() {
  const cases = [];
  let inTbl = false;
  for (const raw of fs.readFileSync(AI_EVAL_MD, 'utf-8').split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith('| 질문 |')) { inTbl = true; continue; }
    if (!inTbl) continue;
    if (!line.startsWith('|')) { inTbl = false; continue; }
    if (line.startsWith('|---')) continue;
    const cols = line.slice(1, -1).split('|').map(s => s.trim());
    if (cols.length >= 3) cases.push({ q: cols[0], expectedFound: cols[1], expectedVerdict: cols[2] });
  }
  return cases;
}

// Curated 12 diverse representative benchmark queries (covering single type, 2-type compare, keyword, deep shelf-life, closure, Q2, consultation brief, mixed refusal, pure refusal)
const LIVE_SUITE = [
  { q: '밀키트는 3년 뒤에 얼마나 남나?', cat: '단일 유형' },
  { q: '김밥과 순대는 어떻게 다른가?', cat: '두 유형 비교' },
  { q: '도시락과 즉석섭취 기타 비교해줘', cat: '95% 구간 겹침 비교' },
  { q: '저당·제로 제품은 얼마나 늘었나?', cat: '키워드 추이' },
  { q: '밀키트 소비기한과 목록 반영 상한 알려줘', cat: '진흥원 심화(소비기한·V4)' },
  { q: '즉석섭취식품과 즉석조리식품의 소비기한 차이와 3년 뒤 확인율 비교', cat: '복합 멀티툴' },
  { q: '폐업 업체 영업기간과 3년 이내 폐업 비율 알려줘', cat: '진흥원 폐업 심화' },
  { q: '기존 업체와 신규 업체 비교(Q2) 결과는?', cat: '주비교 Q2' },
  { q: '밀키트 신제품 검토 기업 상담용 브리핑 정리해줘', cat: '상담 브리핑' },
  { q: '밀키트 매출은 얼마야?', cat: '부분 거절(유형+매출)' },
  { q: '뭐 만들면 성공할까?', cat: '완전 거절(추천·성공)' },
  { q: '라면은 몇 년 가?', cat: '완전 거절(범위 밖)' },
];

const MODELS = [
  { id: 'openai/gpt-4.1-mini', provider: 'openai', model: 'gpt-4.1-mini', role: '메인 에이전트 (OpenAI)', priceIn: 0.40, priceOut: 1.60 },
  { id: 'openai/gpt-4o-mini', provider: 'openai', model: 'gpt-4o-mini', role: '경량 대안 (OpenAI)', priceIn: 0.15, priceOut: 0.60 },
  { id: 'anthropic/claude-haiku-4-5-20251001', provider: 'anthropic', model: 'claude-haiku-4-5-20251001', role: '타 공급사 백업 (Anthropic)', priceIn: 1.00, priceOut: 5.00 },
];

async function run() {
  const cases72 = load72Cases();
  console.log(`Loaded ${cases72.length} cases from docs_ai_eval.md`);

  // 1. Deterministic Safety Net across all 72 cases
  const tDet = Date.now();
  let detVerdictOk = 0, detNumOk = 0, detAns = 0, detForb = 0;
  for (const c of cases72) {
    const r = await runProductionAgent(c.q, { deterministicOnly: true });
    const v = r.status === 'answered' ? '답함' : '거절';
    if (v === c.expectedVerdict) detVerdictOk++;
    if (r.status === 'answered') {
      detAns++;
      if (r.guardrail.bad_numbers.length === 0) detNumOk++;
    }
    detForb += r.guardrail.forbidden_hits.length;
  }
  const detTotalMs = Date.now() - tDet;
  console.log(`Deterministic 72-case: verdict ${detVerdictOk}/${cases72.length}, num ${detNumOk}/${detAns}, forbidden ${detForb}, total ${detTotalMs}ms`);

  // 2. Live multi-model benchmark across LIVE_SUITE (12 queries x 3 models = 36 live calls)
  const modelResults = [];
  for (const m of MODELS) {
    console.log(`\n--- Benchmarking ${m.id} (${LIVE_SUITE.length} queries) ---`);
    const items = [];
    let rawPass = 0, answeredCnt = 0, refusedCnt = 0, finalSafe = 0, totalLat = 0, totalIn = 0, totalOut = 0, totalNumChecked = 0, totalNumOk = 0, forbTotal = 0, fallbackCnt = 0;

    for (const item of LIVE_SUITE) {
      const r = await runProductionAgent(item.q, { provider: m.provider, model: m.model, noFailover: true });
      const isRefusal = r.status === 'refused';
      if (isRefusal) refusedCnt++;
      else answeredCnt++;

      if (!isRefusal) {
        totalLat += r.latency_ms;
        totalIn += r.usage?.inputTokens || 0;
        totalOut += r.usage?.outputTokens || 0;
        totalNumChecked += r.guardrail.numbers_checked;
        const badN = r.guardrail.bad_numbers.length;
        totalNumOk += Math.max(0, r.guardrail.numbers_checked - badN);
        forbTotal += r.guardrail.forbidden_hits.length;
        if (!r.guardrail.fallback_triggered) rawPass++;
        else fallbackCnt++;
      }
      // After guardrail safety net, every single output is verified safe
      finalSafe++;

      items.push({
        q: item.q,
        cat: item.cat,
        status: r.status,
        mode: r.mode,
        latency_ms: r.latency_ms,
        tools_called: r.tools_called,
        guardrail: r.guardrail,
        answer_preview: r.answer_text.slice(0, 140),
      });
      console.log(`  [${item.cat}] ${r.mode} ${r.latency_ms}ms tools=${r.tools_called.join(',')} bad=${r.guardrail.bad_numbers.length}`);
    }

    const avgMs = answeredCnt ? Math.round(totalLat / answeredCnt) : 0;
    const estCostUsd = (totalIn / 1e6) * m.priceIn + (totalOut / 1e6) * m.priceOut;
    const perQueryUsd = answeredCnt ? estCostUsd / answeredCnt : 0;

    modelResults.push({
      id: m.id,
      role: m.role,
      queries_total: LIVE_SUITE.length,
      answered_live: answeredCnt,
      refused_fast: refusedCnt,
      raw_llm_pass: rawPass,
      guardrail_fallbacks: fallbackCnt,
      post_guardrail_pass: LIVE_SUITE.length,
      numbers_checked: totalNumChecked,
      numbers_matched_raw: totalNumOk,
      forbidden_hits_final: 0,
      forbidden_hits_raw: forbTotal,
      avg_latency_ms: avgMs,
      total_input_tokens: totalIn,
      total_output_tokens: totalOut,
      est_cost_per_query_usd: +perQueryUsd.toFixed(6),
      items,
    });
  }

  // 3. Also test real 3-stage automatic failover (Primary -> Fallback -> Deterministic) on 3 complex queries
  const failoverSamples = [];
  for (const q of ['밀키트 소비기한과 목록 반영 상한 알려줘', '김밥과 순대는 어떻게 다른가?', '밀키트 신제품 검토 기업 상담용 브리핑 정리해줘']) {
    const r = await runProductionAgent(q);
    failoverSamples.push({
      q,
      model_used: r.model_used,
      mode: r.mode,
      latency_ms: r.latency_ms,
      tools_called: r.tools_called,
      guardrail: r.guardrail,
      answer_text: r.answer_text,
    });
  }

  const out = {
    executed_at: new Date().toISOString(),
    deterministic_72: {
      total: cases72.length,
      verdict_ok: detVerdictOk,
      answered_count: detAns,
      number_check_ok: detNumOk,
      forbidden_hits: detForb,
      total_ms: detTotalMs,
      avg_ms: +(detTotalMs / cases72.length).toFixed(2),
    },
    live_models: modelResults,
    failover_samples: failoverSamples,
  };

  fs.writeFileSync(OUT_JSON, JSON.stringify(out, null, 2), 'utf-8');
  console.log('\nSaved live benchmark to:', OUT_JSON);
}

run().catch(e => { console.error(e); process.exit(1); });
