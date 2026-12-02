import { useState } from 'react'
import { IconChevron } from '../components/Icons'
import { ResumeCard } from '../components/ResumeCard'
import { toast, TopBar } from '../components/ui'
import { go } from '../lib/router'
import { isLearned } from '../lib/srs'
import { dayStats, dayToDate, formatDuration, streak, unitPasses, type DayStat } from '../lib/stats'
import { allRows, resetReview, resetStats, setSettings, unitList, useAppState } from '../lib/store'
import { TOC, tocEntry } from '../lib/toc'
import type { Unit } from '../lib/types'
import { dayNumber } from '../lib/util'

const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토']
const DAYS_SHOWN = 14

const dateLabel = (day: number) => {
  const d = dayToDate(day)
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEKDAY[d.getDay()]})`
}

/** 최근 14일 동안 하루에 연습한 문장 수. 막대를 누르면 그날 기록이 위에 나온다. */
function DailyChart({ days, today }: { days: Map<number, DayStat>; today: number }) {
  const [picked, setPicked] = useState(today)
  const list = Array.from({ length: DAYS_SHOWN }, (_, i) => {
    const day = today - (DAYS_SHOWN - 1 - i)
    return days.get(day) ?? { day, sentences: 0, seconds: 0 }
  })
  const max = Math.max(1, ...list.map((d) => d.sentences))
  const sel = list.find((d) => d.day === picked) ?? list[list.length - 1]

  return (
    <div className="chart">
      <p className="chart-pick" aria-live="polite">
        <b>{sel.day === today ? '오늘' : dateLabel(sel.day)}</b>
        <span>
          {sel.sentences.toLocaleString()}문장 · {formatDuration(sel.seconds)}
        </span>
      </p>
      <div className="chart-plot" role="group" aria-label="최근 14일 동안 하루에 연습한 문장 수">
        {list.map((d) => (
          <button
            key={d.day}
            className={d.day === sel.day ? 'chart-col on' : 'chart-col'}
            aria-label={`${dateLabel(d.day)} ${d.sentences}문장`}
            aria-pressed={d.day === sel.day}
            onClick={() => setPicked(d.day)}
          >
            <span className="chart-bar" style={{ height: d.sentences ? `${Math.max(4, (d.sentences / max) * 100)}%` : '2px' }} />
          </button>
        ))}
      </div>
      <div className="chart-axis" aria-hidden="true">
        <span>{`${dayToDate(list[0].day).getMonth() + 1}/${dayToDate(list[0].day).getDate()}`}</span>
        <span>오늘</span>
      </div>
      <details className="details">
        <summary>날짜별 기록 표로 보기</summary>
        <table className="table">
          <thead>
            <tr>
              <th>날짜</th>
              <th>문장</th>
              <th>시간</th>
            </tr>
          </thead>
          <tbody>
            {[...days.values()]
              .sort((a, b) => b.day - a.day)
              .slice(0, 60)
              .map((d) => (
                <tr key={d.day}>
                  <td>{dateLabel(d.day)}</td>
                  <td>{d.sentences.toLocaleString()}</td>
                  <td>{formatDuration(d.seconds)}</td>
                </tr>
              ))}
            {days.size === 0 && (
              <tr>
                <td colSpan={3}>아직 기록이 없습니다.</td>
              </tr>
            )}
          </tbody>
        </table>
      </details>
    </div>
  )
}

export function Records() {
  const st = useAppState()
  const [openSec, setOpenSec] = useState<string | null>(null)
  const today = dayNumber()
  const days = dayStats(st)
  const todayStat = days.get(today) ?? { day: today, sentences: 0, seconds: 0 }
  const totals = [...days.values()].reduce(
    (t, d) => ({ sentences: t.sentences + d.sentences, seconds: t.seconds + d.seconds }),
    { sentences: 0, seconds: 0 },
  )
  const passes = unitPasses(st)
  const goal = Math.max(1, st.settings.goalPasses)
  const units = unitList(st)
  const book = units.filter((u) => tocEntry(u.id))
  const custom = units.filter((u) => !tocEntry(u.id))
  const rows = allRows(st)
  const learned = rows.filter((r) => isLearned(st.prog[r.s.id])).length

  const passOf = (u: Unit) => passes.get(u.id) ?? 0
  const lapOf = (u: Unit) => (st.laps[u.id] ?? []).filter((sid) => u.sentences.some((x) => x.id === sid)).length
  const fullRounds = book.length ? Math.min(...book.map(passOf)) : 0
  const avg = book.length ? book.reduce((n, u) => n + passOf(u), 0) / book.length : 0
  const goalPct = book.length ? (book.reduce((n, u) => n + Math.min(goal, passOf(u)), 0) / (book.length * goal)) * 100 : 0

  const groups = [
    ...TOC.map((sec) => ({ id: sec.id, title: sec.title, units: book.filter((u) => tocEntry(u.id)?.sectionId === sec.id) })),
    ...(custom.length ? [{ id: 'custom', title: '내가 만든 유닛', units: custom }] : []),
  ]

  const changeGoal = (value: string) => {
    const n = Math.round(Number(value))
    if (Number.isFinite(n) && n >= 1 && n <= 999) setSettings({ goalPasses: n })
  }

  return (
    <div className="screen records">
      <TopBar title="학습 기록" />
      <div className="pad">
        <ResumeCard />

        <div className="tiles">
          <div className="tile">
            <span className="tile-label">오늘</span>
            <span className="tile-num">
              {todayStat.sentences.toLocaleString()}
              <small>문장</small>
            </span>
            <span className="tile-sub">{formatDuration(todayStat.seconds)}</span>
          </div>
          <div className="tile">
            <span className="tile-label">연속 학습</span>
            <span className="tile-num">
              {streak(days, today)}
              <small>일</small>
            </span>
            <span className="tile-sub">공부한 날 {days.size}일</span>
          </div>
          <div className="tile">
            <span className="tile-label">누적</span>
            <span className="tile-num">
              {totals.sentences.toLocaleString()}
              <small>문장</small>
            </span>
            <span className="tile-sub">{formatDuration(totals.seconds)}</span>
          </div>
        </div>

        <section className="card">
          <h2>최근 14일</h2>
          <DailyChart days={days} today={today} />
        </section>

        <section className="card">
          <h2>회독 현황</h2>
          <p className="status-line">
            목표 <b>{goal}회독</b> 중 평균 <b>{avg.toFixed(1)}회독</b>
            {fullRounds > 0 && (
              <>
                {' '}
                · 전체를 <b>{fullRounds}번</b> 끝냄
              </>
            )}
          </p>
          <div className="bar thick round" role="img" aria-label={`목표의 ${goalPct.toFixed(1)}퍼센트`}>
            <span style={{ width: `${goalPct}%` }} />
          </div>
          <p className="hint">
            유닛의 모든 문장을 한 번씩 들으면 1회독으로 셉니다. 며칠에 나눠 들어도, 랜덤 순서로 들어도 같습니다. 익힌
            문장(복습 3단계 이상)은 {learned.toLocaleString()}/{rows.length.toLocaleString()}개입니다.
          </p>

          <div className="pass-list">
            {groups.map((g) => {
              const isOpen = openSec === g.id
              const sum = g.units.reduce((n, u) => n + passOf(u), 0)
              const started = g.units.filter((u) => passOf(u) > 0 || lapOf(u) > 0).length
              return (
                <div className="pass-sec" key={g.id}>
                  <button
                    className={isOpen ? 'sec-head open' : 'sec-head'}
                    aria-expanded={isOpen}
                    onClick={() => setOpenSec(isOpen ? null : g.id)}
                  >
                    <span className="sec-chev">
                      <IconChevron size={18} />
                    </span>
                    <span className="sec-title">{g.title}</span>
                    <span className="sec-count">
                      {g.units.length ? (sum / g.units.length).toFixed(1) : '0.0'}회독 · 시작 {started}/{g.units.length}
                    </span>
                  </button>
                  {isOpen && (
                    <ul className="unit-list">
                      {g.units.map((u) => {
                        const entry = tocEntry(u.id)
                        const lap = lapOf(u)
                        const total = u.sentences.length
                        return (
                          <li key={u.id}>
                            <button className="unit-row" onClick={() => go(`unit/${encodeURIComponent(u.id)}`)}>
                              {entry && <span className="unit-no">{entry.num}</span>}
                              <span className="unit-main">
                                <span className="unit-title">{entry ? u.title.replace(/^Unit \d+ · /, '') : u.title}</span>
                                <span className="unit-meta">
                                  <b className="pass-num">{passOf(u)}회독</b>
                                  {total > 0 && ` · 이번 회 ${lap}/${total}`}
                                </span>
                                {total > 0 && (
                                  <span className="bar">
                                    <span style={{ width: `${(lap / total) * 100}%` }} />
                                  </span>
                                )}
                              </span>
                              <IconChevron size={20} />
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </div>
              )
            })}
          </div>
        </section>

        <section className="card">
          <h2>기록 관리</h2>
          <label className="label" htmlFor="goal">
            회독 목표 (유닛마다 몇 번)
          </label>
          <input
            id="goal"
            className="input"
            type="number"
            inputMode="numeric"
            min={1}
            max={999}
            defaultValue={goal}
            onBlur={(e) => changeGoal(e.target.value)}
          />
          <p className="hint">
            기록은 동기화 코드로 연결한 기기끼리 합쳐서 보여 줍니다. 백업 파일에도 함께 들어갑니다.
          </p>
          <div className="btn-row">
            <button
              className="btn danger"
              onClick={() => {
                if (!confirm('학습 시간, 날짜별 기록, 회독 수를 모두 지울까요? 되돌릴 수 없습니다.')) return
                resetStats()
                toast('학습 기록을 지웠습니다.')
              }}
            >
              학습 시간·회독 기록 지우기
            </button>
            <button
              className="btn danger"
              onClick={() => {
                if (!confirm('별표와 복습 일정을 모두 지울까요? 되돌릴 수 없습니다.')) return
                resetReview()
                toast('별표와 복습 일정을 지웠습니다.')
              }}
            >
              별표·복습 일정 지우기
            </button>
          </div>
        </section>
      </div>
    </div>
  )
}
