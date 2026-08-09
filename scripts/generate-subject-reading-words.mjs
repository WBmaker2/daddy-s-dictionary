import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { validateExampleQuality } from "./example-quality.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA_DIR = path.join(ROOT, "data");
const CANDIDATE_FILE = path.join(DATA_DIR, "source-artifacts", "subject-reading-candidates.json");
const SELECTED_FILE = path.join(DATA_DIR, "source-artifacts", "subject-reading-selected-candidates.json");
const SEED_FILE = path.join(DATA_DIR, "source-artifacts", "subject-reading-content-seeds.json");
const OUTPUT_FILE = path.join(DATA_DIR, "subject-reading-words.json");
const TARGET_PER_DOMAIN = 100;
const FIRST_ID = 4501;
const RETRIEVED_AT = "2026-08-09";
const CANDIDATE_SOURCE = "subject-reading-authored-candidates-v1";
const CONTENT_SOURCE = "subject-reading-authored-content-v1";
const DICTIONARY_SOURCE = "krdict-reader";
const DOMAINS = ["science", "society", "math", "arts", "digital"];

const DOMAIN_LABELS = {
  science: "과학",
  society: "사회",
  math: "수학",
  arts: "예술",
  digital: "디지털"
};

const FALLBACK_PAIRS = {
  science: [
    ["biodiversity", "생물 다양성", "한 지역에 여러 생물 종이 함께 살아가는 정도"], ["renewable", "재생 가능한", "다시 만들어져 계속 사용할 수 있는"], ["solar", "태양의", "태양과 관련된"], ["lunar", "달의", "달과 관련된"], ["respiration", "호흡", "생물이 산소를 이용해 에너지를 얻는 과정"], ["sensory", "감각의", "감각 기관이나 감각을 통해 느끼는"], ["thermal", "열의", "열과 관련된"], ["magnetic", "자석의, 자기의", "자석이나 자기장과 관련된"], ["conductivity", "전도성", "열이나 전기를 잘 전달하는 성질"], ["coastal", "해안의", "바다와 맞닿은 지역에 있는"], ["isotope", "동위 원소", "원자 번호는 같지만 질량이 다른 원자"], ["solute", "용질", "용액에 녹아 있는 물질"], ["alkaline", "알칼리성의", "염기성 성질을 가진"], ["filament", "필라멘트, 가느다란 섬유", "실처럼 가늘고 긴 물질"], ["genome", "유전체", "생물의 유전 정보를 모두 담은 물질"], ["microbial", "미생물의", "미생물과 관련된"], ["tectonic", "지각 변동의", "지구 표면의 판 움직임과 관련된"], ["invasive", "침입성의", "새로운 환경에 들어가 빠르게 퍼지는"], ["aquatic", "물속의", "물이나 수중 환경에 사는"], ["terrestrial", "육상의", "땅이나 육지에 사는"], ["geneticist", "유전학자", "유전 현상을 연구하는 과학자"], ["mitosis", "유사 분열", "세포가 같은 유전 정보를 가진 두 세포로 나뉘는 과정"], ["meiosis", "감수 분열", "생식세포가 만들어질 때 염색체 수가 줄어드는 분열"], ["neuron", "뉴런, 신경 세포", "신호를 전달하는 신경계의 세포"], ["neural", "신경의", "신경이나 신경계와 관련된"], ["cellular", "세포의", "세포와 관련된"], ["photosynthetic", "광합성의", "빛을 이용해 양분을 만드는 과정과 관련된"], ["respiratory", "호흡의", "호흡 기관이나 호흡 과정과 관련된"], ["digestive", "소화의", "음식을 분해하고 흡수하는 과정과 관련된"], ["skeletal", "뼈대의", "뼈나 골격과 관련된"], ["muscular", "근육의", "근육과 관련된"], ["circulatory", "순환의", "혈액이나 물질이 몸속을 도는 과정과 관련된"], ["immunology", "면역학", "몸이 질병을 막는 원리를 연구하는 학문"], ["pandemic", "세계적 유행병", "전염병이 여러 나라에 널리 퍼지는 현상"], ["sustainable", "지속 가능한", "환경과 자원을 해치지 않고 오래 유지할 수 있는"], ["sustainability", "지속 가능성", "환경과 사회를 오래 유지할 수 있는 성질"], ["deforestation", "산림 파괴", "숲을 없애는 일"], ["desertification", "사막화", "땅이 점점 메마르고 사막처럼 변하는 현상"]
  ],
  society: [
    ["infrastructure", "사회 기반 시설", "교통, 통신, 전기처럼 사회 운영에 필요한 시설"], ["healthcare", "보건 의료", "사람의 건강을 돌보고 치료하는 활동"], ["rights", "권리", "사람이 마땅히 누리거나 행사할 수 있는 자격"], ["governance", "통치, 관리 체계", "조직이나 사회를 운영하는 방식"], ["colonial", "식민지의", "식민지나 식민 통치와 관련된"], ["archive", "기록 보관소", "중요한 자료를 모아 보관하는 곳이나 자료"], ["artifact", "유물", "과거 사람이 만들어 사용한 물건"], ["census", "인구 조사", "사람 수와 생활 정보를 조사하는 일"], ["municipal", "지방 자치 단체의", "시나 군 같은 지방 행정과 관련된"], ["demographic", "인구 통계의", "인구의 구성과 변화에 관한"], ["archaeology", "고고학", "옛사람의 유물과 흔적을 연구하는 학문"], ["accountability", "책임성", "결과에 대해 설명하고 책임지는 태도"], ["activism", "사회 운동", "사회 문제를 바꾸기 위해 행동하는 활동"], ["bureaucracy", "관료 제도", "공무원이 규칙과 절차에 따라 행정을 처리하는 체계"], ["displacement", "강제 이주", "사람이 살던 곳에서 다른 곳으로 밀려나는 일"], ["entrepreneurship", "기업가 정신", "새로운 일을 기획하고 실행하려는 태도"], ["legislative", "입법의", "법을 만들거나 법률 기관과 관련된"], ["marginalized", "소외된", "사회에서 기회나 목소리를 충분히 얻지 못한"], ["negotiator", "협상가", "서로 다른 의견을 조정해 합의를 이끌어 내는 사람"], ["transparency", "투명성", "과정과 정보를 숨김없이 공개하는 성질"], ["civic", "시민의", "시민과 공동체 생활에 관련된"], ["multicultural", "다문화의", "여러 문화가 함께 존재하는"], ["parliamentary", "의회의", "의회와 의회 활동에 관련된"], ["residential", "주거의", "사람이 생활하는 집이나 지역에 관련된"], ["territorial", "영토의", "국가나 지역의 땅과 관련된"], ["communal", "공동체의", "여러 사람이 함께 사용하는 공동체와 관련된"], ["electorate", "유권자 전체", "선거에서 투표할 권리가 있는 사람들"], ["fiscal", "재정의", "정부나 기관의 수입과 지출에 관련된"], ["mandate", "권한, 위임", "어떤 일을 하도록 맡겨진 권한이나 명령"], ["nationalist", "민족주의자", "자기 민족이나 국가를 중요하게 여기는 사람"], ["parliamentarian", "국회의원", "의회에서 법과 정책을 논의하는 사람"], ["participatory", "참여형의", "사람들이 의사 결정에 직접 참여하는"], ["presidency", "대통령직", "대통령의 지위나 임기"], ["reconciliation", "화해", "갈등하던 사람들이 다시 관계를 회복하는 일"], ["referendum", "국민 투표", "중요한 문제를 국민의 투표로 결정하는 제도"], ["unionize", "노동조합을 만들다", "노동자들이 권리를 위해 조합을 조직하다"]
  ],
  math: [
    ["integer", "정수", "소수점 이하가 없는 수"], ["theorem", "정리", "증명할 수 있는 수학적 명제"], ["algebra", "대수학", "문자와 기호로 수와 관계를 다루는 수학 분야"], ["calculus", "미적분학", "변화와 넓이 등을 다루는 수학 분야"], ["perimeter", "둘레", "도형의 바깥쪽 선을 모두 더한 길이"], ["perpendicular", "수직인", "두 선이 직각으로 만나는"], ["median", "중앙값", "자료를 순서대로 놓았을 때 가운데에 있는 값"], ["approximation", "근삿값", "정확한 값에 가깝게 나타낸 값"], ["logarithm", "로그", "거듭제곱 관계를 나타내는 수"], ["vector", "벡터", "크기와 방향을 함께 나타내는 양"], ["fractional", "분수의", "전체를 여러 부분으로 나눈 수와 관련된"], ["congruent", "합동인", "모양과 크기가 서로 같은"], ["percentile", "백분위수", "자료에서 특정 비율의 위치를 나타내는 값"], ["quadratic", "이차의", "제곱 항을 포함하는"], ["integral", "적분", "작은 양을 계속 더해 넓이나 양을 구하는 계산"], ["geometric", "기하학의", "도형과 공간의 성질을 다루는"], ["algebraic", "대수적인", "문자와 식으로 수학 관계를 나타내는"], ["analytical", "분석적인", "부분과 관계를 나누어 살펴보는"], ["trigonometry", "삼각법", "삼각형의 변과 각 사이 관계를 다루는 분야"], ["trigonometric", "삼각법의", "삼각형의 각과 변 관계에 관한"], ["topology", "위상 수학", "모양의 연결과 연속성을 다루는 수학 분야"], ["polynomial", "다항식", "여러 항을 더하거나 뺀 식"], ["divisibility", "나누어떨어짐", "어떤 수를 나머지 없이 나눌 수 있는 성질"], ["factorial", "계승", "어떤 자연수부터 1까지를 차례로 곱한 값"], ["discrete", "이산적인", "연속되지 않고 하나씩 나뉘어 있는"], ["codomain", "공역", "함수에서 대응되는 값이 속하는 전체 집합"], ["exponential", "지수의", "거듭제곱이나 지수와 관련된"], ["logarithmic", "로그의", "로그를 이용한 계산이나 관계에 관한"], ["summation", "합산", "여러 수를 모두 더하는 일"], ["permutation", "순열", "여러 대상을 순서를 정해 배열하는 방법"], ["binomial", "이항의", "두 항으로 이루어진 식이나 관계에 관한"], ["variance", "분산", "자료가 평균에서 얼마나 떨어져 있는지를 나타내는 값"], ["lemma", "보조 정리", "더 큰 정리를 증명하는 데 쓰는 작은 정리"], ["counterexample", "반례", "어떤 주장이 항상 맞지 않음을 보여 주는 예"], ["cartesian", "데카르트의", "좌표를 이용해 점과 도형을 나타내는 방식의"], ["euclidean", "유클리드 기하학의", "평면 도형과 공간의 기본 성질에 관한"], ["determinant", "행렬식", "정사각행렬에서 계산되는 특별한 수"], ["metric", "거리의", "두 점 사이의 거리를 나타내는"], ["mapping", "사상, 대응", "한 집합의 원소를 다른 집합의 원소에 대응시키는 관계"], ["subset", "부분집합", "큰 집합에 포함된 작은 집합"], ["cardinality", "기수", "집합에 들어 있는 원소의 개수를 나타내는 수"], ["combinatorial", "조합론의", "대상을 고르고 배열하는 방법에 관한"], ["stochastic", "확률적인", "우연과 확률에 따라 달라지는"], ["scalar", "스칼라", "크기만 있고 방향은 없는 양"], ["tensor", "텐서", "여러 방향의 수 관계를 나타내는 수학적 대상"]
  ],
  arts: [
    ["artwork", "예술 작품", "예술가가 만든 그림, 조각, 작품"], ["photography", "사진술", "사진을 찍고 표현하는 예술 활동"], ["ceramic", "도자기의", "흙을 빚어 굽는 재료나 작품에 관한"], ["textile", "직물", "실을 짜서 만든 천이나 섬유 재료"], ["vocal", "성악의, 목소리의", "사람의 목소리로 노래하는"], ["instrumental", "기악의", "악기를 연주해 표현하는"], ["theatrical", "연극의", "연극 공연이나 무대와 관련된"], ["illustrator", "삽화가", "글의 내용을 그림으로 표현하는 사람"], ["mural", "벽화", "벽면에 그린 큰 그림"], ["melodic", "선율의", "노래나 음악의 가락과 관련된"], ["harmonic", "화음의", "여러 음이 어울리는 화음과 관련된"], ["portraiture", "초상화", "사람의 모습을 표현하는 그림이나 사진"], ["curation", "전시 기획", "작품을 골라 전시와 설명을 구성하는 일"], ["impressionism", "인상주의", "빛과 순간의 느낌을 표현한 예술 사조"], ["orchestral", "관현악의", "여러 악기가 함께 연주하는 오케스트라의"], ["libretto", "오페라 대본", "오페라나 음악극의 가사와 대사"], ["percussion", "타악기", "두드리거나 흔들어 소리 내는 악기"], ["acoustics", "음향학", "소리의 발생과 전달을 연구하는 분야"], ["cinematography", "영화 촬영술", "영화의 화면과 움직임을 촬영하는 기술"], ["animator", "애니메이터", "움직이는 그림이나 영상을 만드는 사람"], ["storyboard", "스토리보드", "영상 장면의 순서와 구도를 미리 그린 계획표"], ["typography", "타이포그래피", "글자의 모양과 배치를 디자인하는 일"], ["watercolor", "수채화", "물에 물감을 풀어 그린 그림"], ["printmaking", "판화 제작", "판에 그림을 새겨 여러 장 찍는 미술 활동"], ["protagonist", "주인공", "이야기에서 중심이 되는 인물"], ["antagonist", "적대 인물", "주인공과 맞서는 인물"], ["soundtrack", "음악 삽입곡", "영화나 영상에 사용되는 음악"], ["fresco", "프레스코화", "젖은 벽에 안료를 발라 그리는 그림"], ["etching", "에칭, 동판화", "판에 선을 새겨 찍는 판화 기법"], ["lithograph", "석판화", "돌이나 금속판에 그려 찍는 판화"]
  ],
  digital: [
    ["coding", "코딩", "컴퓨터가 실행할 수 있도록 명령을 작성하는 일"], ["algorithm", "알고리즘", "문제를 해결하기 위한 단계별 절차"], ["browser", "웹 브라우저", "웹 페이지를 열어 보는 프로그램"], ["query", "검색어, 질의", "자료를 찾거나 정보를 요청하는 말이나 명령"], ["download", "다운로드", "인터넷에서 파일을 기기로 받아 오는 일"], ["login", "로그인", "아이디와 비밀번호로 서비스에 들어가는 일"], ["smartphone", "스마트폰", "통화와 인터넷 기능을 함께 갖춘 휴대 전화"], ["app", "앱, 응용 프로그램", "특정 기능을 수행하도록 만든 프로그램"], ["wireless", "무선의", "전선 없이 신호를 주고받는"], ["literacy", "정보 활용 능력", "글이나 정보를 읽고 활용하는 능력"], ["misinformation", "잘못된 정보", "사실과 다르거나 부정확한 정보"], ["interface", "사용자 화면, 인터페이스", "사람과 기기가 서로 명령과 결과를 주고받는 부분"], ["encryption", "암호화", "정보를 다른 사람이 바로 읽지 못하게 바꾸는 기술"], ["malware", "악성 소프트웨어", "기기나 정보를 해치도록 만든 프로그램"], ["phishing", "피싱", "사람을 속여 개인정보를 빼내는 행위"], ["settings", "설정", "기기나 프로그램의 작동 방식을 정하는 항목"], ["podcast", "팟캐스트", "인터넷으로 들을 수 있는 정기 오디오 방송"], ["spreadsheet", "스프레드시트", "표 형태로 자료를 계산하고 정리하는 프로그램"], ["backup", "백업", "자료를 잃지 않도록 복사해 보관하는 일"], ["digitalize", "디지털화하다", "자료나 과정을 디지털 방식으로 바꾸다"], ["cyber", "사이버 공간의", "컴퓨터 네트워크와 온라인 공간에 관련된"], ["cybersecurity", "사이버 보안", "온라인 정보와 기기를 지키는 활동"], ["webpage", "웹 페이지", "인터넷에서 하나의 화면으로 열리는 문서"], ["hyperlink", "하이퍼링크", "다른 웹 페이지나 자료로 연결되는 링크"], ["streaming", "스트리밍", "파일을 모두 내려받지 않고 바로 재생하는 방식"], ["authentication", "인증", "사용자나 정보가 맞는지 확인하는 과정"], ["username", "사용자 이름", "서비스에서 사용자를 구별하는 이름"], ["decryption", "복호화", "암호화된 정보를 다시 읽을 수 있게 바꾸는 일"], ["developer", "개발자", "프로그램이나 서비스를 만드는 사람"], ["interactive", "상호 작용하는", "사용자의 행동에 따라 반응하는"], ["metadata", "메타데이터", "자료의 내용과 특징을 설명하는 정보"], ["archive", "보관 자료, 아카이브", "오래 보존하거나 다시 사용하려고 모아 둔 자료"], ["formatting", "서식 지정", "글이나 자료의 모양과 배치를 정하는 일"], ["downloadable", "다운로드할 수 있는", "기기로 내려받아 사용할 수 있는"], ["virtualization", "가상화", "컴퓨터 자원을 가상 환경처럼 나누어 쓰는 기술"], ["robotics", "로봇 공학", "로봇의 설계와 움직임을 연구하는 분야"], ["algorithmic", "알고리즘의", "정해진 절차와 규칙에 따라 처리하는"], ["networking", "네트워킹", "컴퓨터나 사람을 연결해 정보를 주고받는 일"], ["digitalization", "디지털 전환", "아날로그 자료와 업무를 디지털 방식으로 바꾸는 과정"], ["cybercrime", "사이버 범죄", "컴퓨터 네트워크를 이용해 저지르는 범죄"], ["disinformation", "허위 정보", "사람을 속이려는 의도로 퍼뜨리는 거짓 정보"], ["bandwidth", "대역폭", "통신망이 일정 시간에 전달할 수 있는 정보의 양"], ["clickable", "클릭할 수 있는", "마우스나 화면을 눌러 선택할 수 있는"], ["configuration", "구성 설정", "기기나 시스템의 구성과 작동 조건"], ["cryptography", "암호학", "정보를 안전하게 주고받는 방법을 연구하는 분야"], ["debug", "오류를 찾아 고치다", "프로그램의 문제를 찾아 수정하다"], ["debugging", "디버깅", "프로그램의 오류를 찾아 고치는 과정"], ["deployment", "배포", "완성한 프로그램을 실제 환경에서 사용할 수 있게 하는 일"], ["endpoint", "엔드포인트", "네트워크에서 통신이 시작되거나 끝나는 지점"], ["firmware", "펌웨어", "기기의 기본 동작을 제어하는 내장 프로그램"], ["operating", "작동하는, 운영의", "기기나 조직이 작동하거나 운영되는 것과 관련된"], ["plugin", "플러그인", "프로그램에 기능을 더해 주는 추가 모듈"], ["reboot", "재부팅하다", "컴퓨터나 기기를 껐다가 다시 시작하다"], ["router", "라우터", "네트워크 사이에서 자료를 전달하는 장치"], ["runtime", "실행 시간 환경", "프로그램이 실제로 실행되는 환경"], ["screenshot", "화면 캡처", "화면에 보이는 모습을 이미지로 저장한 것"], ["syntax", "문법", "프로그램 명령을 작성할 때 지켜야 하는 규칙"], ["touchscreen", "터치스크린", "화면을 손가락으로 눌러 조작하는 장치"], ["troubleshoot", "문제를 해결하다", "기기나 프로그램의 원인을 찾아 문제를 해결하다"], ["workflow", "작업 흐름", "일이 처리되는 순서와 과정"]
  ]
};

