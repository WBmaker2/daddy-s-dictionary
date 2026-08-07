# 학교 어휘 커버리지 확장 설계

- 작성일: 2026-08-07
- 상태: 사용자 승인 완료, 구현 전 설계
- 대상: `daddy's-dictionary`
- 목표 릴리스: 다음 데이터 품질 릴리스

## 1. 배경과 문제 정의

현재 앱은 공식 교육과정 기본 어휘 3,000개와 추가 데이터 489개를 합쳐 3,489개 항목을 제공한다. 여기서 추가 데이터 489개는 보강 어휘 407개와 교과서 표현 82개로 구성된다. 현재 커밋 기준 현황은 다음과 같다.

| 데이터 묶음 | 항목 수 | 현재 의미 |
| --- | ---: | --- |
| 기본 어휘 | 3,000 | 초등 800, 중등 1,200, 고등 1,000 대표형 |
| 보강 어휘 | 407 | 사용자 단어장 기반 확장 어휘·표현 |
| 교과서 표현 | 82 | 초등 표현 50, 중학 표현 32 |
| 예문 | 3,489/3,489 | 전체 대표 항목 예문 완비 |

통계 이름은 `canonicalTotal: 3000`, `supplementalTotal: 407`, `textbookExpressionTotal: 82`, `mergedTotal: 3489`로 구분한다. alias 수는 이 네 항목에 더하지 않는다.

현재 데이터는 표제어와 괄호 안에 명시된 일부 대체형만 `forms`에 담는다. 따라서 교육과정 지침이 대표형에 포함한다고 설명하는 굴절형과 파생형이 검색 alias로 충분히 확장되지 않는다. 예를 들어 `be`는 현재 `be` 하나로 저장되고, `is`, `am`, `are`, `was`, `were`, `been`, `being`을 대표형과 연결하지 않는다. `teacher`도 현재 독립 검색어로 확인되지 않는다. `study`의 `student`처럼 일부 형태만 우연히 괄호 목록에 포함된다.

현재 데이터의 추가 관찰값은 다음과 같다.

- 세 데이터 파일의 정규화된 표제어 중복은 0건이다.
- 전체 3,489개 항목의 표제어·대체형 수는 4,019개다.
- 괄호 또는 명시적 대체형이 추가된 항목은 415개이며, 추가 형태는 530개다.
- 기본 데이터에서 한국어 뜻이 없는 항목은 0개이고, 사전 매칭이 없는 항목은 168개다.
- 교과서 표현 데이터는 고등 표현과 학년·출판사별 단어 근거를 포함하지 않는다.
- 현재 스키마에는 개별 단어의 학년, 출판사, 교과서, 개정연도, 출처 근거를 일관되게 기록하는 층이 없다.

## 2. 근거와 범위

공식 기준선은 교육부 고시 제2022-33호의 영어과 교육과정과 KICE Word Lister 2022 안내를 사용한다.

- 교육부 고시 원문: <https://www.moe.go.kr/boardCnts/viewRenew.do?boardID=141&boardSeq=93458&lev=0>
- KICE Word Lister 2022 안내 자료: <https://www.goe.go.kr/resource/old/BBSMSTR_000000030136/BBS_202307111028067791.pdf>
- KICE Word Lister 서비스: <https://tbh.kice.re.kr/wordlister/>

KICE 안내에 따라 기본 어휘 3,000개는 초등 권장 800개, 중학교·고등학교 공통과목 권장 1,200개, 고등학교 선택과목 권장 1,000개로 유지한다. 대표형은 자체 형태와 굴절 변이형, 안내된 파생 접사에 의한 변이형을 대표한다. 이 설계는 이를 앱 검색에 반영하되, 규칙만으로 존재하지 않는 영어를 무차별 생성하지 않는다.

“대한민국 모든 교과서에 등장하는 단어를 빠짐없이 포함”한다는 표현은 출판사별 원문과 허가 범위가 확보되지 않으면 검증할 수 없다. 따라서 제품은 다음 두 수준을 구분한다.

