import { useSyncExternalStore } from 'react'
import { lectureFor, spokenParts } from './lecture'
import {
  getState,
  noteDrill,
  rowsFor,
  setLast,
  setPosition,
  subscribe as subscribeStore,
  unitList,
  type Row,
} from './store'
import { TtsError, builtinSupported, getAudio, googleEnabled, langCode, pickBuiltinVoice, prefetch } from './tts'
import type { Lang, Settings, Source } from './types'
import { clamp, shuffled } from './util'

/** ko/en = 읽는 중, think = 영어로 말해볼 시간, repeat = 따라 말할 시간, rest = 짧은 쉼 */
export type Phase = 'ko' | 'en' | 'think' | 'repeat' | 'rest' | null

export interface QItem {
  sid: string
  unitId: string
}

export interface PlayerState {
  status: 'idle' | 'playing' | 'paused'
  source: Source | null
  queue: QItem[]
  index: number
  phase: Phase
  /** 강의를 읽는 중이면 어느 유닛의 몇 번째 항목인지 */
  lecture: { unitId: string; point: number; total: number } | null
  notice: string
}

let ps: PlayerState = { status: 'idle', source: null, queue: [], index: 0, phase: null, lecture: null, notice: '' }
const listeners = new Set<() => void>()

function set(patch: Partial<PlayerState>) {
  const before = ps.status
  ps = { ...ps, ...patch }
  if (ps.status !== before) syncKeepAlive()
  listeners.forEach((l) => l())
  void syncWakeLock()
}

const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export const usePlayer = (): PlayerState => useSyncExternalStore(subscribe, () => ps)
export const getPlayer = () => ps

// ───────── 오디오 기본 동작 ─────────

/**
 * 재생은 모두 하나의 <audio> 로 이어 붙인다: 문장 음성 → 무음(대기) → 문장 음성 …
 * 대기 시간도 타이머가 아니라 무음 파일 재생으로 처리해서, 화면이 꺼져 타이머가 느려져도 순서가 끊기지 않는다.
 */
let audio: HTMLAudioElement | null = null
let unlocked = false
let gen = 0
let mode: 'audio' | 'builtin' | null = null
let endCurrent: (() => void) | null = null
let pausedFlag = false
let pausedAt = 0
let pausedMs = 0
let resumeWaiters: (() => void)[] = []
let redoBuiltin = false
const noticed = new Set<string>()

/**
 * 화면이 꺼져도 계속 재생되게 하는 바탕 트랙.
 *
 * 문장 음성은 2~3초짜리 짧은 조각이라, 폰 브라우저가 '음악을 재생 중인 앱'으로 쳐 주지 않고
 * 화면이 꺼지면 페이지를 재워 버릴 수 있다. 그래서 재생하는 동안 30초짜리 트랙을 계속 돌려
 * 재생 중인 미디어로 유지한다. 트랙 내용은 사람 귀에 들리지 않는 아주 작은 저음(30Hz)이다.
 */
let keep: HTMLAudioElement | null = null

function hum(sec: number): Blob {
  const rate = 4000
  const n = sec * rate
  const buf = new ArrayBuffer(44 + n * 2)
  const v = new DataView(buf)
  const str = (o: number, t: string) => {
    for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i))
  }
  str(0, 'RIFF')
  v.setUint32(4, 36 + n * 2, true)
  str(8, 'WAVE')
  str(12, 'fmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, rate, true)
  v.setUint32(28, rate * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  str(36, 'data')
  v.setUint32(40, n * 2, true)
  // 30Hz 는 30초 동안 정확히 900번 진동하므로 반복 지점에서 끊기는 소리가 나지 않는다.
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(24 * Math.sin((2 * Math.PI * 30 * i) / rate)), true)
  return new Blob([buf], { type: 'audio/wav' })
}

function syncKeepAlive() {
  if (typeof Audio === 'undefined') return
  if (ps.status === 'playing') {
    if (!keep) {
      keep = new Audio(URL.createObjectURL(hum(30)))
      keep.loop = true
      // 전화가 오거나 다른 앱이 소리를 가져가면 브라우저가 트랙을 멈춘다. 그때 앱 상태도 같이 맞춘다.
      keep.addEventListener('pause', () => {
        if (ps.status === 'playing' && !pausedFlag) pause()
      })
      keep.addEventListener('play', () => {
        if (ps.status === 'paused') resume()
      })
    }
    keep.play().catch(() => {})
  } else {
    keep?.pause()
  }
}

