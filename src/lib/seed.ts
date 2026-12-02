import type { Sentence } from './types'

/**
 * 유닛별 기본 예문 (유닛당 20문장). src/data/seed/*.json 에 { 유닛 id: [[영어, 한국어], …] } 형태로 들어 있다.
 * 문장 id 는 유닛 id 와 순번으로 정해지므로 모든 기기에서 같고, 별표·복습 기록이 그대로 동기화된다.
 */
const parts = import.meta.glob<Record<string, [string, string][]>>('../data/seed/*.json', {
  eager: true,
  import: 'default',
})

export const SEED: Record<string, Sentence[]> = {}

for (const part of Object.values(parts)) {
  for (const [unitId, pairs] of Object.entries(part)) {
    SEED[unitId] = pairs.map(([en, ko], i) => ({
      id: `${unitId}-${String(i + 1).padStart(2, '0')}`,
      // 같은 문장은 같은 음성 파일을 쓰도록 따옴표 모양을 하나로 맞춘다.
      en: en.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').trim(),
      ko: ko.trim(),
    }))
  }
}

export const seedFor = (unitId: string): Sentence[] => SEED[unitId] ?? []
