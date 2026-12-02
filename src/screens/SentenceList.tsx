import { useEffect, useRef, useState } from 'react'
import { IconDown, IconPlus, IconStar, IconTrash, IconUp } from '../components/Icons'
import { LectureCard } from '../components/LectureCard'
import { toast, TopBar } from '../components/ui'
import { play, stop, usePlayer, type Phase } from '../lib/player'
import { back, go } from '../lib/router'
import {
  deleteUnit,
  moveUnit,
  rowsFor,
  saveUnit,
  setSettings,
  sourceLabel,
  toggleStar,
  useAppState,
} from '../lib/store'
import { isTocUnit } from '../lib/toc'
import type { Sentence, Source, Unit } from '../lib/types'
import { uid } from '../lib/util'

const BADGE: Record<Exclude<Phase, null>, string> = {
  ko: '한국어',
  en: '영어',
  think: '말해보세요',
  repeat: '따라 말하세요',
  rest: '',
}

export function SentenceList({ source }: { source: Source }) {
  const st = useAppState()
  const p = usePlayer()
  const [editing, setEditing] = useState(false)
  const [revealed, setRevealed] = useState<Set<string>>(new Set())
  const currentRef = useRef<HTMLLIElement | null>(null)

  const unit = source.kind === 'unit' ? st.units[source.unitId] : undefined
  const rows = rowsFor(st, source)
  const currentSid = p.status !== 'idle' ? p.queue[p.index]?.sid : undefined
  const hideEn = st.settings.hideEn

  useEffect(() => {
    currentRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [currentSid])

  useEffect(() => setRevealed(new Set()), [hideEn])

  if (source.kind === 'unit' && (!unit || unit.deleted)) {
    return (
      <div className="screen">
        <TopBar title="유닛" />
        <p className="empty">이 유닛을 찾을 수 없습니다.</p>
      </div>
    )
  }

  if (editing && unit) return <UnitEditor unit={unit} onDone={() => setEditing(false)} />

  const testPath =
    source.kind === 'unit' ? `test/unit/${encodeURIComponent(source.unitId)}` : source.kind === 'starred' ? 'test/starred' : ''

  return (
    <div className="screen">
      <TopBar
        title={sourceLabel(st, source)}
        right={
          unit && (
            <button className="text-btn on-bar" onClick={() => setEditing(true)}>
              편집
            </button>
          )
        }
      />

      <div className="toolbar">
        <button
          className={hideEn ? 'chip on' : 'chip'}
          aria-pressed={hideEn}
          onClick={() => setSettings({ hideEn: !hideEn })}
        >
          영어 가리기
        </button>
        {testPath && (
          <button className="chip" disabled={!rows.length} onClick={() => go(testPath)}>
            테스트
          </button>
        )}
        <span className="toolbar-count">{rows.length}문장</span>
      </div>

      {unit && <LectureCard unitId={unit.id} />}

      {rows.length === 0 && !unit && (
        <p className="empty">
          {source.kind === 'starred'
            ? '별표한 문장이 없습니다. 문장 오른쪽의 별을 누르면 여기에 모입니다.'
            : '문장이 없습니다. 유닛에 문장을 넣으면 여기에 모입니다.'}
        </p>
      )}
      {rows.length === 0 && unit && (
        <div className="empty-unit">
          <p>아직 문장이 없습니다.</p>
          <p className="hint">
            이 유닛에서 익히고 싶은 문장을 넣어 보세요. ChatGPT·Claude에 보낼 프롬프트를 만들어 드립니다.
          </p>
          <button className="btn primary wide" onClick={() => go(`add/${encodeURIComponent(unit.id)}`)}>
            문장 채우기
          </button>
          <button className="btn outline wide" onClick={() => setEditing(true)}>
            직접 입력하기
          </button>
        </div>
      )}

      <ul className="sent-list">
        {rows.map((r, i) => {
          const current = r.s.id === currentSid
          const phase = current ? p.phase : null
          const starred = !!st.prog[r.s.id]?.star
          const showEn = !hideEn || revealed.has(r.s.id) || phase === 'en' || phase === 'repeat'
          return (
            <li
              key={r.s.id}
              ref={current ? currentRef : null}
              className={current ? `sent current phase-${phase ?? 'none'}` : 'sent'}
            >
              <button className="sent-main" onClick={() => play(source, r.s.id)}>
                <span className="sent-num">{i + 1}</span>
                <span className="sent-texts">
                  <span className="ko">{r.s.ko}</span>
                  {showEn ? (
                    <span className="en">{r.s.en}</span>
                  ) : (
                    <span
                      className="en masked"
                      role="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setRevealed((prev) => new Set(prev).add(r.s.id))
                      }}
                    >
                      눌러서 영어 보기
                    </span>
                  )}
                  {source.kind !== 'unit' && <span className="sent-unit">{r.unit.title}</span>}
                  {current && phase && BADGE[phase] && <span className="badge">{BADGE[phase]}</span>}
                </span>
              </button>
              <button
                className={starred ? 'star on' : 'star'}
                aria-label={starred ? '별표 해제' : '별표'}
                aria-pressed={starred}
                onClick={() => toggleStar(r.s.id)}
              >
                <IconStar on={starred} />
              </button>
            </li>
          )
        })}
      </ul>
      {rows.length > 0 && <p className="hint center">문장을 누르면 그 문장부터 재생합니다.</p>}
    </div>
  )
}