const EXTRA_FALLBACK_PAIRS = {
  postulate: ["공리", "증명하지 않고 참이라고 받아들이는 기본 명제"],
  tapestry: ["태피스트리", "실로 그림이나 무늬를 짜 넣은 장식용 직물"],
  biometric: ["생체 인증의", "지문이나 얼굴처럼 몸의 특징을 이용하는"],
  blockchain: ["블록체인", "거래 기록을 여러 컴퓨터에 나누어 저장하는 기술"]
};

// The local dictionary exposes several unrelated first senses for technical terms.
// Keep reviewed school-facing senses explicit instead of guessing from the first hit.
const CURATED_SENSE_OVERRIDES = {
  friction: ["마찰", "서로 맞닿은 두 물체가 움직일 때 운동을 방해하는 힘"],
  acceleration: ["가속도", "물체의 속도가 변하는 빠르기를 나타내는 양"],
  circuit: ["회로", "전류가 흐르도록 연결된 전기 장치의 길"],
  sediment: ["퇴적물", "물이나 바람에 운반된 물질이 쌓여 생긴 물질"],
  skeleton: ["골격", "몸을 지지하고 모양을 이루는 뼈의 구조"],
  reproduction: ["생식, 번식", "생물이 자기와 같은 종류의 개체를 만들어 내는 과정"],
  circulation: ["순환", "혈액이나 물질이 몸속을 도는 과정"],
  conservation: ["보존", "자연과 자원을 보호하여 오래 유지하는 일"],
  contamination: ["오염", "물질에 해로운 물질이 섞여 깨끗하지 않게 되는 상태"],
  salinity: ["염분", "물에 녹아 있는 소금의 양"],
  precipitation: ["강수", "비나 눈 등이 대기에서 지표로 떨어지는 현상"],
  authority: ["권한, 권위", "명령하거나 판단할 수 있는 공식적인 힘이나 자격"],
  migration: ["이주", "사람이나 동물이 한 지역에서 다른 지역으로 이동하는 일"],
  discrimination: ["차별", "사람이나 집단을 합리적 이유 없이 다르게 대하는 일"],
  alliance: ["동맹", "나라나 조직이 공동의 목적을 위해 맺는 협력 관계"],
  jurisdiction: ["관할권", "법원이나 기관이 사건을 맡아 판단할 수 있는 권한과 범위"],
  tariff: ["관세", "나라 사이에 물건을 사고팔 때 부과하는 세금"],
  emigration: ["이민, 국외 이주", "자기 나라를 떠나 다른 나라로 옮겨 가는 일"],
  statute: ["법률", "국가나 기관이 정하여 지키도록 한 규칙"],
  indigenous: ["토착의, 원주민의", "어떤 지역에서 예부터 살아온 사람이나 생물에 관한"],
  coalition: ["연합", "여러 집단이나 정당이 공동의 목적을 위해 결합하는 일"],
  consensus: ["합의", "여러 사람이 의견을 조정하여 함께 받아들이는 결론"],
  corruption: ["부패", "공적인 권한을 사적인 이익을 위해 부당하게 사용하는 일"],
  contractor: ["계약자, 도급업자", "공사나 서비스를 계약에 따라 맡아 수행하는 사람이나 회사"],
  assimilation: ["동화", "한 집단의 문화가 다른 집단의 문화와 섞여 비슷해지는 과정"],
  decimal: ["소수의, 십진법의", "소수점을 사용하여 수를 나타내는 방식과 관련된"],
  axis: ["축, 좌표축", "좌표에서 위치를 나타내는 기준이 되는 직선"],
  circumference: ["원주", "원의 둘레를 이루는 선이나 그 길이"],
  translation: ["평행이동", "도형을 모양과 크기 그대로 일정한 방향으로 옮기는 변환"],
  quotient: ["몫", "나눗셈에서 피제수를 제수로 나눈 결과"],
  remainder: ["나머지", "나눗셈에서 끝까지 나누어지지 않고 남는 수"],
  composite: ["합성수", "1과 자기 자신 이외의 약수도 가지는 자연수"],
  matrix: ["행렬", "수를 직사각형 모양으로 배열한 수의 표"],
  logical: ["논리적인", "앞뒤 관계가 맞고 이치에 맞는"],
  uncertain: ["불확실한", "결과나 사실을 분명히 알 수 없는"],
  linear: ["선형의", "변화가 직선 관계로 나타나거나 일차식과 관련된"],
  intercept: ["절편", "그래프가 좌표축과 만나는 점의 좌표"],
  derivative: ["도함수, 미분", "함수의 변화율을 나타내는 수학적 표현"],
  dividend: ["피제수", "나눗셈에서 나누어지는 수"],
  irrational: ["무리수의", "두 정수의 비로 정확히 나타낼 수 없는 수와 관련된"],
  imaginary: ["허수의", "제곱하여 음수가 되는 수를 포함하는 수와 관련된"],
  deviation: ["편차", "자료의 값이 평균에서 얼마나 떨어져 있는지를 나타내는 차이"],
  regression: ["회귀 분석", "자료 사이의 관계를 이용해 값을 추정하는 통계 방법"],
  progression: ["수열, 진행", "일정한 규칙에 따라 차례로 이어지는 수나 상태의 흐름"],
  recurrence: ["점화, 재귀", "앞의 항이나 상태를 이용해 다음 항을 정하는 관계"],
  induction: ["수학적 귀납법", "기초 단계와 다음 단계의 성립을 보여 명제를 증명하는 방법"],
  conjecture: ["추측, 추정", "아직 증명되지는 않았지만 참일 것으로 생각하는 명제"],
  magnitude: ["크기", "수나 벡터가 나타내는 양의 크기"],
  corollary: ["따름정리", "이미 증명된 정리에서 곧바로 따라 나오는 명제"],
  building: ["건축물, 건축", "사람이 사용하도록 지은 건물이나 그것을 짓는 활동"],
  drawing: ["그림, 그리기", "선과 색으로 대상을 나타내는 미술 활동이나 작품"],
  sketch: ["스케치", "대상이나 장면의 특징을 빠르게 그린 간단한 그림"],
  script: ["대본", "공연이나 영상에서 말과 장면을 적어 둔 글"],
  inspiration: ["영감", "새로운 작품이나 생각을 떠올리게 하는 자극"],
  performer: ["공연자", "무대에서 연기하거나 음악과 춤을 보여 주는 사람"],
  dynamics: ["셈여림, 음량 변화", "음악에서 소리의 세기와 그 변화를 나타내는 요소"],
  notation: ["기보, 표기법", "음악의 소리와 리듬을 기호로 적는 방법"],
  timbre: ["음색", "같은 높이의 소리도 악기나 목소리에 따라 다르게 들리는 특징"],
  installation: ["설치 미술, 설치", "공간에 작품을 배치하여 의미와 경험을 만드는 예술"],
  renaissance: ["르네상스", "14세기부터 유럽에서 고대 문화를 되살리며 발전한 예술과 사상의 흐름"],
  setting: ["배경", "이야기나 장면이 펼쳐지는 시간과 장소"],
  hardware: ["하드웨어", "컴퓨터를 이루며 손으로 만질 수 있는 물리적 장치"],
  audio: ["오디오, 음성 자료", "컴퓨터나 인터넷에서 소리로 저장되고 재생되는 자료"],
  keyboard: ["키보드", "문자와 명령을 입력하는 컴퓨터용 자판"],
  tablet: ["태블릿", "화면을 손가락으로 눌러 조작하는 휴대용 컴퓨터"],
  citation: ["인용, 출처 표시", "다른 자료의 내용을 사용했음을 밝히는 표시나 인용문"],
  firewall: ["방화벽", "외부의 허가받지 않은 네트워크 접근을 막는 보안 장치"],
  notification: ["알림", "앱이나 기기가 새로운 소식이나 상태를 알려 주는 메시지"],
  subscription: ["구독", "정해진 기간 동안 콘텐츠나 서비스를 계속 이용하는 계약"],
  automation: ["자동화", "사람이 하던 작업을 기계나 프로그램이 자동으로 처리하게 하는 일"],
  accessibility: ["접근성", "장애를 포함한 다양한 사용자가 정보와 서비스를 이용할 수 있는 정도"],
  keyword: ["핵심어, 검색어", "글이나 검색에서 내용을 대표하여 찾는 데 쓰는 중요한 말"],
  cache: ["캐시", "자주 쓰는 데이터를 빠르게 사용하려고 임시로 저장하는 공간"],
  compiler: ["컴파일러", "사람이 작성한 프로그램 코드를 기계가 실행할 수 있는 형태로 바꾸는 프로그램"],
  connectivity: ["연결성", "기기나 네트워크가 서로 연결되어 정보를 주고받을 수 있는 성질"],
  console: ["콘솔, 명령창", "사용자가 명령을 입력하고 프로그램의 결과를 확인하는 화면이나 장치"],
  latency: ["지연 시간", "명령을 보낸 뒤 결과가 나타날 때까지 걸리는 시간"],
  protocol: ["통신 규약", "기기나 프로그램이 정보를 주고받을 때 지키는 약속"],
  repository: ["저장소", "코드나 자료를 모아 보관하고 관리하는 공간"],
  moderation: ["콘텐츠 관리", "온라인에서 게시물과 대화를 점검하고 관리하는 일"],
  dashboard: ["대시보드", "중요한 정보와 상태를 한 화면에서 보여 주는 화면"],
  operating: ["작동하는, 운영의", "기기나 시스템이 작동하거나 운영되는 것과 관련된"]
};

