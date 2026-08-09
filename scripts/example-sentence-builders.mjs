import {
  ADJECTIVE_FALLBACKS,
  CURATED_EXAMPLES,
  FUNCTION_WORD_EXAMPLES,
  NOUN_FALLBACKS,
  VERB_FALLBACKS
} from "./example-sentence-catalog.mjs";
import {
  buildExpressionSentence,
  buildFallbackSentence,
  chooseArticle,
  firstGloss,
  inferPos,
  isAbstractNounGloss,
  isExpressionEntry,
  isStateLikeVerb,
  normalizeEnglish,
  pickLevel
} from "./example-sentence-helpers.mjs";

export function buildNounSentence(entry) {
  const { word } = entry;
  const gloss = firstGloss(entry);
  if (/주소/.test(gloss)) return `Please write your ${word} on the form.`;
  if (/사고|사건/.test(gloss)) return `The ${word} happened near the station yesterday.`;
  if (/지역|구역|장소/.test(gloss)) return `The ${word} is quiet in the morning.`;
  if (/학교|학원|교실/.test(gloss)) return `The ${word} opens early every weekday.`;
  if (/성인|어른|사람|학생|교사|선수|주인|환자|승객|관광객|회원|아이|아기|친구|부모|가수|배우|작가|직원|지도자|대리인/.test(gloss)) {
    return `The ${word} helped the child cross the street.`;
  }
  if (/청소년|중독자|건축가|대사|대표|교수|의사|간호사|경찰관|기자|연구자|예술가/.test(gloss)) {
    return `The ${word} spoke kindly to the students.`;
  }
  if (/오후/.test(gloss)) return `I will call you in the ${word}.`;
  if (/가을/.test(gloss)) return `Leaves turn red in ${word}.`;
  if (/나이/.test(gloss)) return `${word[0].toUpperCase()}${word.slice(1)} is only one part of who you are.`;
  if (/공기/.test(gloss)) return `Fresh ${word} came in through the window.`;
  if (/미술/.test(gloss)) return `${word[0].toUpperCase()}${word.slice(1)} helps people share ideas.`;
  if (/아름다움/.test(gloss)) return `The ${word} of the sky made us stop.`;
  if (/남용/.test(gloss)) return `The ${word} of plastic causes many problems.`;
  if (/습득/.test(gloss)) return `${word[0].toUpperCase()}${word.slice(1)} takes time and practice.`;
  if (/전진|발전|진전/.test(gloss)) return `Science made a big ${word} this year.`;
  if (/유리한 점|장점/.test(gloss)) return `This method has a clear ${word}.`;
  if (/모험/.test(gloss)) return `The trip felt like a real ${word}.`;
  if (/조언/.test(gloss)) return `Her ${word} helped me a lot.`;
  if (/원조|지원|도움/.test(gloss)) return `The extra ${word} helped the village.`;
  if (/의제/.test(gloss)) return `The ${word} was shared before the meeting.`;
  if (/항공사/.test(gloss)) return `The ${word} added a new route this year.`;
  if (/비행기/.test(gloss)) return `The ${word} flew over our school.`;
  if (/행동/.test(gloss)) return `His ${word} of kindness made us smile.`;
  if (/말씨|억양|발음/.test(gloss)) return `Her ${word} was warm and clear.`;
  if (/계좌/.test(gloss)) return `I checked my ${word} online today.`;
  if (/합의/.test(gloss)) return `The two sides reached ${chooseArticle(word)} ${word} at last.`;
  if (/주의|관심/.test(gloss)) return `Please pay ${word} to the next question.`;
  if (/방법|접근법|방식/.test(gloss)) return `This ${word} works well for beginners.`;
  if (/원인|요인|이유/.test(gloss)) return `Cost is an important ${word} in this choice.`;
  if (/기회/.test(gloss)) return `It was a good ${word} to learn something new.`;
  if (/문제/.test(gloss)) return `The ${word} was harder than I expected.`;
  if (/결과/.test(gloss)) return `The ${word} was better than we expected.`;
  if (/영향|효과/.test(gloss)) return `The ${word} was clear to everyone.`;
  if (/부분|분야/.test(gloss)) return `This ${word} of the lesson is important.`;
  if (/입장|접속|접근/.test(gloss)) return `Students need easy ${word} to good information.`;
  if (isAbstractNounGloss(gloss)) return `We talked about ${word} in class today.`;
  return buildFallbackSentence(entry, NOUN_FALLBACKS);
}