- **공식 기준선**: 현행 교육과정 기본 3,000개를 누락 없이 유지한다.
- **확인된 교과서 범위**: 공개·허가·사용자 제공 자료에서 실제로 확인한 학년·출판사·개정연도만 출처와 함께 표시한다.

원문 교과서는 저장하지 않는다. 공개 또는 사용 허가가 확인된 자료에서 추출한 단어와 출처 메타데이터만 커밋한다.

## 3. 목표와 비목표

### 목표

- 공식 기본 3,000개와 학교급별 수를 자동 검증한다.
- 대표형의 검증된 굴절형·파생형을 검색할 수 있게 한다.
- alias 검색 결과를 대표 항목 하나로 통합해 중복 카드를 만들지 않는다.
- 실제 교과서 자료를 학년·출판사·교과서·개정연도 단위로 누적한다.
- 기존 보강 어휘와 교과서 확인 어휘를 출처 관점에서 분리한다.
- 사용자가 검색한 형태와 대표형을 함께 이해하도록 결과 카드를 개선한다.
- 데이터 변경 뒤 CI와 브라우저 스모크에서 누락을 확인한다.

### 비목표

- 모든 출판사의 저작권 교과서 원문을 자동 수집하거나 저장하지 않는다.
- 허가되지 않은 사이트를 대량 크롤링하지 않는다.
- 굴절형과 파생형마다 별도 학습 카드를 생성하지 않는다.
- 로그인, 서버형 CMS, 사용자별 학습 기록을 추가하지 않는다.
- 이번 작업을 근거로 전국 모든 교과서의 완전성을 주장하지 않는다.

## 4. 데이터 계약

### 4.1 대표형 데이터

`data/words.json`은 공식 기본 어휘의 canonical 데이터로 유지한다. 기존 필드는 하위 호환을 유지하고, 생성 데이터에는 다음 필드를 추가한다.

```json
{
  "id": 1,
  "word": "be",
  "forms": ["be"],
  "category": "elementary",
  "sourceRefs": ["curriculum-2022-basic"],
  "contentSourceRefs": {
    "meaning": ["krdict-reader"],
    "pronunciation": ["krdict-reader"],
    "example": ["generated-example-template-v1"]
  }
}
```

대표형 데이터의 `stats`는 실제 항목 수로 계산하며 strict 검증 값은 `3000/800/1200/1000`이다. alias는 대표형 통계에 더하지 않는다.

canonical ID는 모든 배포 단어가 공유하는 양의 정수 namespace를 사용한다. 기존 ID는 불변으로 유지하고, 신규 textbook 항목은 import 입력의 고정 `allocationOrder`에 따라 현재 최대 ID 다음부터 append한다. 전체 term 정렬은 보고서 표시 순서에만 사용하며 ID 할당에는 사용하지 않는다. `sourceRefs`와 뜻·발음·예문별 `contentSourceRefs`는 신규 항목에 필수다.

### 4.2 검색 alias 데이터

새 파일 `data/word-aliases.json`을 추가한다. alias는 대표형을 복제하는 항목이 아니라 검색 인덱스용 관계다.

```json
{
  "schemaVersion": 1,
  "policyVersion": "kice-2022-word-family-v1",
  "sources": [
    {
      "id": "curriculum-2022-basic",
      "name": "2022 개정 영어과 교육과정 기본 어휘",
      "url": "https://www.moe.go.kr/boardCnts/viewRenew.do?boardID=141&boardSeq=93458&lev=0"
    }
  ],
  "stats": {
    "total": 0,
    "inflection": 0,
    "derivation": 0,
    "explicit-form": 0,
    "related-form": 0
  },
  "aliases": [
    {
      "alias": "is",
      "canonicalId": 123,
      "relation": "inflection",
      "verificationClass": "official",
      "partOfSpeech": ["verb"],
      "senseRef": "curriculum-2022-basic:be:inflection",
      "sourceRef": "curriculum-2022-basic",
      "verified": true
    }
  ]
}
```

