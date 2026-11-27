# 생산 지속 카드 · 식품 생산 이력 AI 조회 서비스 & 멀티모델 AI 에이전트

> **2026년 식품 데이터 캡스톤디자인 경진대회 (플랫폼 활용형) — 팀 다봄**
> - **라이브 AI 프로덕션 서비스 (Vercel)**: https://production-card-dabom.vercel.app
> - **이중화 웹 서비스 (GitHub Pages)**: https://suya020504.github.io/production-card/

## 외부 즉시 호출 가능한 공개 REST API (Vercel 프로덕션)
- `GET https://production-card-dabom.vercel.app/api/health` — AI 모델 체인 및 데이터 기준 상태
- `POST https://production-card-dabom.vercel.app/api/agent` — **OpenAI GPT-4.1-mini + Anthropic Claude Haiku 4.5** 6도구 에이전트 + 코드 1:1 검산 + 3단계 자동 페일오버
- `GET https://production-card-dabom.vercel.app/api/respond?q=밀키트는+3년+뒤에+얼마나+남나?` — **식품정보24 챗봇 연계 표준 규격(L2) REST API**
- `GET https://production-card-dabom.vercel.app/api/card?type=mealkit` — 간편식 15개 유형 생산 지속 + 소비기한·폐업·목록 반영 상한 공개 집계 API

## 시스템 아키텍처 도식
- [그림 1. 시스템 한 장 구조도](figures/그림1_시스템_한장구조도.png)
- [그림 2. 모델 비의존 AI 에이전트 검증 하네스 아키텍처](figures/그림2_AI에이전트_검증하네스_아키텍처.png)

## 보안 및 데이터 공개 원칙
- API 키(`.env.local`)는 Vercel 암호화 환경변수(Secret)로만 관리하며 본 저장소에 일절 포함하지 않습니다.
- 업체명·제품명·품목제조보고번호·인허가번호 및 원자료 엑셀은 로컬 전용으로 격리하고 비식별 집계(셀 `n < 5` 마스킹)만 사용합니다.
