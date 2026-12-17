import type { CoverPrompt, ResumeResult, TemplateStyle } from '../../types'
import { headingsFor, styleMeta, targetForTitle } from '../prompts'
import { safeFileName, stamp } from '../download'

/** 내보내기(엑셀·워드·텍스트·인쇄)가 함께 쓰는 문서 모델. */
export interface ExportLetter {
  title: string
  body: string
  targetChars?: number
}

export interface ExportQuestion {
  question: string
  tip: string
  memo: string
}

export interface ExportSectionHead {
  summary: string
  strengths: string
  bullets: string
  letters: string
  questions: string
}

export interface ExportDoc {
  style: TemplateStyle
  styleName: string
  title: string
  subtitle: string
  meta: string
  date: string
  summary: { headline: string; strengths: string[] } | null
  bullets: string[]
  letters: ExportLetter[]
  questions: ExportQuestion[]
  includeMemos: boolean
  heads: ExportSectionHead
  /** 이 양식에서 섹션을 놓는 순서 */
  order: ('summary' | 'bullets' | 'letters' | 'questions')[]
}

const DATE_FORMAT: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'long', day: 'numeric' }

export function buildExportDoc(
  result: ResumeResult,
  letters: string[],
  prompts: CoverPrompt[],
  style: TemplateStyle,
  memos: Record<number, string> = {},
  includeMemos = false,
): ExportDoc {
  const meta = styleMeta(style)
  const today = new Date().toLocaleDateString('ko-KR', DATE_FORMAT)
  const subtitleParts = [result.profile.jobTitle || '지원 직무']
  if (result.profile.company) subtitleParts.push(result.profile.company)
  const metaParts = [result.profile.careerLevel, result.profile.tone, meta.name].filter(Boolean)
  return {
    style,
    styleName: meta.name,
    title: '이력서 · 자기소개서',
    subtitle: subtitleParts.join(' · '),
    meta: metaParts.join(' · '),
    date: today,
    summary: result.summary
      ? { headline: result.summary.headline, strengths: result.summary.strengths }
      : null,
    bullets: result.bullets.map((item) => item.polished).filter(Boolean),
    letters: result.coverLetter.map((item, index) => ({
      title: item.title,
      body: letters[index] ?? item.body,
      targetChars: targetForTitle(prompts, item.title),
    })),
    questions: result.questions.map((item, index) => ({
      question: item.question,
      tip: item.tip,
      memo: (memos[index] ?? '').trim(),
    })),
    includeMemos,
    heads: headingsFor(style),
    order:
      style === 'potential'
        ? ['letters', 'summary', 'bullets', 'questions']
        : ['summary', 'bullets', 'letters', 'questions'],
  }
}

export function exportFileName(doc: ExportDoc, ext: string): string {
  const job = safeFileName(doc.subtitle.split(' · ')[0], '지원자')
  const company = doc.subtitle.split(' · ')[1]
  const base = company ? `${job}_${safeFileName(company)}` : job
  return `${base}_이력서자소서_${stamp()}.${ext}`
}

/** 텍스트·마크다운·복사가 함께 쓰는 줄 목록(양식 순서 그대로). */
export function exportLines(doc: ExportDoc): string[] {
  const lines: string[] = []
  const push = (...items: string[]) => {
    for (const item of items) lines.push(item)
  }

  push(doc.title)
  push(doc.subtitle)
  push(doc.meta, doc.date, '')

  for (const key of doc.order) {
    if (key === 'summary' && doc.summary) {
      push(`[${doc.heads.summary}]`)
      push(doc.summary.headline, '')
      if (doc.summary.strengths.length) {
        push(`[${doc.heads.strengths}]`)
        doc.summary.strengths.forEach((item, index) => push(`${index + 1}. ${item}`))
        push('')
      }
    }
    if (key === 'bullets' && doc.bullets.length) {
      push(`[${doc.heads.bullets}]`)
      doc.bullets.forEach((item, index) => push(`${index + 1}. ${item}`))
      push('')
    }
    if (key === 'letters' && doc.letters.length) {
      push(`[${doc.heads.letters}]`)
      for (const letter of doc.letters) {
        push(`${letter.title}${letter.targetChars ? ` (${letter.targetChars}자)` : ''}`)
        push(letter.body, '')
      }
    }
    if (key === 'questions' && doc.questions.length) {
      push(`[${doc.heads.questions}]`)
      doc.questions.forEach((item, index) => {
        push(`${index + 1}. ${item.question}`)
        if (item.tip) push(`   답변 팁: ${item.tip}`)
        if (doc.includeMemos && item.memo) push(`   내 답변 메모: ${item.memo.replace(/\n/g, ' / ')}`)
      })
      push('')
    }
  }
  return trimBlank(lines)
}

function trimBlank(lines: string[]): string[] {
  const out = [...lines]
  while (out.length && out[out.length - 1].trim() === '') out.pop()
  return out
}

export function exportPlainText(doc: ExportDoc): string {
  return exportLines(doc).join('\n')
}

export function exportMarkdown(doc: ExportDoc): string {
  const out: string[] = [`# ${doc.title}`, '', `**${doc.subtitle}**`, '', `${doc.meta} · ${doc.date}`, '']
  for (const key of doc.order) {
    if (key === 'summary' && doc.summary) {
      out.push(`## ${doc.heads.summary}`, '', doc.summary.headline, '')
      if (doc.summary.strengths.length) {
        out.push(`### ${doc.heads.strengths}`, '')
        doc.summary.strengths.forEach((item) => out.push(`- ${item}`))
        out.push('')
      }
    }
    if (key === 'bullets' && doc.bullets.length) {
      out.push(`## ${doc.heads.bullets}`, '')
      doc.bullets.forEach((item) => out.push(`- ${item}`))
      out.push('')
    }
    if (key === 'letters' && doc.letters.length) {
      out.push(`## ${doc.heads.letters}`, '')
      for (const letter of doc.letters) {
        out.push(
          `### ${letter.title}${letter.targetChars ? ` (${letter.targetChars}자)` : ''}`,
          '',
          letter.body
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean)
            .join('\n\n'),
          '',
        )
      }
    }
    if (key === 'questions' && doc.questions.length) {
      out.push(`## ${doc.heads.questions}`, '')
      doc.questions.forEach((item, index) => {
        out.push(`${index + 1}. **${item.question}**`)
        if (item.tip) out.push(`   - 답변 팁: ${item.tip}`)
        if (doc.includeMemos && item.memo) out.push(`   - 내 답변 메모: ${item.memo.replace(/\n/g, ' / ')}`)
        out.push('')
      })
    }
  }
  return out.join('\n').trim() + '\n'
}