alias 생성 규칙은 다음 우선순위를 따른다.

1. 공식 목록의 괄호 안에 직접 표시된 형태를 등록한다.
2. 공식 지침의 굴절 사례와 사전 데이터로 확인되는 형태를 등록한다.
3. 불규칙형과 자주 쓰이는 파생형은 명시적인 확인 목록 또는 사전 매칭을 통과한 경우에만 등록한다.
4. 규칙만으로 만든 후보는 분석 보고서에만 남기고 `verified: true`가 아니면 런타임에 로드하지 않는다.

alias의 대표 관계 필드는 `relation` 하나이며 `inflection`, `derivation`, `explicit-form`, `related-form` 중 하나다. 통계 키도 같은 enum을 사용한다. `verificationClass`는 `official`, `dictionary-verified`, `product-policy` 중 하나다. `partOfSpeech`와 `senseRef`는 파생형·관련형처럼 의미가 달라질 수 있는 경우 필수다. `teacher`와 `student`는 공식 fixture가 아니라 사전 의미 확인을 거친 `dictionary-verified` derivation fixture로만 연결한다. 의미 근거가 없으면 자동으로 대표형에 연결하지 않는다.

검색 충돌 계약은 다음과 같다.

- canonical 표제어의 정확 일치는 항상 alias보다 우선한다.
- alias가 다른 canonical의 표제어와 같으면 alias를 런타임 인덱스에서 제외하고 canonical 검색만 유지한다.
- 하나의 alias가 둘 이상의 canonical에 연결되는 다중 후보는 허용하지 않는다. 해결 전까지 strict 검사를 실패시키고 런타임에서도 제외한다.
- category 필터는 alias가 아니라 연결된 canonical의 category를 기준으로 한다.
- 충돌 fixture는 `tests/fixtures/word-alias-collisions.json`에 고정한다.

### 4.3 교과서 단어 데이터

새 파일 `data/textbook-words.json`을 추가한다. 기존 `textbook-expressions.json`은 문장·숙어 묶음으로 유지한다.

교과서 단어 항목은 기존 단어 데이터와 같은 뜻·발음·예문 구조를 사용하되, `category: "textbook"`, `schoolLevels`, `gradeRefs`, `sourceRefs`, `contentSourceRefs`를 갖는다. `contentSourceRefs`는 `meaning`, `pronunciation`, `example` 배열로 구성한다. 기존 canonical 단어와 일치하면 새 항목을 만들지 않고 coverage manifest에서 근거만 추가한다. 기본 목록에 없는 단어만 교과서 단어 항목으로 등록한다.

`textbook`은 학교급별 세부 category를 새로 만들지 않고 하나의 사용자 필터인 `교과서 확인 어휘`로 노출한다. 허용 category, label, 설명, 통계 키, select option, badge 스타일, 예문 통계에 모두 `textbook`을 추가한다. 세부 학교급과 학년은 항목의 `schoolLevels`와 manifest scope에서 확인한다.

이번 릴리스의 단일 category select에서는 `중학교 + 교과서` 같은 복합 필터를 지원하지 않는다. `textbook`을 선택하면 모든 학교급의 교과서 확인 어휘를 보여 주며, 개별 학교급과 학년은 카드의 출처 정보에서 확인한다. 복합 필터는 별도 필터 UI와 결과 수 계약이 필요한 후속 범위다.

신규 textbook 항목의 예문은 `example-sentences.json`에 반드시 추가하고 `contentSourceRefs.example`로 근거를 연결한다. 기존 canonical 항목에 coverage만 추가하는 경우에는 기존 예문을 재사용하되, 교과서 evidence와 예문 evidence를 서로 혼동하지 않는다.

### 4.4 출처와 커버리지 manifest

새 파일 `data/coverage-manifest.json`은 원문 대신 근거 범위를 기록한다.

