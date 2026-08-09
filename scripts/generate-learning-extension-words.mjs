import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { validateExampleQuality } from "./example-quality.mjs";
import { FUNCTION_WORD_EXAMPLES } from "./example-sentence-catalog.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA_DIR = path.join(ROOT, "data");
const SOURCE_FILE = path.join(DATA_DIR, "source-artifacts", "NGSL_1.2_stats.csv");
const SEED_FILE = path.join(DATA_DIR, "source-artifacts", "learning-extension-content-seeds.json");
const CANDIDATE_FILE = path.join(DATA_DIR, "source-artifacts", "learning-extension-candidates.json");
const OUTPUT_FILE = path.join(DATA_DIR, "learning-extension-words.json");
const TARGET_TOTAL = 500;
const FIRST_EXTENSION_ID = 4001;
const RETRIEVED_AT = "2026-08-09";
const CANDIDATE_SOURCE = "ngsl-1.2";
const DICTIONARY_SOURCE = "krdict-reader";
const AUTHORED_SOURCE = "learning-extension-authored-content-v1";
const EXCLUDED_CANDIDATES = new Set(["damn"]);

const CURATED_EXAMPLES = {
  really: "The science experiment was really interesting.",
  something: "I saw something bright in the sky.",
  different: "This answer is different from mine.",
  important: "It is important to check your work.",
  less: "I need less time to finish this task.",
  anything: "Do you need anything from the library?",
  probably: "We will probably finish before lunch.",
  actually: "I actually enjoyed the difficult problem.",
  especially: "I like science, especially biology.",
  finally: "We finally found the missing page.",
  usually: "I usually review new words after dinner.",
  certainly: "This plan will certainly help the team.",
  clearly: "She clearly explained the main idea.",
  quickly: "The river rose quickly after the rain.",
  nearly: "The book is nearly finished.",
  completely: "Please read the directions completely.",
  easily: "You can easily find the answer in the chart.",
  recently: "Our class recently started a reading club.",
  simply: "The teacher simply explained the difficult rule.",
  particularly: "I enjoy history, particularly local history.",
  opportunity: "This project is a good opportunity to learn.",
  education: "Good education opens many doors.",
  environment: "We should protect the natural environment.",
  computer: "The computer helped us finish the project.",
  situation: "We stayed calm in the difficult situation.",
  decision: "The team made a careful decision.",
  relationship: "Trust is important in a good relationship.",
  action: "One small action can help the environment.",
  phone: "Please put your phone on silent during class.",
  outside: "We played outside after the rain stopped.",
  government: "The government announced a new safety rule.",
  product: "The product has clear instructions.",
  activity: "Our class chose a fun activity for Friday.",
  position: "Please write your position on the form.",
  material: "We used recycled material for the model.",
  population: "The population of the town is growing.",
  player: "Each player followed the rules.",
  review: "I wrote a short review of the book.",
  department: "The science department prepared an experiment.",
  statement: "The student wrote a clear statement.",
  solution: "Our group found a simple solution.",
  beautiful: "The sunset was beautiful.",
  movement: "The slow movement of the leaves was beautiful.",
  pressure: "The pressure in the bottle changed.",
  disease: "Clean water helps prevent disease.",
  basic: "We started with a basic question.",
  useful: "This chart is useful for review."
};