function readJson(file) { return JSON.parse(fs.readFileSync(file, "utf8")); }
function writeJson(file, value) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, "utf8"); }
function normalizeEnglish(value) { return String(value ?? "").toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, " ").trim(); }
function unique(values) { return [...new Set(values.filter((value) => typeof value === "string" && value.trim()))]; }
function decodeHtml(value) { return value.replace(/&nbsp;/g, " ").replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/&quot;/g, '"'); }
function stripTags(value) { return decodeHtml(value).replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim(); }
function normalizePartOfSpeech(value) {
  const normalized = String(value ?? "").toLowerCase();
  if (normalized.includes("adjective")) return "adj";
  if (normalized.includes("adverb")) return "adv";
  if (normalized.includes("verb")) return "v";
  if (normalized.includes("noun")) return "n";
  return normalized || "n";
}

function parseDictionarySeed(term) {
  const file = path.join(ROOT, "krdict-reader-master", "dict.entries.in", term);
  if (!fs.existsSync(file)) return null;
  const raw = fs.readFileSync(file, "utf8");
  for (const match of raw.matchAll(/<li><i>([^<]+)<\/i><br>([\s\S]*?)<\/li>/g)) {
    const parts = [...match[2].matchAll(/<dd>(.*?)<\/dd>/g)].map((item) => stripTags(item[1]));
    for (let index = 0; index + 1 < parts.length; index += 3) {
      if (parts[index] && parts[index + 1]) return { partOfSpeech: normalizePartOfSpeech(match[1]), korean: parts[index + 1] };
    }
  }
  return null;
}

