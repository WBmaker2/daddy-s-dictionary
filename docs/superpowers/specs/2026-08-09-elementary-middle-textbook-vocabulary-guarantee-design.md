# 초등·중등 교과서 기초 어휘 보장 설계

- 작성일: 2026-08-09
- 상태: 초안, 구현 전
- 대상: `daddy's-dictionary`
- 목표: 초등학교와 중학교 학습에 필요한 기초 어휘를 빠짐없이 검색할 수 있도록 기준선과 교과서 근거를 분리하고, 각 범위의 완전성을 검증 가능한 형태로 제공한다.

## 1. 배경과 문제 정의

현재 앱의 기본 어휘는 2022 개정 교육과정 기반 3,000개이며 초등 800개, 중등 1,200개, 고등 1,000개로 나뉜다. 여기에 보강 어휘 407개와 교과서형 표현 82개가 추가되어 있지만, 실제 초등·중등 교과서 원문에서 추출한 단어 corpus는 아직 등록되지 않았다.

이 구조에서는 다음 문제가 발생한다.

- `january`처럼 초등 학습에서 자연스럽게 필요한 단어가 기본 3,000개에 없으면 검색되지 않는다.
- `may`나 `month`가 검색된다는 사실만으로 다른 월 이름까지 포함되었다고 판단할 수 없다.
- 교과서 원문과 출처 범위가 없으면 특정 출판사·학년·개정연도의 누락을 검증할 수 없다.
- “교과서 기초 어휘”와 “교육과정 기본 어휘”가 하나의 숫자로 합쳐지면 실제 교과서 보장 여부를 과장하게 된다.

따라서 이번 설계는 단어를 단순히 추가하는 것보다 **어떤 기준을 충족했을 때 보장이라고 부를 수 있는지**를 먼저 고정한다.

## 2. 보장 수준의 정의

“보장”은 하나의 전역 숫자가 아니라 세 가지 독립적인 상태로 표시한다.

| 보장 수준 | 의미 | 완전성의 분모 | 사용자에게 표시할 표현 |
| --- | --- | --- | --- |
| 교육과정 기준선 | 공식 기본 어휘 목록에 정의된 항목을 유지 | 공식 목록의 항목 수 | `교육과정 기본` |
| 초·중등 기초 기준선 | 한국 학습자가 초등·중등에서 먼저 익혀야 할 내부 필수 목록을 모두 제공 | 버전이 고정된 필수 목록 | `초등 기초 보강`, `중등 기초 보강` |
| 확인된 교과서 범위 | 허가된 실제 자료에서 확인한 단어를 범위별로 제공 | 등록된 artifact와 term inventory | `교과서 확인` |

초·중등 기초 기준선이 100%여도 전국의 모든 교과서가 100% 포함되었다는 뜻은 아니다. 반대로 교과서 확인 범위가 100%여도 등록된 특정 학년·출판사·개정연도 범위 안에서만의 100%다. 앱과 보고서는 이 두 의미를 절대 합쳐 표시하지 않는다.

### 2.1 이번 단계의 목표 범위

- 초등학교 영어 학습 범위: 초등 3~6학년
- 중학교 영어 학습 범위: 중학교 1~3학년
- 기존 공식 기준선: `elementary 800`, `middle 1200`을 보존
- 필수 보강 기준선: 달력·날짜·시간, 교실 생활, 가족·친구, 일상 동작, 기초 상태·성질, 장소·교통, 수·색·날씨 등 초·중등 학습에서 반복적으로 필요한 영역을 버전 고정 목록으로 관리
- 교과서 확인 범위: 실제로 허가와 해시가 확인된 학년·출판사·교과서·개정연도만 포함

전국 모든 출판사 교과서를 확보하기 전에는 제품 문구를 “전국 교과서 전체 포함”으로 쓰지 않는다.

## 3. 접근 방식 비교와 권장안

### 접근 A: 기초 단어를 수동으로 빠르게 추가

현재 데이터에 `january`, 월 이름, 요일, 날짜 관련 단어를 보강 어휘로 추가한다.

- 장점: 빠르게 검색 공백을 줄일 수 있고 저작권 문제가 적다.
- 단점: 교과서에서 실제로 등장했다는 증거가 없으며, 무엇을 빠짐없이 넣었는지 판정하기 어렵다.
- 사용 시점: 실제 교과서 corpus를 확보하기 전의 임시 사용자 가치 개선.

### 접근 B: 허가된 교과서 corpus만 가져오기

출판사·학년·교과서·개정연도별 원문 또는 허가된 단어 추출물을 등록하고, 해시와 권한을 검증한 후에만 가져온다.

