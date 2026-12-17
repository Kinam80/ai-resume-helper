import type { CoverPrompt } from '../../types'
import type { ResumeResult } from '../../types'
import { inspectDocx, MAX_TEMPLATE_BYTES } from './docx'
import { inspectXlsx } from './xlsx'
import { fillDocx } from './docx'
import { fillXlsx } from './xlsx'
import type { FillResult, InspectResult } from './types'
import { buildFillValues } from './values'

export type UploadKind = 'txt' | 'md' | 'docx' | 'xlsx'

export interface ImportedFile extends InspectResult {
  kind: UploadKind
  name: string
  bytes?: ArrayBuffer
  size: number
}

export function kindOf(name: string): UploadKind | null {
  const lower = name.toLowerCase()
  if (lower.endsWith('.txt')) return 'txt'
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) return 'md'
  if (lower.endsWith('.docx')) return 'docx'
  if (lower.endsWith('.xlsx')) return 'xlsx'
  return null
}

/** jsdom·구형 브라우저에는 Blob.arrayBuffer() 가 없다 — FileReader 로 대신 읽는다. */
function readArrayBuffer(file: File): Promise<ArrayBuffer> {
  if (typeof file.arrayBuffer === 'function') return file.arrayBuffer()
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('파일을 읽지 못했습니다.'))
    reader.onload = () => resolve(reader.result as ArrayBuffer)
    reader.readAsArrayBuffer(file)
  })
}

function readText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('파일을 읽지 못했습니다.'))
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.readAsText(file, 'utf-8')
  })
}

/**
 * 올린 파일을 브라우저 안에서만 읽는다(서버로 보내지 않는다).
 * .txt/.md 는 글만, .docx/.xlsx 는 글 + 채울 칸(태그/항목명)까지 찾아 준다.
 */
export async function inspectFile(file: File): Promise<ImportedFile> {
  const kind = kindOf(file.name)
  const base: ImportedFile = {
    kind: kind ?? 'txt',
    name: file.name,
    size: file.size,
    text: '',
    slots: [],
    detectedQuestions: [],
  }
  if (!kind) {
    return {
      ...base,
      error: '지원하지 않는 파일입니다. .docx, .xlsx, .txt, .md 파일을 올려 주세요. (구형 .doc/.xls 는 저장할 때 새 형식으로 바꿔 주세요)',
    }
  }
  if (file.size > MAX_TEMPLATE_BYTES) {
    return { ...base, error: '파일이 너무 큽니다(12MB 이하). 이력서·자소서 양식은 보통 1MB 안쪽입니다.' }
  }

  if (kind === 'txt' || kind === 'md') {
    try {
      const text = await readText(file)
      return { ...base, text, detectedQuestions: detectFromText(text) }
    } catch (error) {
      return { ...base, error: error instanceof Error ? error.message : '텍스트를 읽지 못했습니다.' }
    }
  }

  const bytes = await readArrayBuffer(file)
  const inspected = kind === 'docx' ? await inspectDocx(bytes) : await inspectXlsx(bytes)
  return { ...base, bytes, ...inspected, detectedQuestions: inspected.detectedQuestions }
}

function detectFromText(text: string): string[] {
  const out: string[] = []
  const lines = String(text ?? '').split('\n')
  for (const raw of lines) {
    const line = raw.trim()
    if (!line || line.length > 34) continue
    const numbered = line.match(/^(?:\d{1,2}\s*[.)]|[①-⑩]|Q\s*\d*[.)]?)\s*(.+)$/i)
    const candidate = (numbered ? numbered[1] : line).replace(/[:：]\s*$/, '').trim()
    if (!candidate || candidate.length < 2 || candidate.length > 24) continue
    if (/[.!?]$/.test(candidate)) continue
    const known = /(지원동기|직무역량|입사\s*후|포부|성장\s*과정|성장\s*배경|실패|극복|협업|갈등|성격|장단점|자기소개|경험|역량|동기|목표)/.test(
      candidate,
    )
    const sectionOnly = /^(핵심역량|역량|경력|경험|요약|한줄요약|면접|질문|자기소개|자기소개서|날짜|회사|직무|지원직무)$/.test(
      candidate.replace(/\s/g, ''),
    )
    if ((numbered || known) && !sectionOnly) {
      if (!out.includes(candidate)) out.push(candidate)
    }
    if (out.length >= 6) break
  }
  return out
}

/** 올려 둔 양식에 AI 결과를 채운다 — 원본 틀·서식을 그대로 두고 글자만 넣는다. */
export async function fillUploadedTemplate(
  template: { kind: 'docx' | 'xlsx'; name: string; bytes: ArrayBuffer },
  result: ResumeResult,
  letters: string[],
  prompts: CoverPrompt[],
): Promise<FillResult> {
  const values = buildFillValues(result, letters, prompts)
  if (!values.length) throw new Error('채울 내용이 없습니다. 먼저 초안을 만들어 주세요.')
  return template.kind === 'docx'
    ? fillDocx(template.bytes, values, template.name)
    : fillXlsx(template.bytes, values, template.name)
}
