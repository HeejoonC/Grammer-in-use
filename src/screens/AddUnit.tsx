import { useMemo, useState } from 'react'
import { IconClose } from '../components/Icons'
import { Segmented, toast, TopBar } from '../components/ui'
import { parsePairs, type Pair } from '../lib/parse'
import { topicPrompt, translatePrompt } from '../lib/prompt'
import { go } from '../lib/router'
import { appendSentences, createUnit, useAppState } from '../lib/store'
import { copyText } from '../lib/util'

type Mode = 'topic' | 'translate'

/** 주소에 실어 보낼 수 있는 길이. 이보다 길면 복사만 하고 빈 대화창을 연다. */
const MAX_URL_PROMPT = 1500

export function AddUnit({ unitId }: { unitId?: string }) {
  const st = useAppState()
  const target = unitId ? st.units[unitId] : undefined
  const [title, setTitle] = useState(target?.title ?? '')
  const [mode, setMode] = useState<Mode>('topic')
  const [count, setCount] = useState(15)
  const [english, setEnglish] = useState('')
  const [answer, setAnswer] = useState('')
  const [pairs, setPairs] = useState<(Pair & { key: number })[]>([])
  const [skipped, setSkipped] = useState<string[]>([])

  const prompt = useMemo(
    () => (mode === 'topic' ? topicPrompt(title, count) : translatePrompt(title, english)),
    [mode, title, count, english],
  )

  const readAnswer = (text: string) => {
    setAnswer(text)
    const result = parsePairs(text)
    setPairs(result.pairs.map((p, i) => ({ ...p, key: i })))
    setSkipped(result.skipped)
  }

  const ready = mode === 'topic' ? !!title.trim() : !!english.trim()

  const ask = async (site: 'chatgpt' | 'claude' | 'copy') => {
    if (!ready) return toast(mode === 'topic' ? '먼저 유닛 제목(문법 주제)을 적어 주세요.' : '번역할 영어 문장을 적어 주세요.')
    const copied = await copyText(prompt)
    if (site === 'copy') return toast(copied ? '프롬프트를 복사했습니다.' : '복사하지 못했습니다. 아래 내용을 길게 눌러 복사하세요.')
    const base = site === 'chatgpt' ? 'https://chatgpt.com/' : 'https://claude.ai/new'
    const url = prompt.length <= MAX_URL_PROMPT ? `${base}?q=${encodeURIComponent(prompt)}` : base
    window.open(url, '_blank', 'noopener')
    toast(copied ? '프롬프트를 복사했습니다. 입력창이 비어 있으면 붙여넣으세요.' : '새 창에서 프롬프트를 직접 붙여넣어 주세요.')
  }

  const pasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText()
      if (text.trim()) readAnswer(text)
      else toast('클립보드가 비어 있습니다.')
    } catch {
      toast('자동으로 붙여넣지 못했습니다. 입력칸을 길게 눌러 붙여넣으세요.')
    }
  }

  const save = () => {
    const clean = pairs.filter((p) => p.ko.trim() && p.en.trim()).map(({ ko, en }) => ({ ko, en }))
    if (!clean.length) return toast('저장할 문장이 없습니다.')
    if (target) {
      appendSentences(target.id, clean)
      toast(`${clean.length}문장을 추가했습니다.`)
      go(`unit/${encodeURIComponent(target.id)}`, true)
    } else {
      if (!title.trim()) return toast('유닛 제목을 적어 주세요.')
      const id = createUnit(title, clean)
      toast(`${clean.length}문장으로 유닛을 만들었습니다.`)
      go(`unit/${encodeURIComponent(id)}`, true)
    }
  }

  return (
    <div className="screen add">
      <TopBar title={target ? '문장 추가' : '유닛 추가'} />
      <div className="pad">
        <section className="step">
          <h2>
            <span className="step-num">1</span> {target ? '추가할 유닛' : '유닛 제목 (문법 주제)'}
          </h2>
          {target ? (
            <p className="step-fixed">{target.title}</p>
          ) : (
            <input
              className="input"
              placeholder="예: Unit 5 · Past Simple (과거)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          )}
        </section>

        <section className="step">
          <h2>
            <span className="step-num">2</span> ChatGPT·Claude에 물어보기
          </h2>
          <Segmented<Mode>
            value={mode}
            onChange={setMode}
            options={[
              { value: 'topic', label: '주제로 예문 만들기' },
              { value: 'translate', label: '내 영어 문장 번역' },
            ]}
          />
          {mode === 'topic' ? (
            <div className="inline-field">
              <span className="label">문장 수</span>
              <Segmented
                value={count}
                onChange={setCount}
                options={[10, 15, 20, 30].map((n) => ({ value: n, label: `${n}개` }))}
              />
            </div>
          ) : (
            <textarea
              className="input en"
              rows={5}
              lang="en"
              placeholder={'책에서 공부할 영어 문장을 한 줄에 하나씩 적으세요.\nI am studying English now.\nShe is listening to music.'}
              value={english}
              onChange={(e) => setEnglish(e.target.value)}
            />
          )}
          <div className="btn-row">
            <button className="btn primary" onClick={() => void ask('chatgpt')}>
              복사하고 ChatGPT 열기
            </button>
            <button className="btn primary" onClick={() => void ask('claude')}>
              복사하고 Claude 열기
            </button>
          </div>
          <details className="details">
            <summary>보낼 프롬프트 보기</summary>
            <pre className="prompt">{prompt}</pre>
            <button className="btn outline" onClick={() => void ask('copy')}>
              프롬프트만 복사
            </button>
          </details>
        </section>

        <section className="step">
          <h2>
            <span className="step-num">3</span> 받은 답변 붙여넣기
          </h2>
          <textarea
            className="input"
            rows={6}
            placeholder={'답변을 그대로 붙여넣으세요.\n\nI watched a movie yesterday. | 나는 어제 영화를 봤어요.\nHe ate breakfast. | 그는 아침을 먹었어요.'}
            value={answer}
            onChange={(e) => readAnswer(e.target.value)}
          />
          <div className="btn-row">
            <button className="btn outline" onClick={() => void pasteFromClipboard()}>
              클립보드에서 붙여넣기
            </button>
            {answer && (
              <button className="btn outline" onClick={() => readAnswer('')}>
                지우기
              </button>
            )}
          </div>
          <p className="hint">
            직접 정리한 문장도 됩니다. 한 줄에 “영어 | 한국어”로 쓰거나, 영어와 한국어를 한 줄씩 번갈아 적으세요.
          </p>
        </section>

        {answer.trim() !== '' && (
          <section className="step">
            <h2>
              <span className="step-num">4</span> 확인하고 저장 <small>{pairs.length}문장</small>
            </h2>
            {pairs.length === 0 && <p className="warn">문장 쌍을 찾지 못했습니다. 형식을 확인해 주세요.</p>}
            {skipped.length > 0 && (
              <details className="details warn">
                <summary>{skipped.length}줄은 짝을 찾지 못해 뺐습니다</summary>
                <ul>
                  {skipped.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              </details>
            )}
            {pairs.map((p, i) => (
              <div className="edit-card" key={p.key}>
                <div className="edit-head">
                  <span className="sent-num">{i + 1}</span>
                  <span className="grow" />
                  <button
                    className="icon-btn sm"
                    aria-label="이 문장 빼기"
                    onClick={() => setPairs((prev) => prev.filter((x) => x.key !== p.key))}
                  >
                    <IconClose size={20} />
                  </button>
                </div>
                <textarea
                  className="input en"
                  rows={2}
                  lang="en"
                  value={p.en}
                  onChange={(e) =>
                    setPairs((prev) => prev.map((x) => (x.key === p.key ? { ...x, en: e.target.value } : x)))
                  }
                />
                <textarea
                  className="input ko"
                  rows={2}
                  value={p.ko}
                  onChange={(e) =>
                    setPairs((prev) => prev.map((x) => (x.key === p.key ? { ...x, ko: e.target.value } : x)))
                  }
                />
              </div>
            ))}
          </section>
        )}
      </div>

      <div className="save-bar">
        <button className="btn primary wide big" disabled={!pairs.length} onClick={save}>
          {pairs.length ? (target ? `${pairs.length}문장 추가` : `유닛 만들기 (${pairs.length}문장)`) : '답변을 붙여넣으면 저장할 수 있습니다'}
        </button>
      </div>
    </div>
  )
}
