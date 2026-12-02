import { IconChevron, IconGear, IconPlus, IconStar } from '../components/Icons'
import { toast } from '../components/ui'
import { usePlayer } from '../lib/player'
import { go } from '../lib/router'
import { isDue, isLearned } from '../lib/srs'
import { allRows, unitList, useAppState } from '../lib/store'
import { dayNumber } from '../lib/util'

export function Home() {
  const st = useAppState()
  const p = usePlayer()
  const units = unitList(st)
  const rows = allRows(st)
  const today = dayNumber()
  const due = rows.filter((r) => isDue(st.prog[r.s.id], today)).length
  const starred = rows.filter((r) => st.prog[r.s.id]?.star).length
  const playingUnit = p.status !== 'idle' ? p.queue[p.index]?.unitId : undefined

  return (
    <div className="screen">
      <header className="topbar">
        <h1 className="topbar-title brand">Grammar in Use</h1>
        <div className="topbar-right">
          <button className="icon-btn" onClick={() => go('settings')} aria-label="설정">
            <IconGear />
          </button>
        </div>
      </header>

      <div className="quick">
        <button
          className={due ? 'quick-card due' : 'quick-card'}
          onClick={() => (due ? go('test/review') : toast('오늘 복습할 문장이 없습니다. 유닛에서 테스트를 하면 복습 일정이 잡힙니다.'))}
        >
          <span className="quick-label">오늘의 복습</span>
          <span className="quick-num">
            {due}
            <small>문장</small>
          </span>
        </button>
        <button className="quick-card" onClick={() => go('starred')}>
          <span className="quick-label">
            <IconStar size={16} on /> 별표 문장
          </span>
          <span className="quick-num">
            {starred}
            <small>개</small>
          </span>
        </button>
      </div>

      <button className="row-link" onClick={() => go('all')}>
        <span>전체 문장 이어 듣기</span>
        <span className="row-link-meta">
          {rows.length}문장 <IconChevron size={18} />
        </span>
      </button>

      <h2 className="section-title">
        유닛 <small>{units.length}</small>
      </h2>
      <ul className="unit-list">
        {units.map((u) => {
          const learned = u.sentences.filter((x) => isLearned(st.prog[x.id])).length
          const tested = u.sentences.filter((x) => (st.prog[x.id]?.box ?? 0) > 0).length
          const pct = u.sentences.length ? (learned / u.sentences.length) * 100 : 0
          return (
            <li key={u.id}>
              <button
                className={u.id === playingUnit ? 'unit-row playing' : 'unit-row'}
                onClick={() => go(`unit/${encodeURIComponent(u.id)}`)}
              >
                <span className="unit-main">
                  <span className="unit-title">{u.title || '(제목 없음)'}</span>
                  <span className="unit-meta">
                    {u.sentences.length}문장
                    {tested > 0 && ` · 익힘 ${learned}/${u.sentences.length}`}
                    {u.id === playingUnit && <b> · 재생 중</b>}
                  </span>
                  <span className="bar">
                    <span style={{ width: `${pct}%` }} />
                  </span>
                </span>
                <IconChevron size={20} />
              </button>
            </li>
          )
        })}
      </ul>
      {units.length === 0 && <p className="empty">유닛이 없습니다. 아래 버튼으로 첫 유닛을 만들어 보세요.</p>}

      <button className="btn outline wide add-unit" onClick={() => go('add')}>
        <IconPlus size={20} /> 유닛 추가
      </button>
    </div>
  )
}
