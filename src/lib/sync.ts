import { isStatKey } from './stats'
import { getState, subscribe, update, withToc } from './store'
import type { Prog, Unit } from './types'

const BASE = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, '') ?? ''
const KEY = (import.meta.env.VITE_SUPABASE_KEY as string | undefined) ?? ''

/** 동기화 서버가 설정되어 있는지 (빌드할 때 주소와 키가 들어갔는지) */
export const syncAvailable = !!(BASE && KEY)

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

/** 헷갈리는 글자(0/O, 1/I)를 뺀 16자리 코드. 이 코드를 아는 기기끼리 같은 데이터를 본다. */
export function newCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('')
}

export function normalizeCode(input: string): string | null {
  const raw = input.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^GIU/, '')
  if (raw.length !== 16) return null
  for (const ch of raw) if (!ALPHABET.includes(ch)) return null
  return raw
}

export const formatCode = (code: string) => (code ? `GIU-${code.match(/.{1,4}/g)!.join('-')}` : '')

export function shareLink(code: string): string {
  return `${location.origin}${location.pathname}#sync=${formatCode(code)}`
}

interface RemoteProg extends Prog {
  sid: string
}

interface SyncResult {
  now: string
  units: Unit[]
  progress: RemoteProg[]
}

let running = false
let again = false

/** 이 기기에서 바뀐 것을 올리고, 다른 기기에서 바뀐 것을 받아 합친다. 항목마다 더 최근에 고친 쪽이 남는다. */
export async function syncNow(): Promise<void> {
  const start = getState()
  if (!syncAvailable || !start.sync.code) return
  if (running) {
    again = true
    return
  }
  running = true
  try {
    const sentUnits = start.sync.dirtyUnits.map((id) => start.units[id]).filter(Boolean).slice(0, 200)
    const sentProg: RemoteProg[] = start.sync.dirtyProg
      .filter((sid) => start.prog[sid])
      .slice(0, 3000)
      .map((sid) => ({ sid, ...start.prog[sid] }))

    const res = await fetch(`${BASE}/rest/v1/rpc/giu_sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: KEY, Authorization: `Bearer ${KEY}` },
      body: JSON.stringify({
        p_code: `GIU${start.sync.code}`,
        p_since: start.sync.since || null,
        p_units: sentUnits,
        p_progress: sentProg,
      }),
      signal: AbortSignal.timeout(20000),
    })
    if (!res.ok) throw new Error(`서버 응답 ${res.status}`)
    const data = (await res.json()) as SyncResult

    const sentU = new Map(sentUnits.map((u) => [u.id, u.updatedAt]))
    const sentP = new Map(sentProg.map((p) => [p.sid, p.updatedAt]))

    update((s) => {
      if (s.sync.code !== start.sync.code) return s // 그 사이 다른 코드로 바뀌었으면 버린다
      const units = { ...s.units }
      for (const r of data.units ?? []) {
        const local = units[r.id]
        if (!local || r.updatedAt > local.updatedAt) units[r.id] = r
      }
      const prog = { ...s.prog }
      for (const { sid, ...p } of data.progress ?? []) {
        const local = prog[sid]
        if (!local || p.updatedAt > local.updatedAt) prog[sid] = p
      }
      // 받은 내용에 예전 샘플 유닛이 섞여 있으면 여기서 다시 정리한다.
      return withToc({
        ...s,
        units,
        prog,
        sync: {
          ...s.sync,
          // 올린 뒤에 다시 고친 항목은 다음 번에 또 올린다.
          dirtyUnits: s.sync.dirtyUnits.filter((id) => s.units[id] && s.units[id].updatedAt !== sentU.get(id)),
          dirtyProg: s.sync.dirtyProg.filter((sid) => s.prog[sid] && s.prog[sid].updatedAt !== sentP.get(sid)),
          // 동시에 저장된 항목을 놓치지 않도록 10초 겹쳐서 받는다.
          since: new Date(Date.parse(data.now) - 10000).toISOString(),
          lastSyncAt: Date.now(),
          lastError: '',
        },
      })
    })
  } catch (e) {
    const msg = e instanceof Error ? e.message : '알 수 없는 오류'
    update((s) => ({ ...s, sync: { ...s.sync, lastError: msg } }))
  } finally {
    running = false
    const st = getState().sync
    if (again || (!st.lastError && (st.dirtyUnits.length || st.dirtyProg.length))) {
      again = false
      setTimeout(() => void syncNow(), 500)
    }
  }
}

/** 이 기기를 코드에 연결한다. 지금 있는 데이터는 모두 올려서 합친다. */
export function linkCode(code: string) {
  update((s) => ({
    ...s,
    sync: {
      code,
      since: '',
      // 손대지 않은 책 유닛(updatedAt 0)은 어느 기기에나 똑같이 있어 올릴 필요가 없다.
      dirtyUnits: Object.keys(s.units).filter((id) => s.units[id].updatedAt > 0),
      dirtyProg: Object.keys(s.prog),
      lastSyncAt: 0,
      lastError: '',
    },
  }))
  void syncNow()
}

export function unlinkCode() {
  update((s) => ({
    ...s,
    sync: { code: '', since: '', dirtyUnits: [], dirtyProg: [], lastSyncAt: 0, lastError: '' },
  }))
}

let started = false

export function initSync() {
  if (started || !syncAvailable) return
  started = true
  let timer: ReturnType<typeof setTimeout> | undefined
  let seen = ''
  subscribe(() => {
    const { code, dirtyUnits, dirtyProg } = getState().sync
    if (!code || (!dirtyUnits.length && !dirtyProg.length)) return
    const sig = `${dirtyUnits.join()}|${dirtyProg.join()}|${getState().sync.lastSyncAt}`
    if (sig === seen) return
    seen = sig
    clearTimeout(timer)
    // 유닛을 고치거나 별표를 누른 것은 바로 올리고, 재생하면서 쌓이는 학습 기록만 바뀐 경우에는
    // 문장마다 서버에 가지 않도록 1분에 한 번만 올린다.
    const onlyStats = !dirtyUnits.length && dirtyProg.every(isStatKey)
    const sinceLast = Date.now() - getState().sync.lastSyncAt
    timer = setTimeout(() => void syncNow(), onlyStats ? Math.max(2500, 60000 - sinceLast) : 2500)
  })
  // 앱으로 돌아올 때 받아 오고, 앱을 떠날 때 남은 기록을 올린다.
  document.addEventListener('visibilitychange', () => void syncNow())
  window.addEventListener('online', () => void syncNow())
  setInterval(() => {
    if (document.visibilityState === 'visible') void syncNow()
  }, 60000)
  void syncNow()
}
