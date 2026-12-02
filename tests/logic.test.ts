import { describe, expect, it } from 'vitest'
import { parsePairs } from '../src/lib/parse'
import { applyRating, isDue, isLearned } from '../src/lib/srs'
import { DEFAULT_SETTINGS, unitList, withToc } from '../src/lib/store'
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
    expect(list[0].sentences).toHaveLength(4)
    expect(list[1].sentences).toHaveLength(0)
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
