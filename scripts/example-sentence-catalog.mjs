export const COMMON_ADVERBS = new Set([
  "again", "almost", "already", "also", "always", "away", "back", "else", "even", "far", "here", "just",
  "later", "maybe", "never", "now", "often", "perhaps", "quickly", "quite", "rarely", "seldom", "so",
  "sometimes", "soon", "then", "there", "today", "tomorrow", "together", "too", "very", "well", "yet"
]);

export const FUNCTION_WORD_EXAMPLES = {
  a: "I saw a bird in the tree.", about: "We talked about the trip after lunch.", above: "The picture hangs above my desk.",
  abroad: "My uncle lives abroad now.", after: "We play soccer after school.", again: "Please read the sentence again.",
  all: "All the students clapped together.", almost: "I was almost late for class.", along: "We walked along the river.",
  already: "I already finished my homework.", also: "She also likes science.", always: "He always brushes his teeth at night.",
  among: "The cat hid among the boxes.", and: "I bought apples and milk.", another: "Can I have another pencil?",
  any: "Do you have any questions?", around: "We sat around the table.", as: "She works as a teacher.",
  at: "We meet at the library.", away: "The bird flew away quickly.", because: "I stayed inside because it was raining.",
  before: "Wash your hands before dinner.", behind: "My bag is behind the chair.", below: "The answer is below the picture.",
  beside: "He sat beside his best friend.", between: "The bank is between the store and the cafe.",
  both: "Both teams played very well.", but: "I wanted to go, but I was sick.", by: "We went there by bus.",
  can: "I can swim across the pool.", could: "Could you open the window?", each: "Each student got a new notebook.",
  either: "You can choose either book.", enough: "We have enough time to finish.", every: "I walk to school every morning.",
  few: "Few students knew the answer.", for: "This gift is for my sister.", from: "This letter is from my cousin.",
  if: "If it rains, we will stay home.", in: "My keys are in the drawer.", into: "She walked into the room quietly.",
  it: "It is warm today.", its: "The dog wagged its tail.", many: "Many people visited the museum.",
  may: "You may sit here.", more: "I need more time to study.", most: "Most students joined the event.",
  much: "We do not have much sugar left.", must: "You must wear a seat belt.", near: "Our school is near the park.",
  neither: "Neither answer was correct.", never: "I never skip breakfast.", of: "The roof of the house is blue.",
  off: "Please turn off the light.", on: "The book is on the desk.", once: "I visited Jeju once last year.",
  only: "Only one bus stops here.", or: "Would you like tea or juice?", other: "The other shoe is under the bed.",
  out: "Please take the trash out.", over: "A plane flew over the city.", perhaps: "Perhaps we can meet tomorrow.",
  quite: "The movie was quite funny.", rather: "I would rather stay home tonight.", so: "I was tired, so I went to bed early.",
  some: "Some students stayed after class.", than: "My brother is taller than me.", that: "That book is very interesting.",
  the: "The sun is bright today.", their: "Their classroom is on the second floor.", them: "I saw them at the bus stop.",
  then: "Finish your work, and then take a break.", there: "There is a small shop near my home.",
  these: "These cookies smell great.", they: "They are waiting at the gate.", this: "This pencil is mine.",
  those: "Those mountains look beautiful.", through: "The train passed through the tunnel.",
  to: "We walked to the station together.", too: "The box is too heavy for me.", under: "The cat is sleeping under the table.",
  until: "We studied until midnight.", up: "She looked up at the sky.", very: "The soup is very hot.",
  we: "We cleaned the room together.", when: "Call me when you get home.", where: "Where did you put my hat?",
  while: "I listened to music while I cleaned.", who: "Who is your homeroom teacher?", whose: "Whose umbrella is this?",
  with: "I went to the museum with my family.", without: "He left without his phone.", would: "I would like some water.",
  yet: "I have not finished the book yet."
};

export const POS_HEADER = /^(n|pron|adj|v|adv|prep|conj|int|det|num|aux|art)(?:,\s*(n|pron|adj|v|adv|prep|conj|int|det|num|aux|art))*\s+/i;
export const SIMPLE_WORD = /^[A-Za-z-]+$/;
export const POS_OVERRIDES = { ago: "function", ahead: "adv", alone: "adj", alright: "adj" };
export const CURATED_EXAMPLES = {
  do: "I do my homework after dinner.", bank: "She deposited her allowance in the bank.",
  version: "This is the latest version of the school guide.", zoo: "Our class saw giraffes at the zoo.",
  young: "The young bird is learning to fly."
};
export const EXPRESSION_COMPLETIONS = {
  "Hello, I'm ...": "Hello, I'm Minjun.", "How often do you ...?": "How often do you exercise?",
  "Why don't you ...?": "Why don't you take a short break?", "I'd like to ...": "I'd like to order lunch.",
  "I'm curious about ...": "I'm curious about this experiment.", "I'm looking for ...": "I'm looking for the library.",
  "What are you going to do ...?": "What are you going to do this weekend?",
  "Do you have any plans for ...?": "Do you have any plans for summer vacation?",
  "I'd like to buy ...": "I'd like to buy this notebook.", "I'm going to have ...": "I'm going to have the salad.",
  "I'm interested in ...": "I'm interested in science.", "It is likely that ...": "It is likely that it will rain.",
  "I'd like to exchange ...": "I'd like to exchange this shirt.", "I'd like to get a refund ...": "I'd like to get a refund for this item.",
  "I suggest you ...": "I suggest you check the answer again.", "too ... to": "The box is too heavy to carry.",
  "It goes without saying that ...": "It goes without saying that practice is important.",
  "not ... at all": "This homework is not difficult at all.", "cannot ... without doing": "You cannot improve without practicing every day.",
  "cannot ... too": "You cannot be too careful when crossing the street.", "go with ...": "Go with the blue shirt."
};
export const NOUN_FALLBACKS = [
  'The word "{word}" appeared in today\'s reading.', 'Our class discussed how to use "{word}".',
  'The teacher wrote "{word}" on the board.', 'We looked up the meaning of "{word}".',
  'A student used "{word}" in a sentence.', 'The lesson included the word "{word}".',
  'We compared "{word}" with a related word.', 'Our group made a sentence with "{word}".'
];
export const VERB_FALLBACKS = [
  'We practiced using the verb "{word}" in class.', 'The teacher showed us how "{word}" works in a sentence.',
  'A student wrote a sentence with the verb "{word}".', 'Our group checked how to use "{word}" correctly.',
  'The lesson compared "{word}" with a related verb.', 'We found the verb "{word}" in today\'s reading.'
];
export const ADJECTIVE_FALLBACKS = [
  'We practiced using the adjective "{word}" in class.', 'The teacher used "{word}" to describe something.',
  'A student wrote a sentence with the adjective "{word}".', 'Our group checked the meaning of "{word}".'
];
