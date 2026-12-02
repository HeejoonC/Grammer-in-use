import type { Lang } from './types'

export type PointType = 'rule' | 'mistake' | 'compare' | 'tip'

export interface LecturePoint {
  type: PointType
  /** 한국어 설명. 음성으로도 읽으므로 말하듯 쓴 문장이다. */
  ko: string
  /** 영어 예문 (rule / compare / tip) */
  ex?: string[]
  /** 자주 틀리는 문장과 바른 문장 (mistake) */
  wrong?: string
  right?: string
}

export interface Lecture {
  summary: string
  points: LecturePoint[]
}

export const POINT_LABEL: Record<PointType, string> = {
  rule: '핵심',
  mistake: '자주 틀려요',
  compare: '비교',
  tip: '회화 팁',
}

/** 유닛별 강의. src/data/lecture/*.json 에 { 유닛 id: 강의 } 형태로 들어 있다. */
const parts = import.meta.glob<Record<string, Lecture>>('../data/lecture/*.json', {
  eager: true,
  import: 'default',
})

const clean = (s: string) => s.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').trim()

export const LECTURES: Record<string, Lecture> = {}

for (const part of Object.values(parts)) {
  for (const [unitId, lec] of Object.entries(part)) {
    LECTURES[unitId] = {
      summary: lec.summary.trim(),
      points: lec.points.map((p) => ({
        type: p.type,
        ko: p.ko.trim(),
        ...(p.ex ? { ex: p.ex.map(clean) } : {}),
        ...(p.wrong ? { wrong: clean(p.wrong) } : {}),
        ...(p.right ? { right: clean(p.right) } : {}),
      })),
    }
  }
}

export const lectureFor = (unitId: string): Lecture | undefined => LECTURES[unitId]

/**
 * 한 항목을 소리 내어 읽을 순서: 한국어 설명 다음에 영어 예문.
 * 틀린 문장은 귀에 익지 않도록 읽지 않고, 바른 문장만 읽는다.
 */
export function spokenParts(p: LecturePoint): { lang: Lang; text: string }[] {
  const english = p.type === 'mistake' ? (p.right ? [p.right] : []) : (p.ex ?? [])
  return [{ lang: 'ko', text: p.ko }, ...english.map((text) => ({ lang: 'en' as Lang, text }))]
}
