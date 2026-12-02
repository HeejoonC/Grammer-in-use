import { getState, setSettings } from './store'
import type { Lang } from './types'

const API = 'https://texttospeech.googleapis.com/v1'

export type TtsErrorCode = 'nokey' | 'key' | 'forbidden' | 'quota' | 'cap' | 'network' | 'other'

export class TtsError extends Error {
  code: TtsErrorCode
  constructor(code: TtsErrorCode, message: string) {
    super(message)
    this.code = code
  }
}

export const langCode = (lang: Lang) => (lang === 'ko' ? 'ko-KR' : getState().settings.enAccent)

/** Google 이 거부하면 같은 키로는 잠시 요청하지 않고 내장 음성을 쓴다. */
let blocked = { key: '', until: 0 }

function blockGoogle(code: TtsErrorCode) {
  const ms = code === 'network' ? 30_000 : code === 'other' ? 0 : 5 * 60_000
  if (ms) blocked = { key: getState().settings.googleKey, until: Date.now() + ms }
}

export const resetGoogleBlock = () => {
  blocked = { key: '', until: 0 }
}

export const googleEnabled = () => {
  const s = getState().settings
  if (s.engine !== 'auto' || !s.googleKey.trim()) return false
  return !(blocked.key === s.googleKey && Date.now() < blocked.until)
}

// ───────── 음성 저장소 (IndexedDB) ─────────

interface Rec {
  buf: ArrayBuffer
  type: string
}

let dbPromise: Promise<IDBDatabase> | null = null

function db(): Promise<IDBDatabase> {
  return (dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('giu-tts', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('audio')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  }))
}

function tx<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return db().then(
    (d) =>
      new Promise<T>((resolve, reject) => {
        const req = run(d.transaction('audio', mode).objectStore('audio'))
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      }),
  )
}

async function cacheGet(key: string): Promise<Blob | null> {
  try {
    const rec = await tx<Rec | undefined>('readonly', (s) => s.get(key))
    return rec ? new Blob([rec.buf], { type: rec.type }) : null
  } catch {
    return null
  }
}

async function cachePut(key: string, buf: ArrayBuffer, type: string) {
  try {
    await tx('readwrite', (s) => s.put({ buf, type } satisfies Rec, key))
  } catch {
    /* 저장 실패해도 재생은 계속한다 */
  }
}

export async function cacheStats(): Promise<{ count: number; bytes: number }> {
  try {
    const all = await tx<Rec[]>('readonly', (s) => s.getAll())
    return { count: all.length, bytes: all.reduce((n, r) => n + r.buf.byteLength, 0) }
  } catch {
    return { count: 0, bytes: 0 }
  }
}

export async function clearCache() {
  await tx('readwrite', (s) => s.clear())
}

// ───────── 이번 달 사용량 (이 기기 기준) ─────────

const USAGE_KEY = 'giu_tts_usage'

export function monthlyUsage(): number {
  try {
    const u = JSON.parse(localStorage.getItem(USAGE_KEY) ?? '{}') as { month?: string; chars?: number }
    return u.month === new Date().toISOString().slice(0, 7) ? (u.chars ?? 0) : 0
  } catch {
    return 0
  }
}

function addUsage(chars: number) {
  const month = new Date().toISOString().slice(0, 7)
  try {
    localStorage.setItem(USAGE_KEY, JSON.stringify({ month, chars: monthlyUsage() + chars }))
  } catch {
    /* ignore */
  }
}

// ───────── Google Cloud Text-to-Speech ─────────

export interface GVoice {
  name: string
  gender: string
}

async function fail(res: Response): Promise<never> {
  let msg = ''
  let status = ''
  try {
    const body = (await res.json()) as { error?: { message?: string; status?: string } }
    msg = body.error?.message ?? ''
    status = body.error?.status ?? ''
  } catch {
    /* ignore */
  }
  if (res.status === 400 && /API key/i.test(msg)) throw new TtsError('key', 'API 키가 올바르지 않습니다.')
  if (res.status === 429 || status === 'RESOURCE_EXHAUSTED')
    throw new TtsError('quota', 'Google 사용 한도를 넘었습니다. 잠시 뒤 다시 시도하세요.')
  if (res.status === 403)
    throw new TtsError(
      'forbidden',
      `Google이 요청을 거부했습니다. Text-to-Speech API 사용 설정, 결제 계정 연결, 키 제한(사이트 주소)을 확인하세요.${msg ? ` (${msg})` : ''}`,
    )
  throw new TtsError('other', msg || `Google 음성 요청 실패 (${res.status})`)
}

async function call(path: string, init?: RequestInit): Promise<Response> {
  const key = getState().settings.googleKey.trim()
  if (!key) throw new TtsError('nokey', 'Google API 키가 없습니다.')
  let res: Response
  try {
    res = await fetch(`${API}${path}${path.includes('?') ? '&' : '?'}key=${encodeURIComponent(key)}`, {
      ...init,
      signal: AbortSignal.timeout(12000),
    })
  } catch {
    throw new TtsError('network', '인터넷에 연결할 수 없습니다.')
  }
  if (!res.ok) await fail(res)
  return res
}

const voiceLists = new Map<string, Promise<GVoice[]>>()

