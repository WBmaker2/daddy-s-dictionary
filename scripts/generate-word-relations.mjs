import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA_DIR = path.join(ROOT, "data");
const SEED_FILE = path.join(DATA_DIR, "source-artifacts", "word-relations-seeds.json");
const OUTPUT_FILE = path.join(DATA_DIR, "word-relations.json");
const RETRIEVED_AT = "2026-08-09";
const RELATION_TYPES = ["idiom", "collocation", "derivative", "synonym"];
const SOURCE = "word-relations-authored-content-v1";

const IDIOM_EXAMPLES = {
  "break the ice": "Mina told a funny story to break the ice on the first day of class.",
  "call it a day": "After finishing the poster, our group decided to call it a day.",
  "a piece of cake": "The first puzzle looked hard, but it was a piece of cake.",
  "under the weather": "Joon felt under the weather, so he rested at home.",
  "hit the books": "We need to hit the books before tomorrow's science test.",
  "cost an arm and a leg": "That camera costs an arm and a leg, so I will save my money.",
  "spill the beans": "Please do not spill the beans about the surprise party.",
  "let the cat out of the bag": "I let the cat out of the bag when I mentioned the gift.",
  "once in a blue moon": "We eat at that restaurant once in a blue moon.",
  "miss the boat": "Apply today, or you may miss the boat.",
  "bite the bullet": "I decided to bite the bullet and speak in front of the class.",
  "keep an eye on": "Please keep an eye on the soup while I set the table.",
  "give someone a hand": "Could you give me a hand with this heavy box?",
  "hang in there": "The race was tiring, but our coach told us to hang in there.",
  "run out of": "We ran out of paper before the printer finished.",
  "look forward to": "I look forward to meeting my new classmates.",
  "make up one's mind": "Before the vote, each student had to make up their mind.",
  "take it easy": "You studied hard today, so take it easy tonight.",
  "turn over a new leaf": "After the mistake, he decided to turn over a new leaf.",
  "add fuel to the fire": "Arguing online will only add fuel to the fire.",
  "face the music": "After breaking the window, I had to face the music.",
  "go the extra mile": "Our team went the extra mile to make the welcome sign.",
  "get cold feet": "She got cold feet before singing her solo.",
  "in hot water": "He was in hot water after ignoring the safety rule.",
  "on the same page": "Let's discuss the plan so everyone is on the same page.",
  "pull someone's leg": "I was only pulling your leg when I said the test was canceled.",
  "see eye to eye": "We did not always see eye to eye, but we listened respectfully.",
  "stand out": "Her bright poster made our booth stand out.",
  "throw in the towel": "The puzzle was difficult, but we did not throw in the towel.",
  "wrap one's head around": "It took me a while to wrap my head around the new formula.",
  "back someone up": "I will back you up when you explain the idea.",
  "bring home the bacon": "Both parents work hard to bring home the bacon.",
  "come in handy": "This small flashlight will come in handy during the trip.",
  "drop the ball": "I dropped the ball by forgetting to send the team email.",
  "find one's feet": "It took Hana a week to find her feet at the new school.",
  "get the hang of": "After two tries, I got the hang of the keyboard shortcut.",
  "go out of one's way": "Our teacher went out of her way to help us.",
  "hold one's horses": "Hold your horses; we need to read the instructions first.",
  "keep one's fingers crossed": "Keep your fingers crossed for our team in the final.",
  "leave no stone unturned": "The reporters left no stone unturned while checking the story.",
  "make ends meet": "Many families plan carefully to make ends meet.",
  "put off": "Do not put off your homework until Sunday night.",
  "read between the lines": "Read between the lines to find the writer's hidden opinion.",
  "sit on the fence": "I am sitting on the fence until I hear both sides.",
  "speak one's mind": "You can speak your mind while still being respectful.",
  "take a rain check": "I have practice today, so I will take a rain check on the movie.",
  "think outside the box": "The group had to think outside the box to solve the design problem.",
  "work one's fingers to the bone": "She worked her fingers to the bone to finish the costume.",
  "out of the blue": "Out of the blue, our former teacher sent us a kind message.",
  "read up on": "Before the debate, I read up on renewable energy."
};