function el(): HTMLAudioElement {
  if (!audio) {
    audio = new Audio()
    audio.preload = 'auto'
  }
  return audio
}

function silence(sec: number): Blob {
  const rate = 8000
  const n = Math.max(1, Math.round(sec * rate))
  const buf = new ArrayBuffer(44 + n)
  const v = new DataView(buf)
  const str = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i))
  }
  str(0, 'RIFF')
  v.setUint32(4, 36 + n, true)
  str(8, 'WAVE')
  str(12, 'fmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, rate, true)
  v.setUint32(28, rate, true)
  v.setUint16(32, 1, true)
  v.setUint16(34, 8, true)
  str(36, 'data')
  v.setUint32(40, n, true)
  new Uint8Array(buf, 44).fill(128)
  return new Blob([buf], { type: 'audio/wav' })
}

/** 첫 재생은 사용자의 탭 안에서 시작해야 브라우저가 소리를 허용한다. */
function unlock() {
  if (unlocked) return
  unlocked = true
  const a = el()
  a.src = URL.createObjectURL(silence(0.05))
  a.play().catch(() => {})
}

function onPlayError(err: unknown) {
  const name = (err as { name?: string })?.name
  if (name === 'AbortError') return
  if (name === 'NotAllowedError') {
    stop()
    set({ notice: '브라우저가 자동 재생을 막았습니다. 재생 버튼을 다시 눌러 주세요.' })
    return
  }
  endCurrent?.()
}

function playAudio(blob: Blob, rate: number, loop = false): Promise<void> {
  const a = el()
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob)
    let done = false
    const finish = () => {
      if (done) return
      done = true
      a.onended = null
      a.onerror = null
      if (endCurrent === finish) endCurrent = null
      mode = null
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      resolve()
    }
    a.onended = finish
    a.onerror = finish
    endCurrent = finish
    mode = 'audio'
    a.loop = loop
    a.src = url
    a.defaultPlaybackRate = rate
    a.playbackRate = rate
    if (!pausedFlag) a.play().catch(onPlayError)
  })
}

export function estimateSeconds(en: string): number {
  const words = en.trim().split(/\s+/).filter(Boolean).length
  return Math.max(1, words * 0.4 + 0.3)
}

function speakBuiltin(text: string, lang: Lang, rate: number): Promise<void> {
  return new Promise((resolve) => {
    const synth = window.speechSynthesis
    const u = new SpeechSynthesisUtterance(text)
    const voice = pickBuiltinVoice(lang)
    if (voice) u.voice = voice
    u.lang = voice?.lang ?? langCode(lang)
    u.rate = rate
    let done = false
    const finish = () => {
      if (done) return
      done = true
      clearTimeout(timer)
      if (endCurrent === cancel) endCurrent = null
      mode = null
      resolve()
    }
    const cancel = () => {
      synth.cancel()
      finish()
    }
    // 일부 폰에서는 끝났다는 신호가 오지 않아, 넉넉한 시간 뒤에는 다음으로 넘어간다.
    const timer = setTimeout(finish, ((estimateSeconds(text) / rate) * 3 + 6) * 1000)
    u.onend = finish
    u.onerror = finish
    endCurrent = cancel
    mode = 'builtin'
    synth.cancel()
    synth.speak(u)
  })
}

function untilResumed(my: number): Promise<void> {
  if (!pausedFlag || gen !== my) return Promise.resolve()
  return new Promise((resolve) => resumeWaiters.push(resolve))
}

function notifyOnce(key: string, message: string) {
  if (noticed.has(key)) return
  noticed.add(key)
  set({ notice: message })
}