export function buildVerbSentence(entry) {
  const { word } = entry;
  const gloss = firstGloss(entry);
  if (/버리다|포기하다/.test(gloss)) return `Do not ${word} your goal too easily.`;
  if (/중단하다|취소하다/.test(gloss)) return `They had to ${word} the plan because of rain.`;
  if (/받아들이다|수락하다/.test(gloss)) return `She decided to ${word} the offer.`;
  if (/흡수하다/.test(gloss)) return `Plants ${word} water through their roots.`;
  if (/가속화하다/.test(gloss)) return `New tools can ${word} the work.`;
  if (/공간을 제공하다|수용하다/.test(gloss)) return `This room can ${word} thirty guests.`;
  if (/동반하다|함께 가다/.test(gloss)) return `Parents often ${word} their children to the clinic.`;
  if (/완수하다|달성하다|이루다/.test(gloss)) return `She worked hard to ${word} her goal.`;
  if (/고발하다/.test(gloss)) return `They decided to ${word} the company for fraud.`;
  if (/인정하다/.test(gloss)) return `He did not want to ${word} his mistake.`;
  if (/습득하다|획득하다|얻다/.test(gloss)) return `Students ${word} new skills through practice.`;
  if (/첨가하다|더하다/.test(gloss)) return `Please ${word} some sugar to the tea.`;
  if (/조정하다/.test(gloss)) return `We need to ${word} the schedule for everyone.`;
  if (/관리하다/.test(gloss)) return `She learned to ${word} her time well.`;
  if (/존경하다/.test(gloss)) return `Many students ${word} the coach.`;
  if (/채택하다/.test(gloss)) return `The school will ${word} a new rule next year.`;
  if (/조언하다|충고하다/.test(gloss)) return `Teachers ${word} students to read every day.`;
  if (/광고하다/.test(gloss)) return `They ${word} the festival online.`;
  if (/여유가 되다/.test(gloss)) return `We cannot ${word} a new car now.`;
  if (/허락하다/.test(gloss)) return `My parents ${word} me to stay out longer.`;
  if (/놀라게 하다/.test(gloss)) return `The news will ${word} your friends.`;
  if (/즐겁게 하다/.test(gloss)) return `Funny games ${word} the children.`;
  if (/발표하다/.test(gloss)) return `They will ${word} the winner tomorrow.`;
  if (/짜증나게 하다/.test(gloss)) return `Loud noises ${word} me during study time.`;
  if (/신청하다/.test(gloss)) return `I will ${word} for the program next week.`;
  if (/임명하다/.test(gloss)) return `They will ${word} a new leader soon.`;
  if (/체포하다/.test(gloss)) return `The police ${word} the thief near the station.`;
  if (/재다|평가하다/.test(gloss)) return `Teachers ${word} progress in many ways.`;
  if (/맡기다/.test(gloss)) return `The teacher will ${word} each team a task.`;
  if (/추정하다/.test(gloss)) return `Many people ${word} that the train was delayed.`;
  if (/붙이다/.test(gloss)) return `Please ${word} the note to the wall.`;
  if (/공격하다/.test(gloss)) return `The dog did not ${word} anyone.`;
  if (/시도하다/.test(gloss)) return `We will ${word} a new method today.`;
  if (/마음을 끌다/.test(gloss)) return `Bright colors ${word} young readers.`;
  if (/속하다/.test(gloss)) return `This book does not ${word} to me.`;
  if (/굽히다/.test(gloss)) return `Please ${word} your knees slowly.`;
  if (/돈을 걸다/.test(gloss)) return `Do not ${word} money on that game.`;
  if (/묶다/.test(gloss)) return `Please ${word} the boxes with string.`;
  if (/물다/.test(gloss)) return `The dog may ${word} if it feels scared.`;
  if (/지루하게 하다/.test(gloss)) return `The long speech did not ${word} us.`;
  if (/괴롭히다/.test(gloss)) return `Do not ${word} your little brother.`;
  if (/지지하다/.test(gloss)) return `Many people ${word} the idea.`;
  if (/동의하다/.test(gloss)) return `I ${word} with your idea.`;
  if (/영향을 미치다/.test(gloss)) return `Lack of sleep can ${word} your mood.`;
  if (/다가가다|접근하다/.test(gloss)) return `Do not ${word} the edge of the roof.`;
  if (/입장하다|접속하다/.test(gloss)) return `Students can ${word} the website from home.`;
  if (/언쟁을 하다|논쟁하다/.test(gloss)) return `They often ${word} about small things.`;
  if (/주장하다/.test(gloss)) return `Some people ${word} that practice matters most.`;
  if (/마련하다|정리하다|배열하다/.test(gloss)) return `We need to ${word} the chairs before class.`;
  if (/참석하다/.test(gloss)) return `Many parents ${word} the meeting every year.`;
  if (/피하다|막다/.test(gloss)) return `Try to ${word} loud places when you study.`;
  if (/적응하다/.test(gloss)) return `Animals can ${word} to new environments.`;
  if (/맞추다/.test(gloss)) return `We need to ${word} the plan to our budget.`;
  if (/아프다/.test(gloss)) return `My legs ${word} after a long hike.`;
  if (/모으다|축적하다/.test(gloss)) return `Dust can ${word} under the bed.`;
  if (/도착하다/.test(gloss)) return `The train will ${word} in ten minutes.`;
  if (/떠나다/.test(gloss)) return `We will ${word} early in the morning.`;
  if (/가다/.test(gloss)) return `We can ${word} there by bus.`;
  if (/오다/.test(gloss)) return `Spring will ${word} soon.`;
  if (/변하다/.test(gloss)) return `Things can ${word} very quickly.`;
  if (/흐르다/.test(gloss)) return `The river will ${word} past the town.`;
  if (/자라다/.test(gloss)) return `Children ${word} quickly in middle school.`;
  if (/존재하다|있다/.test(gloss)) return `Such problems still ${word} today.`;
  if (/말하다|설명하다|알리다/.test(gloss)) return `Please ${word} the rule again.`;
  if (/물어보다/.test(gloss)) return `I want to ${word} one question.`;
  if (/초대하다/.test(gloss)) return `She will ${word} her friends to the party.`;
  if (/보여주다|증명하다/.test(gloss)) return `The chart can ${word} the change clearly.`;
  if (/돕다/.test(gloss)) return `Good notes can ${word} you study better.`;
  if (/사용하다/.test(gloss)) return `We ${word} this app every day.`;
  if (/만들다|창조하다/.test(gloss)) return `They ${word} a poster for the festival.`;
  if (/읽다/.test(gloss)) return `Please ${word} the next sentence aloud.`;
  if (/쓰다/.test(gloss)) return `Please ${word} your name here.`;
  if (/보다/.test(gloss)) return `We can ${word} the stars at night.`;
  if (/듣다/.test(gloss)) return `Please ${word} carefully to the announcement.`;
  return buildFallbackSentence(entry, VERB_FALLBACKS);
}

