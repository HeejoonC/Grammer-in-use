import { describe, expect, it } from 'vitest'
import { parsePairs } from '../src/lib/parse'
import { applyRating, isDue, isLearned } from '../src/lib/srs'
import { clearReview, clearStats, dayStats, recordDrill, streak, unitPasses } from '../src/lib/stats'
import { DEFAULT_SETTINGS, migrateSettings, unitList, withToc } from '../src/lib/store'
import { LECTURES, spokenParts } from '../src/lib/lecture'
import { SEED } from '../src/lib/seed'
import { TOC, TOC_ENTRIES } from '../src/lib/toc'
import type { State } from '../src/lib/types'

describe('parsePairs', () => {
  it('reads "english | korean" lines', () => {
    const { pairs, skipped } = parsePairs(
      'I watched a movie yesterday. | 나는 어제 영화를 봤어요.\nHe ate breakfast. | 그는 아침을 먹었어요.',
    )
    expect(pairs).toEqual([
      { en: 'I watched a movie yesterday.', ko: '나는 어제 영화를 봤어요.' },
      { en: 'He ate breakfast.', ko: '그는 아침을 먹었어요.' },
    ])
    expect(skipped).toEqual([])
  })

  it('accepts korean first, numbering and bold', () => {
    const { pairs } = parsePairs('1. **비가 오고 있어요.** | It is raining.\n2) 그는 자요 - He sleeps.')
    expect(pairs).toEqual([
      { en: 'It is raining.', ko: '비가 오고 있어요.' },
      { en: 'He sleeps.', ko: '그는 자요' },
    ])
  })

  it('reads a markdown table and skips its header', () => {
    const text = `Here are your sentences:

| English | Korean |
|---|---|
| She is listening to music. | 그녀는 음악을 듣고 있어요. |
| It will be sunny. | 날씨가 맑을 거예요. |`
    const { pairs } = parsePairs(text)
    expect(pairs.map((p) => p.en)).toEqual(['She is listening to music.', 'It will be sunny.'])
    expect(pairs[1].ko).toBe('날씨가 맑을 거예요.')
  })

  it('pairs alternating lines and labelled lines', () => {
    const { pairs } = parsePairs('EN: We went to the party.\nKO: 우리는 파티에 갔어요.\n\nI will meet my friend.\n나는 친구를 만날 거예요.')
    expect(pairs).toEqual([
      { en: 'We went to the party.', ko: '우리는 파티에 갔어요.' },
      { en: 'I will meet my friend.', ko: '나는 친구를 만날 거예요.' },
    ])
  })

  it('reads translations in parentheses and tabs', () => {
    const { pairs } = parsePairs('I am tired. (나는 피곤해요.)\nShe left.\t그녀는 떠났어요.')
    expect(pairs).toEqual([
      { en: 'I am tired.', ko: '나는 피곤해요.' },
      { en: 'She left.', ko: '그녀는 떠났어요.' },
    ])
  })

  it('reads JSON and keeps korean that contains latin words', () => {
    const { pairs } = parsePairs('```json\n[{"en":"I watched TV.","ko":"나는 TV를 봤어요."}]\n```')
    expect(pairs).toEqual([{ en: 'I watched TV.', ko: '나는 TV를 봤어요.' }])
    expect(parsePairs('I watched TV. | 나는 TV를 봤어요.').pairs).toHaveLength(1)
  })

  it('reports lines it could not pair', () => {
    const { pairs, skipped } = parsePairs('물론입니다! 아래에 정리했어요.\nHe runs. | 그는 달려요.\nAn orphan line.')
    expect(pairs).toHaveLength(1)
    expect(skipped).toEqual(['물론입니다! 아래에 정리했어요.', 'An orphan line.'])
  })
})

