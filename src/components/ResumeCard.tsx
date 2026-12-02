import { play, usePlayer } from '../lib/player'
import { go } from '../lib/router'
import { rowsFor, sourceLabel, useAppState } from '../lib/store'
import type { Source } from '../lib/types'
import { IconPlay } from './Icons'

function pathOf(src: Source): string {
  if (src.kind === 'unit') return `unit/${encodeURIComponent(src.unitId)}`
  if (src.kind === 'starred') return 'starred'
  if (src.kind === 'all') return 'all'
  return ''
}

/** 지난번에 듣던 자리. 누르면 그 화면으로 가서 그 문장부터 이어서 재생한다. */
export function ResumeCard() {
  const st = useAppState()
  const p = usePlayer()
  const pos = st.pos
  if (!pos || p.status !== 'idle') return null

  const rows = rowsFor(st, pos.source)
  const at = rows.findIndex((r) => r.s.id === pos.sid)
  if (at < 0) return null

  const resume = () => {
    const path = pathOf(pos.source)
    if (path) go(path)
    play(pos.source, pos.sid)
  }

  return (
    <button className="resume" onClick={resume}>
      <span className="resume-text">
        <span className="resume-label">이어서 학습</span>
        <span className="resume-title">{sourceLabel(st, pos.source)}</span>
        <span className="resume-meta">
          문장 {at + 1}/{rows.length} · {rows[at].s.en}
        </span>
      </span>
      <span className="resume-play" aria-hidden="true">
        <IconPlay size={26} />
      </span>
    </button>
  )
}
