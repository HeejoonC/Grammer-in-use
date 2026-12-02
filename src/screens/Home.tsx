import { IconChevron, IconGear, IconPlus, IconStar } from '../components/Icons'
import { ResumeCard } from '../components/ResumeCard'
import { toast } from '../components/ui'
import { usePlayer } from '../lib/player'
import { go } from '../lib/router'
import { isDue, isLearned } from '../lib/srs'
import { dayStats, formatDuration, streak, unitPasses } from '../lib/stats'
import { allRows, setSettings, unitList, useAppState } from '../lib/store'
import { TOC, tocEntry } from '../lib/toc'
import type { Prog, Unit } from '../lib/types'
import { dayNumber } from '../lib/util'

const CUSTOM = 'custom'

interface Group {
  id: string
  title: string
  ko: string
  units: Unit[]
}

function UnitRow({
  unit,
  prog,
  playing,
  passes,
}: {
  unit: Unit
  prog: Record<string, Prog>
  playing: boolean
  passes: number
}) {
  const entry = tocEntry(unit.id)
  const total = unit.sentences.length
  const learned = unit.sentences.filter((x) => isLearned(prog[x.id])).length
  const tested = unit.sentences.some((x) => (prog[x.id]?.box ?? 0) > 0)
  const title = entry ? unit.title.replace(/^Unit \d+ · /, '') : unit.title
  const cls = ['unit-row', playing && 'playing', total === 0 && 'blank'].filter(Boolean).join(' ')

  return (
    <li>
      <button className={cls} onClick={() => go(`unit/${encodeURIComponent(unit.id)}`)}>
        {entry && <span className="unit-no">{entry.num}</span>}
        <span className="unit-main">
          <span className="unit-title">{title || '(제목 없음)'}</span>
          <span className="unit-meta">
            {total === 0 ? '문장 없음' : `${total}문장`}
            {passes > 0 && ` · ${passes}회독`}
            {tested && ` · 익힘 ${learned}/${total}`}
            {playing && <b> · 재생 중</b>}
          </span>
          {total > 0 && (
            <span className="bar">
              <span style={{ width: `${(learned / total) * 100}%` }} />
            </span>
          )}
        </span>
        <IconChevron size={20} />
      </button>
    </li>
  )
}

export function Home() {
  const st = useAppState()
  const p = usePlayer()
  const units = unitList(st)
  const rows = allRows(st)
  const today = dayNumber()
  const due = rows.filter((r) => isDue(st.prog[r.s.id], today)).length
  const starred = rows.filter((r) => st.prog[r.s.id]?.star).length
  const playingUnit = p.status !== 'idle' ? p.queue[p.index]?.unitId : undefined
  const days = dayStats(st)
  const passes = unitPasses(st)
  const todayStat = days.get(today) ?? { day: today, sentences: 0, seconds: 0 }

  const groups: Group[] = TOC.map((sec) => ({
    id: sec.id,
    title: sec.title,
    ko: sec.ko,
    units: units.filter((u) => tocEntry(u.id)?.sectionId === sec.id),
  }))
  const custom = units.filter((u) => !tocEntry(u.id))
  if (custom.length) groups.push({ id: CUSTOM, title: '내가 만든 유닛', ko: '', units: custom })

  const total = (g: Group) => g.units.reduce((n, u) => n + u.sentences.length, 0)
  const learned = (g: Group) =>
    g.units.reduce((n, u) => n + u.sentences.filter((x) => isLearned(st.prog[x.id])).length, 0)
  const learnedAll = rows.filter((r) => isLearned(st.prog[r.s.id])).length

  // 따로 펼치거나 접은 적이 없으면, 마지막으로 공부한 유닛이 있는 영역(없으면 첫 영역)만 펼쳐 둔다.
  const lastUnit = playingUnit ?? (st.last?.kind === 'unit' ? st.last.unitId : undefined)
  const lastGroup = groups.find((g) => g.units.some((u) => u.id === lastUnit))
  const open = st.settings.openSections ?? [lastGroup?.id ?? TOC[0].id]
  const toggle = (id: string) =>
    setSettings({ openSections: open.includes(id) ? open.filter((x) => x !== id) : [...open, id] })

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

      <div className="resume-wrap">
        <ResumeCard />
      </div>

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

      <button className="row-link" onClick={() => go('records')}>
        <span>학습 기록</span>
        <span className="row-link-meta">
          오늘 {todayStat.sentences}문장 · {formatDuration(todayStat.seconds)} · 연속 {streak(days, today)}일{' '}
          <IconChevron size={18} />
        </span>
      </button>

      <button className="row-link" onClick={() => go('all')}>
        <span>전체 문장 이어 듣기</span>
        <span className="row-link-meta">
          {rows.length}문장 <IconChevron size={18} />
        </span>
      </button>

      <h2 className="section-title">
        Intermediate 목차{' '}
        <small>
          익힌 문장 {learnedAll.toLocaleString()}/{rows.length.toLocaleString()}
        </small>
      </h2>

      {groups.map((g) => {
        const isOpen = open.includes(g.id)
        return (
          <section className="sec" key={g.id}>
            <button className={isOpen ? 'sec-head open' : 'sec-head'} aria-expanded={isOpen} onClick={() => toggle(g.id)}>
              <span className="sec-chev">
                <IconChevron size={18} />
              </span>
              <span className="sec-title">
                {g.title}
                {g.ko && <small>{g.ko}</small>}
              </span>
              <span className="sec-count">
                {learned(g)}/{total(g)}
              </span>
            </button>
            {isOpen && (
              <ul className="unit-list">
                {g.units.map((u) => (
                  <UnitRow
                    key={u.id}
                    unit={u}
                    prog={st.prog}
                    playing={u.id === playingUnit}
                    passes={passes.get(u.id) ?? 0}
                  />
                ))}
              </ul>
            )}
          </section>
        )
      })}

      <button className="btn outline wide add-unit" onClick={() => go('add')}>
        <IconPlus size={20} /> 목차에 없는 유닛 추가
      </button>
    </div>
  )
}
