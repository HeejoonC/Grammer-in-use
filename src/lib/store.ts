import { useSyncExternalStore } from 'react'
import { seedFor } from './seed'
import { applyRating, emptyProg, isDue } from './srs'
import { clearReview, clearStats, recordDrill } from './stats'
import { TOC_ENTRIES, isTocUnit, tocEntry, tocTitle } from './toc'
import type { Prog, Rating, Sentence, Settings, Source, State, Unit } from './types'
import { dayNumber, uid } from './util'

const KEY = 'giu_v3'

export const DEFAULT_SETTINGS: Settings = {
  order: 'ko-en',
  afterEnd: 'next',
  shuffle: false,
  waitMode: 'auto',
  waitScale: 1.4,
  thinkSec: 4,
  repeatSec: 4,
  enRate: 1,
  koRate: 1.1,
  engine: 'auto',
  enAccent: 'en-US',
  googleKey: '',
  googleVoiceEn: '',
  googleVoiceKo: '',
  googleMonthlyCap: 800000,
  builtinVoiceEn: '',
  builtinVoiceKo: '',
  hideEn: false,
  lectureOpen: false,
  openSections: null,
  keepAwake: false,
  fontScale: 1,
  theme: 'auto',
  goalPasses: 100,
  version: 2,
}

const sameSentences = (a: Sentence[], b: Sentence[]) =>
  a === b || (a.length === b.length && a.every((x, i) => x.id === b[i].id && x.en === b[i].en && x.ko === b[i].ko))

/** 목차를 넣기 전 버전에 있던 샘플 유닛 */
const LEGACY_SAMPLE_IDS = ['u1', 'u2', 'u3']

/**
 * 책 목차의 유닛 142개가 기본 예문과 함께 항상 있도록 채운다.
 * - 아직 손대지 않은 유닛(updatedAt 0)은 모든 기기에서 내용이 같으므로 저장하거나 동기화로 올리지 않는다.
 * - 한 번이라도 고친 유닛은 사용자의 것이므로 건드리지 않는다.
 * - 예전 샘플 유닛은 손대지 않았으면 지운다. 고친 적이 있으면 '내가 만든 유닛'으로 남는다.
 */
export function withToc(s: State): State {
  const units = { ...s.units }
  let dirtyUnits = s.sync.dirtyUnits
  let changed = false

  for (const e of TOC_ENTRIES) {
    const title = tocTitle(e.num, e.title)
    const prev = units[e.id]
    const seed = seedFor(e.id)
    if (!prev) {
      units[e.id] = { id: e.id, title, order: e.num, updatedAt: 0, sentences: seed }
      changed = true
    } else if (
      prev.updatedAt === 0 &&
      (prev.title !== title || prev.order !== e.num || !sameSentences(prev.sentences, seed))
    ) {
      // 손대지 않은 유닛은 앱에 들어 있는 최신 제목·예문을 따라간다.
      units[e.id] = { ...prev, title, order: e.num, sentences: seed }
      changed = true
    }
  }

  for (const id of LEGACY_SAMPLE_IDS) {
    const prev = units[id]
    if (prev && !prev.deleted && prev.updatedAt === 0) {
      // updatedAt 1: 손대지 않은 샘플(0)보다는 새롭고, 다른 기기에서 실제로 고친 내용보다는 오래된 값
      units[id] = { ...prev, sentences: [], deleted: true, updatedAt: 1 }
      if (!dirtyUnits.includes(id)) dirtyUnits = [...dirtyUnits, id]
      changed = true
    }
  }

  return changed ? { ...s, units, sync: { ...s.sync, dirtyUnits } } : s
}

const newDevice = () => Math.random().toString(36).slice(2, 8).padEnd(6, '0')

function initialState(): State {
  return withToc({
    units: {},
    prog: {},
    settings: { ...DEFAULT_SETTINGS },
    sync: { code: '', since: '', dirtyUnits: [], dirtyProg: [], lastSyncAt: 0, lastError: '' },
    last: null,
    pos: null,
    device: newDevice(),
    laps: {},
  })
}

/** 예전에 저장된 설정을 지금 형식으로 옮긴다. */
export function migrateSettings(saved: Partial<Settings> | undefined): Settings {
  const settings = { ...DEFAULT_SETTINGS, ...saved }
  if ((saved?.version ?? 1) < 2) {
    // 유닛이 끝나면 다음 유닛으로 넘어가는 것이 기본이 되었다.
    settings.afterEnd = 'next'
    settings.version = 2
  }
  return settings
}

