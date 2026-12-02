import type { Prog, Rating } from './types'

/** 복습 단계별 간격(일). 단계 1 → 내일, 2 → 3일 뒤 ... 5 → 30일 뒤 */
export const INTERVALS = [0, 1, 3, 7, 14, 30]
export const MAX_BOX = INTERVALS.length - 1

export const emptyProg = (): Prog => ({ star: false, box: 0, due: 0, updatedAt: 0 })

/** 테스트 결과를 반영해 다음 복습 날짜를 정한다. */
export function applyRating(prev: Prog | undefined, rating: Rating, today: number, now: number): Prog {
  const p = prev ?? emptyProg()
  let box: number
  let gap: number
  if (rating === 'again') {
    box = 1
    gap = 1
  } else if (rating === 'hard') {
    box = Math.max(1, p.box)
    gap = Math.max(1, Math.floor(INTERVALS[box] / 2))
  } else {
    box = Math.min(MAX_BOX, p.box + 1)
    gap = INTERVALS[box]
  }
  return { star: p.star, box, due: today + gap, updatedAt: now }
}

export const isDue = (p: Prog | undefined, today: number) => !!p && p.box > 0 && p.due <= today

/** 3단계(7일 간격) 이상이면 '익힌 문장'으로 본다. */
export const isLearned = (p: Prog | undefined) => !!p && p.box >= 3
