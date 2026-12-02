import { useEffect, useRef } from 'react'
import { lectureFor, POINT_LABEL } from '../lib/lecture'
import { playLecture, stop, usePlayer } from '../lib/player'
import { setSettings, useAppState } from '../lib/store'
import { IconChevron, IconSpeaker, IconStop } from './Icons'

/** 유닛 화면 맨 위의 짧은 강의. 접어 두었다가 필요할 때 펼쳐 읽거나, ‘듣기’로 들을 수 있다. */
export function LectureCard({ unitId }: { unitId: string }) {
  const open = useAppState().settings.lectureOpen
  const p = usePlayer()
  const lec = lectureFor(unitId)
  const currentRef = useRef<HTMLLIElement | null>(null)

  const playing = p.status !== 'idle' && p.lecture?.unitId === unitId
  const current = playing ? p.lecture!.point : -1

  // 듣는 동안 지금 읽는 항목이 화면에 보이도록 따라간다.
  useEffect(() => {
    if (current >= 0) currentRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [current, open])

  if (!lec) return null

  const listen = () => {
    if (playing) return stop()
    setSettings({ lectureOpen: true }) // 들으면서 눈으로도 따라갈 수 있게 펼친다
    playLecture(unitId)
  }

  return (
    <section className={open ? 'lecture open' : 'lecture'}>
      <div className="lecture-head">
        <button className="lecture-toggle" aria-expanded={open} onClick={() => setSettings({ lectureOpen: !open })}>
          <span className="lecture-chev">
            <IconChevron size={18} />
          </span>
          <span className="lecture-text">
            <span className="lecture-label">강의</span>
            <span className="lecture-summary">{lec.summary}</span>
          </span>
        </button>
        <button className={playing ? 'chip on' : 'chip'} onClick={listen} aria-label={playing ? '강의 멈춤' : '강의 듣기'}>
          {playing ? <IconStop size={18} /> : <IconSpeaker size={18} />}
          {playing ? '멈춤' : '듣기'}
        </button>
      </div>

      {open && (
        <ol className="lecture-points">
          {lec.points.map((pt, i) => (
            <li
              key={i}
              ref={i === current ? currentRef : null}
              className={i === current ? `lp ${pt.type} current` : `lp ${pt.type}`}
            >
              <button className="lp-body" onClick={() => playLecture(unitId, i)} aria-label={`${i + 1}번 항목부터 듣기`}>
                <span className="lp-tag">{POINT_LABEL[pt.type]}</span>
                <span className="lp-ko">{pt.ko}</span>
                {pt.ex?.map((e) => (
                  <span className="lp-en" lang="en" key={e}>
                    {e}
                  </span>
                ))}
                {pt.wrong && (
                  <span className="lp-en lp-wrong" lang="en">
                    <b aria-label="틀린 문장">✗</b> <s>{pt.wrong}</s>
                  </span>
                )}
                {pt.right && (
                  <span className="lp-en lp-right" lang="en">
                    <b aria-label="바른 문장">✓</b> {pt.right}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