- 장점: “확인된 교과서 범위”를 증거와 함께 말할 수 있다.
- 단점: 자료 확보와 권한 확인에 시간이 걸리고, 자료가 없는 범위는 여전히 확인 불가다.
- 사용 시점: 정확한 교과서 커버리지를 주장해야 하는 핵심 경로.

### 접근 C: 기초 기준선과 확인된 교과서 corpus를 병행

허가된 교과서가 없는 동안에는 별도 버전의 초·중등 필수 기준선을 운영하고, 확보된 교과서 자료는 별도 근거로 누적한다.

- 장점: `january` 같은 명백한 학습 공백을 즉시 줄이면서도 교과서 보장 주장을 과장하지 않는다.
- 단점: 두 종류의 상태와 출처를 UI·검증·문서에서 분리해야 한다.
- 권장 이유: 현재 앱의 `unavailable` 구조를 유지하면서 사용자 불편과 데이터 신뢰성 문제를 동시에 해결할 수 있다.

**권장안은 접근 C**다. 초·중등 기초 기준선은 제품 정책과 교육과정 근거로 완결성을 관리하고, 교과서 확인 어휘는 승인된 corpus 범위의 완결성만 별도로 관리한다.

## 4. 데이터 구조

### 4.1 기존 데이터의 역할 유지

- `data/words.json`: 교육과정 기본 canonical 단어. 기존 ID와 `elementary 800`, `middle 1200`, `high 1000`을 변경하지 않는다.
- `data/supplemental-words.json`: 기존 보강 데이터. 새 초·중등 필수 기준선과 임의 보강 항목을 섞지 않는다.
- `data/textbook-expressions.json`: 문장·표현 단위. 단일 단어의 교과서 증거를 대신하지 않는다.
- `data/textbook-words.json`: 실제 교과서 자료에서 확인된 단어. 승인된 출처와 scope가 없는 항목은 생성하지 않는다.
- `data/source-registry.json`: 출처, 사용 권한, 승인된 콘텐츠 종류, artifact hash를 관리한다.
- `data/coverage-manifest.json`: 학년·출판사·교과서·개정연도별 분모와 실제 커버리지를 관리한다.

### 4.2 초·중등 필수 기준선 파일

새 생성 입력 파일 `data/school-core-vocabulary.json`을 도입한다. 이 파일은 실제 교과서 원문을 복제하는 파일이 아니라, 제품이 “초등·중등 학습에 반드시 제공해야 한다”고 선언한 버전 고정 목록이다.

```json
{
  "schemaVersion": 1,
  "policyVersion": "school-core-v1",
  "sources": ["curriculum-2022-basic", "school-core-policy-v1"],
  "stats": {
    "total": 1,
    "elementary": 1,
    "middle": 1
  },
  "terms": [
    {
      "term": "january",
      "schoolLevels": ["elementary", "middle"],
      "gradeRefs": ["3", "4", "5", "6", "7", "8", "9"],
      "domain": "calendar",
      "required": true,
      "sourceRefs": ["school-core-policy-v1"],
      "reason": "월 이름 12개 세트의 누락 방지"
    }
  ]
}
```

기준선 입력의 각 항목은 다음을 갖는다.

- `term`: 원형 표제어. 영어는 소문자로 정규화하고 화면 표기는 별도 필드로 관리한다.
- `schoolLevels`: `elementary`, `middle` 중 하나 이상.
- `gradeRefs`: `3`~`9`의 학년 참조.
- `domain`: `calendar`, `classroom`, `family`, `daily-life`, `action`, `state`, `place`, `transport`, `number`, `color`, `weather` 등 고정 enum.
- `required`: 반드시 검색 가능해야 하는지 여부. `true`만 기준선 분모에 포함한다.
- `sourceRefs`: 교육과정·공개 교육 자료·제품 정책 등 근거 출처.
- `reason`: 해당 항목을 기준선에 포함한 학습상의 이유.

이 파일에서 `required: true`인 항목은 최종적으로 기존 canonical 데이터와 병합되어 하나의 검색 카드가 된다. 이미 `words.json`에 있는 단어는 새 카드로 복제하지 않고 기준선 근거만 추가한다. 없는 단어는 새 canonical ID를 append한다.

### 4.3 출처 클래스와 표시 우선순위

출처의 역할은 registry의 `sourceClass`와 단어의 `evidenceClass`로 나누어 관리한다. 기존 registry의 `official-curriculum`, `dictionary`, `product-policy` 값은 유지하고, 실제 교과서 자료를 위해 `textbook` source class를 추가한다. `school-core-policy`는 source class가 아니라 기초 기준선에 포함된 근거의 evidence class다.

