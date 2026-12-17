/** 화면과 서버가 함께 쓰는 버전 — 서버 `/api/resume/health` 의 version 과 맞춘다. */
export const VERSION = '1.1.0'

export type CareerLevel = '신입' | '경력'
export type Tone = '깔끔' | '성과중심' | '진솔'
export type Mode = 'all' | 'summary' | 'bullets' | 'cover_letter' | 'interview'

/** 출력 양식 — 표준 기본형 / 경력직 성과 강조형 / 신입·인턴 잠재력형 */
export type TemplateStyle = 'standard' | 'achievement' | 'potential'

/** 원클릭 다듬기 */
export type RefineKind = 'shorter' | 'specific' | 'tone'

export interface FormState {
  jobTitle: string
  company: string
  careerLevel: CareerLevel
  tone: Tone
  experience: string
}

/** 회사별 자소서 문항 — 제목과 목표 글자 수(공백 포함) */
export interface CoverPrompt {
  id: string
  title: string
  targetChars: number
}

export interface Summary {
  headline: string
  strengths: string[]
}

export interface Bullet {
  original: string
  polished: string
}

export interface CoverLetter {
  title: string
  body: string
}

export interface InterviewQuestion {
  question: string
  tip: string
}

export interface ResumeResult {
  summary: Summary | null
  bullets: Bullet[]
  coverLetter: CoverLetter[]
  questions: InterviewQuestion[]
  profile: {
    jobTitle: string
    company: string
    careerLevel: string
    tone: string
  }
  source: string
  model: string
  elapsedMs: number
  missing: string[]
  /** 입력에 없던 숫자 — AI가 지어낸 실적일 수 있어 화면에서 경고한다. */
  unverifiedNumbers: string[]
}

export interface GeneratePayload {
  job_title: string
  company: string
  career_level: CareerLevel
  tone: Tone
  experience: string
  mode: Mode
  cover_letter_prompts?: { title: string; target_chars: number }[]
}

import type { TemplateSlot } from './lib/template/types'

/** 올려 둔 원본 양식(.xlsx/.docx) — 브라우저 메모리에만 있고 서버로 보내지 않는다. */
export interface UploadedTemplate {
  name: string
  kind: 'xlsx' | 'docx'
  bytes: ArrayBuffer
  /** 양식에서 찾은 자동 채움 표시({{태그}} 또는 항목명 칸) */
  slots: TemplateSlot[]
  /** 양식에서 읽은 글자 수 — '내 경험' 칸 채우기에 쓴다 */
  textLength: number
  /** 양식에서 문항처럼 보이는 제목을 찾았는지 */
  detectedQuestions: string[]
}

/** 임시 저장된 작업 한 건(이 브라우저 localStorage 에만) */
export interface HistoryEntry {
  id: string
  savedAt: number
  form: FormState
  prompts: CoverPrompt[]
  style: TemplateStyle
  result: ResumeResult | null
  letters: string[]
  memos: Record<number, string>
  includeMemos: boolean
}