function fallbackSeedMap() {
  const map = Object.fromEntries(DOMAINS.flatMap((domain) => FALLBACK_PAIRS[domain].map(([word, gloss, definition]) => [word, { word, partOfSpeech: "n", koreanGlosses: [gloss], koreanDefinitions: [definition], source: CONTENT_SOURCE, domain }])));
  for (const [word, [gloss, definition]] of Object.entries(EXTRA_FALLBACK_PAIRS)) map[word] = { word, partOfSpeech: "n", koreanGlosses: [gloss], koreanDefinitions: [definition], source: CONTENT_SOURCE, domain: "digital" };
  return map;
}

function loadExistingTerms() {
  const files = ["words.json", "supplemental-words.json", "textbook-expressions.json", "school-core-words.json", "learning-extension-words.json"];
  return new Set(files.flatMap((file) => readJson(path.join(DATA_DIR, file)).words ?? []).flatMap((word) => [word.word, ...(word.forms ?? [])]).map(normalizeEnglish));
}

function selectCandidates() {
  const artifact = readJson(CANDIDATE_FILE);
  const existing = loadExistingTerms();
  const selectedTerms = new Set();
  const selected = {};
  for (const domain of DOMAINS) {
    const seen = new Set();
    selected[domain] = [];
    for (const raw of artifact.domains?.[domain] ?? []) {
      const term = normalizeEnglish(raw);
      if (!term || seen.has(term) || selectedTerms.has(term) || existing.has(term)) continue;
      seen.add(term);
      selectedTerms.add(term);
      selected[domain].push({ term, inputIndex: artifact.domains[domain].indexOf(raw) });
      if (selected[domain].length === TARGET_PER_DOMAIN) break;
    }
    if (selected[domain].length !== TARGET_PER_DOMAIN) throw new Error(`${domain} has ${selected[domain].length} eligible candidates; need ${TARGET_PER_DOMAIN}`);
  }
  return selected;
}