const FALLBACK_SEEDS = {
  themselves: ["pron", ["그들 자신", "그들 스스로"], "그들 자신을 가리키는 말"],
  itself: ["pron", ["그것 자체", "그 자체로"], "앞에서 말한 사물이나 일을 가리키는 말"],
  myself: ["pron", ["나 자신", "직접"], "말하는 사람 자신을 가리키는 말"],
  yourself: ["pron", ["너 자신", "직접"], "듣는 사람 자신을 가리키는 말"],
  successful: ["adj", ["성공한", "성공적인"], "원하는 결과를 이루어 낸 상태의"],
  email: ["n", ["이메일", "전자 우편"], "인터넷으로 주고받는 편지나 메시지"],
  apparently: ["adv", ["보기에", "겉보기에는"], "겉으로 보아 판단할 때"],
  enable: ["v", ["가능하게 하다", "할 수 있게 하다"], "어떤 일을 할 수 있도록 만들다"],
  dear: ["adj", ["사랑하는", "소중한"], "사랑하거나 소중하게 여기는"],
  onto: ["prep", ["~위로", "~에 올라"], "어떤 곳의 위쪽으로 이동하는 것을 나타내는 말"],
  ad: ["n", ["광고"], "상품이나 행사를 알리는 글이나 영상"],
  ourselves: ["pron", ["우리 자신", "우리 스스로"], "말하는 사람을 포함한 우리 자신을 가리키는 말"],
  northern: ["adj", ["북쪽의", "북부의"], "북쪽에 있는 지역이나 방향의"],
  angry: ["adj", ["화난", "성난"], "기분이 상해 화가 난"],
  effectively: ["adv", ["효과적으로"], "원하는 결과가 잘 나타나도록"],
  elsewhere: ["adv", ["다른 곳에", "다른 곳에서"], "현재 말한 곳이 아닌 다른 곳에"],
  presidential: ["adj", ["대통령의"], "대통령과 관련된"],
  nearby: ["adv", ["가까이에", "근처에"], "멀지 않은 곳에"],
  accommodation: ["n", ["숙박 시설", "숙소"], "여행 중 머무는 곳이나 시설"],
  partly: ["adv", ["부분적으로"], "전체가 아니라 일부만"],
  southern: ["adj", ["남쪽의", "남부의"], "남쪽에 있는 지역이나 방향의"],
  secondly: ["adv", ["둘째로", "두 번째로"], "순서상 두 번째로"],
  criteria: ["n", ["기준들", "판단 기준"], "무엇을 판단하거나 선택할 때 사용하는 기준들"],
  premise: ["n", ["전제"], "어떤 생각이나 주장의 바탕이 되는 조건"],
  typically: ["adv", ["전형적으로", "보통"], "일반적으로 흔히 나타나는 방식으로"],
  respectively: ["adv", ["각각"], "앞에서 말한 대상에 차례로 대응하여"],
  unlikely: ["adj", ["~할 것 같지 않은"], "어떤 일이 일어날 가능성이 낮은"],
  equivalent: ["adj", ["동등한", "맞먹는"], "가치나 의미가 서로 같은"],
  virtually: ["adv", ["사실상", "거의"], "실제로는 거의 그렇게 볼 수 있게"],
  anymore: ["adv", ["이제는 더 이상"], "현재 이후에는 더 이상 그렇지 않음을 나타내는 말"],
  initially: ["adv", ["처음에는"], "일이 시작되는 때에"],
  agricultural: ["adj", ["농업의", "농사와 관련된"], "농사를 짓거나 농업과 관련된"],
  inner: ["adj", ["안쪽의", "내면의"], "안쪽에 있거나 마음속에 있는"],
  subsequent: ["adj", ["그다음의", "후속의"], "뒤에 이어지는"],
  digital: ["adj", ["디지털의"], "숫자나 전자 신호로 정보를 처리하는 방식의"],
  consultant: ["n", ["상담가", "자문가"], "전문 지식으로 조언하는 사람"],
  clinical: ["adj", ["임상의", "임상적인"], "환자를 직접 진료하거나 치료하는 과정과 관련된"],
  eastern: ["adj", ["동쪽의", "동부의"], "동쪽에 있는 지역이나 방향의"],
  successfully: ["adv", ["성공적으로"], "원하는 결과를 이루어 내어"],
  motivate: ["v", ["동기를 부여하다"], "어떤 일을 하고 싶도록 마음을 움직이다"],
  literally: ["adv", ["문자 그대로", "말 그대로"], "비유하지 않고 말의 본래 뜻 그대로"],
  sake: ["n", ["목적", "이익"], "어떤 일을 하는 목적이나 이유"],
  wooden: ["adj", ["나무로 된"], "나무로 만들어진"],
  consequently: ["adv", ["결과적으로"], "앞의 일 때문에 뒤에 생긴 결과로"],
  whilst: ["conj", ["~하는 동안", "~인 반면"], "두 일이 동시에 일어나거나 서로 대조됨을 나타내는 말"],
  potentially: ["adv", ["잠재적으로"], "앞으로 그렇게 될 가능성을 지니고"],
  allege: ["v", ["주장하다", "혐의를 제기하다"], "확실한 증거 없이 어떤 일이 사실이라고 말하다"],
  presumably: ["adv", ["아마", "추정컨대"], "확실하지 않지만 아마도"],
  regardless: ["adv", ["~에 관계없이"], "어떤 조건이나 사정에 상관없이"],
  narrative: ["n", ["이야기", "서술"], "사건이나 경험을 이어서 설명하는 이야기"],
  pro: ["n", ["전문가", "찬성론자"], "어떤 분야의 전문가 또는 찬성하는 사람"],
  motivation: ["n", ["동기", "동기 부여"], "어떤 행동을 하게 만드는 이유나 힘"],
  liability: ["n", ["책임", "부채"], "법적으로 져야 하는 책임이나 갚아야 할 돈"],
  implementation: ["n", ["실행", "시행"], "계획이나 방법을 실제로 실시하는 일"],
  differently: ["adv", ["다르게"], "같지 않은 방식으로"],
  biological: ["adj", ["생물학의", "생물학적인"], "생물의 구조나 생명 현상과 관련된"],
  wherever: ["conj", ["어디든지"], "어느 곳이라도 상관없음을 나타내는 말"],
  firstly: ["adv", ["첫째로", "우선"], "순서상 첫 번째로"],
  controversial: ["adj", ["논란이 많은"], "사람들의 의견이 크게 갈리는"],
  subsequently: ["adv", ["그 후에", "나중에"], "어떤 일이 일어난 뒤에"],
  server: ["n", ["서버"], "다른 컴퓨터에 자료나 서비스를 제공하는 컴퓨터"],
  tournament: ["n", ["토너먼트", "경기 대회"], "여러 선수가 겨루어 우승자를 정하는 경기"],
  immigration: ["n", ["이민", "이주"], "다른 나라나 지역으로 옮겨 가서 사는 일"],
  module: ["n", ["모듈", "단위"], "큰 시스템을 이루는 독립적인 부분"],
};

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function writeJson(filePath, payload) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
}

