# 생산 지속 카드 · 식품 생산 이력 AI 조회 서비스 & 멀티모델 진단형 AI 에이전트

> **2026년 식품 데이터 캡스톤디자인 경진대회 (플랫폼 활용형) — 팀 다봄**
> - **라이브 AI 프로덕션 서비스 (Vercel)**: https://production-card-dabom.vercel.app
> - **이중화 웹 서비스 (GitHub Pages)**: https://suya020504.github.io/production-card/

## 차별화된 핵심 분석 · 진단 · 문서 생성 기능
- **10년 종단 패널 전수 구축**: 식품안전나라 I0300(2016~2025년, 7,927,213행) + 한국식품산업클러스터진흥원 추출 원자료(현존 품목제조보고 목록 107,127건 · 폐업정보 24,563곳) 심화 결합. 본 과제의 ‘생산 지속’은 식약처 생산실적 보고 기록상 확인 여부를 뜻하며 실제 판매·단종 여부와 구분함.
- **제품(SKU) vs 업체(Firm) 2×2 구조 진단**: 복수 품목 보유에 따른 구조적 우위 속에서 14개 유형(n≥100)별 Firm–SKU 격차 분화(초단기 SKU 회전형: 햄버거 8.3% vs 업체 54.8%, +46.5%p · 김밥 13.6% vs 50.0%, +36.4%p / 단일 품목 동조형: 선식 +3.7%p · 수프 +3.6%p / 이중 이탈형: 밀키트 11.8% vs 33.5%, 업체 보고 없음 26.4%)를 구조적으로 분리 진단.
- **Manski 부분식별 구간 85.5% 축소**: ‘현재 진흥원 품목 목록에 없는 번호는 미생산’이라는 보조 제약을 적용해 15개 합계 3년 식별 폭을 58.1%p → 8.4%p(22.1~30.5%)로 축소.
- **플래그십 멀티모델 검산 하네스 (PAL 구조)**: AI SDK v7 기반 7개 검증 도구(`diagnoseCategoryStructure` 포함) + **OpenAI `gpt-6.1-terra` → Anthropic `claude-opus-5-5` → 결정론 안전망(0.6ms)** 3단계 자동 페일오버 + 숫자·단위 1:1 코드 검산.
- **`{{fact:ID}}` 5중 가드레일 공식 상담 검토서 생성기 (`POST /api/report`)**: LLM이 문장에 날숫자를 직접 쓰지 못하게 원천 차단하고, 코드가 검증된 Fact ID를 정확히 치환한 뒤 5항목 `숫자 출처 대장(Fact Ledger)`을 자동 부착. 웹에서 `.md` 다운로드, A4 인쇄/PDF 저장, UTF-8 BOM `.csv` 다운로드를 즉시 제공.

## 외부 즉시 호출 가능한 공개 REST API 5종 (Vercel 프로덕션)
- `GET https://production-card-dabom.vercel.app/api/health` — AI 모델 체인(`gpt-6.1-terra` → `claude-opus-5-5`) 및 API 키 연동 상태
- `POST https://production-card-dabom.vercel.app/api/agent` — **OpenAI GPT-6.1-terra + Anthropic Claude Opus 5.5** 7도구 진단형 에이전트 + 코드 1:1 검산 + 3단계 자동 페일오버
- `POST https://production-card-dabom.vercel.app/api/report` — **`{{fact:ID}}` 5중 가드레일 기업·신제품 상담 검토서 생성 API** (단독·2유형 비교 + 5항목 Fact Ledger + 고정 한계 문구)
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
- API 키는 Vercel 암호화 환경변수(Secret)로만 관리하며 본 저장소에 일절 포함하지 않습니다.
- 업체명·제품명·품목제조보고번호·인허가번호 및 원자료 엑셀은 로컬 전용으로 격리하고 비식별 집계(셀 `n < 5` 마스킹)만 사용합니다.