```json
{
  "schemaVersion": 1,
  "generatedAt": "2026-08-07T00:00:00.000Z",
  "sources": [
    {
      "id": "textbook-public-example-1",
      "registryId": "textbook-public-example-1",
      "name": "확인된 공개 교과서 자료",
      "artifactType": "public-page",
      "url": "https://public.example.invalid/source",
      "artifactSha256": "...",
      "extractedInputSha256": "...",
      "licenseStatus": "verified",
      "permissionEvidence": "source-license-record-1",
      "retrievalMethod": "manual-export",
      "parserVersion": "textbook-import-v1",
      "retrievedAt": "2026-08-07",
      "scopeId": "middle-2022-publisher-example"
    }
  ],
  "scopes": [
    {
      "id": "middle-2022-publisher-example",
      "schoolLevels": ["middle"],
      "grades": ["7"],
      "publisher": "확인된 출판사",
      "textbooks": ["확인된 교과서"],
      "revisionYear": 2022,
      "artifacts": [
        {
          "artifactId": "middle-2022-publisher-example-artifact-1",
          "sourceId": "textbook-public-example-1",
          "status": "verified"
        }
      ],
      "termInventory": [
        {
          "normalizedTerm": "example",
          "artifactId": "middle-2022-publisher-example-artifact-1",
          "status": "expected"
        }
      ],
      "expectedArtifacts": 1,
      "coveredArtifacts": 1,
      "coverageRatio": 1,
      "expectedTermCount": 1,
      "coveredTermCount": 1,
      "termCoverageRatio": 1
    }
  ],
  "coverage": [
    {
      "term": "example",
      "normalizedTerm": "example",
      "canonicalId": 123,
      "sourceId": "textbook-public-example-1",
      "scopeId": "middle-2022-publisher-example",
      "artifactId": "middle-2022-publisher-example-artifact-1",
      "status": "verified"
    }
  ]
}
```

출처의 `artifactSha256`은 입력 artifact 원본의 해시이고, `extractedInputSha256`은 import 직전 정규화된 단어 입력의 해시다. `licenseStatus`는 `verified`, `permission-required`, `unknown`, `rejected` 중 하나이며 `verified`만 배포한다. `licenseStatus`가 `verified`가 아니거나 `permissionEvidence`가 없으면 import와 strict 검사를 실패시킨다. source URL, 수집일, 두 해시, parser version이 없는 교과서 항목도 strict 모드에서 실패한다.

`scopes`는 등록된 corpus의 분모다. `scope.artifacts[]`가 artifact 분모를 정의하고 `scope.termInventory[]`가 artifact별 기대 term 분모를 정의한다. `coverage[]`의 `scopeId + artifactId`가 각 artifact를 식별한다. term의 고유키는 `scopeId + normalizedTerm`이며, 같은 scope에서 canonical 또는 alias로 연결된 term은 한 번만 센다. validator는 숫자 필드를 신뢰하지 않고 `artifacts[]`, `termInventory[]`, `coverage[]`를 비교해 누락·중복·초과 term을 검출한 뒤 `expectedArtifacts`, `coveredArtifacts`, `expectedTermCount`, `coveredTermCount`와 ratio를 재계산한다. 등록된 scope의 artifact·term ratio가 모두 1이 아니면 “확인된 범위 100%”로 표시하지 않는다.

### 4.4.1 source registry

source의 승인 근거는 `data/source-registry.json`에 고정한다. manifest의 각 source는 registry의 `registryId`를 가져야 한다. registry entry에는 `licenseStatus`, `permissionEvidence`, 승인된 content 종류(`word`, `meaning`, `pronunciation`, `example`), `artifactSha256`를 기록한다. `permissionEvidence`는 `type: "repository-record"`와 저장 경로 또는 `type: "public-url"`과 공개 근거 URL 중 하나이며, repository record를 사용하는 경우 strict 검사가 실제 파일 존재를 확인한다. manifest의 artifact hash와 registry의 승인 hash가 다르면 배포를 막는다. `contentSourceRefs`는 `licenseStatus: "verified"`인 registry source만 가리킬 수 있다.

