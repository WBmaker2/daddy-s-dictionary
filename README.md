# 선생님의 영단어 사전 v1.1.0

2022 개정교육과정 영어 기본 어휘와 교과서형 표현을 검색하고, 한국어 뜻, 활용 예문, 발음 듣기, 말하기 점검을 제공하는 정적 오프라인 우선 PWA입니다.

## 현재 데이터

- 기본 어휘는 3,000개(초등 800, 중등 1,200, 고등 1,000), supplemental 보강 어휘는 407개, 교과서 표현은 82개입니다.
- school-core 기준선은 90개이며 초등 90/90, 중등 90/90이 검색 가능합니다. 검색에 병합되는 데이터는 총 3,516개이고 예문은 3,516개 항목에 연결되어 있습니다.
- 학습 확장 어휘 1차는 NGSL 1.2 후보에서 기존 항목과 겹치지 않는 500개를 별도 계층으로 제공합니다.
- 2차 주제 독해 어휘는 과학·사회·수학·예술·디지털 영역별 100개씩 총 500개이며, 기존 canonical 단어와 분리된 `subject-reading` 계층입니다. 이 계층은 교과서 수록이나 공식 교육과정 포함을 의미하지 않습니다.
- 3차 학습 묶음은 숙어·연어·파생어·유의어를 50개씩 총 200개 그룹으로 연결합니다. 새 canonical 단어를 200개 추가하는 방식이 아니라 기존 카드에 관계 검색과 학습 묶음을 보강합니다.
- 따라서 현재 런타임 검색 항목은 기본 병합 3,516개 + 1차 500개 + 2차 500개로 총 4,516개이며, 3차 관계 200개는 이 수에 중복해서 더하지 않습니다.
- verified 교과서 원문 corpus는 현재 `unavailable`입니다. 따라서 모든 초·중·고 교과서가 포함되었다고 간주하지 않으며, 앱의 교과서 범위 상태도 `확인 불가`로 표시합니다.
- 현재 교과서 scope는 승인된 artifact 0개, 확인된 term 0개이며, school-core 90/90 완료와는 독립적인 상태입니다. 이는 전국 교과서 전체의 완전성 주장이 아닙니다.
- 교과서 corpus를 추가하려면 승인된 source registry, 사용 권한, 원본 및 추출 결과 SHA-256이 모두 필요합니다. 검증 정보가 없으면 importer는 fail-closed로 중단합니다.

## 검색 동작

- 영어/한국어 양방향 검색은 정확한 표제어·대체 표기·한국어 뜻을 접두/포함 일치보다 먼저 정렬합니다.
- alias 형태를 검색하면 대표형 canonical 카드 하나만 표시하고, 카드에 `검색한 형태 · 대표형` 안내를 표시합니다. 기존 canonical ID는 변경하거나 재할당하지 않습니다.
- 첫 화면과 새 검색은 6개만 표시하며, `결과 12개 더 보기`로 18개, 30개처럼 늘립니다. 화면에는 전체 결과와 현재 표시 수를 함께 보여줍니다.

## 명령어

```bash
npm install
```

분석과 데이터 생성:

```bash
npm run analyze:data
npm run generate:data:aliases
npm run generate:data:learning-extension
npm run generate:data:subject-reading
npm run generate:data:word-relations
npm run import:data:textbook -- --source <artifact> --registry <registry> --output <output>
```

`import:data:textbook`은 verified source registry, permission evidence, source/artifact hash가 없으면 fail-closed로 실패합니다.

검사와 빌드:

```bash
npm run check:data
npm run check:data:strict
npm run check:data:partial
npm run check:performance
npm run build:pages
```