evidence class는 다음 네 가지로 고정한다.

1. `official-curriculum`: 공식 교육과정 기본 목록
2. `textbook-verified`: 권한과 artifact hash가 확인된 실제 교과서 자료
3. `school-core-policy`: 초·중등 필수 기준선으로 채택한 교육 자료 또는 제품 정책
4. `dictionary-content`: 뜻·발음·예문을 보강하는 사전 자료

같은 단어에 여러 출처가 연결될 수 있다. 단어 카드는 하나만 만들고, 출처 배지는 다음 우선순위로 표시한다.

`교과서 확인` > `교육과정 기본` > `초·중등 기초 보강` > `사전 보강`

이 우선순위는 출처의 중요도 순서가 아니라 사용자에게 보여 줄 가장 구체적인 근거를 고르는 규칙이다. `january`가 기준선 파일에만 있으면 `초등 기초 보강`으로 표시하고, 나중에 교과서 artifact에서 확인되면 `교과서 확인`을 추가한다.

### 4.4 교과서 term 스키마

`data/textbook-words.json`의 신규 항목은 다음 provenance 필드를 필수로 한다.

```json
{
  "word": "january",
  "category": "textbook",
  "schoolLevels": ["elementary"],
  "gradeRefs": ["5"],
  "publisher": "등록된 출판사",
  "textbookRefs": ["등록된 교과서"],
  "revisionYear": 2022,
  "sourceRefs": ["approved-textbook-source-id"],
  "artifactId": "elementary-grade-5-artifact-1",
  "scopeId": "elementary-5-publisher-revision",
  "contentSourceRefs": {
    "meaning": ["krdict-reader"],
    "pronunciation": ["krdict-reader"],
    "example": ["approved-textbook-source-id"]
  }
}
```

교과서에 등장한 표기와 canonical 표제어가 다를 때는 `word`와 `forms`를 분리하고, 검색 alias로 연결한다. `January`의 대소문자 차이는 같은 표제어의 표기 변형으로 처리한다. `January's`처럼 문법 형태는 자동으로 새 단어로 등록하지 않고, 명시적인 형태 근거가 있을 때만 alias로 추가한다.

## 5. 출처 확보와 교과서 범위 모델

### 5.1 등록 전 필수 조건

교과서 자료는 다음 조건을 모두 만족해야 한다.

- 공개 또는 사용 허가가 확인된 source registry 항목
- `licenseStatus: "verified"`
- 사용 권한을 설명하는 `permissionEvidence`
- 원본 artifact의 `artifactSha256`
- 정규화된 import 입력의 `extractedInputSha256`
- parser version과 수집일
- 학교급·학년·출판사·교과서·개정연도 scope
- 단어별 뜻·발음·예문에 대한 content source reference

조건 하나라도 없으면 해당 자료는 `pending` 또는 `unavailable`로 남기며 배포 corpus에 넣지 않는다. 원문 교과서 자체는 저장소에 저장하지 않고, 허용된 추출 결과와 메타데이터만 저장한다.

### 5.2 scope 완전성

coverage manifest는 다음을 분모로 사용한다.

- `artifacts`: 해당 scope에서 확인해야 하는 자료 파일 또는 공개 자료 단위
- `termInventory`: 해당 artifact에서 기대하는 정규화 단어 목록
- `coverage`: 실제 import된 단어와 artifact의 연결

`coverageRatio: 1`은 등록된 scope 안의 artifact가 모두 확인되었다는 뜻이다. `termCoverageRatio: 1`은 등록된 scope의 term inventory가 모두 검색 데이터에 연결되었다는 뜻이다. 두 비율 모두 1이어도 scope 밖의 출판사나 교과서는 포함됐다고 말하지 않는다.

### 5.3 전체 보장 문구의 제한

다음 조건을 충족하기 전에는 “초등·중등 교과서 전체 보장”을 표시하지 않는다.

- 대상 개정연도에 대한 출판사 목록과 교과서 목록이 먼저 고정되어야 한다.
- 각 목록 항목에 승인된 artifact가 연결되어야 한다.
- 각 artifact의 term inventory와 extracted hash가 등록되어야 한다.
- 모든 선언된 scope의 artifact와 term coverage가 100%여야 한다.
- 누락·제외·판독 불가 항목이 별도 보고서에 없어야 한다.

이 조건을 충족하지 못한 경우 UI 문구는 `확인된 교과서 범위가 부분적으로 준비되었습니다` 또는 `교과서 범위 확인 불가` 중 실제 상태에 맞게 표시한다.

