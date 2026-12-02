import { useSyncExternalStore } from 'react'

export type Route =
  | { name: 'home' }
  | { name: 'unit'; unitId: string }
  | { name: 'starred' }
  | { name: 'all' }
  | { name: 'test'; target: 'review' | 'starred' | 'unit'; unitId?: string }
  | { name: 'add'; unitId?: string }
  | { name: 'settings' }
  | { name: 'records' }

export interface Location {
  route: Route
  /** 화면 위에 올라와 있는 창 (재생 설정) */
  sheet: string
}

function parse(hash: string): Location {
  const [path, sheet = ''] = hash.replace(/^#\/?/, '').split('~')
  const [a, b, c] = path.split('/').map(decodeURIComponent)
  let route: Route = { name: 'home' }
  if (a === 'unit' && b) route = { name: 'unit', unitId: b }
  else if (a === 'starred') route = { name: 'starred' }
  else if (a === 'all') route = { name: 'all' }
  else if (a === 'test' && (b === 'review' || b === 'starred')) route = { name: 'test', target: b }
  else if (a === 'test' && b === 'unit' && c) route = { name: 'test', target: 'unit', unitId: c }
  else if (a === 'add') route = { name: 'add', unitId: b || undefined }
  else if (a === 'settings') route = { name: 'settings' }
  else if (a === 'records') route = { name: 'records' }
  return { route, sheet }
}

let cachedHash = ''
let cached: Location = { route: { name: 'home' }, sheet: '' }

function snapshot(): Location {
  const hash = window.location.hash
  if (hash !== cachedHash) {
    cachedHash = hash
    cached = parse(hash)
  }
  return cached
}

function subscribe(fn: () => void) {
  window.addEventListener('hashchange', fn)
  return () => window.removeEventListener('hashchange', fn)
}

export const useLocation = (): Location => useSyncExternalStore(subscribe, snapshot)

/** 화면 이동은 주소(#)로 하므로 폰의 뒤로 가기 버튼이 그대로 동작한다. */
export function go(path: string, replace = false) {
  const hash = `#/${path.replace(/^\//, '')}`
  if (replace) {
    window.history.replaceState(null, '', hash)
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  } else {
    window.location.hash = hash
  }
}

export function back() {
  if (window.history.length > 1) window.history.back()
  else go('')
}

export function openSheet(name: string) {
  const base = window.location.hash.split('~')[0] || '#/'
  window.location.hash = `${base}~${name}`
}

export function closeSheet() {
  if (window.location.hash.includes('~')) window.history.back()
}