- `check:data`: 일반 데이터 계약과 기본 검색 데이터 검증
- `check:data:strict`: 릴리스에 필요한 snapshot, alias, source registry, coverage manifest까지 검증
- `check:data:partial`: 교과서 corpus가 아직 unavailable인 상태에서도 가능한 부분 검증
- `check:performance`: payload와 서비스워커 precache 용량, 필수 자산, 경로 계약 검증
- `build:pages`: 정적 Pages 배포 산출물 생성
- `generate:data:learning-extension`: NGSL 후보·뜻 seed·append-only ID 규칙으로 학습 확장 payload를 재생성
- `generate:data:subject-reading`: 주제별 후보·뜻 seed·append-only ID 규칙으로 2차 독해 어휘 payload를 재생성
- `generate:data:word-relations`: canonical ID에 관계를 연결하는 3차 학습 묶음 payload를 재생성

기존 ID의 뜻·예문을 명시적으로 보정해야 할 때만 두 generator에 `--refresh-content`를 붙입니다. 기본 실행은 기존 ID 변경을 거부합니다.

브라우저와 전체 검증:

```bash
npm run test:e2e
npm run verify
```

`test:e2e`는 `--repeat-each=5`로 실행됩니다. `verify`는 데이터 테스트, 데이터 검사, Pages 빌드, 성능 예산 검사, 브라우저 검사를 순서대로 실행합니다.

## 성능 계약

- `dist-pages/data` 전체는 6 MiB 이하이어야 합니다.
- 서비스워커 전체 precache 자산은 8 MiB 이하이어야 합니다.
- 검색 시작부터 결과 렌더링 mark까지 200ms 이하를 목표 계약으로 검사합니다.
- 모바일 브라우저에서 정보 패널과 검색 결과를 연 상태의 가로 overflow를 360, 375, 390, 540px 폭에서 검사합니다.
- 현재 byte 수치는 고정된 README 값으로 보장하지 않습니다. 최신 결과는 `npm run check:performance` 출력으로 확인합니다.

## 오프라인, 접근성, UI

- 앱 셸, 로컬 한글 폰트, 런타임 모듈과 데이터는 서비스워커가 프리캐시하여 오프라인 사용을 준비합니다. 선택 데이터가 없어도 기본 검색은 유지됩니다.
- 키보드 포커스, 스크린리더용 안내 영역, 독립적인 상태 메시지와 모바일 레이아웃을 함께 검증합니다.
- 화면의 `업데이트 내역` 버튼에서 앱 개발·개선 기록을 확인할 수 있습니다.
- 단계별 주요 버튼에는 `gi-pulse` 강조 효과를 사용하며, `prefers-reduced-motion` 환경에서는 애니메이션을 끕니다.
- 발음 듣기는 브라우저 `speechSynthesis`를 사용합니다. 말하기 점검은 `SpeechRecognition` 또는 `webkitSpeechRecognition` 지원, 권한, 네트워크 상태에 따라 제한될 수 있습니다.

## 데이터 출처

- `kice-word-lister-guide.pdf`: 2022 개정 교육과정 KICE Word Lister 자료집
- `krdict-reader-master/dict.entries.in`: 공개 영한 사전 원본
- `curriculum-wordbook.pdf`: 한국어 간단 뜻과 IPA 보강용 보조 자료
- `data/source-artifacts/NGSL_1.2_stats.csv`: 학습 확장 후보 선정용 NGSL 1.2 원본 artifact
- `data/source-artifacts/learning-extension-content-seeds.json`: 학습 확장 뜻 검토 seed와 출처 경계
- `data/source-artifacts/subject-reading-candidates.json`: 2차 주제 독해 후보 artifact
- `data/source-artifacts/subject-reading-content-seeds.json`: 주제 독해 뜻·예문 seed artifact
- `data/source-artifacts/word-relations-seeds.json`: 3차 관계 그룹 뜻·예문 seed artifact
- `docs/source-evidence/subject-reading-policy-v1.md`: 주제 독해의 출처·범위·검증 정책
- `docs/source-evidence/word-relations-policy-v1.md`: 관계 그룹의 canonical 연결·출처·검증 정책
- 교과서 corpus는 승인된 artifact가 등록된 뒤에만 source registry와 coverage manifest에 반영합니다.