function normalizeEnglish(value) {
  return String(value ?? "").toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, " ").trim();
}

function unique(values) {
  return [...new Set(values.filter((value) => typeof value === "string" && value.trim()))];
}

function decodeHtml(value) {
  return value.replace(/&nbsp;/g, " ").replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/&quot;/g, '"');
}

function stripTags(value) {
  return decodeHtml(value).replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
}

function parseCandidates() {
  const rows = fs.readFileSync(SOURCE_FILE, "utf8").trim().split(/\r?\n/).slice(1);
  return rows
    .map((line) => {
      const [lemma, rank, sfi, frequency] = line.split(",");
      return { lemma: normalizeEnglish(lemma), rank: Number(rank), sfi: Number(sfi), frequency: Number(frequency) };
    })
    .filter((row) => /^[a-z]+(?:-[a-z]+)?$/.test(row.lemma) && !EXCLUDED_CANDIDATES.has(row.lemma));
}

function parseDictionarySeed(word) {
  const filePath = path.join(ROOT, "krdict-reader-master", "dict.entries.in", word);
  if (!fs.existsSync(filePath)) return null;
  const raw = fs.readFileSync(filePath, "utf8");
  const seeds = [];
  for (const match of raw.matchAll(/<li><i>([^<]+)<\/i><br>([\s\S]*?)<\/li>/g)) {
    const parts = [...match[2].matchAll(/<dd>(.*?)<\/dd>/g)].map((item) => stripTags(item[1]));
    for (let index = 0; index + 1 < parts.length; index += 3) {
      const english = parts[index];
      const korean = parts[index + 1];
      if (!english || !korean) continue;
      const target = new RegExp(`\\b${word.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&")}\\b`, "i");
      if (target.test(english)) seeds.push({ partOfSpeech: match[1], korean });
    }
  }
  return seeds[0] ?? null;
}

