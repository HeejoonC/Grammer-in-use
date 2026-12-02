import { useEffect, useRef, useState } from 'react'
import { Segmented, toast, TopBar } from '../components/ui'
import { say } from '../lib/player'
import { exportBackup, importBackup, setSettings, useAppState } from '../lib/store'
import { formatCode, linkCode, newCode, normalizeCode, shareLink, syncAvailable, syncNow, unlinkCode } from '../lib/sync'
import {
  builtinSupported,
  cacheStats,
  clearCache,
  getAudio,
  listBuiltinVoices,
  listGoogleVoices,
  monthlyUsage,
  resetGoogleBlock,
  TtsError,
  voiceTier,
  type GVoice,
} from '../lib/tts'
import type { Lang } from '../lib/types'
import { copyText, formatBytes } from '../lib/util'

const SAMPLE: Record<Lang, string> = {
  en: 'I have been studying English for three years.',
  ko: '나는 삼 년 동안 영어를 공부하고 있어요.',
}

const shortName = (name: string) => name.replace(/^[a-z]{2}-[A-Z]{2}-/, '')

function ago(ts: number): string {
  if (!ts) return '아직 없음'
  const sec = Math.round((Date.now() - ts) / 1000)
  if (sec < 60) return '방금'
  if (sec < 3600) return `${Math.floor(sec / 60)}분 전`
  if (sec < 86400) return `${Math.floor(sec / 3600)}시간 전`
  return `${Math.floor(sec / 86400)}일 전`
}

export function Settings() {
  return (
    <div className="screen settings">
      <TopBar title="설정" />
      <div className="pad">
        <VoiceSection />
        <SyncSection />
        <DisplaySection />
        <BackupSection />
        <p className="hint center">Grammar in Use 학습 도우미 2.0</p>
      </div>
    </div>
  )
}