## 6. 생성·병합·검증 흐름

```text
출처 후보 수집
  -> source registry와 권한 검토
  -> 원본/추출 해시 고정
  -> 학년·출판사·교과서 scope 등록
  -> 단어·표현 정규화
  -> 기존 canonical 및 school-core와 중복 병합
  -> 뜻·발음·예문 출처 연결
  -> textbook-words와 coverage-manifest 생성
  -> strict 데이터 검증
  -> 검색·브라우저·성능 검증
  -> 릴리스
```

### 6.1 정규화 규칙

- 영어 표제어는 Unicode trim 후 소문자로 비교한다.
- 공백은 하나로 줄인다.
- 구두점이 있는 표현은 단어와 별도 expression으로 분류한다.
- 굴절형은 원형을 확인할 수 있을 때만 canonical과 alias 관계를 만든다.
- 대문자 표기만 다른 단어는 중복으로 만들지 않는다.
- 월·요일·계절처럼 고유명사로 표기되는 기초 어휘도 `school-core-policy` 기준선에서는 제외하지 않는다.

### 6.2 중복과 충돌 규칙

- 기존 canonical ID는 변경하거나 재할당하지 않는다.
- 같은 정규화 표제어가 여러 출처에 있으면 하나의 카드에 evidence를 병합한다.
- 기존 canonical과 충돌하는 교과서 term은 새 textbook 카드를 만들지 않고 기존 카드에 coverage evidence를 추가한다.
- 하나의 alias가 둘 이상의 canonical에 연결되면 import를 실패시킨다.
- 출처가 없는 뜻·발음·예문은 생성하지 않는다.
- `school-core-policy` 항목을 `textbook-verified`로 자동 승격하지 않는다.

## 7. 런타임과 UI 설계

### 7.1 검색 결과

검색어 `january`는 대소문자와 관계없이 하나의 canonical 카드로 검색되어야 한다. 결과에는 다음 정보가 표시된다.

- 표제어와 뜻
- `초등 기초 보강` 또는 `교육과정 기본` 배지
- 실제 교과서에서 확인된 경우 `교과서 확인` 배지
- 확인된 경우 학교급·학년·출판사·교과서 정보
- 검색한 형태와 대표형이 다를 때의 안내

`january`가 기준선에만 존재할 때는 교과서 확인으로 오인될 수 있는 문구를 표시하지 않는다.

### 7.2 필터와 상태

기존 category 필터와 호환되도록 canonical category는 `elementary`, `middle`, `high`, `textbook`을 유지한다. 별도 provenance/tier 필드는 다음 UI 상태에 사용한다.

- `초등 기초`: 초등학교 필수 기준선에 포함
- `중등 기초`: 중학교 필수 기준선에 포함
- `교과서 확인`: 등록된 실제 교과서 scope에서 확인
- `교육과정 기본`: 공식 기본 3,000개에 포함

교과서 manifest가 unavailable이면 교과서 필터는 검색을 거짓으로 확장하지 않고, 현재 상태를 `확인 불가`로 표시한다. 필수 기준선 파일이 실패하면 앱은 복구 화면으로 가지 않고 기존 canonical 검색을 유지하되 데이터 경고를 표시한다. 단, 릴리스 strict 검사는 실패한다.

### 7.3 업데이트 내역

이번 기능이 실제 릴리스될 때 업데이트 내역에 다음 종류의 기록을 남긴다.

- 초·중등 필수 기준선 버전과 추가된 주요 영역
- 교과서 확인 범위의 학교급·학년·출판사·개정연도
- coverage 상태가 `unavailable`에서 `partial` 또는 `verified`로 바뀐 경우
- `January` 등 사용자 신고로 확인된 누락이 보강된 경우

## 8. 검증과 릴리스 게이트

### 8.1 데이터 계약 검증

다음 검사를 모두 통과해야 한다.

- 기존 `words.json`의 총 3,000개와 초등 800개·중등 1,200개·고등 1,000개 유지
- `school-core-v1`의 `required: true` 항목 100%가 canonical 또는 검증된 alias로 검색 가능
- 초등 필수 12개월, 요일 7개, 계절 4개가 모두 검색 가능
- `january`, `february`, `march`, `december`, `month`, `weekday`, `date`, `year` 회귀 테스트 통과
- 중등 필수 기준선의 모든 항목에 학교급과 근거 출처가 존재
- 정규화 표제어와 alias 충돌 0건
- 신규 단어의 뜻·발음·예문과 source reference 누락 0건
- 교과서 term의 artifact, scope, hash가 registry와 일치
- manifest의 숫자 필드를 배열에서 재계산한 값과 일치
- unavailable 범위를 100%로 표시하는 데이터가 없음