async function speak(text: string, lang: Lang, my: number): Promise<void> {
  if (!text.trim()) return
  const st = getState().settings
  const rate = lang === 'en' ? st.enRate : st.koRate

  if (googleEnabled()) {
    try {
      const blob = await getAudio(text, lang)
      if (gen !== my) return
      await untilResumed(my)
      if (gen !== my) return
      await playAudio(blob, rate)
      return
    } catch (e) {
      if (gen !== my) return
      const err = e instanceof TtsError ? e : new TtsError('other', 'AI 음성을 불러오지 못했습니다.')
      notifyOnce(err.code, `${err.message} 내장 음성으로 재생합니다.`)
    }
  }

  if (!builtinSupported()) {
    notifyOnce('nobuiltin', '이 브라우저에는 내장 음성이 없습니다. 설정에서 AI 음성 키를 넣어 주세요.')
    await playAudio(silence(0.4), 1)
    return
  }
  for (;;) {
    await untilResumed(my)
    if (gen !== my) return
    redoBuiltin = false
    await speakBuiltin(text, lang, rate)
    if (gen !== my || !redoBuiltin) return
  }
}

// ───────── 재생 순서 ─────────

type Step = 'ko' | 'en' | 'think' | 'repeat' | 'rest'

const STEPS: Record<Settings['order'], Step[]> = {
  'ko-en': ['ko', 'think', 'en', 'repeat'],
  'en-ko': ['en', 'repeat', 'ko', 'rest'],
  'en-only': ['en', 'repeat'],
}

export function gapSeconds(step: 'think' | 'repeat' | 'rest', en: string, st: Settings): number {
  if (st.waitMode === 'fixed') return step === 'repeat' ? st.repeatSec : st.thinkSec
  const est = estimateSeconds(en)
  if (step === 'think') return clamp(est * st.waitScale + 1.2, 2, 20)
  if (step === 'repeat') return clamp(est * st.waitScale * 0.9 + 0.6, 1.5, 20)
  return 0.8
}

function lookup(item: QItem | undefined): Row | null {
  if (!item) return null
  const unit = getState().units[item.unitId]
  if (!unit || unit.deleted) return null
  const s = unit.sentences.find((x) => x.id === item.sid)
  return s ? { s, unit } : null
}

function buildQueue(source: Source): QItem[] {
  const st = getState()
  const items = rowsFor(st, source).map((r) => ({ sid: r.s.id, unitId: r.unit.id }))
  return st.settings.shuffle ? shuffled(items) : items
}

function prefetchAround() {
  const order = getState().settings.order
  for (let i = 0; i <= 2; i++) {
    const row = lookup(ps.queue[ps.index + i])
    if (!row) continue
    prefetch(row.s.en, 'en')
    if (order !== 'en-only') prefetch(row.s.ko, 'ko')
  }
}

const unitAdvanceListeners = new Set<(from: string, to: string) => void>()

/** 유닛이 끝나 다음 유닛으로 자동으로 넘어갈 때 알려 준다 (화면도 같이 넘기는 데 쓴다). */
export function onUnitAdvance(fn: (from: string, to: string) => void) {
  unitAdvanceListeners.add(fn)
  return () => {
    unitAdvanceListeners.delete(fn)
  }
}

/** 다음 문장으로 넘어간다. 목록이 끝났으면 설정에 따라 반복·다음 유닛·정지. */
function advance(): boolean {
  if (ps.index + 1 < ps.queue.length) {
    set({ index: ps.index + 1, phase: null })
    return true
  }
  const st = getState()
  const src = ps.source
  if (src && st.settings.afterEnd === 'loop') {
    const queue = buildQueue(src)
    if (queue.length) {
      set({ queue, index: 0, phase: null })
      return true
    }
  }
  if (src?.kind === 'unit' && st.settings.afterEnd === 'next') {
    const units = unitList(st)
    const at = units.findIndex((u) => u.id === src.unitId)
    const next = units.slice(at + 1).find((u) => u.sentences.length > 0)
    if (next) {
      const source: Source = { kind: 'unit', unitId: next.id }
      setLast(source)
      set({ source, queue: buildQueue(source), index: 0, phase: null })
      unitAdvanceListeners.forEach((fn) => fn(src.unitId, next.id))
      return true
    }
  }
  stop()
  return false
}

