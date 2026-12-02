import type { Prog, State } from './types'

/**
 * 학습 기록.
 *
 * 기록은 학습 기록표(prog)에 특별한 이름으로 함께 넣어 둔다. 그래서 문장 기록과 똑같이
 * 폰·PC 사이에 동기화되고 백업에도 들어간다.
 *   d:<날짜 번호>:<기기>  → box = 그날 연습한 문장 수, due = 학습 시간(초)
 *   u:<유닛 id>:<기기>   → box = 그 유닛을 끝까지 돈 횟수(회독), due = 마지막으로 끝낸 날짜 번호
 * 기기마다 자기 줄만 고치고 화면에는 모든 기기의 합을 보여 주므로, 두 기기에서 같은 날 공부해도 서로 덮어쓰지 않는다.
 */
const DAY = 'd:'
const UNIT = 'u:'

export const isStatKey = (key: string) => key.startsWith(DAY) || key.startsWith(UNIT)

const dayKey = (day: number, device: string) => `${DAY}${day}:${device}`
const unitKey = (unitId: string, device: string) => `${UNIT}${unitId}:${device}`

const row = (box: number, due: number, now: number): Prog => ({ star: false, box, due, updatedAt: now })

/** 문장 하나를 끝까지 연습했을 때. 한 문장에 90초 넘게 걸린 것으로 나오면(폰이 잠든 경우 등) 90초로 본다. */
export function recordDrill(
  s: State,
  drill: { unitId: string; sid: string; seconds: number; countLap: boolean },
  today: number,
  now: number,
): State {
  const prog = { ...s.prog }
  const dirty = new Set(s.sync.dirtyProg)

  const dk = dayKey(today, s.device)
  const day = prog[dk]
  const seconds = Math.round(Math.min(90, Math.max(0, drill.seconds)))
  prog[dk] = row((day?.box ?? 0) + 1, (day?.due ?? 0) + seconds, now)
  dirty.add(dk)

  let laps = s.laps
  if (drill.countLap) {
    const unit = s.units[drill.unitId]
    const all = unit && !unit.deleted ? unit.sentences.map((x) => x.id) : []
    const heard = new Set(s.laps[drill.unitId] ?? [])
    heard.add(drill.sid)
    if (all.length > 0 && all.every((id) => heard.has(id))) {
      // 유닛의 모든 문장을 한 번씩 들었다 → 1회독. 며칠에 나눠 들어도, 순서가 섞여도 같다.
      const uk = unitKey(drill.unitId, s.device)
      prog[uk] = row((prog[uk]?.box ?? 0) + 1, today, now)
      dirty.add(uk)
      laps = { ...s.laps }
      delete laps[drill.unitId]
    } else {
      laps = { ...s.laps, [drill.unitId]: [...heard] }
    }
  }

  return { ...s, prog, laps, sync: { ...s.sync, dirtyProg: [...dirty] } }
}

export interface DayStat {
  day: number
  sentences: number
  seconds: number
}

/** 날짜별 합계 (모든 기기) */
export function dayStats(s: State): Map<number, DayStat> {
  const out = new Map<number, DayStat>()
  for (const [key, p] of Object.entries(s.prog)) {
    if (!key.startsWith(DAY)) continue
    const day = Number(key.split(':')[1])
    if (!Number.isFinite(day) || (p.box <= 0 && p.due <= 0)) continue
    const cur = out.get(day) ?? { day, sentences: 0, seconds: 0 }
    cur.sentences += p.box
    cur.seconds += p.due
    out.set(day, cur)
  }
  return out
}

/** 유닛별 회독 수 (모든 기기 합) */
export function unitPasses(s: State): Map<string, number> {
  const out = new Map<string, number>()
  for (const [key, p] of Object.entries(s.prog)) {
    if (!key.startsWith(UNIT) || p.box <= 0) continue
    const unitId = key.slice(UNIT.length, key.lastIndexOf(':'))
    out.set(unitId, (out.get(unitId) ?? 0) + p.box)
  }
  return out
}

/** 오늘까지 (오늘 아직 안 했으면 어제까지) 며칠 연속으로 공부했는지 */
export function streak(days: Map<number, DayStat>, today: number): number {
  let d = days.has(today) ? today : today - 1
  let n = 0
  while (days.has(d)) {
    n++
    d--
  }
  return n
}

/** 학습 시간·회독 기록을 모두 0으로 만든다. 0 으로 덮어써야 다른 기기에도 지워진 것이 전해진다. */
export function clearStats(s: State, now: number): State {
  const prog = { ...s.prog }
  const dirty = new Set(s.sync.dirtyProg)
  for (const key of Object.keys(prog)) {
    if (!isStatKey(key)) continue
    prog[key] = row(0, 0, now)
    dirty.add(key)
  }
  return { ...s, prog, laps: {}, sync: { ...s.sync, dirtyProg: [...dirty] } }
}

/** 별표와 복습 일정을 모두 지운다 (학습 시간·회독 기록은 그대로). */
export function clearReview(s: State, now: number): State {
  const prog = { ...s.prog }
  const dirty = new Set(s.sync.dirtyProg)
  for (const [key, p] of Object.entries(prog)) {
    if (isStatKey(key) || (!p.star && p.box === 0)) continue
    prog[key] = { star: false, box: 0, due: 0, updatedAt: now }
    dirty.add(key)
  }
  return { ...s, prog, sync: { ...s.sync, dirtyProg: [...dirty] } }
}

export function formatDuration(seconds: number): string {
  if (seconds > 0 && seconds < 30) return '1분 미만'
  const min = Math.round(seconds / 60)
  if (min < 60) return `${min}분`
  const h = Math.floor(min / 60)
  const m = min % 60
  return m ? `${h}시간 ${m}분` : `${h}시간`
}

/** 날짜 번호(dayNumber)를 실제 날짜로 */
export function dayToDate(day: number): Date {
  const d = new Date(day * 86400000)
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
}
