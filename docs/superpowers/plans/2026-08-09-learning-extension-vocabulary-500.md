# 학습 확장 어휘 1차 500개 구현 계획

## 목표

현재 공식·학교 핵심·교과서 데이터와 분리된 `learning-extension` 선택 데이터 계층을 추가하고, 학생에게 유용한 확장 어휘 500개를 검수 가능한 방식으로 검색·학습할 수 있게 한다.

## 기준 문서

- 설계: `docs/superpowers/specs/2026-08-09-learning-extension-vocabulary-design.md`
- 기존 학교 핵심 정책: `docs/source-evidence/school-core-policy-v1.md`
- 기존 출처 registry: `data/source-registry.json`
- 기존 데이터 검증: `scripts/data-validation.mjs`, `scripts/source-registry-validation.mjs`

## 작업 순서

### Task 0: 기준선·출처 artifact 고정

1. 현재 canonical namespace, official stats, supplemental, textbook scope, school-core counts를 기록한다.
2. NGSL 1.2 후보 artifact의 URL·다운로드 시점·SHA-256을 기록한다.
3. WordNet·Tatoeba·NIKL Open API는 이번 1차 payload에 사용하지 않고, 별도 라이선스·키·저장 조건 검토 후 후속 단계에서 선택한다.

검증:

- 기존 strict/partial/analyze가 통과한다.
- artifact가 없거나 해시가 틀리면 import가 fail-closed로 실패한다.

### Task 1: learning-extension source registry 계약

대상:

- `data/source-registry.json`
- `scripts/source-registry-validation.mjs`
- 관련 validator 테스트

내용:

- `sourceClass: learning-extension`과 `approvedFor` 범위를 추가한다.
- candidate source, content source, authored content를 구분한다.
- license, permission evidence, artifact hash, input hash, source URL을 필수화한다.
- textbook provenance가 learning-extension으로 우회되지 않도록 한다.

검증:

- 허가·해시·source class가 누락된 fixture는 실패한다.
- 허용된 fixture는 통과한다.

### Task 2: 후보 추출·중복 제거·ID 할당 generator

대상:

- `scripts/generate-learning-extension-words.mjs`
- `data/source-artifacts/learning-extension-candidates.json`
- `data/source-artifacts/learning-extension-content-seeds.json`
- generator 테스트

내용:

- NGSL 후보에서 기존 canonical·forms·school-core terms를 제거한다.
- 기존 목록과 중복되지 않는 NGSL 상위 신규 후보를 선별한다. 1차에서는 자동 선별 결과를 별도 artifact로 보존하고, 뜻 seed가 없는 항목은 authored fallback으로 표시한다.
- 도메인과 learning band를 기록한다.
- 기존 ID를 재할당하지 않고 마지막 ID 뒤에만 append한다.
- 같은 입력을 반복 생성해도 byte-stable output을 만든다.
- 승인되지 않은 후보는 published payload에 포함하지 않는다.

검증:

- canonical collision, duplicate, invalid ID, missing metadata, unstable order를 테스트한다.
- 1차 목표 published count가 정확히 500인지 확인한다.

### Task 3: 뜻·예문·품질 검수 payload

대상:

- `data/learning-extension-words.json`
- `data/example-sentences.json` 또는 확장 예문 payload 구조
- `scripts/data-validation.mjs`
- `scripts/example-quality.mjs`

내용:

- 검토 가능한 한국어 뜻 seed와 학생용 authored 예문을 추가한다.
- 모든 단어에 품사·도메인·난이도 band를 연결한다.
- placeholder, 빈 뜻, 지나치게 반복되는 예문, 부적절한 표현을 거부한다.
- 기존 예문 ID와 충돌하지 않도록 레코드 내부 예문을 append-only로 연결한다.

검증:

- 500개 전부 non-empty example과 한국어 뜻을 가진다.
- template ratio와 중복 문장 비율에 별도 예산을 둔다.
- 외부 문장을 쓰는 경우 author/license/URL metadata가 없으면 실패한다.

### Task 4: 런타임 병합·필터·provenance UI

대상:

- `lib/dictionary-logic.js` 및 필요 시 분리 모듈
- `lib/dictionary-payload-validation.js`
- `app.js`, `index.html`, `styles.css`
- `sw.js`, `scripts/build-pages.mjs`

내용:

- learning-extension을 선택 데이터로 로드하고 검색에 병합한다.
- `학습 확장 어휘` 필터를 추가한다.
- 카드에 `학습 확장`, 학습 band, 주제 metadata를 표시한다.
- official/school-core/textbook/learning-extension을 섞어 표시하지 않는다.
- 공식 통계와 textbook coverage summary에는 확장 데이터를 포함하지 않는다.
- 서비스워커 필수/선택 precache 정책을 확장 데이터에 맞게 조정한다.

검증:

- 확장 payload 404/invalid shape에서도 기본 검색이 유지된다.
- 필터와 검색은 canonical ID 하나만 표시한다.
- 360/390/540px 배지 줄바꿈과 focus-visible을 확인한다.

### Task 5: 전체 데이터·브라우저·리뷰 게이트

검증 명령:

```bash
npm run test:data
npm run check:data:strict
npm run check:data:partial
npm run analyze:data
npm run build:pages
npm run check:performance
npx playwright test
```

브라우저 확인:

- `january` 기존 학교 핵심 검색 유지
- 확장 어휘 검색과 `학습 확장 어휘` 필터
- 학교 핵심 badge와 학습 확장 badge의 구분
- 교과서 `확인 불가` 상태 유지
- 키보드 focus, 모바일 overflow, 업데이트 내역
- 확장 데이터 offline fallback과 기본 검색 유지

### Task 6: 최종 검토·문서화

- 전체 diff와 파일 크기를 검토한다.
- 계획·설계·출처·검수 결과를 분리해 기록한다.
- 500개가 실제로 학생에게 유익한지 무작위 샘플을 child-perspective로 검토한다.
- 커밋·푸시·배포는 별도 승인 요청이 있을 때 진행한다.

## 위험과 대응

- 라이선스 불명확: source registry에서 fail-closed
- 자동 번역 품질 저하: 자체 검수 없이는 published 금지
- 기존 검색 결과 변화: extension filter와 canonical ID 회귀 테스트
- 데이터 용량 증가: payload·precache 예산을 별도 검사
- 학년 오인: learning band는 공식 학년 표기가 아닌 학습 보조 수준으로 표시
