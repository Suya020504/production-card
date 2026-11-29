# 생산 지속 카드 · 식품 생산 이력 AI 조회 서비스 & 멀티모델 진단형 AI 에이전트

> **2026년 식품 데이터 캡스톤디자인 경진대회 (플랫폼 활용형) — 팀 다봄**
> - **라이브 AI 프로덕션 서비스 (Vercel)**: https://production-card-dabom.vercel.app
> - **이중화 웹 서비스 (GitHub Pages)**: https://suya020504.github.io/production-card/

## 차별화된 핵심 분석 · 진단 기능
- **10년 종단 패널 전수 구축**: 식품안전나라 I0300(2016~2025년, 7,927,213행) + 한국식품산업클러스터진흥원 추출 원자료(품목제조보고 목록 107,127건 · 폐업정보 24,563곳) 심화 결합
- **제품(SKU) vs 업체(Firm) 2×2 구조 진단**: 14개 유형(n≥100) 전체에서 업체 3년 지속률(평균 45.4%)이 개별 제품 3년 확인율(22.1%)을 상회하며, 초단기 SKU 회전형(햄버거 8.3% vs 업체 54.8%, 6.6배 · 김밥 13.6% vs 50.0%, 3.7배)과 이중 이탈형(밀키트 11.8% vs 33.5% · 업체 보고 없음 26.4%)을 구조적으로 분리 진단
- **Manski 부분식별 구간 85.5% 축소**: 진흥원 잔존 품목목록 대조(생산 확인 85.4% vs 번호만 없음 13.3%)로 15개 합계 3년 식별 폭을 58.1%p → 8.4%p로 축소
- **코드 → AI → 코드 1:1 검산 하네스 (PAL 구조)**: AI SDK v7 기반 7개 검증 도구(신규 `diagnoseCategoryStructure` 포함) + OpenAI `gpt-4.1-mini` → Anthropic `claude-haiku-4-5` → 결정론 안전망 3단계 자동 페일오버

## 외부 즉시 호출 가능한 공개 REST API (Vercel 프로덕션)
- `GET https://production-card-dabom.vercel.app/api/health` — AI 모델 체인 및 API 키 연동 상태
- `POST https://production-card-dabom.vercel.app/api/agent` — **OpenAI GPT-4.1-mini + Anthropic Claude Haiku 4.5** 7도구 진단형 에이전트 + 코드 1:1 검산 + 3단계 자동 페일오버
- `GET https://production-card-dabom.vercel.app/api/respond?q=밀키트는+3년+뒤에+얼마나+남나?` — **식품정보24 챗봇 연계 표준 규격(L2) REST API**
- `GET https://production-card-dabom.vercel.app/api/card?type=mealkit` — 간편식 15개 유형 생산 지속 + 소비기한·폐업·목록 반영 상한 공개 집계 API

## 재현·검증 문서 및 아키텍처 도식
- [재현·갱신 절차서 (V6 독립 재계산 기준)](docs/procedure.md)
- [V1 통계 책자 합계 불일치 원인 점검 코드](pipeline/v1_gap.py)
- [그림 1. 시스템 한 장 구조도](figures/그림1_시스템_한장구조도.png)
- [그림 2. 모델 비의존 AI 에이전트 검증 하네스 아키텍처](figures/그림2_AI에이전트_검증하네스_아키텍처.png)
- [그림 3. 문제정의 및 10년 종단 생산 지속 곡선](figures/그림3_문제정의_생산지속곡선.png)
- [그림 4. 과제 수행 타임라인 및 완료 산출물](figures/그림4_과제수행_타임라인.png)
- [그림 5. 10년 종단 패널 심화 실증 4패널 대시보드](figures/그림5_진흥원결합_심화실증_4패널.png)

## 보안 및 데이터 공개 원칙
- API 키(`.env.local`)는 Vercel 암호화 환경변수(Secret)로만 관리하며 본 저장소에 일절 포함하지 않습니다.
- 업체명·제품명·품목제조보고번호·인허가번호 및 원자료 엑셀은 로컬 전용으로 격리하고 비식별 집계(셀 `n < 5` 마스킹)만 사용합니다.