registry의 최소 형태는 다음과 같다.

```json
{
  "sources": [
    {
      "id": "textbook-public-example-1",
      "licenseStatus": "verified",
      "approvedFor": ["word", "meaning", "pronunciation", "example"],
      "artifactSha256": "...",
      "permissionEvidence": {
        "type": "repository-record",
        "ref": "docs/source-evidence/textbook-public-example-1.md"
      }
    }
  ]
}
```

### 4.5 런타임 로딩 정책

| 파일 | 릴리스 정책 | 런타임 실패 시 동작 |
| --- | --- | --- |
| `words.json` | 필수 | 앱 복구 화면과 재시도 |
| `word-aliases.json` | 릴리스 필수 | alias 없이 canonical 검색을 유지하고 데이터 경고 표시 |
| `textbook-words.json` | 선택 | 교과서 확인 어휘만 비활성화하고 기본 검색 유지 |
| `coverage-manifest.json` | 출처 표시를 위한 릴리스 필수 | 검색은 유지하고 범위 정보 unavailable 상태 표시 |

strict 검사는 release 필수 파일을 모두 요구한다. build와 service worker는 같은 release version으로 이 파일 세트를 pin하며, 오프라인 재방문에서 이전 alias와 새 canonical 데이터가 섞이지 않도록 동일 cache namespace를 사용한다.

### 4.6 alias 런타임 인덱스와 metadata 반환

`loadDictionaryData()`는 alias와 manifest를 words 배열에 섞지 않고 다음 구조로 반환한다.

```js
{
  dictionary,
  metadata: {
    aliasStatus: "ready",
    aliasCount: 0,
    coverageStatus: "ready",
    textbookStatus: "ready",
    coverageMetadata: null
  }
}
```

로드 시 `applyAliasIndex(dictionary, aliasPayload)`가 verified alias를 정규화해 `aliasIndex: Map<normalizedAlias, canonicalId>`로 만든다. 검색기는 canonical·forms·한국어 키워드와 이 aliasIndex를 함께 조회하고, alias가 연결된 canonical의 `searchKeywords.english`에 alias를 주입하지 않는다. `searchWords()`의 반환값에는 `items`와 병렬인 `matchDetails`를 두며 각 항목은 `{ canonicalId, matchedTerm, source, relation, score }` 구조를 사용한다. alias 파일이 실패하면 `aliasStatus: "unavailable"`, `aliasCount: 0`으로 반환하고 기본 canonical 검색을 유지한다. manifest 실패는 `coverageStatus: "unavailable"`로 반환하며 정보 패널 숫자는 숨기고 `확인 불가`를 표시한다.

## 5. 생성과 검증 파이프라인

### 5.1 분석

새 `scripts/analyze-word-coverage.mjs`는 현재와 변경 후의 차이를 수치로 출력한다.

- 파일별 항목 수와 학교급별 수
- 정규화 표제어 중복
- 대표형·명시적 forms·alias 수
- 기본 데이터의 사전 매칭 실패와 뜻 누락
- 공식 사례 형태의 검색 가능 여부
- 교과서 source별 학교급·학년·출판사 커버리지
- alias 충돌과 검토 필요 후보

분석 결과는 `docs/reports/2026-08-07-school-vocabulary-baseline.md`와 `reports/school-vocabulary-baseline.json`에 저장하고 같은 데이터 변경 커밋에 함께 갱신한다. JSON에는 `inputFingerprint`와 source 목록을 저장해 generated timestamp가 달라도 같은 입력을 재현할 수 있게 한다.

### 5.2 alias 생성

새 `scripts/generate-word-aliases.mjs`는 canonical 데이터, 기존 forms, 공식 지침 사례, 허가된 사전 인덱스를 입력으로 사용한다. 결과는 결정적이어야 하며 동일한 입력에서 항목 순서와 ID가 바뀌지 않아야 한다.

생성기는 다음을 보장한다.

