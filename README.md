# 생산 지속 카드 · 식품 생산 이력 AI 조회 서비스 & AI 에이전트

> **2026년 식품 데이터 캡스톤디자인 경진대회 (플랫폼 활용형) — 팀 다봄**
> 라이브 웹 서비스: https://suya020504.github.io/production-card/

## 핵심 구성
1. **웹 서비스 (`index.html`)** — 식약처 식품안전나라 I0300(7,927,213행) + 한국식품산업클러스터진흥원 품목제조보고 목록(107,127건)·폐업정보(24,563곳) 비식별 집계 기반.
   - 4단계 이용 흐름(질문 → 음식별 결과 15종 → 두 음식 비교 → 표·요약 가져가기) + 근거(검증·AI 아키텍처·그래프·대조표·식품정보24 연계 시안 L1·L2·L3·키워드·출처)
   - 정적 배포(GitHub Pages)에서는 API 키 노출 없이 결정론 근거 엔진이 즉시 동작합니다.
2. **모델 비의존 AI 에이전트 서버 (`agent-server/`)** — `AI SDK v7 (ToolLoopAgent)` + 6개 검증 도구 + `코드 → AI → 코드 검산` 하네스 + 3단계 자동 페일오버(`OpenAI gpt-4.1-mini` → `Anthropic claude-haiku-4-5` → `결정론 안전망`).
   - 환경변수 1줄(`AI_PRIMARY_MODEL`, `AI_FALLBACK_MODEL`)로 공급사 무중단 교체 가능
   - 로컬 실행: `cd agent-server && npm install && cp .env.example .env.local` 후 API 키 입력 → `node server.mjs` (`http://localhost:3080`)
   - Vercel 배포 대응: `agent-server/api/agent.js`, `agent-server/api/health.js`, `agent-server/vercel.json` 포함

## 시스템 아키텍처 도식
- [그림 1. 시스템 한 장 구조도](figures/그림1_시스템_한장구조도.png)
- [그림 2. 모델 비의존 AI 에이전트 검증 하네스 아키텍처](figures/그림2_AI에이전트_검증하네스_아키텍처.png)

## 보안 및 데이터 공개 원칙
- 업체명·제품명·품목제조보고번호·인허가번호 및 원자료 엑셀은 본 저장소에 포함하지 않으며 AI 모델에도 전송하지 않습니다.
- 소표본 셀(`n < 5`)은 자동 마스킹 처리했습니다.
- API 키(`.env.local`)는 저장소에서 제외했습니다.