async function run(my: number) {
  let misses = 0
  while (gen === my) {
    const row = lookup(ps.queue[ps.index])
    if (!row) {
      if (++misses > ps.queue.length) return stop()
      if (!advance()) return
      continue
    }
    misses = 0
    prefetchAround()
    updateMediaSession(row)
    if (ps.source) setPosition(ps.source, row.s.id)
    const startedAt = Date.now()
    pausedMs = 0
    for (const step of STEPS[getState().settings.order]) {
      await untilResumed(my)
      if (gen !== my) return
      if (step === 'ko' || step === 'en') {
        set({ phase: step })
        await speak(step === 'ko' ? row.s.ko : row.s.en, step, my)
      } else {
        const sec = gapSeconds(step, row.s.en, getState().settings)
        if (sec > 0) {
          set({ phase: step })
          await playAudio(silence(sec), 1)
        }
      }
      if (gen !== my) return
    }
    noteDrill({
      unitId: row.unit.id,
      sid: row.s.id,
      seconds: (Date.now() - startedAt - pausedMs) / 1000,
      countLap: true,
    })
    if (!advance()) return
  }
}

function halt() {
  gen++
  pausedFlag = false
  const waiters = resumeWaiters
  resumeWaiters = []
  waiters.forEach((w) => w())
  audio?.pause()
  const end = endCurrent
  endCurrent = null
  end?.()
  if (builtinSupported()) window.speechSynthesis.cancel()
}

function startAt(source: Source, queue: QItem[], index: number) {
  unlock()
  halt()
  setLast(source)
  set({ status: 'playing', source, queue, index, phase: null, lecture: null })
  void run(gen)
}

// ───────── 강의 읽기 ─────────

async function runLecture(my: number, unitId: string, start: number) {
  const lec = lectureFor(unitId)
  if (!lec) return stop()
  const total = lec.points.length
  for (let i = start; i < total; i++) {
    // 다음 항목 음성을 미리 받아 두어 항목 사이가 끊기지 않게 한다.
    for (const next of lec.points.slice(i, i + 2)) for (const part of spokenParts(next)) prefetch(part.text, part.lang)
    for (const part of spokenParts(lec.points[i])) {
      await untilResumed(my)
      if (gen !== my) return
      set({ lecture: { unitId, point: i, total }, phase: part.lang })
      await speak(part.text, part.lang, my)
      if (gen !== my) return
      set({ phase: 'rest' })
      await playAudio(silence(part.lang === 'ko' ? 0.35 : 0.6), 1)
      if (gen !== my) return
    }
  }
  stop()
}

/** 유닛의 강의를 소리 내어 읽는다. 설명은 한국어 음성, 예문은 영어 음성. */
export function playLecture(unitId: string, point = 0) {
  const lec = lectureFor(unitId)
  if (!lec) return
  unlock()
  halt()
  const title = getState().units[unitId]?.title ?? ''
  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title: `강의 · ${title}`, artist: lec.summary })
      navigator.mediaSession.playbackState = 'playing'
    } catch {
      /* ignore */
    }
  }
  const at = clamp(point, 0, lec.points.length - 1)
  set({ status: 'playing', phase: null, lecture: { unitId, point: at, total: lec.points.length } })
  void runLecture(gen, unitId, at)
}

/** 목록을 재생한다. startSid 가 있으면 그 문장부터. */
export function play(source: Source, startSid?: string) {
  let queue = buildQueue(source)
  if (!queue.length) return
  let index = 0
  if (startSid) {
    const i = queue.findIndex((q) => q.sid === startSid)
    if (i >= 0) {
      if (getState().settings.shuffle) queue = [queue[i], ...queue.slice(0, i), ...queue.slice(i + 1)]
      else index = i
    }
  }
  startAt(source, queue, index)
}

export function pause() {
  if (ps.status !== 'playing') return
  pausedFlag = true
  pausedAt = Date.now()
  if (mode === 'builtin') {
    redoBuiltin = true
    endCurrent?.()
  }
  audio?.pause()
  set({ status: 'paused' })
  setSessionState('paused')
}

export function resume() {
  if (ps.status !== 'paused') return
  pausedFlag = false
  pausedMs += Date.now() - pausedAt
  const waiters = resumeWaiters
  resumeWaiters = []
  waiters.forEach((w) => w())
  if (mode === 'audio') audio?.play().catch(onPlayError)
  set({ status: 'playing' })
  setSessionState('playing')
}

export function stop() {
  halt()
  set({ status: 'idle', phase: null, lecture: null })
  setSessionState('none')
}

