export interface Sentence {
  id: string
  ko: string
  en: string
}

export interface Unit {
  id: string
  title: string
  sentences: Sentence[]
  order: number
  /** 마지막 수정 시각(ms). 기기 간 동기화에서 더 최근 것이 이긴다. */
  updatedAt: number
  deleted?: boolean
}

/** 문장별 학습 기록 */
export interface Prog {
  star: boolean
  /** 0 = 아직 테스트 안 함, 1~5 = 복습 단계 */
  box: number
  /** 다음 복습 날짜 (로컬 기준 일 번호) */
  due: number
  updatedAt: number
}

export type Lang = 'ko' | 'en'
export type Order = 'ko-en' | 'en-ko' | 'en-only'
export type AfterEnd = 'loop' | 'next' | 'stop'
export type Rating = 'again' | 'hard' | 'good'

export interface Settings {
  order: Order
  afterEnd: AfterEnd
  shuffle: boolean
  waitMode: 'auto' | 'fixed'
  /** 자동 대기: 문장 길이에 곱하는 여유 배수 */
  waitScale: number
  /** 고정 대기: 한국어 뒤 / 영어 뒤 (초) */
  thinkSec: number
  repeatSec: number
  enRate: number
  koRate: number
  engine: 'auto' | 'builtin'
  enAccent: 'en-US' | 'en-GB'
  googleKey: string
  googleVoiceEn: string
  googleVoiceKo: string
  /** 이 기기에서 한 달에 새로 만들 수 있는 글자 수 상한 (무료 한도 보호) */
  googleMonthlyCap: number
  builtinVoiceEn: string
  builtinVoiceKo: string
  hideEn: boolean
  /** 유닛 화면의 강의 카드를 펼쳐 둘지 */
  lectureOpen: boolean
  /** 홈에서 펼쳐 둔 영역. null 이면 마지막으로 공부한 영역을 자동으로 펼친다. */
  openSections: string[] | null
  keepAwake: boolean
  fontScale: number
  theme: 'auto' | 'light' | 'dark'
}

export type Source =
  | { kind: 'unit'; unitId: string }
  | { kind: 'starred' }
  | { kind: 'all' }
  | { kind: 'review' }

export interface SyncMeta {
  code: string
  since: string
  dirtyUnits: string[]
  dirtyProg: string[]
  lastSyncAt: number
  lastError: string
}

export interface State {
  units: Record<string, Unit>
  prog: Record<string, Prog>
  settings: Settings
  sync: SyncMeta
  last: Source | null
}
