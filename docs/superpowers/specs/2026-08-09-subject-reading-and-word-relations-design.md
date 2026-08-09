# 2차 주제 독해 어휘와 3차 어휘 관계 묶음 설계

## 1. 목적

1차 학습 확장 어휘 500개 다음 단계로, 학생이 과학·사회·수학·예술·디지털 자료를 읽을 때 만나는 핵심 어휘와 단어 사이의 관계를 함께 제공한다.

- 2차: 과학·사회·수학·예술·디지털 독해 어휘 500개
- 3차: 숙어·연어·파생어·유의어 학습 묶음

두 단계 모두 공식 교육과정이나 특정 교과서 수록을 주장하지 않는다. 공식·school-core·textbook·learning-extension의 통계와 provenance는 기존처럼 독립적으로 유지한다.

## 2. 2차 데이터 계약

파일: `data/subject-reading-words.json`

- `dataset`: `subject-reading`
- `policyVersion`: `subject-reading-v1`
- 새 canonical ID는 1차 마지막 ID인 4500 다음 `4501~5000`에 append한다.
- 총 500개를 5개 영역에 100개씩 배정한다.
  - `science`: 과학·환경·건강
  - `society`: 사회·시민·경제·문화
  - `math`: 수학·자료·측정·논리
  - `arts`: 예술·문학·음악·시각 표현
  - `digital`: 디지털·미디어·정보 읽기
- `readingBand`는 `기초 독해`, `중급 독해`, `심화 독해`로 표시하며 한국 학교급이나 공식 난이도로 해석하지 않는다.
- 각 항목은 뜻, 품사, 검색 키워드, 학생용 자체 예문, domain, source refs를 가진다.
- 기존 canonical word/form과 충돌하는 후보는 제외한다.

### 출처 경계

- 후보 목록은 repository-authored curated candidate artifact로 보존한다.
- 뜻 대조는 등록된 `krdict-reader` 자료를 사용할 수 있다.
- 학생용 예문과 domain/band metadata는 repository-authored content로 표시한다.
- 출처·허가·artifact hash가 없는 항목은 payload에 넣지 않는다.

## 3. 3차 관계 묶음 계약

파일: `data/word-relations.json`

- `dataset`: `word-relations`
- `policyVersion`: `word-relations-v1`
- 관계 group ID는 canonical word ID와 별도인 `wr-0001` 형식으로 안정화한다.
- 1차 구현 목표는 유형별 50개 이상, 총 200개 이상으로 한다. 품질 검수 결과에 따라 정확한 수를 고정한다.
- `relationType`은 `idiom`, `collocation`, `derivative`, `synonym` 중 하나다.
- 각 group은 `memberIds`, `terms`, 한국어 학습 설명, 자체 예문, source refs, content source refs를 가진다.
- 관계 group은 새 canonical word를 만들지 않는다.
- 관계 표현 검색은 member canonical 카드로 연결하고 카드에는 `학습 묶음` 영역으로 보여준다.

### 유형별 의미

- `idiom`: 단어 뜻의 단순 합으로 해석하기 어려운 숙어
- `collocation`: 함께 자주 쓰이는 자연스러운 단어 결합
- `derivative`: 어근·품사 변화로 연결되는 파생어
- `synonym`: 문맥상 의미가 가까운 단어 묶음

## 4. 런타임·검색 UX

- 2차 payload는 선택 데이터로 로드하며 실패해도 기존 검색을 유지한다.
- category filter에 `주제 독해 어휘`를 추가한다.
- 전체 검색 결과에는 `주제 독해 · 과학 · 중급 독해`처럼 domain과 band를 표시한다.
- 3차 관계 payload는 선택 데이터로 로드한다.
- relation term과 한국어 설명은 member card의 검색 키워드에 추가하되 canonical ID와 대표 카드는 변경하지 않는다.
- 카드에는 관계 유형과 학습 묶음 설명을 보여준다.
- 관계 payload가 깨져도 단어 검색과 2차 payload는 유지한다.
- 모바일에서 관계 묶음이 뜻과 발음 버튼을 밀어내지 않도록 접을 수 있는 영역으로 제공한다.

## 5. 검증 계약

- 2차: 500개, domain별 100개, ID append, canonical/form collision, source refs, 뜻·예문·band·keyword, template ratio를 검증한다.
- 3차: group ID 중복, unknown member ID, 중복 normalized term, relation type, 예문·설명·source refs를 검증한다.
- relation group이 textbook provenance로 표시되지 않는지 검증한다.
- 1차 공식 통계와 canonical snapshot은 변경하지 않는다.
- malformed optional payload fallback을 단위 테스트하고, 실제 브라우저에서 2차 category·숙어 검색·관계 badge를 확인한다.
- payload와 service worker precache 예산을 다시 확인한다.

## 6. 비범위

- 특정 교과서 수록 여부를 자동 판정하는 기능
- 외부 사전·교과서 예문 무단 복사
- 관계 group을 기존 alias verification으로 위장하는 것
- spaced repetition, 퀴즈, 개인화 추천 기능