function VoiceSection() {
  const s = useAppState().settings
  const [showKey, setShowKey] = useState(false)
  const [voices, setVoices] = useState<Record<Lang, GVoice[]>>({ en: [], ko: [] })
  const [voiceError, setVoiceError] = useState('')
  const [checking, setChecking] = useState(false)
  const [stats, setStats] = useState({ count: 0, bytes: 0 })
  const [, setTick] = useState(0)
  const key = s.googleKey.trim()

  useEffect(() => {
    void cacheStats().then(setStats)
    if (!builtinSupported()) return
    const refresh = () => setTick((n) => n + 1)
    window.speechSynthesis.addEventListener('voiceschanged', refresh)
    return () => window.speechSynthesis.removeEventListener('voiceschanged', refresh)
  }, [])

  useEffect(() => {
    if (key.length < 20) {
      setVoices({ en: [], ko: [] })
      setVoiceError('')
      return
    }
    let stale = false
    const timer = setTimeout(() => {
      Promise.all([listGoogleVoices('en'), listGoogleVoices('ko')])
        .then(([en, ko]) => {
          if (stale) return
          setVoices({ en, ko })
          setVoiceError('')
        })
        .catch((e) => !stale && setVoiceError(e instanceof TtsError ? e.message : '음성 목록을 불러오지 못했습니다.'))
    }, 600)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [key, s.enAccent])

  const check = async () => {
    setChecking(true)
    resetGoogleBlock()
    try {
      await getAudio(SAMPLE.en, 'en')
      toast('AI 음성이 정상 동작합니다.')
      await say(SAMPLE.en, 'en')
      void cacheStats().then(setStats)
    } catch (e) {
      toast(e instanceof TtsError ? e.message : 'AI 음성을 확인하지 못했습니다.')
    } finally {
      setChecking(false)
    }
  }

  const builtin = { en: listBuiltinVoices('en'), ko: listBuiltinVoices('ko') }
  const usingGoogle = s.engine === 'auto' && !!key

  return (
    <section className="card">
      <h2>음성</h2>
      <p className="status-line">
        지금 사용 중: <b>{usingGoogle ? 'AI 음성 (Google)' : '내장 음성'}</b>
        {s.engine === 'auto' && !key && ' · AI 음성 키를 넣으면 자동으로 바뀝니다'}
      </p>
      <Segmented
        value={s.engine}
        onChange={(engine) => setSettings({ engine })}
        options={[
          { value: 'auto', label: 'AI 음성 우선' },
          { value: 'builtin', label: '내장 음성만' },
        ]}
      />

      <h3>영어 억양</h3>
      <Segmented
        value={s.enAccent}
        onChange={(enAccent) => setSettings({ enAccent, googleVoiceEn: '', builtinVoiceEn: '' })}
        options={[
          { value: 'en-US', label: '미국식' },
          { value: 'en-GB', label: '영국식' },
        ]}
      />

      <h3>AI 음성 (Google Cloud)</h3>
      <label className="label" htmlFor="gkey">
        API 키
      </label>
      <div className="input-row">
        <input
          id="gkey"
          className="input"
          type={showKey ? 'text' : 'password'}
          autoComplete="off"
          spellCheck={false}
          placeholder="AIza…"
          value={s.googleKey}
          onChange={(e) => setSettings({ googleKey: e.target.value.trim(), googleVoiceEn: '', googleVoiceKo: '' })}
        />
        <button className="btn outline" onClick={() => setShowKey((v) => !v)}>
          {showKey ? '숨기기' : '보기'}
        </button>
      </div>
      <p className="hint">키는 이 기기에만 저장되고, 음성을 만들 때 Google로만 전송됩니다.</p>

      <details className="details">
        <summary>키 발급 방법 (5분)</summary>
        <ol>
          <li>console.cloud.google.com 에 구글 계정으로 들어가 새 프로젝트를 만듭니다.</li>
          <li>‘결제’에서 결제 계정(카드)을 연결합니다. 무료 한도 안에서는 청구되지 않습니다.</li>
          <li>‘API 및 서비스 → 라이브러리’에서 Cloud Text-to-Speech API를 찾아 ‘사용’을 누릅니다.</li>
          <li>‘API 및 서비스 → 사용자 인증 정보 → 사용자 인증 정보 만들기 → API 키’로 키를 만듭니다.</li>
          <li>
            만든 키의 제한에서 ‘웹사이트’에 <b>{location.origin}/*</b> 를 넣고, API 제한에서 Cloud Text-to-Speech API만
            고릅니다. 키가 밖으로 새도 다른 곳에서는 쓸 수 없게 됩니다.
          </li>
          <li>키를 위 칸에 붙여넣고 ‘키 확인’을 누릅니다.</li>
        </ol>
        <p className="hint">
          한 번 만든 문장 음성은 폰에 저장해 다시 쓰므로, 같은 문장은 몇 번을 들어도 한 번만 계산됩니다. 무료 한도는
          음성 종류에 따라 다르며 Google 요금 페이지에서 확인할 수 있습니다.
        </p>
      </details>

      {key && (
        <>
          <div className="btn-row">
            <button className="btn primary" disabled={checking} onClick={() => void check()}>
              {checking ? '확인 중…' : '키 확인'}
            </button>
          </div>
          {voiceError && <p className="warn">{voiceError}</p>}
          {(['en', 'ko'] as Lang[]).map((lang) => {
            const chosen = lang === 'en' ? s.googleVoiceEn : s.googleVoiceKo
            return (
              <div className="voice-row" key={lang}>
                <label className="label" htmlFor={`gv-${lang}`}>
                  {lang === 'en' ? '영어 음성' : '한국어 음성'}
                </label>
                <div className="input-row">
                  <select
                    id={`gv-${lang}`}
                    className="input"
                    value={chosen}
                    onChange={(e) =>
                      setSettings(lang === 'en' ? { googleVoiceEn: e.target.value } : { googleVoiceKo: e.target.value })
                    }
                  >
                    <option value="">자동 (가장 좋은 음성)</option>
                    {voices[lang].map((v) => (
                      <option key={v.name} value={v.name}>
                        {shortName(v.name)} · {v.gender === 'FEMALE' ? '여' : v.gender === 'MALE' ? '남' : '-'} ·{' '}
                        {voiceTier(v.name)}
                      </option>
                    ))}
                  </select>
                  <button className="btn outline" onClick={() => void say(SAMPLE[lang], lang)}>
                    듣기
                  </button>
                </div>
              </div>
            )
          })}
          <p className="hint">
            이번 달 이 기기에서 새로 만든 음성: {monthlyUsage().toLocaleString()}자 (상한{' '}
            {s.googleMonthlyCap.toLocaleString()}자, 넘으면 내장 음성으로 재생)
          </p>
        </>
      )}
      <div className="split-row">
        <span>
          저장된 음성 {stats.count.toLocaleString()}개 · {formatBytes(stats.bytes)}
        </span>
        <button
          className="text-btn"
          disabled={!stats.count}
          onClick={() => {
            if (!confirm('저장된 음성을 모두 지울까요? 다음에 들을 때 다시 만듭니다.')) return
            void clearCache().then(() => setStats({ count: 0, bytes: 0 }))
          }}
        >
          지우기
        </button>
      </div>

      <h3>내장 음성</h3>
      {!builtinSupported() && <p className="warn">이 브라우저는 내장 음성을 지원하지 않습니다.</p>}
      {(['en', 'ko'] as Lang[]).map((lang) => {
        const chosen = lang === 'en' ? s.builtinVoiceEn : s.builtinVoiceKo
        return (
          <div className="voice-row" key={lang}>
            <label className="label" htmlFor={`bv-${lang}`}>
              {lang === 'en' ? '영어 음성' : '한국어 음성'}
            </label>
            <div className="input-row">
              <select
                id={`bv-${lang}`}
                className="input"
                value={chosen}
                onChange={(e) =>
                  setSettings(lang === 'en' ? { builtinVoiceEn: e.target.value } : { builtinVoiceKo: e.target.value })
                }
              >
                <option value="">자동</option>
                {builtin[lang].map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name}
                  </option>
                ))}
              </select>
              <button
                className="btn outline"
                onClick={() => {
                  const engine = s.engine
                  setSettings({ engine: 'builtin' })
                  void say(SAMPLE[lang], lang).finally(() => setSettings({ engine }))
                }}
              >
                듣기
              </button>
            </div>
          </div>
        )
      })}
      <p className="hint">
        내장 음성이 어색하면 폰 설정 → 일반 → 글자 읽어주기(TTS)에서 음성 데이터를 고음질로 내려받아 보세요.
      </p>
    </section>
  )
}

function SyncSection() {
  const sync = useAppState().sync
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)

  if (!syncAvailable) {
    return (
      <section className="card">
        <h2>폰·PC 동기화</h2>
        <p className="hint">이 버전에는 동기화 서버가 아직 연결되어 있지 않습니다. 데이터는 이 기기에만 저장됩니다.</p>
      </section>
    )
  }

  const connect = () => {
    const code = normalizeCode(input)
    if (!code) return toast('코드 형식이 맞지 않습니다. GIU-로 시작하는 16자리를 확인해 주세요.')
    linkCode(code)
    setInput('')
    toast('연결했습니다. 데이터를 합치는 중입니다.')
  }

  const share = async () => {
    const url = shareLink(sync.code)
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Grammar in Use 동기화 링크', url })
        return
      } catch {
        /* 공유 창을 닫았으면 복사로 넘어간다 */
      }
    }
    toast((await copyText(url)) ? '연결 링크를 복사했습니다. 다른 기기에서 열어 주세요.' : '복사하지 못했습니다.')
  }

  return (
    <section className="card">
      <h2>폰·PC 동기화</h2>
      {sync.code ? (
        <>
          <p className="status-line">
            연결됨 · 마지막 동기화 <b>{ago(sync.lastSyncAt)}</b>
          </p>
          {sync.lastError && <p className="warn">동기화 오류: {sync.lastError}</p>}
          <p className="code">{formatCode(sync.code)}</p>
          <p className="hint">
            다른 기기의 설정에서 이 코드를 입력하면 유닛과 학습 기록이 같이 보입니다. 코드를 아는 사람은 데이터를 볼 수
            있으니 공개된 곳에 올리지 마세요.
          </p>
          <div className="btn-row">
            <button className="btn outline" onClick={() => void share()}>
              연결 링크 보내기
            </button>
            <button
              className="btn outline"
              onClick={async () => toast((await copyText(formatCode(sync.code))) ? '코드를 복사했습니다.' : '복사하지 못했습니다.')}
            >
              코드 복사
            </button>
          </div>
          <div className="btn-row">
            <button
              className="btn primary"
              disabled={busy}
              onClick={() => {
                setBusy(true)
                void syncNow().finally(() => setBusy(false))
              }}
            >
              {busy ? '동기화 중…' : '지금 동기화'}
            </button>
            <button
              className="btn outline"
              onClick={() => confirm('이 기기의 연결을 끊을까요? 이 기기의 데이터는 그대로 남습니다.') && unlinkCode()}
            >
              연결 끊기
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="hint">
            로그인 없이 ‘동기화 코드’ 하나로 폰과 PC를 연결합니다. 첫 기기에서 코드를 만들고, 다른 기기에서 그 코드를
            입력하세요.
          </p>
          <button className="btn primary wide" onClick={() => linkCode(newCode())}>
            이 기기에서 새 코드 만들기
          </button>
          <label className="label" htmlFor="sync-code">
            이미 코드가 있다면
          </label>
          <div className="input-row">
            <input
              id="sync-code"
              className="input mono"
              placeholder="GIU-XXXX-XXXX-XXXX-XXXX"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
            <button className="btn outline" onClick={connect}>
              연결
            </button>
          </div>
        </>
      )}
    </section>
  )
}

