import { useEffect } from 'react'
import { MiniPlayer } from './components/MiniPlayer'
import { PlayerSheet } from './components/PlayerSheet'
import { toast, ToastHost } from './components/ui'
import { clearNotice, onUnitAdvance, usePlayer } from './lib/player'
import { go, useLocation } from './lib/router'
import { useAppState } from './lib/store'
import { initSync, linkCode, normalizeCode, syncAvailable } from './lib/sync'
import { AddUnit } from './screens/AddUnit'
import { Home } from './screens/Home'
import { Records } from './screens/Records'
import { SentenceList } from './screens/SentenceList'
import { Settings } from './screens/Settings'
import { Test } from './screens/Test'

/** 다른 기기에서 보낸 연결 링크(#sync=코드)로 들어왔을 때 처리한다. */
function handleSyncLink() {
  const m = window.location.hash.match(/^#sync=(.+)$/)
  if (!m) return
  const code = normalizeCode(decodeURIComponent(m[1]))
  go('settings', true)
  if (!syncAvailable) return toast('이 버전에는 동기화 서버가 연결되어 있지 않습니다.')
  if (!code) return toast('연결 링크의 코드가 올바르지 않습니다.')
  if (confirm('이 기기를 동기화 코드에 연결할까요? 두 기기의 데이터가 합쳐집니다.')) {
    linkCode(code)
    toast('연결했습니다.')
  }
}

export function App() {
  const { route, sheet } = useLocation()
  const { theme, fontScale } = useAppState().settings
  const notice = usePlayer().notice

  useEffect(() => {
    handleSyncLink()
    initSync()
    // 앱이 이미 열려 있는 상태에서 연결 링크를 열어도 처리되게 한다.
    window.addEventListener('hashchange', handleSyncLink)
    return () => window.removeEventListener('hashchange', handleSyncLink)
  }, [])

  useEffect(() => {
    const root = document.documentElement
    if (theme === 'auto') delete root.dataset.theme
    else root.dataset.theme = theme
    root.style.setProperty('--fs', String(fontScale))
  }, [theme, fontScale])

  // 유닛이 끝나 다음 유닛으로 넘어갈 때, 그 유닛 화면을 보고 있었다면 화면도 같이 넘긴다.
  useEffect(
    () =>
      onUnitAdvance((from, to) => {
        if (window.location.hash.split('~')[0] === `#/unit/${encodeURIComponent(from)}`) {
          go(`unit/${encodeURIComponent(to)}`, true)
        }
      }),
    [],
  )

  useEffect(() => {
    if (!notice) return
    toast(notice)
    clearNotice()
  }, [notice])

  // 화면이 바뀔 때만 맨 위로 (재생 설정 창을 여닫을 때는 그대로)
  const screenKey = JSON.stringify(route)
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [screenKey])

  let screen
  let showPlayer = true
  switch (route.name) {
    case 'unit':
      screen = <SentenceList key={route.unitId} source={{ kind: 'unit', unitId: route.unitId }} />
      break
    case 'starred':
      screen = <SentenceList key="starred" source={{ kind: 'starred' }} />
      break
    case 'all':
      screen = <SentenceList key="all" source={{ kind: 'all' }} />
      break
    case 'test':
      showPlayer = false
      screen = (
        <Test
          key={`${route.target}-${route.unitId ?? ''}`}
          source={route.target === 'unit' ? { kind: 'unit', unitId: route.unitId! } : { kind: route.target }}
        />
      )
      break
    case 'add':
      showPlayer = false
      screen = <AddUnit key={route.unitId ?? 'new'} unitId={route.unitId} />
      break
    case 'settings':
      showPlayer = false
      screen = <Settings />
      break
    case 'records':
      screen = <Records />
      break
    default:
      screen = <Home />
  }

  return (
    <div className={showPlayer ? 'app with-player' : 'app'}>
      {screen}
      {showPlayer && <MiniPlayer />}
      {showPlayer && sheet === 'player' && <PlayerSheet />}
      <ToastHost />
    </div>
  )
}