function buildSeed(word) {
  const dictionarySeed = parseDictionarySeed(word.lemma);
  if (dictionarySeed) {
    return {
      word: word.lemma,
      partOfSpeech: normalizePartOfSpeech(dictionarySeed.partOfSpeech),
      koreanGlosses: [dictionarySeed.korean],
      koreanDefinitions: [dictionarySeed.korean],
      source: DICTIONARY_SOURCE
    };
  }
  const fallback = FALLBACK_SEEDS[word.lemma];
  if (!fallback) throw new Error(`No meaning seed for ${word.lemma}`);
  return {
    word: word.lemma,
    partOfSpeech: fallback[0],
    koreanGlosses: fallback[1],
    koreanDefinitions: [fallback[2]],
    source: AUTHORED_SOURCE
  };
}

function normalizePartOfSpeech(value) {
  const normalized = String(value ?? "").toLowerCase();
  if (normalized.includes("adjective")) return "adj";
  if (normalized.includes("adverb")) return "adv";
  if (normalized.includes("verb")) return "v";
  if (normalized.includes("noun")) return normalized.includes("bound") ? "pron" : "n";
  if (normalized.includes("pronoun")) return "pron";
  if (normalized.includes("determiner")) return "adj";
  if (normalized.includes("auxiliary") || normalized.includes("interjection")) return "function";
  if (normalized.includes("preposition")) return "prep";
  if (normalized.includes("conjunction")) return "conj";
  return normalized || "n";
}

function loadOrRefreshSeeds(candidates, refresh) {
  const existing = !refresh && fs.existsSync(SEED_FILE) ? readJson(SEED_FILE) : null;
  const seeds = { ...(existing?.seeds ?? {}) };
  for (const candidate of candidates.slice(0, TARGET_TOTAL)) {
    if (!seeds[candidate.lemma]) seeds[candidate.lemma] = buildSeed(candidate);
  }
  const payload = { schemaVersion: 1, source: DICTIONARY_SOURCE, generatedAt: RETRIEVED_AT, seeds };
  writeJson(SEED_FILE, payload);
  return payload;
}

function getExistingTerms() {
  const files = ["words.json", "supplemental-words.json", "textbook-expressions.json", "school-core-words.json"];
  return new Set(files.flatMap((file) => readJson(path.join(DATA_DIR, file)).words ?? []).flatMap((word) => [word.word, ...(word.forms ?? [])]).map(normalizeEnglish));
}

function getNextId(existingWords) {
  const ids = [
    ...["words.json", "supplemental-words.json", "textbook-expressions.json", "school-core-words.json"].flatMap((file) => readJson(path.join(DATA_DIR, file)).words ?? []).map((word) => word.id),
    ...existingWords.map((word) => word.id)
  ];
  return Math.max(FIRST_EXTENSION_ID - 1, ...ids) + 1;
}

function learningBand(rank) {
  if (rank <= 1000) return "초급 확장";
  if (rank <= 2000) return "중급 확장";
  return "고급 확장";
}

function learningDomains(word, gloss) {
  const text = `${word} ${gloss}`;
  const domains = [];
  const rules = [
    [/(school|student|lesson|class|study|교육|학생|수업|공부)/i, "study"],
    [/(computer|digital|server|module|email|data|technology|디지털|컴퓨터|서버)/i, "technology"],
    [/(government|political|president|election|immigration|사회|정부|정치|대통령|이민)/i, "society"],
    [/(environment|biological|agricultural|solar|nature|환경|생물|농업|자연)/i, "science"],
    [/(angry|happy|feeling|motivat|성공|화난|동기)/i, "feelings"],
    [/(tournament|player|game|competition|경기|선수|대회)/i, "activity"],
    [/(accommodation|nearby|northern|southern|eastern|여행|숙박|북쪽|남쪽|동쪽)/i, "place"],
  ];
  for (const [pattern, domain] of rules) if (pattern.test(text)) domains.push(domain);
  return unique(domains.length > 0 ? domains : ["daily-life"]);
}

