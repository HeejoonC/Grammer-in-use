export interface Pair {
  ko: string
  en: string
}

const HANGUL = /[ㄱ-ㆎ가-힣]/g
const LATIN = /[A-Za-z]/g

const count = (s: string, re: RegExp) => (s.match(re) ?? []).length

export function isKorean(s: string): boolean {
  const h = count(s, HANGUL)
  if (h === 0) return false
  return h >= count(s, LATIN) * 0.5
}

export function isEnglish(s: string): boolean {
  return count(s, HANGUL) === 0 && count(s, LATIN) > 0
}

const LABEL = /^(en|eng|english|영어|ko|kor|kr|korean|한국어|번역)\s*[:：]\s*/i

function clean(s: string): string {
  let t = s.trim()
  t = t.replace(/^[-*•·]\s+/, '')
  t = t.replace(/^\(?\d{1,3}[.)]\s+/, '')
  t = t.replace(LABEL, '')
  t = t.replace(/\*\*/g, '').replace(/^`+|`+$/g, '')
  t = t.replace(/^["“”']+|["“”']+$/g, '')
  return t.trim()
}

function toPair(a: string, b: string): Pair | null {
  const x = clean(a)
  const y = clean(b)
  if (!x || !y) return null
  if (isEnglish(x) && isKorean(y)) return { en: x, ko: y }
  if (isKorean(x) && isEnglish(y)) return { en: y, ko: x }
  return null
}

function fromJson(text: string): Pair[] | null {
  const start = text.indexOf('[')
  const end = text.lastIndexOf(']')
  if (start < 0 || end <= start) return null
  let data: unknown
  try {
    data = JSON.parse(text.slice(start, end + 1))
  } catch {
    return null
  }
  if (!Array.isArray(data)) return null
  const out: Pair[] = []
  for (const row of data) {
    if (Array.isArray(row) && row.length >= 2) {
      const p = toPair(String(row[0]), String(row[1]))
      if (p) out.push(p)
    } else if (row && typeof row === 'object') {
      const o = row as Record<string, unknown>
      const pick = (...keys: string[]) => {
        for (const k of Object.keys(o)) if (keys.includes(k.toLowerCase())) return String(o[k] ?? '')
        return ''
      }
      const en = pick('en', 'eng', 'english', '영어')
      const ko = pick('ko', 'kor', 'kr', 'korean', '한국어', '번역')
      if (en.trim() && ko.trim()) out.push({ en: en.trim(), ko: ko.trim() })
    }
  }
  return out.length ? out : null
}

const SPLITTERS = [/\t+/, /\s*\|\s*/, /\s+[—–]\s+/, /\s+[=→]>?\s+/, /\s+->\s+/, /\s+-\s+/, /\s+\/\s+/]

function splitLine(line: string): Pair | null {
  for (const re of SPLITTERS) {
    const parts = line.split(re).filter((p) => p.trim())
    if (parts.length === 2) {
      const p = toPair(parts[0], parts[1])
      if (p) return p
    }
  }
  // English sentence. (한국어 번역)
  const m = line.match(/^(.+?)\s*[(（](.+)[)）]\s*$/)
  if (m) return toPair(m[1], m[2])
  return null
}

/**
 * ChatGPT·Claude 답변이나 직접 정리한 글에서 (영어, 한국어) 문장 쌍을 뽑는다.
 * 지원: "영어 | 한국어" 줄, 탭 구분, 마크다운 표, 번호 목록, 영어/한국어 번갈아 쓴 줄, JSON 배열.
 */
export function parsePairs(text: string): { pairs: Pair[]; skipped: string[] } {
  const json = fromJson(text)
  if (json) return { pairs: json, skipped: [] }

  const pairs: Pair[] = []
  const skipped: string[] = []
  let pending: string | null = null

  const flush = () => {
    if (pending) skipped.push(pending)
    pending = null
  }

  for (const raw of text.split(/\r?\n/)) {
    let line = raw.trim()
    if (!line || /^```/.test(line)) continue
    if (/^\|?[\s:|-]+\|?$/.test(line) && line.includes('-')) continue // 표 구분선
    line = line.replace(/^\|/, '').replace(/\|$/, '').trim()
    if (!line) continue
    if (/^(english|영어)\s*(문장)?\s*[|\t]/i.test(line)) continue // 표 머리글

    const direct = splitLine(line)
    if (direct) {
      flush()
      pairs.push(direct)
      continue
    }
    const single = clean(line)
    if (!single) continue
    if (pending) {
      const p = toPair(pending, single)
      if (p) {
        pairs.push(p)
        pending = null
        continue
      }
      flush()
    }
    if (isKorean(single) || isEnglish(single)) pending = single
    else skipped.push(single)
  }
  flush()
  return { pairs, skipped }
}
