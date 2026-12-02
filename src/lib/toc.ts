/**
 * Grammar in Use Intermediate (4판) 목차. 영역 16개, 유닛 142개.
 * 책과 같은 번호·제목으로 빈 유닛을 미리 만들어 두고, 문장은 사용자가 채운다.
 */
export interface TocSection {
  id: string
  title: string
  ko: string
  /** [유닛 번호, 제목] */
  units: [number, string][]
}

export const TOC: TocSection[] = [
  {
    id: 's01',
    title: 'Present and Past',
    ko: '현재와 과거',
    units: [
      [1, 'Present Continuous (I am doing)'],
      [2, 'Simple Present (I do)'],
      [3, 'Present Continuous and Simple Present 1 (I am doing and I do)'],
      [4, 'Present Continuous and Simple Present 2 (I am doing and I do)'],
      [5, 'Simple Past (I did)'],
      [6, 'Past Continuous (I was doing)'],
    ],
  },
  {
    id: 's02',
    title: 'Present Perfect and Past',
    ko: '현재완료와 과거',
    units: [
      [7, 'Present Perfect (I have done)'],
      [8, 'Present Perfect and Past 1 (I have done and I did)'],
      [9, 'Present Perfect Continuous (I have been doing)'],
      [10, 'Present Perfect Continuous and Simple (I have been doing and I have done)'],
      [11, 'How long have you (been) … ?'],
      [12, 'for and since / When … ? and How long … ?'],
      [13, 'Present Perfect and Past 2 (I have done and I did)'],
      [14, 'Past Perfect (I had done)'],
      [15, 'Past Perfect Continuous (I had been doing)'],
      [16, 'have and have got'],
      [17, 'used to (do)'],
    ],
  },
  {
    id: 's03',
    title: 'Future',
    ko: '미래',
    units: [
      [18, 'Present Tenses (I am doing / I do) with a Future Meaning'],
      [19, 'I’m going to (do)'],
      [20, 'will 1'],
      [21, 'will 2'],
      [22, 'I will and I’m going to'],
      [23, 'will be doing and will have done'],
      [24, 'when I do and when I’ve done / if and when'],
    ],
  },
  {
    id: 's04',
    title: 'Modals',
    ko: '조동사',
    units: [
      [25, 'can, could, and (be) able to'],
      [26, 'could (do) and could have (done)'],
      [27, 'must and can’t'],
      [28, 'may and might 1'],
      [29, 'may and might 2'],
      [30, 'have to and must'],
      [31, 'should'],
      [32, 'Subjunctive (I suggest you do)'],
      [33, 'I’d better … / It’s time …'],
      [34, 'would'],
      [35, 'Can/Could/Would you … ?, etc. (Requests, Offers, Permission, and Invitations)'],
    ],
  },
  {
    id: 's05',
    title: 'if and wish',
    ko: '가정과 소망',
    units: [
      [36, 'if I do … and if I did …'],
      [37, 'if I knew … / I wish I knew …'],
      [38, 'if I had known … / I wish I had known …'],
      [39, 'wish'],
    ],
  },
  {
    id: 's06',
    title: 'Passive',
    ko: '수동태',
    units: [
      [40, 'Passive 1 (is done / was done)'],
      [41, 'Passive 2 (be done / been done / being done)'],
      [42, 'Passive 3'],
      [43, 'It is said that … / He is said to … / He is supposed to …'],
      [44, 'have/get something done'],
    ],
  },
  {
    id: 's07',
    title: 'Reported Speech',
    ko: '간접화법',
    units: [
      [45, 'Reported Speech 1 (He said that …)'],
      [46, 'Reported Speech 2'],
    ],
  },
  {
    id: 's08',
    title: 'Questions and Auxiliary Verbs',
    ko: '의문문과 조동사',
    units: [
      [47, 'Questions 1'],
      [48, 'Questions 2 (Do you know where … ? / He asked me where …)'],
      [49, 'Auxiliary Verbs (have/do/can, etc.) / I think so / I hope so, etc.'],
      [50, 'Tag Questions (do you? / isn’t it?, etc.)'],
    ],
  },
  {
    id: 's09',
    title: '-ing and to …',
    ko: '-ing와 to부정사',
    units: [
      [51, 'Verb + -ing (enjoy doing / stop doing, etc.)'],
      [52, 'Verb + to … (decide to … / forget to … , etc.)'],
      [53, 'Verb (+ Object) + to … (I want you to …)'],
      [54, 'Verb + -ing or to … 1 (remember, regret, etc.)'],
      [55, 'Verb + -ing or to … 2 (try, need, help)'],
      [56, 'Verb + -ing or to … 3 (like / would like, etc.)'],
      [57, 'prefer and would rather'],
      [58, 'Preposition (in/for/about, etc.) + -ing'],
      [59, 'be/get used to … (I’m used to …)'],
      [60, 'Verb + Preposition + -ing (succeed in -ing / insist on -ing, etc.)'],
      [61, 'there’s no point in -ing, it’s worth -ing, etc.'],
      [62, 'to … , for … , and so that …'],
      [63, 'Adjective + to …'],
      [64, 'to … (afraid to do) and Preposition + -ing (afraid of -ing)'],
      [65, 'see somebody do and see somebody doing'],
      [66, '-ing Phrases (He hurt his knee playing football.)'],
    ],
  },
  {
    id: 's10',
    title: 'Articles and Nouns',
    ko: '관사와 명사',
    units: [
      [67, 'Count and Noncount Nouns 1'],
      [68, 'Count and Noncount Nouns 2'],
      [69, 'Count Nouns with a/an and some'],
      [70, 'a/an and the'],
      [71, 'the 1'],
      [72, 'the 2 (school / the school, etc.)'],
      [73, 'the 3 (children / the children, etc.)'],
      [74, 'the 4 (the giraffe / the telephone / the old, etc.)'],
      [75, 'Names with and without the 1'],
      [76, 'Names with and without the 2'],
      [77, 'Singular and Plural'],
      [78, 'Noun + Noun (a bus driver / a headache)'],
      [79, '-’s (your sister’s name) and of … (the name of the book)'],
    ],
  },
  {
    id: 's11',
    title: 'Pronouns and Determiners',
    ko: '대명사와 한정사',
    units: [
      [80, 'myself/yourself/themselves, etc.'],
      [81, 'a friend of mine / my own house / on my own / by myself'],
      [82, 'there … and it …'],
      [83, 'some and any'],
      [84, 'no/none/any / nothing/nobody, etc.'],
      [85, 'much, many, little, few, a lot, plenty'],
      [86, 'all / all of, most / most of, no / none of, etc.'],
      [87, 'both / both of, neither / neither of, either / either of'],
      [88, 'all, every, whole'],
      [89, 'each and every'],
    ],
  },
  {
    id: 's12',
    title: 'Relative Clauses',
    ko: '관계절',
    units: [
      [90, 'Relative Clauses 1: Clauses with who/that/which'],
      [91, 'Relative Clauses 2: Clauses with and without who/that/which'],
      [92, 'Relative Clauses 3: whose/whom/where'],
      [93, 'Relative Clauses 4: Extra Information Clauses (1)'],
      [94, 'Relative Clauses 5: Extra Information Clauses (2)'],
      [95, '-ing and -ed Phrases (the woman talking to Tom, the boy injured in the accident)'],
    ],
  },
  {
    id: 's13',
    title: 'Adjectives and Adverbs',
    ko: '형용사와 부사',
    units: [
      [96, 'Adjectives Ending in -ing and -ed (boring/bored, etc.)'],
      [97, 'Adjectives: a nice new house, you look tired'],
      [98, 'Adjectives and Adverbs 1 (quick/quickly)'],
      [99, 'Adjectives and Adverbs 2 (well, fast, late, hard/hardly)'],
      [100, 'so and such'],
      [101, 'enough and too'],
      [102, 'Comparative 1 (cheaper, more expensive, etc.)'],
      [103, 'Comparative 2 (much better / any better, etc.)'],
      [104, 'Comparative 3 (as … as / than)'],
      [105, 'Superlative (the longest / the most enjoyable, etc.)'],
      [106, 'Word Order 1: Verb + Object; Place and Time'],
      [107, 'Word Order 2: Adverbs with the Verb'],
      [108, 'still, anymore, yet, already'],
      [109, 'even'],
    ],
  },
  {
    id: 's14',
    title: 'Conjunctions and Prepositions',
    ko: '접속사와 전치사',
    units: [
      [110, 'although, though, even though, in spite of, despite'],
      [111, 'in case'],
      [112, 'unless, as long as, provided'],
      [113, 'as (as I walked … / as I was … , etc.)'],
      [114, 'like and as'],
      [115, 'like, as if'],
      [116, 'during, for, while'],
      [117, 'by and until / by the time …'],
    ],
  },
  {
    id: 's15',
    title: 'Prepositions',
    ko: '전치사',
    units: [
      [118, 'at/on/in (Time)'],
      [119, 'on time and in time / at the end and in the end'],
      [120, 'in/at/on (Position) 1'],
      [121, 'in/at/on (Position) 2'],
      [122, 'in/at/on (Position) 3'],
      [123, 'to, at, in, and into'],
      [124, 'in/at/on (Other Uses)'],
      [125, 'by'],
      [126, 'Noun + Preposition (reason for, cause of, etc.)'],
      [127, 'Adjective + Preposition 1'],
      [128, 'Adjective + Preposition 2'],
      [129, 'Verb + Preposition 1: to and at'],
      [130, 'Verb + Preposition 2: about/for/of/after'],
      [131, 'Verb + Preposition 3: about and of'],
      [132, 'Verb + Preposition 4: of/for/from/on'],
      [133, 'Verb + Preposition 5: in/into/with/to/on'],
    ],
  },
  {
    id: 's16',
    title: 'Phrasal Verbs',
    ko: '구동사',
    units: [
      [134, 'Phrasal Verbs 1: Introduction'],
      [135, 'Phrasal Verbs 2: in/out'],
      [136, 'Phrasal Verbs 3: out'],
      [137, 'Phrasal Verbs 4: on/off (1)'],
      [138, 'Phrasal Verbs 5: on/off (2)'],
      [139, 'Phrasal Verbs 6: up/down'],
      [140, 'Phrasal Verbs 7: up (1)'],
      [141, 'Phrasal Verbs 8: up (2)'],
      [142, 'Phrasal Verbs 9: away/back'],
    ],
  },
]

/** 책 유닛은 모든 기기에서 같은 id 를 쓴다 (동기화할 때 같은 유닛으로 합쳐지도록). */
export const tocUnitId = (num: number) => `g${String(num).padStart(3, '0')}`

export const tocTitle = (num: number, title: string) => `Unit ${num} · ${title}`

export interface TocEntry {
  id: string
  num: number
  title: string
  sectionId: string
}

export const TOC_ENTRIES: TocEntry[] = TOC.flatMap((sec) =>
  sec.units.map(([num, title]) => ({ id: tocUnitId(num), num, title, sectionId: sec.id })),
)

const BY_ID = new Map(TOC_ENTRIES.map((e) => [e.id, e]))

export const tocEntry = (unitId: string): TocEntry | undefined => BY_ID.get(unitId)

export const isTocUnit = (unitId: string) => BY_ID.has(unitId)