### 8.2 검색·브라우저 검증

- `January`, `january`, `JANUARY`가 같은 카드로 연결되는지 확인
- 초등 필터에서 `january`와 초등 기초 배지가 보이는지 확인
- 중등 필터에서 중등 기준선 단어가 검색되는지 확인
- 교과서 근거가 없는 기준선 단어에 `교과서 확인` 배지가 잘못 표시되지 않는지 확인
- 교과서 manifest 실패 시 `확인 불가` 상태가 보이고 기본 검색은 유지되는지 확인
- 모바일 360px, 390px, 540px에서 배지·출처 정보·필터가 가로로 넘치지 않는지 확인
- 키보드 포커스와 검색 결과 안내가 기존 접근성 계약을 유지하는지 확인

### 8.3 성능과 오프라인 검증

- 새 기준선과 교과서 payload가 기존 Pages 데이터 예산을 넘지 않는지 확인
- service worker가 기준선, 교과서 단어, coverage manifest를 같은 릴리스 버전으로 pin하는지 확인
- 오프라인 재방문에서 이전 기준선과 새 coverage manifest가 섞이지 않는지 확인

## 9. 단계별 구현 순서

### 1단계: 초·중등 기준선 고정

- `school-core-vocabulary.json` 스키마와 `school-core-v1` domain enum 확정
- 달력·날짜·시간·교실·일상 등 필수 영역별 inventory 작성
- `january`를 포함한 필수 smoke set을 회귀 테스트로 고정
- 기준선 100%와 교과서 확인 상태를 별도 표시

### 2단계: 기준선 생성과 검색 연결

- 기존 canonical과 중복 병합하는 생성기 작성
- 신규 항목의 ID append와 source/evidence 생성
- 초등·중등 배지와 검색 결과 metadata 연결
- 누락 목록 보고서 자동 생성

### 3단계: 승인된 교과서 자료 등록

- 실제 사용 가능한 공개·허가 자료를 source registry에 등록
- 학년·출판사·교과서·개정연도 scope와 artifact hash 생성
- 교과서 단어 import와 coverage manifest 생성
- 검증된 범위만 `교과서 확인` 배지와 필터에 반영

### 4단계: 릴리스 감사와 운영 절차

- 데이터·검색·브라우저·성능 전체 검증
- 학교급별 누락 보고서와 coverage report 저장
- 업데이트 내역 기록
- 새 교과서 또는 개정판 추가 시 기존 scope를 덮어쓰지 않고 새 scope로 누적

## 10. 비목표와 위험 관리

- 저작권 교과서 원문을 저장소에 복제하지 않는다.
- 출처가 불명확한 웹 크롤링 결과를 교과서 근거로 사용하지 않는다.
- 형태 규칙만으로 단어를 무제한 생성하지 않는다.
- 모든 출판사와 모든 개정판을 확보하지 못한 상태에서 전국 완전성을 주장하지 않는다.
- 기초 기준선과 실제 교과서 확인 어휘를 하나의 통계로 합치지 않는다.

주요 위험은 자료 권한 지연, 출판사별 어휘 표기 차이, 단어와 표현의 경계, 개정판 변경, payload 증가다. 각 위험은 source registry fail-closed, canonical/alias 분리, scope별 manifest, 버전 고정 inventory, 성능 예산 검증으로 통제한다.

## 11. 완료 기준

이 설계의 구현은 다음을 모두 만족해야 완료로 본다.

1. 초·중등 필수 기준선의 버전과 분모가 코드와 문서에 고정되어 있다.
2. `january`를 포함한 기초 어휘가 실제 검색되고, 기준선과 교과서 근거가 올바르게 구분된다.
3. 기존 3,000개 교육과정 기준선의 ID·통계·검색 동작이 보존된다.
4. 승인되지 않은 교과서 자료가 배포 데이터와 coverage 분모에 들어가지 않는다.
5. 등록된 교과서 scope에 대해 artifact·term 단위의 누락과 해시 불일치를 자동 검출한다.
6. UI가 `확인 불가`, `부분 확인`, `확인된 범위`를 혼동 없이 표시한다.
7. 데이터 검증, 검색 회귀, 모바일 브라우저, 오프라인·성능 검증이 모두 통과한다.

이 문서의 “100%”는 선언된 기준선 또는 등록된 교과서 scope에만 적용한다. 선언되지 않은 교과서까지 포함되었다고 추정하지 않는 것이 이 기능의 핵심 품질 기준이다.