function load(): State {
  const base = initialState()
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return base
    const saved = JSON.parse(raw) as Partial<State>
    return withToc({
      units: saved.units ?? {},
      prog: saved.prog ?? {},
      settings: migrateSettings(saved.settings),
      sync: { ...base.sync, ...saved.sync },
      last: saved.last ?? null,
      pos: saved.pos ?? null,
      device: saved.device || base.device,
      laps: saved.laps ?? {},
    })
  } catch {
    return base
  }
}

let state: State = load()
const listeners = new Set<() => void>()
let saveTimer: ReturnType<typeof setTimeout> | undefined

function persist() {
  clearTimeout(saveTimer)
  saveTimer = undefined
  try {
    // 손대지 않은 책 유닛은 앱을 열 때 다시 만들어지므로 저장하지 않는다 (저장 용량과 시간을 아낀다).
    const units = Object.fromEntries(
      Object.entries(state.units).filter(([id, u]) => !(u.updatedAt === 0 && isTocUnit(id))),
    )
    localStorage.setItem(KEY, JSON.stringify({ ...state, units }))
  } catch {
    /* 저장 공간 부족 등은 조용히 넘긴다 */
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => saveTimer && persist())
}

export const getState = () => state

export function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function update(fn: (s: State) => State) {
  const next = fn(state)
  if (next === state) return
  state = next
  // 연달아 바뀌어도 저장이 계속 미뤄지지 않도록, 예약된 저장이 없을 때만 새로 예약한다.
  saveTimer ??= setTimeout(persist, 250)
  listeners.forEach((l) => l())
}

export const useAppState = (): State => useSyncExternalStore(subscribe, getState)

// ───────── 조회 ─────────

/** 책 유닛은 번호 순서대로 앞에, 내가 만든 유닛은 그 뒤에 만든 순서대로 */
const rank = (u: Unit) => tocEntry(u.id)?.num ?? 1000 + u.order

export function unitList(s: State): Unit[] {
  return Object.values(s.units)
    .filter((u) => !u.deleted)
    .sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title))
}

export interface Row {
  s: Sentence
  unit: Unit
}

export function allRows(s: State): Row[] {
  return unitList(s).flatMap((unit) => unit.sentences.map((x) => ({ s: x, unit })))
}

export function rowsFor(s: State, src: Source): Row[] {
  if (src.kind === 'unit') {
    const unit = s.units[src.unitId]
    return unit && !unit.deleted ? unit.sentences.map((x) => ({ s: x, unit })) : []
  }
  const rows = allRows(s)
  if (src.kind === 'starred') return rows.filter((r) => s.prog[r.s.id]?.star)
  if (src.kind === 'review') {
    const today = dayNumber()
    return rows.filter((r) => isDue(s.prog[r.s.id], today))
  }
  return rows
}

export function sourceLabel(s: State, src: Source): string {
  if (src.kind === 'unit') return s.units[src.unitId]?.title ?? '유닛'
  if (src.kind === 'starred') return '별표 문장'
  if (src.kind === 'review') return '오늘의 복습'
  return '전체 문장'
}

// ───────── 변경 ─────────

const add = (list: string[], id: string) => (list.includes(id) ? list : [...list, id])

function putUnit(s: State, unit: Unit): State {
  return {
    ...s,
    units: { ...s.units, [unit.id]: unit },
    sync: { ...s.sync, dirtyUnits: add(s.sync.dirtyUnits, unit.id) },
  }
}

function putProg(s: State, sid: string, p: Prog): State {
  return {
    ...s,
    prog: { ...s.prog, [sid]: p },
    sync: { ...s.sync, dirtyProg: add(s.sync.dirtyProg, sid) },
  }
}

export function createUnit(title: string, pairs: { ko: string; en: string }[]): string {
  const id = uid('u')
  update((s) => {
    const maxOrder = Math.max(TOC_ENTRIES.length, ...unitList(s).map((u) => u.order))
    return putUnit(s, {
      id,
      title: title.trim(),
      order: maxOrder + 1,
      updatedAt: Date.now(),
      sentences: pairs.map((p) => ({ id: uid('s'), ko: p.ko.trim(), en: p.en.trim() })),
    })
  })
  return id
}

export function saveUnit(id: string, title: string, sentences: Sentence[]) {
  update((s) => {
    const prev = s.units[id]
    if (!prev) return s
    return putUnit(s, {
      ...prev,
      title: title.trim(),
      sentences: sentences
        .map((x) => ({ id: x.id || uid('s'), ko: x.ko.trim(), en: x.en.trim() }))
        .filter((x) => x.ko || x.en),
      updatedAt: Date.now(),
    })
  })
}