export function toggle() {
  if (ps.status === 'playing') return pause()
  if (ps.status === 'paused') return resume()
  if (ps.source && ps.queue.length) return startAt(ps.source, ps.queue, ps.index)
  const st = getState()
  const first = unitList(st).find((u) => u.sentences.length > 0)
  const source = st.last ?? (first ? ({ kind: 'unit', unitId: first.id } as Source) : null)
  if (source) play(source)
}

export function jump(delta: number) {
  if (ps.lecture) {
    const next = ps.lecture.point + delta
    return next >= ps.lecture.total ? stop() : playLecture(ps.lecture.unitId, next)
  }
  if (!ps.source || !ps.queue.length) return
  const n = ps.queue.length
  startAt(ps.source, ps.queue, (((ps.index + delta) % n) + n) % n)
}

/** 대기(무음) 구간을 건너뛴다. */
export function skipGap() {
  if (ps.status === 'playing' && mode === 'audio' && (ps.phase === 'think' || ps.phase === 'repeat')) {
    audio?.pause()
    endCurrent?.()
  }
}

/** 테스트 화면 등에서 문장 하나만 읽는다. 연속 재생 중이었다면 멈춘다. */
export async function say(text: string, lang: Lang) {
  unlock()
  halt()
  set({ status: 'idle', phase: null, lecture: null })
  await speak(text, lang, gen)
}

export function gapProgress(): { elapsed: number; total: number } | null {
  if (!audio || mode !== 'audio') return null
  if (ps.phase !== 'think' && ps.phase !== 'repeat') return null
  const total = audio.duration
  if (!Number.isFinite(total) || total <= 0) return null
  return { elapsed: audio.currentTime, total }
}

export const clearNotice = () => ps.notice && set({ notice: '' })

// ───────── 잠금 화면 제어 · 화면 켜두기 ─────────

function setSessionState(state: MediaSessionPlaybackState) {
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = state
}

function updateMediaSession(row: Row) {
  if (!('mediaSession' in navigator)) return
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: row.s.en,
      artist: row.s.ko,
      album: row.unit.title,
    })
    navigator.mediaSession.playbackState = 'playing'
  } catch {
    /* ignore */
  }
}

if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
  const handlers: [MediaSessionAction, () => void][] = [
    ['play', () => (ps.status === 'paused' ? resume() : toggle())],
    ['pause', pause],
    ['stop', stop],
    ['nexttrack', () => jump(1)],
    ['previoustrack', () => jump(-1)],
  ]
  for (const [action, handler] of handlers) {
    try {
      navigator.mediaSession.setActionHandler(action, handler)
    } catch {
      /* 지원하지 않는 동작은 건너뛴다 */
    }
  }
}

let wakeLock: WakeLockSentinel | null = null

async function syncWakeLock() {
  if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return
  const want =
    ps.status === 'playing' && getState().settings.keepAwake && document.visibilityState === 'visible'
  if (want && !wakeLock) {
    try {
      const lock = await navigator.wakeLock.request('screen')
      wakeLock = lock
      lock.addEventListener('release', () => {
        if (wakeLock === lock) wakeLock = null
      })
    } catch {
      /* 배터리 절약 모드 등에서는 거부될 수 있다 */
    }
  } else if (!want && wakeLock) {
    const lock = wakeLock
    wakeLock = null
    lock.release().catch(() => {})
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => void syncWakeLock())
  subscribeStore(() => void syncWakeLock())
}

// ───────── 지난번에 듣던 자리 불러오기 ─────────

/** 앱을 열면 마지막으로 듣던 목록과 문장을 미리 걸어 둔다. 재생 버튼을 누르면 거기서 이어진다. */
function restorePosition() {
  const pos = getState().pos
  if (!pos || ps.queue.length) return
  let queue = buildQueue(pos.source)
  if (!queue.length) return
  let index = queue.findIndex((q) => q.sid === pos.sid)
  if (index < 0) index = 0
  else if (getState().settings.shuffle) {
    queue = [queue[index], ...queue.slice(0, index), ...queue.slice(index + 1)]
    index = 0
  }
  ps = { ...ps, source: pos.source, queue, index }
}

if (typeof window !== 'undefined') restorePosition()