function UnitEditor({ unit, onDone }: { unit: Unit; onDone: () => void }) {
  const [title, setTitle] = useState(unit.title)
  const [list, setList] = useState<Sentence[]>(() => unit.sentences.map((s) => ({ ...s })))

  const patch = (id: string, key: 'ko' | 'en', value: string) =>
    setList((prev) => prev.map((s) => (s.id === id ? { ...s, [key]: value } : s)))

  const move = (i: number, dir: -1 | 1) =>
    setList((prev) => {
      const j = i + dir
      if (j < 0 || j >= prev.length) return prev
      const next = prev.slice()
      ;[next[i], next[j]] = [next[j], next[i]]
      return next
    })

  const save = () => {
    if (!title.trim()) return toast('유닛 제목을 입력해 주세요.')
    saveUnit(unit.id, title, list)
    onDone()
  }

  const remove = () => {
    if (!confirm(`‘${unit.title}’ 유닛을 삭제할까요? 되돌릴 수 없습니다.`)) return
    stop()
    deleteUnit(unit.id)
    back()
  }

  return (
    <div className="screen editor">
      <TopBar
        title="유닛 편집"
        onBack={onDone}
        right={
          <button className="text-btn on-bar strong" onClick={save}>
            저장
          </button>
        }
      />
      <div className="pad">
        <label className="label" htmlFor="unit-title">
          유닛 제목
        </label>
        <input id="unit-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} />

        <h2 className="section-title flush">
          문장 <small>{list.length}</small>
        </h2>
        {list.map((s, i) => (
          <div className="edit-card" key={s.id}>
            <div className="edit-head">
              <span className="sent-num">{i + 1}</span>
              <span className="grow" />
              <button className="icon-btn sm" onClick={() => move(i, -1)} disabled={i === 0} aria-label="위로">
                <IconUp size={20} />
              </button>
              <button
                className="icon-btn sm"
                onClick={() => move(i, 1)}
                disabled={i === list.length - 1}
                aria-label="아래로"
              >
                <IconDown size={20} />
              </button>
              <button
                className="icon-btn sm danger"
                onClick={() => setList((prev) => prev.filter((x) => x.id !== s.id))}
                aria-label="문장 삭제"
              >
                <IconTrash size={20} />
              </button>
            </div>
            <textarea
              className="input ko"
              rows={2}
              placeholder="한국어 문장"
              value={s.ko}
              onChange={(e) => patch(s.id, 'ko', e.target.value)}
            />
            <textarea
              className="input en"
              rows={2}
              placeholder="English sentence"
              lang="en"
              autoCapitalize="sentences"
              value={s.en}
              onChange={(e) => patch(s.id, 'en', e.target.value)}
            />
          </div>
        ))}

        <div className="btn-row">
          <button className="btn outline" onClick={() => setList((prev) => [...prev, { id: uid('s'), ko: '', en: '' }])}>
            <IconPlus size={18} /> 문장 한 개 추가
          </button>
          <button className="btn outline" onClick={() => go(`add/${encodeURIComponent(unit.id)}`)}>
            답변 붙여넣기로 추가
          </button>
        </div>

        {/* 책 목차의 유닛은 자리와 번호가 정해져 있어 옮기거나 지우지 않는다. */}
        {!isTocUnit(unit.id) && (
          <>
            <h2 className="section-title flush">유닛 관리</h2>
            <div className="btn-row">
              <button className="btn outline" onClick={() => moveUnit(unit.id, -1)}>
                <IconUp size={18} /> 목록에서 위로
              </button>
              <button className="btn outline" onClick={() => moveUnit(unit.id, 1)}>
                <IconDown size={18} /> 목록에서 아래로
              </button>
            </div>
            <button className="btn danger wide" onClick={remove}>
              <IconTrash size={18} /> 유닛 삭제
            </button>
          </>
        )}
      </div>
    </div>
  )
}
