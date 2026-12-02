import { closeSheet } from '../lib/router'
import { setSettings, useAppState } from '../lib/store'
import type { AfterEnd, Order } from '../lib/types'
import { Segmented, Sheet, Toggle } from './ui'

const RATES = [0.8, 0.9, 1, 1.1, 1.25, 1.5].map((v) => ({ value: v, label: `${v}x` }))

function Slider({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  format: (v: number) => string
  onChange: (v: number) => void
}) {
  return (
    <label className="slider-row">
      <span className="slider-label">{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} />
      <span className="slider-value">{format(value)}</span>
    </label>
  )
}

export function PlayerSheet() {
  const s = useAppState().settings
  return (
    <Sheet title="재생 설정" onClose={closeSheet}>
      <section className="field">
        <h3>읽기 순서</h3>
        <Segmented<Order>
          value={s.order}
          onChange={(order) => setSettings({ order })}
          options={[
            { value: 'ko-en', label: '한국어 → 영어' },
            { value: 'en-ko', label: '영어 → 한국어' },
            { value: 'en-only', label: '영어만' },
          ]}
        />
      </section>

      <section className="field">
        <h3>목록이 끝나면</h3>
        <Segmented<AfterEnd>
          value={s.afterEnd}
          onChange={(afterEnd) => setSettings({ afterEnd })}
          options={[
            { value: 'loop', label: '처음부터 반복' },
            { value: 'next', label: '다음 유닛' },
            { value: 'stop', label: '정지' },
          ]}
        />
        <Toggle
          label="랜덤 순서"
          hint="문장 순서를 섞어서 재생합니다. 다음 재생부터 적용됩니다."
          checked={s.shuffle}
          onChange={(shuffle) => setSettings({ shuffle })}
        />
      </section>

      <section className="field">
        <h3>말할 시간 (대기)</h3>
        <Segmented
          value={s.waitMode}
          onChange={(waitMode) => setSettings({ waitMode })}
          options={[
            { value: 'auto', label: '문장 길이에 맞춤' },
            { value: 'fixed', label: '초 단위 고정' },
          ]}
        />
        {s.waitMode === 'auto' ? (
          <Slider
            label="여유"
            min={0.8}
            max={2.6}
            step={0.1}
            value={s.waitScale}
            format={(v) => (v < 1.2 ? '짧게' : v < 1.7 ? '보통' : v < 2.2 ? '길게' : '아주 길게')}
            onChange={(waitScale) => setSettings({ waitScale })}
          />
        ) : (
          <>
            <Slider
              label="한국어 뒤"
              min={1}
              max={12}
              step={0.5}
              value={s.thinkSec}
              format={(v) => `${v}초`}
              onChange={(thinkSec) => setSettings({ thinkSec })}
            />
            <Slider
              label="영어 뒤"
              min={1}
              max={12}
              step={0.5}
              value={s.repeatSec}
              format={(v) => `${v}초`}
              onChange={(repeatSec) => setSettings({ repeatSec })}
            />
          </>
        )}
        <p className="hint">대기 중에 아래 재생 막대의 제목 부분을 누르면 바로 다음으로 넘어갑니다.</p>
      </section>

      <section className="field">
        <h3>영어 속도</h3>
        <Segmented value={s.enRate} options={RATES} onChange={(enRate) => setSettings({ enRate })} />
        <h3>한국어 속도</h3>
        <Segmented value={s.koRate} options={RATES} onChange={(koRate) => setSettings({ koRate })} />
      </section>

      <section className="field">
        <Toggle
          label="재생 중 화면 켜두기"
          hint="화면을 보면서 따라 말할 때 켜세요. 듣기만 할 때는 꺼 두면 배터리가 덜 닳습니다."
          checked={s.keepAwake}
          onChange={(keepAwake) => setSettings({ keepAwake })}
        />
      </section>
    </Sheet>
  )
}