function loadOrCreateSeeds(selected) {
  const fallback = fallbackSeedMap();
  const prior = fs.existsSync(SEED_FILE) ? readJson(SEED_FILE).seeds ?? {} : {};
  const seeds = { ...prior };
  for (const domain of DOMAINS) for (const { term } of selected[domain]) {
    const override = CURATED_SENSE_OVERRIDES[term];
    const dictionary = parseDictionarySeed(term);
    if (override) {
      seeds[term] = { word: term, partOfSpeech: "n", koreanGlosses: [override[0]], koreanDefinitions: [override[1]], source: CONTENT_SOURCE, domain };
    } else if (dictionary) {
      seeds[term] = { word: term, partOfSpeech: dictionary.partOfSpeech, koreanGlosses: [dictionary.korean], koreanDefinitions: [dictionary.korean], source: DICTIONARY_SOURCE, domain };
    } else if (!seeds[term]) {
      if (!fallback[term]) throw new Error(`No authored fallback seed for ${term}`);
      seeds[term] = fallback[term];
    }
  }
  const selectedTerms = new Set(DOMAINS.flatMap((domain) => selected[domain].map(({ term }) => term)));
  const outputSeeds = Object.fromEntries([...selectedTerms].sort().map((term) => [term, seeds[term]]));
  writeJson(SEED_FILE, { schemaVersion: 1, dataset: "subject-reading", policyVersion: "subject-reading-v1", generatedAt: RETRIEVED_AT, source: CONTENT_SOURCE, seeds: outputSeeds });
  return outputSeeds;
}