const COLLOCATION_EXAMPLES = {
  "have an effect": "The new rule may have an effect on how students use the lab.",
  "raise a question": "The unexpected result raised a question about our first idea.",
  "draw a conclusion": "After comparing the data, we drew a conclusion.",
  "create an opportunity": "The club created an opportunity for younger students to perform.",
  "build confidence": "Daily practice helped her build confidence before the presentation.",
  "save energy": "Turning off the lights helps us save energy.",
  "reduce waste": "Reusable bottles help our class reduce waste.",
  "protect the environment": "Planting trees can help protect the environment.",
  "prevent disease": "Washing our hands helps prevent disease.",
  "improve health": "Regular exercise can improve health.",
  "face a challenge": "Our team learned to face a challenge together.",
  "express an opinion": "Students should express an opinion with evidence.",
  "keep a promise": "He worked hard to keep a promise to his team.",
  "break a habit": "A written plan can help you break a habit.",
  "meet a need": "The new ramp helps meet a need in our community.",
  "provide support": "The counselor provides support to students.",
  "develop a skill": "Practice helps children develop a skill.",
  "form a habit": "Reading each night can help form a habit.",
  "take measures": "The city took measures to reduce flooding.",
  "conduct an experiment": "We will conduct an experiment in science class.",
  "observe a pattern": "The class used a chart to observe a pattern.",
  "represent a value": "This symbol can represent a value in the equation.",
  "identify a cause": "The investigation helped us identify a cause.",
  "interpret a graph": "We learned to interpret a graph before discussing the results.",
  "focus on a task": "It is easier to focus on a task after removing distractions.",
  "access information": "The library helps students access information safely.",
  "search for evidence": "Researchers search for evidence before making a claim.",
  "check the source": "Always check the source before sharing a surprising post.",
  "protect personal information": "Use a strong password to protect personal information.",
  "write a report": "Our group will write a report about the water experiment.",
  "present an idea": "She used a model to present an idea to the class.",
  "solve an equation": "We learned a new method to solve an equation.",
  "measure distance": "The sensor can measure distance in a dark room.",
  "play a role": "Every student can play a role in the community project."
};

function isGeneratedExample(sentence) {
  return /The student learned to use|The students used|The student compared/.test(sentence ?? "");
}