function article(word) {
  return /^[aeiou]/.test(word) && !/^(university|unit|user)/.test(word) ? "an" : "a";
}

function buildExample(word, partOfSpeech, rank) {
  if (CURATED_EXAMPLES[word] || FUNCTION_WORD_EXAMPLES[word]) {
    return CURATED_EXAMPLES[word] ?? FUNCTION_WORD_EXAMPLES[word];
  }
  const index = rank % 7;
  const templates = {
    n: [
      `The ${word} helped us understand the lesson.`, `We discussed the ${word} in class today.`,
      `I wrote a sentence with the word ${word}.`, `The teacher explained the ${word} with a picture.`,
      `Our group found the ${word} in a short article.`, `This example shows how to use ${article(word)} ${word}.`,
      `We compared the ${word} with a related idea.`
    ],
    v: [
      `We can ${word} the problem together.`, `Students practice how to ${word} in class.`,
      `I will ${word} one more time.`, `The teacher showed us when to ${word}.`,
      `Our group decided to ${word} after the discussion.`, `You can ${word} with a little practice.`,
      `The lesson helped us ${word} more clearly.`
    ],
    adj: [
      `The answer is ${word}.`, `We used ${word} to describe the picture.`,
      `This is a ${word} example for beginners.`, `The teacher explained why the idea is ${word}.`,
      `A ${word} choice can help the whole group.`, `We found a ${word} clue in the story.`,
      `The word ${word} describes a useful quality.`
    ],
    adv: [
      `She explained the answer ${word}.`, `We used ${word} in a sentence.`,
      `The meaning becomes clear when ${word} is added.`, `He spoke ${word} during the presentation.`,
      `The class read the sentence ${word}.`, `This word tells us how something happens ${word}.`,
      `I checked the example ${word}.`
    ],
    pron: [
      `We used ${word} in a sentence.`, `The teacher explained how ${word} refers to a person or thing.`,
      `I found ${word} in today's reading.`, `Our group practiced using ${word}.`,
      `The example shows the meaning of ${word}.`, `We compared ${word} with another pronoun.`,
      `A student read the sentence with ${word}.`
    ],
    prep: [
      `We practiced using ${word} in a sentence.`, `The teacher showed the relationship expressed by ${word}.`,
      `I found ${word} in today's reading.`, `Our group made a sentence with ${word}.`,
      `The example makes the use of ${word} clear.`, `We compared ${word} with another preposition.`,
      `A student read the sentence with ${word}.`
    ],
    conj: [
      `We practiced connecting ideas with ${word}.`, `The teacher showed how ${word} joins two ideas.`,
      `I found ${word} in today's reading.`, `Our group made a sentence with ${word}.`,
      `The example makes the use of ${word} clear.`, `We compared ${word} with another connector.`,
      `A student read the sentence with ${word}.`
    ],
    function: [
      `We practiced using ${word} in a sentence.`, `The teacher showed how ${word} works in context.`,
      `I found ${word} in today's reading.`, `Our group made a sentence with ${word}.`,
      `The example makes the use of ${word} clear.`, `We compared ${word} with a related word.`,
      `A student read the sentence with ${word}.`
    ]
  };
  return (templates[partOfSpeech] ?? templates.n)[index];
}