const EXAMPLES = {
  science: ["Scientists measured {word} in the school laboratory.", "The diagram shows how {word} changes in this experiment.", "Our class recorded {word} before comparing the results.", "A short article explained why {word} matters in nature.", "The model helped us observe {word} more clearly.", "We used a chart to organize facts about {word}.", "The investigation gave us evidence about {word}.", "Students discussed the effect of {word} on the environment.", "The field report included a section about {word}.", "We predicted what would happen after studying {word}."] ,
  society: ["The article describes how {word} affects the community.", "Students compared two views about {word} in social studies.", "The chart presents information related to {word}.", "Our group found an example of {word} in local history.", "The report explains why {word} is important to citizens.", "We discussed a real case connected with {word}.", "A map helped us understand the place of {word} in society.", "The class used evidence to examine {word}.", "The interview offered a new perspective on {word}.", "We summarized the main idea about {word} in two sentences."],
  math: ["The problem asks us to calculate {word}.", "We drew a diagram to understand {word}.", "The table gives numbers that can be used with {word}.", "Students explained how {word} changes the answer.", "We checked our reasoning with an example of {word}.", "The lesson connected {word} with a familiar shape.", "A graph made the relationship in {word} easier to see.", "Our group wrote the definition of {word} in the margin.", "The solution uses {word} before the final calculation.", "We compared two methods for finding {word}."] ,
  arts: ["The museum label gives background information about {word}.", "Students described how {word} changes the mood of the work.", "The review compares this piece with another example of {word}.", "Our class noticed {word} while looking at the composition.", "The program introduced the history of {word}.", "The artist used {word} to guide the viewer's attention.", "We listened carefully for {word} in the performance.", "A storyboard showed where {word} appears in the scene.", "The exhibition included a short note about {word}.", "We supported our interpretation of {word} with details from the work."],
  digital: ["The guide explains how {word} works in a digital service.", "Students checked the screen before using {word}.", "The article gives one safe example of {word}.", "Our class made a diagram of the steps in {word}.", "The help page uses {word} to describe a useful function.", "We compared two tools that use {word} differently.", "The table shows how {word} can affect online information.", "A clear password is one part of learning about {word}.", "The project report includes a section on {word}.", "We followed the instructions and tested {word} carefully."]
};