describe('review schedule', () => {
  const today = 20000

  it('schedules a missed sentence for tomorrow', () => {
    const p = applyRating(undefined, 'again', today, 1)
    expect(p).toMatchObject({ box: 1, due: today + 1 })
    expect(isDue(p, today)).toBe(false)
    expect(isDue(p, today + 1)).toBe(true)
  })

  it('widens the interval each time it is known', () => {
    let p = applyRating(undefined, 'good', today, 1)
    expect(p).toMatchObject({ box: 1, due: today + 1 })
    p = applyRating(p, 'good', today + 1, 2)
    expect(p).toMatchObject({ box: 2, due: today + 4 })
    p = applyRating(p, 'good', today + 4, 3)
    expect(p).toMatchObject({ box: 3, due: today + 11 })
    expect(isLearned(p)).toBe(true)
  })

  it('drops back to the first step when missed, and keeps the star', () => {
    const start = { star: true, box: 4, due: today, updatedAt: 0 }
    expect(applyRating(start, 'again', today, 5)).toEqual({ star: true, box: 1, due: today + 1, updatedAt: 5 })
    expect(applyRating(start, 'hard', today, 5)).toMatchObject({ box: 4, due: today + 7 })
    expect(applyRating(start, 'good', today, 5)).toMatchObject({ box: 5, due: today + 30 })
  })

  it('never treats an untested sentence as due', () => {
    expect(isDue(undefined, today)).toBe(false)
    expect(isDue({ star: true, box: 0, due: 0, updatedAt: 1 }, today)).toBe(false)
  })
})

describe('book table of contents', () => {
  const blank = (): State => ({
    units: {},
    prog: {},
    settings: { ...DEFAULT_SETTINGS },
    sync: { code: '', since: '', dirtyUnits: [], dirtyProg: [], lastSyncAt: 0, lastError: '' },
    last: null,
    pos: null,
    device: 'testdv',
    laps: {},
  })

  it('lists units 1 to 142 in order across 16 sections', () => {
    expect(TOC).toHaveLength(16)
    expect(TOC_ENTRIES.map((e) => e.num)).toEqual(Array.from({ length: 142 }, (_, i) => i + 1))
    expect(new Set(TOC_ENTRIES.map((e) => e.id)).size).toBe(142)
    expect(TOC_ENTRIES[0]).toMatchObject({ id: 'g001', title: 'Present Continuous (I am doing)', sectionId: 's01' })
    expect(TOC_ENTRIES[141]).toMatchObject({ id: 'g142', title: 'Phrasal Verbs 9: away/back', sectionId: 's16' })
  })

  it('fills a new install with every unit, in book order', () => {
    const s = withToc(blank())
    const list = unitList(s)
    expect(list).toHaveLength(142)
    expect(list[0].title).toBe('Unit 1 · Present Continuous (I am doing)')
    expect(list[26].title).toBe('Unit 27 · must and can’t')
    expect(list.every((u) => u.sentences.length === 20)).toBe(true)
    expect(list[0].sentences[0].id).toBe('g001-01')
    expect(s.sync.dirtyUnits).toEqual([])
  })

  it('removes untouched old samples but keeps edited units and custom units', () => {
    const start = blank()
    start.units = {
      u1: { id: 'u1', title: 'Unit 1 · Present Continuous (현재진행형)', order: 1, updatedAt: 0, sentences: [{ id: '1a', ko: '가', en: 'A.' }] },
      u2: { id: 'u2', title: '내가 고친 유닛', order: 2, updatedAt: 500, sentences: [{ id: 'x', ko: '나', en: 'B.' }] },
      umine: { id: 'umine', title: '회화 표현', order: 4, updatedAt: 900, sentences: [] },
      g007: { id: 'g007', title: 'Unit 7 · 내 메모', order: 7, updatedAt: 700, sentences: [{ id: 'y', ko: '다', en: 'C.' }] },
    }
    const s = withToc(start)
    expect(s.units.u1).toMatchObject({ deleted: true, updatedAt: 1 })
    expect(s.sync.dirtyUnits).toEqual(['u1'])
    expect(s.units.g007.title).toBe('Unit 7 · 내 메모')
    const list = unitList(s)
    expect(list).toHaveLength(144)
    expect(list.slice(-2).map((u) => u.title)).toEqual(['내가 고친 유닛', '회화 표현'])
    expect(withToc(s)).toBe(s) // 다시 돌려도 바뀌는 것이 없다
  })
})

