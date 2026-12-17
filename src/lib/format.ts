import type { ResumeResult } from '../types'

const DIVIDER = '──────────────────────────────'

export function summaryText(result: ResumeResult): string {
  if (!result.summary) return ''
  const lines = [result.summary.headline, '', '핵심 역량', ...result.summary.strengths.map((item, i) => `${i + 1}. ${item}`)]
  return lines.join('\n').trim()
}

export function bulletsText(result: ResumeResult): string {
  return result.bullets
    .map((item, index) => {
      const head = `${index + 1}. ${item.polished}`
      return item.original ? `${head}\n   (원문 요약: ${item.original})` : head
    })
    .join('\n')
}

export function lettersText(result: ResumeResult): string {
  return result.coverLetter.map((item) => `[${item.title}]\n${item.body}`).join('\n\n')
}

export function questionsText(result: ResumeResult): string {
  return result.questions
    .map((item, index) => `${index + 1}. ${item.question}${item.tip ? `\n   답변 팁: ${item.tip}` : ''}`)
    .join('\n')
}

/** 전체 복사 — 머리말 없이 지원서에 붙여 넣기 좋은 순서로. */
export function fullText(result: ResumeResult): string {
  const blocks: string[] = []
  const profile = [result.profile.jobTitle, result.profile.company].filter(Boolean).join(' · ')
  if (profile) blocks.push(`${profile}${result.profile.careerLevel ? ` (${result.profile.careerLevel})` : ''}`)
  if (result.summary) blocks.push(`[한 줄 요약]\n${summaryText(result)}`)
  if (result.bullets.length) blocks.push(`[경력 문장]\n${bulletsText(result)}`)
  if (result.coverLetter.length) blocks.push(`[자기소개서]\n${lettersText(result)}`)
  if (result.questions.length) blocks.push(`[면접 예상 질문]\n${questionsText(result)}`)
  return blocks.join(`\n\n${DIVIDER}\n\n`)
}

/** 클립보드 복사 — https 가 아니거나 권한이 없을 때를 대비해 옛 방식으로 한 번 더 시도한다. */
export async function copyText(text: string): Promise<boolean> {
  if (!text.trim()) return false
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    /* 아래 폴백으로 */
  }
  try {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.top = '-1000px'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(area)
    return ok
  } catch {
    return false
  }
}

/** 목적격 조사 — '이력서 한 줄 요약을', '전체 내용을' 처럼 받침에 맞춰 붙인다. */
export function objectParticle(word: string): string {
  const trimmed = (word ?? '').trim()
  if (!trimmed) return '을(를)'
  const code = trimmed.charCodeAt(trimmed.length - 1)
  if (code >= 0xac00 && code <= 0xd7a3) {
    return (code - 0xac00) % 28 !== 0 ? '을' : '를'
  }
  // 숫자로 끝나면 읽는 소리로 판단한다(0·1·3·6·7·8은 받침 있음).
  const digit = trimmed[trimmed.length - 1]
  if (digit >= '0' && digit <= '9') {
    return '013678'.includes(digit) ? '을' : '를'
  }
  return '을(를)'
}
