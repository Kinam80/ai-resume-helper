/** 화면과 서버가 함께 쓰는 버전 — 서버 `/api/resume/health` 의 version 과 맞춘다. */
export const VERSION = '1.0.0'

export type CareerLevel = '신입' | '경력'
export type Tone = '깔끔' | '성과중심' | '진솔'
export type Mode = 'all' | 'summary' | 'bullets' | 'cover_letter' | 'interview'

export interface FormState {
  jobTitle: string
  company: string
  careerLevel: CareerLevel
  tone: Tone
  experience: string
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
}