describe('built-in example sentences', () => {
  const HANGUL = /[ㄱ-ㆎ가-힣]/

  it('has exactly 20 pairs for every book unit and nothing else', () => {
    expect(Object.keys(SEED).sort()).toEqual(TOC_ENTRIES.map((e) => e.id))
    for (const e of TOC_ENTRIES) expect(SEED[e.id], e.id).toHaveLength(20)
  })

  it('keeps English and Korean on the right sides, with unique ids', () => {
    const all = Object.values(SEED).flat()
    expect(all).toHaveLength(142 * 20)
    expect(new Set(all.map((x) => x.id)).size).toBe(all.length)
    for (const x of all) {
      expect(HANGUL.test(x.en), x.id).toBe(false)
      expect(/[A-Za-z]/.test(x.en), x.id).toBe(true)
      expect(HANGUL.test(x.ko), x.id).toBe(true)
    }
  })

  it('refreshes untouched units to the current examples but leaves edited ones alone', () => {
    const start = withToc({
      units: {
        g002: { id: 'g002', title: 'old title', order: 2, updatedAt: 0, sentences: [] },
        g003: { id: 'g003', title: 'Unit 3 · mine', order: 3, updatedAt: 42, sentences: [{ id: 'm', ko: '내 문장', en: 'My own.' }] },
      },
      prog: {},
      settings: { ...DEFAULT_SETTINGS },
      sync: { code: '', since: '', dirtyUnits: [], dirtyProg: [], lastSyncAt: 0, lastError: '' },
      last: null,
      pos: null,
      device: 'testdv',
      laps: {},
    })
    expect(start.units.g002.sentences).toHaveLength(20)
    expect(start.units.g002.title).toBe('Unit 2 · Simple Present (I do)')
    expect(start.units.g003.sentences).toEqual([{ id: 'm', ko: '내 문장', en: 'My own.' }])
  })
})

describe('unit lectures', () => {
  const HANGUL = /[ㄱ-ㆎ가-힣]/

  it('has a lecture for every book unit with all four kinds of content', () => {
    expect(Object.keys(LECTURES).sort()).toEqual(TOC_ENTRIES.map((e) => e.id))
    for (const e of TOC_ENTRIES) {
      const lec = LECTURES[e.id]
      const types = lec.points.map((p) => p.type)
      expect(lec.summary.length, e.id).toBeGreaterThan(0)
      expect(lec.points.length, e.id).toBeGreaterThanOrEqual(4)
      expect(lec.points.length, e.id).toBeLessThanOrEqual(6)
      for (const t of ['rule', 'mistake', 'compare', 'tip']) expect(types, `${e.id} ${t}`).toContain(t)
    }
  })

  it('reads the explanation in Korean, then examples in English, and never the wrong sentence', () => {
    for (const lec of Object.values(LECTURES)) {
      for (const p of lec.points) {
        const parts = spokenParts(p)
        expect(parts[0]).toEqual({ lang: 'ko', text: p.ko })
        expect(HANGUL.test(parts[0].text)).toBe(true)
        expect(parts.length).toBeGreaterThan(1)
        for (const part of parts.slice(1)) {
          expect(part.lang).toBe('en')
          expect(HANGUL.test(part.text)).toBe(false)
          if (p.type === 'mistake') expect(part.text).not.toBe(p.wrong)
        }
      }
    }
  })
})

