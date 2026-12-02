import { useEffect, useState } from 'react'
import { gapProgress, jump, skipGap, stop, toggle, usePlayer, type Phase } from '../lib/player'
import { go, openSheet } from '../lib/router'
import { sourceLabel, useAppState } from '../lib/store'
import type { Source } from '../lib/types'
import { IconNext, IconPause, IconPlay, IconPrev, IconSliders, IconStop } from './Icons'

const PHASE_TEXT: Record<Exclude<Phase, null>, string> = {
  ko: '한국어',
  en: '영어',
  think: '영어로 말해보세요',
  repeat: '따라 말하세요',
  rest: '',
}

function pathOf(src: Source): string {
  if (src.kind === 'unit') return `unit/${encodeURIComponent(src.unitId)}`
  if (src.kind === 'starred') return 'starred'
  if (src.kind === 'all') return 'all'
  return ''
}

/** 대기 구간의 남은 시간을 0.2초마다 읽어 온다. */
function useGap(active: boolean) {
  const [gap, setGap] = useState<{ elapsed: number; total: number } | null>(null)
  useEffect(() => {
    if (!active) {
      setGap(null)
      return
    }
    const read = () => setGap(gapProgress())
    read()
    const t = setInterval(read, 200)
    return () => clearInterval(t)
  }, [active])
  return gap
}

export function MiniPlayer() {
  const p = usePlayer()
  const st = useAppState()
  const waiting = p.status !== 'idle' && (p.phase === 'think' || p.phase === 'repeat')
  const gap = useGap(waiting && p.status === 'playing')

  const lecture = p.lecture
  const source: Source | null = lecture ? { kind: 'unit', unitId: lecture.unitId } : (p.source ?? st.last)
  const active = p.status !== 'idle'
  const label = lecture
    ? `강의 · ${st.units[lecture.unitId]?.title ?? ''}`
    : source
      ? sourceLabel(st, source)
      : '재생할 유닛을 고르세요'
  const position = lecture
    ? `${lecture.point + 1}/${lecture.total}`
    : p.queue.length
      ? `${p.index + 1}/${p.queue.length}`
      : ''
  const canJump = !!lecture || p.queue.length > 0

  let status = ''
  if (p.status === 'paused') status = '일시정지'
  else if (lecture) status = p.phase === 'en' ? '예문' : '설명'
  else if (active && p.phase) {
    status = PHASE_TEXT[p.phase]
    if (gap && waiting) status += ` ${Math.max(0, Math.ceil(gap.total - gap.elapsed))}초`
  }

  const pct = gap && waiting ? Math.min(100, (gap.elapsed / gap.total) * 100) : 0

  return (
    <div className={`player phase-${active ? (p.phase ?? 'none') : 'none'}`}>
      <div className="player-gap" style={{ width: `${pct}%` }} />
      <button
        className="player-info"
        onClick={() => (waiting && p.status === 'playing' ? skipGap() : source && go(pathOf(source)))}
      >
        <span className="player-label">{label}</span>
        <span className="player-status">
          {active && position && <b>{position}</b>}
          {status && <span>{status}</span>}
          {!active && <span>{position ? `${position} · 멈춤` : '준비됨'}</span>}
        </span>
      </button>
      <div className="player-controls">
        <button className="icon-btn" onClick={() => jump(-1)} disabled={!canJump} aria-label="이전">
          <IconPrev />
        </button>
        <button className="play-btn" onClick={toggle} aria-label={p.status === 'playing' ? '일시정지' : '재생'}>
          {p.status === 'playing' ? <IconPause size={28} /> : <IconPlay size={28} />}
        </button>
        <button className="icon-btn" onClick={() => jump(1)} disabled={!canJump} aria-label="다음">
          <IconNext />
        </button>
        {active ? (
          <button className="icon-btn" onClick={stop} aria-label="정지">
            <IconStop />
          </button>
        ) : (
          <span className="icon-btn-spacer" />
        )}
        <button className="icon-btn" onClick={() => openSheet('player')} aria-label="재생 설정">
          <IconSliders />
        </button>
      </div>
    </div>
  )
}