const SUBJECT_EXAMPLE_OVERRIDES = {
  integer: "The answer to the problem is an integer, not a fraction.",
  decimal: "We wrote the measurement as a decimal to show part of a centimeter.",
  axis: "The point is located at 3 on the horizontal axis.",
  matrix: "The computer stored the numbers in a matrix with three rows.",
  intercept: "The line's y-intercept is where it crosses the vertical axis.",
  derivative: "The derivative tells us how quickly the graph is changing.",
  logical: "The solution is logical because each step follows from the one before it.",
  uncertain: "The result is uncertain because we have too little data.",
  linear: "The graph of a linear function is a straight line.",
  irrational: "The square root of two is an irrational number.",
  imaginary: "The equation uses an imaginary number to describe the solution.",
  deviation: "The deviation from the average was small in our measurements.",
  regression: "The researchers used regression to estimate the missing value.",
  progression: "The number sequence follows a clear progression.",
  recurrence: "The formula defines the next value through a recurrence relation.",
  induction: "We proved the statement by mathematical induction.",
  conjecture: "The conjecture needs a proof before it can become a theorem.",
  magnitude: "The magnitude of the vector tells us its size.",
  corollary: "The result is a corollary of the theorem we proved earlier.",
  building: "The architect sketched the new museum building for the art project.",
  drawing: "Her drawing showed the shape of the vase with only a few lines.",
  sketch: "The artist made a quick sketch before painting the landscape.",
  script: "The actors read the script before rehearsing the scene.",
  dynamics: "The conductor changed the dynamics to make the quiet passage softer.",
  notation: "The musician used notation to record the rhythm for the class.",
  timbre: "The timbre of the flute differed from the violin at the same pitch.",
  installation: "The gallery displayed an installation made from light and recycled paper.",
  hardware: "The computer's hardware includes a processor, memory, and storage.",
  keyboard: "I used the keyboard to type the answer into the program.",
  tablet: "The student drew the diagram on a tablet with a digital pen.",
  citation: "The report included a citation so readers could check the original source.",
  firewall: "The firewall blocked an unsafe connection to the school network.",
  notification: "A notification appeared when the file finished uploading.",
  subscription: "The family canceled its video subscription before the free trial ended.",
  accessibility: "Good accessibility lets more people use the website independently.",
  keyword: "The search keyword helped us find the article about clean energy.",
  cache: "The browser used its cache to load the familiar image quickly.",
  compiler: "The compiler reported a missing symbol in the program.",
  connectivity: "The train lost connectivity when it entered the tunnel.",
  console: "The developer read the error message in the browser console.",
  latency: "High latency made the online game respond several seconds late.",
  protocol: "The devices followed the same protocol to exchange data.",
  repository: "Our team stored the project files in a shared repository.",
  moderation: "Content moderation helps keep the class discussion safe and respectful.",
  dashboard: "The teacher checked the dashboard to see which lessons were complete."
};