describe('study records', () => {
  const start = (): State =>
    withToc({
      units: {},
      prog: {},
      settings: { ...DEFAULT_SETTINGS },
      sync: { code: '', since: '', dirtyUnits: [], dirtyProg: [], lastSyncAt: 0, lastError: '' },
      last: null,
      pos: null,
      device: 'phone1',
      laps: {},
    })
  const drill = (s: State, unitId: string, sid: string, day: number, seconds = 12) =>
    recordDrill(s, { unitId, sid, seconds, countLap: true }, day, day * 1000)

  it('adds each practiced sentence to the day, capping a runaway duration', () => {
    let s = drill(start(), 'g001', 'g001-01', 100, 10)
    s = drill(s, 'g001', 'g001-02', 100, 5000)
    s = drill(s, 'g002', 'g002-01', 101, 8)
    const days = dayStats(s)
    expect(days.get(100)).toEqual({ day: 100, sentences: 2, seconds: 100 })
    expect(days.get(101)).toEqual({ day: 101, sentences: 1, seconds: 8 })
  })

  it('counts a pass only when every sentence of the unit has been heard, in any order, across days', () => {
    let s = start()
    const ids = s.units.g001.sentences.map((x) => x.id)
    for (const sid of ids.slice(5)) s = drill(s, 'g001', sid, 100)
    s = drill(s, 'g001', ids[7], 100) // 같은 문장을 또 들어도 회독은 늘지 않는다
    expect(unitPasses(s).get('g001')).toBeUndefined()
    expect(s.laps.g001).toHaveLength(15)
    for (const sid of ids.slice(0, 5).reverse()) s = drill(s, 'g001', sid, 101)
    expect(unitPasses(s).get('g001')).toBe(1)
    expect(s.laps.g001).toBeUndefined() // 다음 회독은 처음부터 다시 센다
    for (const sid of ids) s = drill(s, 'g001', sid, 102)
    expect(unitPasses(s).get('g001')).toBe(2)
  })

  it('adds up what each device recorded instead of overwriting', () => {
    let phone = drill(start(), 'g001', 'g001-01', 100)
    let pc: State = { ...start(), device: 'pc0001' }
    pc = drill(pc, 'g001', 'g001-02', 100)
    const merged: State = { ...phone, prog: { ...phone.prog, ...pc.prog } }
    expect(dayStats(merged).get(100)?.sentences).toBe(2)
    expect(Object.keys(phone.prog)).not.toEqual(Object.keys(pc.prog))
    phone = drill(phone, 'g001', 'g001-03', 100)
    expect(phone.sync.dirtyProg).toEqual(['d:100:phone1'])
  })

  it('counts consecutive days up to today, or up to yesterday if today is not done yet', () => {
    let s = start()
    for (const day of [95, 97, 98, 99]) s = drill(s, 'g001', 'g001-01', day)
    expect(streak(dayStats(s), 99)).toBe(3)
    expect(streak(dayStats(s), 100)).toBe(3)
    expect(streak(dayStats(s), 101)).toBe(0)
  })

  it('clears study records and review data separately', () => {
    let s = start()
    for (const x of s.units.g001.sentences) s = drill(s, 'g001', x.id, 100)
    s = { ...s, prog: { ...s.prog, 'g001-01': { star: true, box: 3, due: 120, updatedAt: 5 } } }
    const noStats = clearStats(s, 999)
    expect(dayStats(noStats).size).toBe(0)
    expect(unitPasses(noStats).size).toBe(0)
    expect(noStats.prog['g001-01'].star).toBe(true)
    expect(noStats.sync.dirtyProg).toContain('d:100:phone1') // 0 으로 덮어쓴 것이 다른 기기에도 전해져야 한다
    const noReview = clearReview(s, 999)
    expect(noReview.prog['g001-01']).toEqual({ star: false, box: 0, due: 0, updatedAt: 999 })
    expect(unitPasses(noReview).get('g001')).toBe(1)
  })

  it('moves an older saved setting to "next unit" once, then respects later choices', () => {
    expect(migrateSettings({ afterEnd: 'loop' }).afterEnd).toBe('next')
    expect(migrateSettings({ afterEnd: 'loop', version: 2 }).afterEnd).toBe('loop')
    expect(migrateSettings(undefined).afterEnd).toBe('next')
  })
})
