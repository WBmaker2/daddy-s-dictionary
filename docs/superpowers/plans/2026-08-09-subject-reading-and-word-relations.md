# 2차·3차 어휘 확장 구현 계획

## 기준 문서

- 설계: `docs/superpowers/specs/2026-08-09-subject-reading-and-word-relations-design.md`
- 1차 정책: `docs/source-evidence/learning-extension-policy-v1.md`
- 1차 generator: `scripts/generate-learning-extension-words.mjs`
- source registry: `data/source-registry.json`

## 작업 순서

### Task 0: 기준선과 출처 고정

- 현재 runtime 4,516개, 기존 canonical snapshot, 1차 payload hash를 고정한다.
- 2차 curated candidate와 3차 relation seed를 별도 artifact로 보존한다.
- authored candidate/content 출처와 registry permission record를 추가한다.

검증: 기존 1차 strict/partial/test suite가 먼저 통과해야 한다.

### Task 1: 2차 subject-reading generator

- `scripts/generate-subject-reading-words.mjs`를 추가한다.
- domain별 100개 후보를 canonical/forms/1차 payload와 중복 제거한다.
- ID는 4501 이후에만 append한다.
- 뜻 seed가 등록된 dictionary 자료에 있으면 대조하고, 없으면 authored seed로 표시한다.
- 예문은 repository-authored로 만들고 template ratio를 제한한다.

검증: 500개, domain별 100개, 안정적인 byte output, source-bound payload를 확인한다.

### Task 2: 2차 런타임·UI

- payload validator, data validator, runtime loader, metadata, service worker를 확장한다.
- `주제 독해 어휘` filter와 domain/band provenance badge를 추가한다.
- 공식 통계, canonical snapshot, 1차 learning-extension stats에는 합산하지 않는다.

검증: 2차 payload 404/invalid shape fallback, category search, mobile wrapping, focus-visible을 확인한다.

### Task 3: 3차 relation generator와 validator

- `scripts/generate-word-relations.mjs`와 relation validation module을 추가한다.
- 숙어·연어·파생어·유의어 group을 유형별 균형 있게 생성한다.
- 모든 member는 기존 canonical ID로만 연결하고 unknown ID는 fail-closed 처리한다.
- 관계 term 전용 검색용 keyword와 group provenance를 deterministic하게 생성한다.

검증: group ID·member ID·type·중복·예문·source refs와 byte stability를 확인한다.

### Task 4: 3차 runtime 검색·카드 UI

- relation payload를 optional load한다.
- member card의 전용 relation-search index에 relation terms를 연결한다. 일반 단어/form 키워드와 alias index에는 섞지 않는다.
- 카드의 접을 수 있는 `학습 묶음` 영역에 유형, 표현, 뜻, 예문을 표시한다.
- relation payload failure가 단어 검색을 막지 않도록 한다.

검증: 숙어 phrase 검색, collocation 검색, derivative 검색, synonym 검색이 대표 canonical 카드로 연결되는지 브라우저에서 확인한다.

### Task 5: 전체 품질·브라우저·성능 게이트

```bash
npm run generate:data:subject-reading
npm run generate:data:word-relations
npm run test:data
npm run check:data:strict
npm run check:data:partial
npm run build:pages
npm run check:performance
node_modules/.bin/playwright test --project=desktop --project=mobile --repeat-each=1
```

브라우저 확인:

- 기존 `january` 학교 핵심 검색 유지
- `subject-reading` category와 domain/band badge
- `break the ice` 숙어 검색과 관계 묶음
- 연어·파생어·유의어 대표 카드 연결
- 키보드 focus, 모바일 overflow, optional fallback

### Task 6: 최종 문서화

- 각 artifact SHA-256과 payload count를 source registry에 기록한다.
- 설계·정책·검증 결과를 분리해 남긴다.
- 커밋·푸시·배포는 별도 요청 전까지 하지 않는다.

## 위험과 대응

- 주제어가 교과서 어휘처럼 오해될 위험: `subject-reading` provenance와 안내 문구를 분리한다.
- 관계 group이 alias처럼 대표형을 덮어쓸 위험: relation index는 canonical ID만 보강하고 alias index와 분리한다.
- 자동·authored 예문의 품질 저하: 빈 뜻, placeholder, canonical term 미사용, domain 내부 10% 초과 template 반복을 fail-closed한다.
- 검색 결과 증가로 기존 golden count가 변할 위험: 새 데이터가 포함된 golden count를 재생성하고 category별 기대를 둔다.
- payload 증가: build/performance와 실제 모바일 브라우저를 함께 검증한다.
