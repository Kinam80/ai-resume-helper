import type { CoverPrompt, TemplateStyle } from '../types'

/** 목표 글자 수 선택지 — 회사마다 요구가 달라 네 가지를 칩으로 준다. */
export const TARGET_CHARS_CHOICES = [300, 500, 700, 1000] as const
export const DEFAULT_TARGET_CHARS = 500
export const MAX_PROMPTS = 6

/** 자주 나오는 자소서 문항 — 원클릭 프리셋 칩 */
export const PROMPT_PRESETS: { title: string; targetChars: number }[] = [
  { title: '성장 과정', targetChars: 700 },
  { title: '지원동기', targetChars: 500 },
  { title: '직무역량', targetChars: 500 },
  { title: '입사 후 포부', targetChars: 500 },
  { title: '실패·극복 경험', targetChars: 700 },
  { title: '협업·갈등 해결', targetChars: 700 },
  { title: '성격의 장단점', targetChars: 500 },
  { title: '10년 후 포부', targetChars: 500 },
]

let seq = 0
/** 문항 id — 화면에서 순서를 바꿔도 React key 가 흔들리지 않게. */
export function promptId(): string {
  seq += 1
  return `p${Date.now().toString(36)}${seq.toString(36)}`
}

export function makePrompt(title = '', targetChars = DEFAULT_TARGET_CHARS): CoverPrompt {
  return { id: promptId(), title, targetChars }
}

/** 기본 3문항 — 회사별 문항을 손대지 않으면 v1.0.0 과 똑같이 동작한다. */
export function defaultPrompts(): CoverPrompt[] {
  return [
    makePrompt('지원동기', 500),
    makePrompt('직무역량', 500),
    makePrompt('입사 후 포부', 500),
  ]
}

/** 서버로 보낼 모양 — 빈 제목은 버리고, 제목은 40자·목표는 200~1200자로 맞춘다. */
export function promptsForServer(prompts: CoverPrompt[]): { title: string; target_chars: number }[] {
  return prompts
    .map((item) => ({
      title: item.title.trim().slice(0, 40),
      target_chars: Math.max(200, Math.min(1200, Math.round(item.targetChars) || DEFAULT_TARGET_CHARS)),
    }))
    .filter((item) => item.title)
    .slice(0, MAX_PROMPTS)
}

/** 문항 제목으로 그 문항의 목표 글자 수를 찾는다(올린 양식·내보내기에서 쓴다). */
export function targetForTitle(prompts: CoverPrompt[], title: string): number | undefined {
  const key = title.replace(/\s/g, '')
  const found = prompts.find((item) => item.title.replace(/\s/g, '') === key)
  return found?.targetChars
}

export interface StyleMeta {
  id: TemplateStyle
  name: string
  short: string
  description: string
  /** 이력서·자소서 머리말 아래 한 줄 */
  lead: string
  /** 이 양식에서 문항(자소서)을 어디에 둘지 */
  letterFirst: boolean
  /** 핵심 역량을 성과 불릿처럼 앞세울지 */
  strengthsFirst: boolean
}

export const STYLES: StyleMeta[] = [
  {
    id: 'standard',
    name: '표준 기본형',
    short: '표준',
    description: '일반 기업 제출용 — 소개 → 경력 → 자소서 → 면접 순서의 깔끔한 기본 구성',
    lead: '한 줄 소개 · 경력 · 자기소개서 · 면접 예상 질문',
    letterFirst: false,
    strengthsFirst: false,
  },
  {
    id: 'achievement',
    name: '경력직 성과 강조형',
    short: '성과',
    description: '핵심 역량과 숫자 성과를 맨 위에 — 경력직·경력 전환 지원용',
    lead: '핵심 성과 요약을 앞세운 경력직용 구성',
    letterFirst: false,
    strengthsFirst: true,
  },
  {
    id: 'potential',
    name: '신입·인턴 잠재력형',
    short: '잠재력',
    description: '지원동기와 성장 가능성, 면접 포인트 중심 — 신입·인턴 지원용',
    lead: '지원동기와 성장 가능성을 앞세운 신입용 구성',
    letterFirst: true,
    strengthsFirst: false,
  },
]

export function styleMeta(style: TemplateStyle): StyleMeta {
  return STYLES.find((item) => item.id === style) ?? STYLES[0]
}

/** 양식별 섹션 제목 — docx·xlsx·인쇄 화면이 같은 제목을 쓴다. */
export function headingsFor(style: TemplateStyle): {
  summary: string
  strengths: string
  bullets: string
  letters: string
  questions: string
} {
  if (style === 'achievement') {
    return {
      summary: '한 줄 소개',
      strengths: '핵심 역량 · 주요 성과',
      bullets: '성과 하이라이트',
      letters: '자기소개서',
      questions: '면접 예상 질문',
    }
  }
  if (style === 'potential') {
    return {
      summary: '한 줄 소개',
      strengths: '핵심 역량',
      bullets: '성장 과정과 경험',
      letters: '자기소개서',
      questions: '면접 포인트',
    }
  }
  return {
    summary: '한 줄 소개',
    strengths: '핵심 역량',
    bullets: '경력 및 주요 활동',
    letters: '자기소개서',
    questions: '면접 예상 질문',
  }
}