function buildWord(candidate, seed, id) {
  const koreanGlosses = unique(seed.koreanGlosses);
  const sourceRefs = seed.source === DICTIONARY_SOURCE ? [DICTIONARY_SOURCE] : [AUTHORED_SOURCE];
  return {
    id,
    word: candidate.lemma,
    forms: [candidate.lemma],
    speakText: candidate.lemma,
    category: "learning-extension",
    categoryLabel: "학습 확장 어휘",
    categoryDescription: "공식·학교 핵심·교과서 범위 밖에서 학습에 도움을 주는 일반 영어 확장 어휘",
    pronunciationIpa: "",
    partOfSpeech: seed.partOfSpeech,
    koreanGlosses,
    koreanDefinitions: unique(seed.koreanDefinitions),
    englishHints: [],
    matchedDictionaryForms: [],
    searchKeywords: { english: [candidate.lemma], korean: unique([...koreanGlosses, ...seed.koreanDefinitions]) },
    exampleSentence: buildExample(candidate.lemma, seed.partOfSpeech, candidate.rank),
    learningExtension: true,
    learningExtensionStatus: "machine-validated",
    learningBand: learningBand(candidate.rank),
    learningDomains: learningDomains(candidate.lemma, koreanGlosses.join(" ")),
    candidateSourceRefs: [CANDIDATE_SOURCE],
    contentSourceRefs: {
      meaning: sourceRefs,
      pronunciation: [AUTHORED_SOURCE],
      example: [AUTHORED_SOURCE],
      metadata: [AUTHORED_SOURCE]
    },
    ngslRank: candidate.rank,
    reviewedAt: RETRIEVED_AT
  };
}

function assertAppendOnly(existingWords, nextWords) {
  const nextById = new Map(nextWords.map((word) => [word.id, word]));
  for (const word of existingWords) {
    const next = nextById.get(word.id);
    if (JSON.stringify(next) !== JSON.stringify(word)) throw new Error(`Existing learning-extension id ${word.id} was changed.`);
  }
}

function main() {
  const refresh = process.argv.includes("--refresh-seeds");
  const candidates = parseCandidates();
  const existingPayload = fs.existsSync(OUTPUT_FILE) ? readJson(OUTPUT_FILE) : null;
  const existingWords = existingPayload?.words ?? [];
  const existingTerms = getExistingTerms();
  for (const word of existingWords) existingTerms.add(normalizeEnglish(word.word));
  const eligibleCandidates = candidates.filter((candidate) => !existingTerms.has(candidate.lemma));
  const additionsNeeded = Math.max(0, TARGET_TOTAL - existingWords.length);
  const additions = eligibleCandidates.slice(0, additionsNeeded);
  const seeds = loadOrRefreshSeeds(additions, refresh).seeds;
  const startId = getNextId(existingWords);
  const addedWords = additions.map((candidate, index) => buildWord(candidate, seeds[candidate.lemma], startId + index));
  const words = [...existingWords, ...addedWords];
  assertAppendOnly(existingWords, words);
  if (words.length < TARGET_TOTAL) throw new Error(`Learning extension needs ${TARGET_TOTAL} records, got ${words.length}.`);
  const stats = { total: words.length, "learning-extension": words.length };
  const payload = {
    schemaVersion: 1,
    dataset: "learning-extension",
    policyVersion: "learning-extension-v1",
    availability: "ready",
    generatedAt: RETRIEVED_AT,
    sources: [CANDIDATE_SOURCE, DICTIONARY_SOURCE, AUTHORED_SOURCE],
    stats,
    words
  };
  writeJson(CANDIDATE_FILE, {
    schemaVersion: 1,
    source: CANDIDATE_SOURCE,
    generatedAt: RETRIEVED_AT,
    total: words.length,
    candidates: words.map((word) => ({ word: word.word, ngslRank: word.ngslRank }))
  });
  const quality = validateExampleQuality({ items: words.map((word) => ({ id: word.id, exampleSentence: word.exampleSentence })), words });
  if (!quality.ok) throw new Error(`Learning extension example quality failed: ${quality.errors.join("; ")}`);
  writeJson(OUTPUT_FILE, payload);
  console.log(JSON.stringify({ output: path.relative(ROOT, OUTPUT_FILE), added: addedWords.length, total: words.length, quality: quality.stats }, null, 2));
}

main();