- canonical ID가 존재하는 alias만 출력한다.
- 영어 정규화 후 동일 alias를 한 번만 출력한다.
- canonical 표제어와 충돌하는 alias는 런타임에서 제외하고 충돌 보고서와 fixture에 기록한다.
- 하나의 alias가 여러 canonical을 가리키면 생성 결과를 실패시킨다.
- 검증되지 않은 후보를 배포 alias에 포함하지 않는다.
- alias 변경 시 sourceRef와 policyVersion을 함께 갱신한다.

### 5.3 교과서 import

새 `scripts/import-textbook-corpus.mjs`는 원문 자체가 아니라 다음 열을 가진 CSV/JSON을 입력으로 받는다.

```text
term,schoolLevel,grade,publisher,textbook,revisionYear,sourceId,status
```

입력 단계에서 정규화·중복 제거·canonical 연결을 수행한다. 기본 목록에 없는 신규 term은 허용 사전 목록에 등록되고 재배포 가능한 라이선스가 확인된 한국어 사전 데이터로만 뜻·발음·예문을 보강한다. 신규 항목은 단일 전역 ID 규칙을 따르고, `contentSourceRefs.meaning`, `contentSourceRefs.pronunciation`, `contentSourceRefs.example`를 채운다. 허가·사전 근거·예문 source 중 하나라도 없으면 import를 중단한다.

### 5.4 strict 검증

`check:data --strict`에 다음 검사를 추가한다.

- 기본 3,000개와 학교급별 기대 수
- 모든 canonical ID와 alias 관계
- alias 충돌과 중복
- sourceRef와 manifest source 존재 여부
- 교과서 term의 source·학교급·학년·상태
- `textbook` category의 label·통계·필터 계약
- manifest scope의 artifact·term inventory와 expected/covered ratio
- source artifact/input hash, license status, permission evidence, parser version
- 대표 항목의 예문 100% 커버리지
- 기존 데이터 파일과 신규 데이터 파일의 ID 충돌
- 검색 키워드에 canonical word, 기존 forms, verified alias가 포함되는지
- 공식 fixture `tests/fixtures/official-word-family-cases.json`의 required alias 100% 연결

`npm run verify`는 기존 단위 테스트, strict 데이터 검사, Pages build, Playwright E2E를 모두 실행한다. alias·manifest용 단위 테스트는 별도 파일로 분리해 500줄을 넘는 테스트 파일을 만들지 않는다.

허용 사전 목록은 source registry에서 관리한다. 뜻·발음·예문을 새로 채우는 source는 `licenseStatus: "verified"`이고 재배포 가능 근거가 있는 경우에만 사용한다. 현재 생성에 사용되는 `krdict-reader`와 사용자 제공 단어장은 각각 실제 라이선스·제공 허가를 확인한 뒤 registry에 등록하며, 확인 전에는 신규 textbook term을 생성하지 않는다.

공식 fixture는 다음처럼 canonical term과 필수 alias를 ID가 아닌 안정적인 단어로 기록한다. 생성기와 검증기가 현재 canonical ID를 조회하므로 ID 재할당과 무관하게 회귀 기준을 유지할 수 있다.

```json
[
  {
    "canonical": "be",
    "requiredAliases": ["am", "are", "is", "was", "were", "been", "being"],
    "relation": "inflection",
    "verificationClass": "official",
    "sourceRef": "curriculum-2022-basic"
  }
]
```

공식 문서가 직접 보장하지 않는 `teach → teacher`, `study → student`는 `tests/fixtures/dictionary-word-family-cases.json`에 별도로 기록한다. 이 fixture는 `verificationClass: "dictionary-verified"`, `sourceRef: "krdict-reader"`, 각 의미의 `senseRef`, `policyRef: "curriculum-2022-basic"`를 요구하며 공식 alias 수용 기준과 분리한다.

## 6. 런타임 검색과 UI

### 6.1 검색 순위

검색 점수는 다음 순서를 유지한다.

