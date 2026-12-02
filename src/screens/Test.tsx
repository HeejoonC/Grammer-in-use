import { useEffect, useRef, useState } from 'react'
import { IconSpeaker, IconStar } from '../components/Icons'
import { TopBar } from '../components/ui'
import { say, stop } from '../lib/player'
import { back } from '../lib/router'
import { rateSentence, rowsFor, sourceLabel, toggleStar, useAppState, getState, type Row } from '../lib/store'
import type { Rating, Source } from '../lib/types'
import { shuffled } from '../lib/util'

function build(source: Source): Row[] {
  const rows = rowsFor(getState(), source)
  return source.kind === 'unit' ? rows : shuffled(rows)
}

/**
 * 한국어를 보고 영어로 말해본 뒤 정답을 확인하고 스스로 채점한다.
 * 채점 결과로 다음 복습 날짜가 정해진다 (몰랐어요 → 내일, 알았어요 → 간격이 점점 늘어남).
 */
export function Test({ source }: { source: Source }) {
  const st = useAppState()
  const [queue, setQueue] = useState<Row[]>(() => build(source))
  const [pos, setPos] = useState(0)
  const [shown, setShown] = useState(false)
  const [tally, setTally] = useState({ again: 0, hard: 0, good: 0 })
  const rated = useRef(new Set<string>())
  const total = useRef(queue.length)

  useEffect(() => {
    stop()
    return () => stop()
  }, [])

  const restart = () => {
    const rows = build(source)
    rated.current = new Set()
    total.current = rows.length
    setQueue(rows)
    setPos(0)
    setShown(false)
    setTally({ again: 0, hard: 0, good: 0 })
  }

  const title = `테스트 · ${sourceLabel(st, source)}`
  const row = queue[pos]

  if (!queue.length) {
    return (
      <div className="screen">
        <TopBar title={title} />
        <p className="empty">
          {source.kind === 'review' ? '오늘 복습할 문장을 모두 끝냈습니다.' : '테스트할 문장이 없습니다.'}
        </p>
      </div>
    )
  }

  if (!row) {
    return (
      <div className="screen">
        <TopBar title={title} />
        <div className="test-done">
          <h2>끝났습니다</h2>
          <p className="hint">{total.current}문장을 확인했습니다.</p>
          <dl className="tally">
            <div className="good">
              <dt>알았어요</dt>
              <dd>{tally.good}</dd>
            </div>
            <div className="hard">
              <dt>애매해요</dt>
              <dd>{tally.hard}</dd>
            </div>
            <div className="again">
              <dt>몰랐어요</dt>
              <dd>{tally.again}</dd>
            </div>
          </dl>
          <p className="hint">몰랐던 문장은 내일 ‘오늘의 복습’에 다시 나옵니다.</p>
          <div className="btn-row">
            <button className="btn outline" onClick={restart}>
              다시 하기
            </button>
            <button className="btn primary" onClick={back}>
              돌아가기
            </button>
          </div>
        </div>
      </div>
    )
  }

  const reveal = () => {
    setShown(true)
    void say(row.s.en, 'en')
  }

  const rate = (rating: Rating) => {
    // 같은 문장이 다시 나와도 복습 일정에는 첫 답만 반영한다.
    if (!rated.current.has(row.s.id)) {
      rated.current.add(row.s.id)
      rateSentence(row.s.id, rating, row.unit.id)
      setTally((t) => ({ ...t, [rating]: t[rating] + 1 }))
    }
    if (rating === 'again') setQueue((q) => [...q, row])
    stop()
    setShown(false)
    setPos((n) => n + 1)
  }

  const starred = !!st.prog[row.s.id]?.star
  const done = Math.min(rated.current.size, total.current)

  return (
    <div className="screen test">
      <TopBar title={title} right={<span className="on-bar count">{`${done}/${total.current}`}</span>} />
      <div className="bar thick">
        <span style={{ width: `${(done / total.current) * 100}%` }} />
      </div>

      <div className="test-card">
        <div className="test-top">
          <span className="sent-unit">{row.unit.title}</span>
          <button
            className={starred ? 'star on' : 'star'}
            aria-label={starred ? '별표 해제' : '별표'}
            onClick={() => toggleStar(row.s.id)}
          >
            <IconStar on={starred} />
          </button>
        </div>
        <div className="test-body">
          <p className="test-ko">{row.s.ko}</p>
          {shown ? (
            <>
              <p className="test-en" lang="en">
                {row.s.en}
              </p>
              <button className="chip" onClick={() => void say(row.s.en, 'en')}>
                <IconSpeaker size={18} /> 다시 듣기
              </button>
            </>
          ) : (
            <p className="hint center">영어로 소리 내어 말해본 뒤 정답을 확인하세요.</p>
          )}
        </div>
      </div>

      <div className="test-actions">
        {shown ? (
          <div className="rate-row">
            <button className="btn rate again" onClick={() => rate('again')}>
              몰랐어요
              <small>내일 다시</small>
            </button>
            <button className="btn rate hard" onClick={() => rate('hard')}>
              애매해요
              <small>곧 다시</small>
            </button>
            <button className="btn rate good" onClick={() => rate('good')}>
              알았어요
              <small>간격 늘림</small>
            </button>
          </div>
        ) : (
          <button className="btn primary wide big" onClick={reveal}>
            정답 보기
          </button>
        )}
      </div>
    </div>
  )
}