function buildWord(candidate, seed, id, domain, order) {
  const glosses = unique(seed.koreanGlosses);
  const definitions = unique(seed.koreanDefinitions);
  return { id, word: candidate.term, forms: [candidate.term], speakText: candidate.term, category: "subject-reading", categoryLabel: "주제 독해 어휘", categoryDescription: "과학·사회·수학·예술·디지털 독해에서 개념과 정보를 이해하는 데 도움을 주는 어휘", pronunciationIpa: "", partOfSpeech: seed.partOfSpeech || "n", koreanGlosses: glosses, koreanDefinitions: definitions, englishHints: [], matchedDictionaryForms: seed.source === DICTIONARY_SOURCE ? [candidate.term] : [], searchKeywords: { english: [candidate.term], korean: unique([...glosses, ...definitions]) }, exampleSentence: SUBJECT_EXAMPLE_OVERRIDES[candidate.term] ?? EXAMPLES[domain][order % EXAMPLES[domain].length].replace("{word}", candidate.term), subjectReading: true, subjectReadingStatus: "machine-validated", subjectDomain: domain, subjectDomainLabel: DOMAIN_LABELS[domain], readingBand: order < 34 ? "기초 독해" : order < 67 ? "중급 독해" : "심화 독해", subjectRank: order + 1, candidateSourceRefs: [CANDIDATE_SOURCE], contentSourceRefs: { meaning: [seed.source === DICTIONARY_SOURCE ? DICTIONARY_SOURCE : CONTENT_SOURCE], pronunciation: [CONTENT_SOURCE], example: [CONTENT_SOURCE], metadata: [CONTENT_SOURCE] }, reviewedAt: RETRIEVED_AT };
}

function assertAppendOnly(previous, next, { allowContentRefresh = false } = {}) {
  const nextById = new Map(next.map((word) => [word.id, word]));
  for (const word of previous) if (!allowContentRefresh && JSON.stringify(nextById.get(word.id)) !== JSON.stringify(word)) throw new Error(`Existing subject-reading id ${word.id} was changed.`);
}

export function generateSubjectReadingWords({ rootDir = ROOT, allowContentRefresh = false } = {}) {
  if (rootDir !== ROOT) throw new Error("This generator currently requires the repository root as rootDir.");
  const selected = selectCandidates();
  const seeds = loadOrCreateSeeds(selected);
  const previous = fs.existsSync(OUTPUT_FILE) ? readJson(OUTPUT_FILE).words ?? [] : [];
  const words = [];
  let id = FIRST_ID;
  for (const domain of DOMAINS) for (const [order, candidate] of selected[domain].entries()) words.push(buildWord(candidate, seeds[candidate.term], id++, domain, order));
  if (words.length !== TARGET_PER_DOMAIN * DOMAINS.length) throw new Error(`Expected 500 words, got ${words.length}`);
  assertAppendOnly(previous, words, { allowContentRefresh });
  const quality = validateExampleQuality({ items: words.map((word) => ({ id: word.id, exampleSentence: word.exampleSentence })), words, maxTemplateRatio: 0.2 });
  if (!quality.ok) throw new Error(`Subject-reading example quality failed: ${quality.errors.join("; ")}`);
  const payload = { schemaVersion: 1, dataset: "subject-reading", policyVersion: "subject-reading-v1", availability: "ready", generatedAt: RETRIEVED_AT, sources: [CANDIDATE_SOURCE, DICTIONARY_SOURCE, CONTENT_SOURCE], stats: { total: words.length, "subject-reading": words.length, ...Object.fromEntries(DOMAINS.map((domain) => [domain, words.filter((word) => word.subjectDomain === domain).length])) }, words };
  writeJson(SELECTED_FILE, { schemaVersion: 1, dataset: "subject-reading", policyVersion: "subject-reading-v1", generatedAt: RETRIEVED_AT, source: CANDIDATE_SOURCE, domains: Object.fromEntries(DOMAINS.map((domain) => [domain, selected[domain].map((candidate) => ({ word: candidate.term, inputIndex: candidate.inputIndex }))])) });
  writeJson(OUTPUT_FILE, payload);
  return { payload, quality, selected, output: OUTPUT_FILE, selectedFile: SELECTED_FILE, seedFile: SEED_FILE };
}

export function main(options = {}) {
  const result = generateSubjectReadingWords(options);
  console.log(JSON.stringify({ output: path.relative(ROOT, result.output), selected: path.relative(ROOT, result.selectedFile), seeds: path.relative(ROOT, result.seedFile), total: result.payload.words.length, domains: result.payload.stats, quality: result.quality.stats }, null, 2));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main({ allowContentRefresh: process.argv.includes("--refresh-content") });