1. canonical 표제어 정확 일치
2. 기존 `forms`의 영어 정확 일치
3. verified alias 정확 일치
4. 한국어 정확 일치
5. canonical·forms·alias의 접두 일치
6. canonical·forms·alias의 포함 일치

검색 결과의 `items`는 canonical word만 담는다. 별도 `matchDetails`를 추가해 매칭 종류와 실제 검색 형태를 렌더링한다. alias가 여러 개 매칭되어도 카드는 한 장만 나온다.

### 6.2 결과 카드

`teacher` 검색 시 결과는 `teach` 대표 카드로 표시하고, 카드 상단에 `검색한 형태: teacher · 대표형: teach`를 보여 준다. 사용자가 canonical word를 직접 검색한 경우에는 해당 안내를 생략한다.

정보 패널에는 다음 통계를 추가한다.

- 공식 기본 어휘 수
- verified alias 수
- 확인된 교과서 단어 수
- 출처 manifest 수
- 현재 커버리지의 한계 안내

`업데이트 내역`에는 `2026.08.07` 데이터 커버리지 개선 기록을 추가한다. `발음 듣기`와 `말하기 점검`은 학습 행동 버튼으로서 절제된 `gi-pulse` 강조를 사용하고, `prefers-reduced-motion`에서는 애니메이션을 끈다. 출처 정보 버튼에는 pulse를 적용하지 않는다.

### 6.3 접근성과 모바일

- alias 안내는 시각 텍스트와 `aria-live` 검색 상태에 함께 포함한다.
- 검색 결과 카드와 버튼의 기존 `:focus-visible` 계약을 유지한다.
- 긴 alias와 출처 안내는 모바일에서 줄바꿈되며 가로 넘침을 만들지 않는다.
- 결과 수는 alias 개수가 아니라 canonical 카드 수를 기준으로 안내한다.
- 기존 360/375/390/540px 레이아웃과 초기 6개·추가 12개 페이지네이션을 유지한다.

## 7. 테스트와 수용 기준

### 단위·통합 테스트

- `be`가 `am`, `are`, `is`, `was`, `were`, `been`, `being`을 검색한다.
- `have`가 `has`, `had`, `having`을 검색한다.
- `write`가 `writes`, `wrote`, `written`, `writing`을 검색한다.
- `book/books`, `foot/feet`, `tall/taller/tallest` 관계가 유지된다.
- `teach/teacher`, `study/student`가 대표 카드 하나로 연결된다.
- `tests/fixtures/dictionary-word-family-cases.json`의 `teacher`와 `student` alias가 `relation`, `partOfSpeech`, `senseRef`, `policyRef`를 모두 갖는다.
- alias 충돌·없는 canonical ID·없는 sourceRef는 strict 검사를 실패시킨다.
- `tests/fixtures/word-alias-collisions.json`의 canonical 우선·충돌 제외 계약이 유지된다.
- 파일별 런타임 실패 정책이 유지되어 alias 파일 실패가 기본 canonical 검색을 막지 않는다.
- canonical exact 결과가 alias·prefix 결과보다 먼저 나온다.
- 기존 `유산 → asset`, `a` 결과 수, 페이지네이션 계약이 변하지 않는다.

### 브라우저 테스트

데스크톱과 390x844 모바일에서 다음을 확인한다.

- `is`, `teacher`, `student` 검색 결과
- 검색 형태와 대표형 안내
- 카테고리 필터와 결과 수
- 정보 패널의 커버리지 통계
- 업데이트 내역 날짜와 내용
- 키보드 포커스와 카드 이동
- 긴 alias 및 모바일 가로 넘침 없음
- 오프라인 재방문 후 canonical·alias 검색

### 수용 기준