export function buildAdjectiveSentence(entry) {
  const { word } = entry;
  const normalized = normalizeEnglish(word);
  const examples = {
    able: "She is able to solve the problem.", absent: "He was absent from school today.", aboard: "All the passengers are aboard now.",
    average: "Her score was average for the class.", afraid: "The child felt afraid in the dark.", abstract: "The idea was too abstract for young students.",
    absurd: "That rumor sounds absurd.", absolute: "No rule is absolute in every case.", adequate: "We have adequate time to finish.",
    alone: "She stayed alone at home for an hour.", alright: "Everything is alright now."
  };
  return examples[normalized] ?? buildFallbackSentence(entry, ADJECTIVE_FALLBACKS);
}

function buildAdverbSentence(word, level) {
  if (level === "elementary") return `He spoke ${word} in class.`;
  if (level === "middle") return `She answered ${word} during the interview.`;
  return `The project moved ${word} through each stage.`;
}

function buildFunctionSentence(word, level) {
  if (FUNCTION_WORD_EXAMPLES[normalizeEnglish(word)]) return FUNCTION_WORD_EXAMPLES[normalizeEnglish(word)];
  if (level === "elementary") return `We use "${word}" in a short sentence.`;
  if (level === "middle") return `Students use "${word}" to connect ideas in a sentence.`;
  return `Writers use "${word}" to shape meaning in a sentence.`;
}

export function buildExampleSentence(entry, wordbookIndex) {
  const curatedExample = CURATED_EXAMPLES[normalizeEnglish(entry.word)];
  if (curatedExample) return curatedExample;
  if (isExpressionEntry(entry)) return buildExpressionSentence(entry);
  const level = pickLevel(entry.category);
  const pos = inferPos(entry, wordbookIndex);
  if (pos === "n") return buildNounSentence(entry);
  if (pos === "adj") return buildAdjectiveSentence(entry);
  if (pos === "adv") return buildAdverbSentence(entry.word, level);
  if (pos === "v") {
    const gloss = firstGloss(entry);
    if (/많다|풍부하다/.test(gloss)) return `Fresh flowers ${entry.word} in the garden in spring.`;
    if (isStateLikeVerb(entry)) return buildFunctionSentence(entry.word, level);
    return buildVerbSentence(entry);
  }
  return buildFunctionSentence(entry.word, level);
}