/** 음질이 좋은 계열일수록 큰 점수 */
export function voiceRank(name: string): number {
  if (/Chirp3-HD/i.test(name)) return 5
  if (/Chirp-HD|Studio/i.test(name)) return 4
  if (/Neural2/i.test(name)) return 3
  if (/Wavenet/i.test(name)) return 2
  if (/Standard/i.test(name)) return 0
  return 1
}

export function voiceTier(name: string): string {
  return ['기본', '일반', 'WaveNet', 'Neural2', 'HD', '최고 음질 (Chirp 3 HD)'][voiceRank(name)]
}

export function listGoogleVoices(lang: Lang): Promise<GVoice[]> {
  const code = langCode(lang)
  const cacheKey = `${code}|${getState().settings.googleKey}`
  let p = voiceLists.get(cacheKey)
  if (!p) {
    p = call(`/voices?languageCode=${code}`)
      .then((r) => r.json())
      .then((data: { voices?: { name: string; ssmlGender?: string; languageCodes?: string[] }[] }) =>
        (data.voices ?? [])
          .filter((v) => v.languageCodes?.includes(code))
          .map((v) => ({ name: v.name, gender: v.ssmlGender ?? '' }))
          .sort((a, b) => voiceRank(b.name) - voiceRank(a.name) || a.name.localeCompare(b.name)),
      )
    voiceLists.set(cacheKey, p)
    p.catch(() => voiceLists.delete(cacheKey))
  }
  return p
}

/** 설정에 고른 음성이 있으면 그것을, 없으면 가장 좋은 계열의 음성을 골라 저장한다. */
async function resolveVoice(lang: Lang): Promise<string> {
  const s = getState().settings
  const code = langCode(lang)
  const chosen = lang === 'en' ? s.googleVoiceEn : s.googleVoiceKo
  if (chosen && chosen.startsWith(code)) return chosen
  const voices = await listGoogleVoices(lang)
  if (!voices.length) throw new TtsError('other', '사용할 수 있는 음성이 없습니다.')
  const best = voices.filter((v) => voiceRank(v.name) === voiceRank(voices[0].name))
  const pick = (best.find((v) => v.gender === 'FEMALE') ?? best[0]).name
  setSettings(lang === 'en' ? { googleVoiceEn: pick } : { googleVoiceKo: pick })
  return pick
}

const inflight = new Map<string, Promise<Blob>>()

/** 문장 음성을 가져온다. 이미 만든 적 있으면 저장된 것을 쓰고, 없으면 Google에 요청해 저장한다. */
export async function getAudio(text: string, lang: Lang): Promise<Blob> {
  const voice = await resolveVoice(lang)
  const key = `${voice}|${text}`
  const running = inflight.get(key)
  if (running) return running

  const job = (async () => {
    const cached = await cacheGet(key)
    if (cached) return cached
    const cap = getState().settings.googleMonthlyCap
    if (cap > 0 && monthlyUsage() + text.length > cap)
      throw new TtsError('cap', '이 기기의 월 사용 상한에 도달해 내장 음성으로 재생합니다.')
    const res = await call('/text:synthesize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        input: { text },
        voice: { languageCode: langCode(lang), name: voice },
        audioConfig: { audioEncoding: 'MP3' },
      }),
    })
    const data = (await res.json()) as { audioContent?: string }
    if (!data.audioContent) throw new TtsError('other', '음성 데이터가 비어 있습니다.')
    const bin = atob(data.audioContent)
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    addUsage(text.length)
    void cachePut(key, bytes.buffer, 'audio/mpeg')
    return new Blob([bytes.buffer], { type: 'audio/mpeg' })
  })()

  inflight.set(key, job)
  try {
    return await job
  } catch (e) {
    if (e instanceof TtsError) blockGoogle(e.code)
    throw e
  } finally {
    inflight.delete(key)
  }
}

export function prefetch(text: string, lang: Lang) {
  if (googleEnabled()) getAudio(text, lang).catch(() => {})
}

// ───────── 폰·브라우저 내장 음성 ─────────

export const builtinSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window

function builtinScore(v: SpeechSynthesisVoice): number {
  let n = 0
  if (/natural|neural|premium|enhanced|online/i.test(v.name)) n += 4
  if (/google/i.test(v.name)) n += 2
  if (!v.localService) n += 1
  return n
}

export function listBuiltinVoices(lang: Lang): SpeechSynthesisVoice[] {
  if (!builtinSupported()) return []
  const code = langCode(lang)
  const base = code.slice(0, 2)
  const norm = (l: string) => l.replace('_', '-')
  const all = window.speechSynthesis.getVoices().filter((v) => norm(v.lang).startsWith(base))
  const exact = all.filter((v) => norm(v.lang) === code)
  return (exact.length ? exact : all).sort((a, b) => builtinScore(b) - builtinScore(a))
}

export function pickBuiltinVoice(lang: Lang): SpeechSynthesisVoice | null {
  const s = getState().settings
  const voices = listBuiltinVoices(lang)
  const chosen = lang === 'en' ? s.builtinVoiceEn : s.builtinVoiceKo
  return voices.find((v) => v.voiceURI === chosen) ?? voices[0] ?? null
}