function improveExample(seed) {
  if (seed.relationType === "idiom" && IDIOM_EXAMPLES[seed.terms?.[0]]) return IDIOM_EXAMPLES[seed.terms[0]];
  if (seed.relationType === "collocation" && COLLOCATION_EXAMPLES[seed.terms?.[0]]) return COLLOCATION_EXAMPLES[seed.terms[0]];
  if (!isGeneratedExample(seed.exampleSentence)) return seed.exampleSentence;
  if (seed.relationType === "collocation") {
    const templates = [
      `During the project, our team had to ${seed.terms[0]} before moving on.`,
      `The lesson showed why students should ${seed.terms[0]}.`,
      `To answer the question, we needed to ${seed.terms[0]}.`
    ];
    const index = Number(seed.groupId?.slice(-2) ?? 0) % templates.length;
    return templates[index];
  }
  if (seed.relationType === "derivative") {
    return `The text connects ${seed.terms.map((term) => `"${term}"`).join(", ")} as members of one word family.`;
  }
  return `In this context, "${seed.memberTerms?.[0]}" and "${seed.memberTerms?.[1]}" express a similar idea: ${seed.koreanGloss}.`;
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function normalizeEnglish(value) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function unique(values) {
  return [...new Set(values.filter((value) => typeof value === "string" && value.trim()))];
}

function loadCanonicalWords() {
  const files = [
    "words.json",
    "supplemental-words.json",
    "textbook-expressions.json",
    "school-core-words.json",
    "learning-extension-words.json",
    "subject-reading-words.json"
  ];
  return files.flatMap((file) => readJson(path.join(DATA_DIR, file)).words ?? []);
}

function buildTermIndex(words) {
  const byTerm = new Map();
  for (const word of [...words].sort((left, right) => left.id - right.id)) {
    for (const term of [word.word, ...(word.forms ?? [])]) {
      const normalized = normalizeEnglish(term);
      if (normalized && !byTerm.has(normalized)) byTerm.set(normalized, word);
    }
  }
  return byTerm;
}

function resolveMemberIds(seed, byTerm) {
  const memberTerms = unique(seed.memberTerms).map(normalizeEnglish);
  const memberIds = memberTerms.map((term) => {
    const word = byTerm.get(term);
    if (!word) throw new Error(`Unable to resolve relation member term ${term} for ${seed.groupId}`);
    return word.id;
  });
  return { memberTerms, memberIds: unique(memberIds.map(String)).map(Number) };
}

function buildGroup(seed, byTerm) {
  if (!RELATION_TYPES.includes(seed.relationType)) throw new Error(`Unsupported relation type ${seed.relationType}`);
  const { memberTerms, memberIds } = resolveMemberIds(seed, byTerm);
  if (seed.relationType === "synonym" && memberIds.length < 2) {
    throw new Error(`Synonym group ${seed.groupId} needs at least two canonical members`);
  }
  if (!Array.isArray(seed.terms) || unique(seed.terms).length === 0) throw new Error(`Relation ${seed.groupId} needs terms`);
  if (typeof seed.koreanGloss !== "string" || !seed.koreanGloss.trim()) throw new Error(`Relation ${seed.groupId} needs a Korean gloss`);
  if (typeof seed.learningNote !== "string" || !seed.learningNote.trim()) throw new Error(`Relation ${seed.groupId} needs a learning note`);
  if (typeof seed.exampleSentence !== "string" || !seed.exampleSentence.trim()) throw new Error(`Relation ${seed.groupId} needs an example`);
  return {
    groupId: seed.groupId,
    relationType: seed.relationType,
    memberTerms,
    memberIds,
    terms: unique(seed.terms),
    ...(seed.relationType === "synonym" ? { searchTerms: unique(memberTerms) } : {}),
    koreanGloss: seed.koreanGloss.trim(),
    learningNote: seed.learningNote.trim(),
    exampleSentence: seed.exampleSentence.trim(),
    sourceRefs: [SOURCE],
    contentSourceRefs: {
      meaning: [SOURCE],
      example: [SOURCE],
      metadata: [SOURCE]
    }
  };
}

function assertAppendOnly(previousGroups, nextGroups, { allowContentRefresh = false } = {}) {
  const nextById = new Map(nextGroups.map((group) => [group.groupId, group]));
  for (const group of previousGroups) {
    const next = nextById.get(group.groupId);
    if (!allowContentRefresh && JSON.stringify(next) !== JSON.stringify(group)) throw new Error(`Existing relation ${group.groupId} was changed.`);
  }
}

export function generateWordRelations({ rootDir = ROOT, allowContentRefresh = false } = {}) {
  if (rootDir !== ROOT) throw new Error("This generator currently requires the repository root as rootDir.");
  const seedPayload = readJson(SEED_FILE);
  const seeds = (seedPayload.groups ?? []).map((seed) => ({ ...seed, exampleSentence: improveExample(seed) }));
  writeJson(SEED_FILE, { ...seedPayload, groups: seeds });
  const byTerm = buildTermIndex(loadCanonicalWords());
  const groups = seeds.map((seed) => buildGroup(seed, byTerm));
  const previous = fs.existsSync(OUTPUT_FILE) ? readJson(OUTPUT_FILE).groups ?? [] : [];
  assertAppendOnly(previous, groups, { allowContentRefresh });
  const stats = Object.fromEntries(RELATION_TYPES.map((type) => [type, groups.filter((group) => group.relationType === type).length]));
  const payload = {
    schemaVersion: 1,
    dataset: "word-relations",
    policyVersion: "word-relations-v1",
    availability: "ready",
    generatedAt: RETRIEVED_AT,
    sources: [SOURCE],
    stats: { total: groups.length, ...stats },
    groups
  };
  writeJson(OUTPUT_FILE, payload);
  return { payload, output: OUTPUT_FILE };
}

export function main(options = {}) {
  const result = generateWordRelations(options);
  console.log(JSON.stringify({ output: path.relative(ROOT, result.output), stats: result.payload.stats }, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) main({ allowContentRefresh: process.argv.includes("--refresh-content") });