function DisplaySection() {
  const s = useAppState().settings
  return (
    <section className="card">
      <h2>화면</h2>
      <h3>테마</h3>
      <Segmented
        value={s.theme}
        onChange={(theme) => setSettings({ theme })}
        options={[
          { value: 'auto', label: '폰 설정 따름' },
          { value: 'light', label: '밝게' },
          { value: 'dark', label: '어둡게' },
        ]}
      />
      <h3>문장 글자 크기</h3>
      <Segmented
        value={s.fontScale}
        onChange={(fontScale) => setSettings({ fontScale })}
        options={[
          { value: 0.9, label: '작게' },
          { value: 1, label: '보통' },
          { value: 1.15, label: '크게' },
          { value: 1.3, label: '아주 크게' },
        ]}
      />
    </section>
  )
}

function BackupSection() {
  const fileRef = useRef<HTMLInputElement>(null)

  const download = () => {
    const blob = new Blob([exportBackup()], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `grammar-in-use-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  }

  const restore = async (file: File | undefined) => {
    if (!file) return
    try {
      const n = importBackup(await file.text())
      toast(`유닛 ${n}개를 가져왔습니다.`)
    } catch (e) {
      toast(e instanceof Error ? e.message : '백업 파일을 읽지 못했습니다.')
    }
    if (fileRef.current) fileRef.current.value = ''
  }

  return (
    <section className="card">
      <h2>백업</h2>
      <p className="hint">유닛과 학습 기록을 파일로 저장하거나, 저장해 둔 파일을 불러옵니다.</p>
      <div className="btn-row">
        <button className="btn outline" onClick={download}>
          백업 파일 저장
        </button>
        <button className="btn outline" onClick={() => fileRef.current?.click()}>
          백업 파일 불러오기
        </button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => void restore(e.target.files?.[0])}
      />
    </section>
  )
}