export function appendSentences(id: string, pairs: { ko: string; en: string }[]) {
  const prev = state.units[id]
  if (!prev) return
  saveUnit(id, prev.title, [...prev.sentences, ...pairs.map((p) => ({ id: uid('s'), ...p }))])
}

export function moveUnit(id: string, dir: -1 | 1) {
  update((s) => {
    const list = unitList(s).filter((u) => !isTocUnit(u.id))
    const i = list.findIndex((u) => u.id === id)
    const j = i + dir
    if (i < 0 || j < 0 || j >= list.length) return s
    const now = Date.now()
    let next = putUnit(s, { ...list[i], order: list[j].order, updatedAt: now })
    next = putUnit(next, { ...list[j], order: list[i].order, updatedAt: now })
    return next
  })
}

export function deleteUnit(id: string) {
  update((s) => {
    const prev = s.units[id]
    if (!prev) return s
    return putUnit(s, { ...prev, sentences: [], deleted: true, updatedAt: Date.now() })
  })
}

export function toggleStar(sid: string) {
  update((s) => {
    const p = s.prog[sid] ?? emptyProg()
    return putProg(s, sid, { ...p, star: !p.star, updatedAt: Date.now() })
  })
}

export function rateSentence(sid: string, rating: Rating, unitId = '') {
  update((s) => {
    const next = putProg(s, sid, applyRating(s.prog[sid], rating, dayNumber(), Date.now()))
    // 테스트로 답한 문장도 그날 연습한 문장 수에 넣는다 (회독에는 넣지 않는다).
    return recordDrill(next, { unitId, sid, seconds: 0, countLap: false }, dayNumber(), Date.now())
  })
}

export function setSettings(patch: Partial<Settings>) {
  update((s) => ({ ...s, settings: { ...s.settings, ...patch } }))
}

export function setLast(src: Source) {
  update((s) => ({ ...s, last: src }))
}

/** 지금 듣는 자리를 적어 둔다. 앱을 닫았다 열어도 여기서 이어서 들을 수 있다. */
export function setPosition(source: Source, sid: string) {
  update((s) => (s.pos?.sid === sid && s.last === source ? s : { ...s, last: source, pos: { source, sid } }))
}

/** 문장 하나를 끝까지 연습했다는 것을 학습 기록에 더한다. */
export function noteDrill(drill: { unitId: string; sid: string; seconds: number; countLap: boolean }) {
  update((s) => recordDrill(s, drill, dayNumber(), Date.now()))
}

export function resetStats() {
  update((s) => clearStats(s, Date.now()))
}

export function resetReview() {
  update((s) => clearReview(s, Date.now()))
}

// ───────── 백업 ─────────

export function exportBackup(): string {
  // 손대지 않은 책 유닛은 어느 기기에나 똑같이 있으므로 백업에는 고치거나 직접 만든 유닛만 담는다.
  const units = unitList(state).filter((u) => u.updatedAt > 0 || !isTocUnit(u.id))
  return JSON.stringify({ app: 'giu', version: 3, units, prog: state.prog }, null, 2)
}

/** 백업 파일의 유닛·학습 기록을 지금 데이터에 합친다. 같은 유닛은 백업 내용으로 바뀐다. */
export function importBackup(text: string): number {
  const data = JSON.parse(text) as { units?: Unit[]; prog?: Record<string, Prog> }
  if (!Array.isArray(data.units)) throw new Error('백업 파일 형식이 아닙니다.')
  const now = Date.now()
  let n = 0
  update((s) => {
    let next = s
    for (const u of data.units!) {
      if (!u || typeof u.id !== 'string' || !Array.isArray(u.sentences)) continue
      next = putUnit(next, {
        id: u.id,
        title: String(u.title ?? ''),
        order: Number(u.order) || 0,
        sentences: u.sentences
          .filter((x) => x && typeof x.id === 'string')
          .map((x) => ({ id: x.id, ko: String(x.ko ?? ''), en: String(x.en ?? '') })),
        updatedAt: now,
      })
      n++
    }
    for (const [sid, p] of Object.entries(data.prog ?? {})) {
      if (!p) continue
      next = putProg(next, sid, {
        star: !!p.star,
        box: Number(p.box) || 0,
        due: Number(p.due) || 0,
        updatedAt: now,
      })
    }
    return next
  })
  return n
}
