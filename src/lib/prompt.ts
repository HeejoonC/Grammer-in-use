const FORMAT = `출력 형식 (설명·번호·머리말 없이 아래 형식만, 한 줄에 한 문장):
영어 문장 | 한국어 번역`

/** 문법 주제만 주고 예문을 새로 만들어 달라고 하는 프롬프트 */
export function topicPrompt(title: string, count: number): string {
  return `영어 문법 학습용 예문을 만들어 주세요.

- 문법 주제: ${title.trim() || '(주제를 적어 주세요)'}
- 문장 수: ${count}개
- 일상 회화에서 바로 쓸 수 있는 짧고 자연스러운 문장 (문장당 5~12단어)
- 주제 문법이 문장마다 분명히 드러나게 하고, 긍정문·부정문·의문문을 섞어 주세요.
- 한국어 번역은 자연스러운 구어체(~해요체)로 써 주세요.

${FORMAT}`
}

/** 내가 가진 영어 문장에 한국어 번역을 붙여 달라고 하는 프롬프트 */
export function translatePrompt(title: string, english: string): string {
  const lines = english
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .join('\n')
  return `아래 영어 문장들을 자연스러운 한국어 구어체(~해요체)로 번역해 주세요.
영어 문장은 고치지 말고 그대로 두세요. (명백한 오타만 바로잡아 주세요)${title.trim() ? `\n문법 주제: ${title.trim()}` : ''}

${FORMAT}

문장:
${lines || '(여기에 영어 문장을 한 줄에 하나씩 적어 주세요)'}`
}