- 공식 기준 3,000개가 누락·중복 없이 통과한다.
- `tests/fixtures/official-word-family-cases.json`에 기록된 공식 대표 사례 alias가 100% 검색된다.
- `tests/fixtures/dictionary-word-family-cases.json`에 기록된 사전 검증 파생형이 100% 검색된다.
- alias 검색이 중복 카드를 만들지 않는다.
- 등록된 textbook scope의 `coveredArtifacts / expectedArtifacts`와 `coveredTermCount / expectedTermCount`가 모두 100%일 때만 해당 scope를 완전 확인으로 표시한다.
- 교과서 항목은 출처·범위·상태·라이선스 근거를 확인할 수 있다.
- `npm run verify`가 통과한다.
- 실제 Cloudflare Pages URL에서 기본 검색, alias 검색, 모바일 흐름을 브라우저로 확인한다.
- UI 문구가 확인되지 않은 전국 단위 완전성을 암시하지 않는다.

### 성능·오프라인 예산

- `dist-pages/data` 전체 크기는 6MB 이하로 유지한다. 기준선을 넘으면 데이터 분할·지연 로딩을 먼저 검토한다.
- 파일 크기는 gzip이 아닌 UTF-8 raw bytes 기준으로 `dist-pages/data` 아래 모든 JSON을 합산한다.
- 데이터가 로드된 뒤 alias 검색은 `performance.mark("dictionary-search-start")`부터 `#results`의 결과 카드 또는 empty state 렌더 완료 mark까지를 측정하며, Playwright 5회 반복의 최댓값이 200ms 이내여야 한다.
- 서비스 worker precache 총량은 precache 대상 응답 본문의 raw bytes 합산 8MB 이하로 유지하고, release의 필수 data file set이 같은 cache version으로 설치된다.
- 390px 모바일에서 수평 overflow는 0이며, alias 안내·출처 안내가 줄바꿈으로 표시된다.

## 8. 구현 순서와 배포 경계

1. 현재 기준선 분석 보고서와 데이터 스키마 테스트를 추가한다.
2. alias payload·생성기·검증기를 추가하고 공식 사례를 우선 연결한다.
3. 런타임 병합·검색 순위·결과 카드 안내를 추가한다.
4. 교과서 import 형식과 manifest 검증을 추가한다.
5. 확보 가능한 공개·허가 자료를 source별로 import하고 coverage report를 생성한다.
6. 정보 패널·업데이트 내역·`gi-pulse`·모바일/접근성 회귀 테스트를 추가한다.
7. 전체 verify, Pages build, 배포 후 실제 브라우저 스모크를 수행한다.

구현 중 데이터 수가 크게 늘어날 경우 기능별 스크립트와 모듈을 분리하고 단일 코드 파일을 500줄 이상으로 만들지 않는다. 설계 문서 커밋은 구현 커밋과 분리한다.

배포 전까지 확인되지 않은 출판사 자료는 추가하지 않는다. 배포 후 alias 또는 데이터 문제가 발견되면 데이터 manifest와 JSON을 함께 이전 정상 커밋으로 롤백한다.

## 9. 잔여 위험

- 출판사별 교과서 원문과 공개 범위가 달라 전국 단위 coverage 수치는 지속적으로 변한다.
- 일부 파생형은 영어 사전의 품사·의미·표기 변형을 확인해야 하므로 자동 생성보다 검토 목록이 먼저 늘어날 수 있다.
- alias가 많아지면 오검색 후보가 증가할 수 있어 collision과 exact ranking을 strict하게 유지해야 한다.
- 정적 JSON이 커지면 초기 로드와 오프라인 캐시 용량을 측정해야 한다.
- `licenseStatus`가 `verified`가 아닌 source에서 뜻·발음·예문·단어를 배포하지 않는다. 원문을 저장하지 않더라도 추출 목록과 파생 콘텐츠의 재배포 권리를 source별로 재검토한다.
- 사용자 제공 자료도 permission evidence와 content source를 기록하지 못하면 import하지 않는다.
- 브라우저 음성 인식은 데이터 커버리지와 별개로 브라우저·권한·네트워크 제약을 가진다.

이 문서는 사용자가 승인한 “공식 기준 + 형태 확장 + 출처 기반 교과서 corpus” 설계를 구현 계획으로 전환하기 위한 기준 문서다. 구현은 별도의 계획 문서 검토 후 시작한다.
