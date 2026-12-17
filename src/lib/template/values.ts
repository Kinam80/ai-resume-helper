import type { CoverPrompt, ResumeResult } from '../../types'
import { countWithSpaces } from '../charCount'

/**
 * 양식 채우기 값 — 올린 .xlsx/.docx 의 `{{태그}}` 나 항목명 칸에 넣을 글.
 * 화면에 보여 줄 이름(label)과, 양식에서 그 칸을 찾을 때 쓰는 별칭(keys)을 함께 둔다.
 */
export interface FillValue {
  label: string
  text: string
  keys: string[]
}

const BRACKET_GROUP = /[([{（【][^)\]}"'）】]*[)\]}"'）】]/g
const NUMBER_PREFIX = /^\s*(?:\d{1,2}\s*[.)]|[①-⑩]|[-•·*])\s*/

/** 양식의 항목명을 비교 가능한 모양으로 — 공백·기호·(500자) 표기·번호를 걷어 낸다. */
export function normalizeLabel(text: string): string {
  let value = String(text ?? '')
  value = value.replace(/\{\{|\}\}/g, ' ')
  value = value.replace(BRACKET_GROUP, ' ')
  value = value.replace(NUMBER_PREFIX, '')
  return value.toLowerCase().replace(/[^0-9a-z가-힣]/g, '')
}

/** 자소서 제목에서 흔한 꼬리말을 떼고 비교한다(예: '지원동기 및 포부'). */
function titleVariants(title: string): string[] {
  const base = normalizeLabel(title)
  const out = new Set<string>([base])
  const suffixes = ['작성', '내용', '기재', '입력', '란', '문항', '질문', '서술', '기술']
  for (const suffix of suffixes) {
    if (base.endsWith(suffix) && base.length > suffix.length + 1) out.add(base.slice(0, -suffix.length))
  }
  return [...out]
}

function findLetter(
  result: ResumeResult,
  letters: string[],
  candidates: string[],
  indexFallback?: number,
): { title: string; body: string } | undefined {
  const wanted = candidates.map(normalizeLabel).filter(Boolean)
  for (let i = 0; i < result.coverLetter.length; i += 1) {
    const item = result.coverLetter[i]
    const title = normalizeLabel(item.title)
    if (wanted.some((key) => title === key || title.includes(key) || key.includes(title))) {
      return { title: item.title, body: letters[i] ?? item.body }
    }
  }
  if (typeof indexFallback === 'number' && result.coverLetter[indexFallback]) {
    const item = result.coverLetter[indexFallback]
    return { title: item.title, body: letters[indexFallback] ?? item.body }
  }
  return undefined
}

/** 채울 값 묶음 — 순서가 곧 우선순위(구체적인 문항이 일반 항목보다 먼저 잡힌다). */
export function buildFillValues(result: ResumeResult, letters: string[], _prompts: CoverPrompt[] = []): FillValue[] {
  const values: FillValue[] = []
  const today = new Date().toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' })

  const summary = result.summary
  const strengths = summary?.strengths ?? []

  // ── 자소서 문항(가장 구체적) — 제목 그대로 찾는다.
  result.coverLetter.forEach((item, index) => {
    const body = letters[index] ?? item.body
    if (!body?.trim()) return
    values.push({
      label: item.title,
      text: body.trim(),
      keys: titleVariants(item.title),
    })
  })

  // ── 자주 쓰는 자소서 항목 이름 → 실제 문항으로 이어 준다.
  const aliases: { label: string; keys: string[]; candidates: string[]; fallback?: number }[] = [
    { label: '지원동기', keys: ['지원동기', '지원동기및포부', '지원계기', '지원한이유'], candidates: ['지원동기', '지원 계기'], fallback: 0 },
    { label: '직무역량', keys: ['직무역량', '직무관련역량', '업무역량', '보유역량', '직무능력'], candidates: ['직무역량', '직무 역량'], fallback: 1 },
    { label: '입사 후 포부', keys: ['입사후포부', '입사후계획', '입사후각오', '포부', '향후계획'], candidates: ['입사 후 포부', '포부'], fallback: 2 },
  ]
  for (const alias of aliases) {
    const letter = findLetter(result, letters, alias.candidates, alias.fallback)
    if (!letter?.body?.trim()) continue
    if (values.some((item) => item.keys.includes(normalizeLabel(alias.label)))) continue
    values.push({ label: alias.label, text: letter.body.trim(), keys: alias.keys.map(normalizeLabel) })
  }

  // ── 프리셋 문항 이름은 그 문항이 있을 때만 채운다(없는 칸을 엉뚱한 글로 채우지 않는다).
  const presets = [
    { label: '성장 과정', keys: ['성장과정', '성장배경', '성장스토리'] },
    { label: '실패·극복 경험', keys: ['실패극복경험', '실패경험', '극복경험', '실패와극복', '실패및극복'] },
    { label: '협업·갈등 해결', keys: ['협업갈등해결', '협업경험', '갈등해결', '갈등해결경험', '협업'] },
    { label: '성격의 장단점', keys: ['성격의장단점', '성격장단점', '장단점'] },
    { label: '10년 후 포부', keys: ['10년후포부', '10년후', '장기포부', '향후10년'] },
  ]
  for (const preset of presets) {
    if (values.some((item) => item.keys.includes(normalizeLabel(preset.label)))) continue
    const letter = findLetter(result, letters, [preset.label])
    if (!letter?.body?.trim()) continue
    values.push({ label: preset.label, text: letter.body.trim(), keys: preset.keys.map(normalizeLabel) })
  }

  // ── 요약·역량·경력·면접
  if (summary?.headline) {
    values.push({ label: '한 줄 요약', text: summary.headline, keys: ['한줄요약', '한줄소개', '요약', '소개', '핵심요약', '지원자소개'] })
  }
  if (strengths.length) {
    values.push({
      label: '핵심역량',
      text: strengths.map((item) => `· ${item}`).join('\n'),
      keys: ['핵심역량', '보유역량', '역량', '주요역량', '핵심강점', '강점'],
    })
  }
  if (result.bullets.length) {
    values.push({
      label: '경력 문장',
      text: result.bullets.map((item, index) => `${index + 1}. ${item.polished}`).join('\n'),
      keys: ['경력', '경력사항', '주요경력', '경험', '주요활동', '경력및주요활동', '주요경험', '업무경력'],
    })
  }
  if (result.coverLetter.length) {
    values.push({
      label: '자기소개서 전체',
      text: result.coverLetter
        .map((item, index) => `[${item.title}]\n${letters[index] ?? item.body}`)
        .join('\n\n'),
      keys: ['자기소개서', '자소서', '자기소개', '자소서전체', '자기소개서전체'],
    })
  }
  if (result.questions.length) {
    values.push({
      label: '면접 예상 질문',
      text: result.questions.map((item, index) => `${index + 1}. ${item.question}`).join('\n'),
      keys: ['면접질문', '예상질문', '면접예상질문', '면접', '질문'],
    })
  }

  // ── 머리 정보
  values.push({
    label: '지원 직무',
    text: result.profile.jobTitle || '',
    keys: ['지원직무', '직무', '지원분야', '직무명'],
  })
  values.push({
    label: '희망 회사',
    text: result.profile.company || '',
    keys: ['희망회사', '회사', '지원회사', '회사명', '지원기업'],
  })
  values.push({
    label: '경력 구분',
    text: result.profile.careerLevel || '',
    keys: ['경력구분', '신입경력', '경력여부'],
  })
  values.push({ label: '작성일', text: today, keys: ['작성일', '날짜', '오늘날짜', '작성날짜'] })

  // 빈 값은 채우지 않는다(칸을 지우지 않게).
  return values.filter((item) => item.text.trim() && item.keys.length)
}

/** 항목명이 어떤 값과 맞는지 — 정확히 같거나, '지원동기 작성'처럼 꼬리말만 붙은 경우까지. */
export function matchFillValue(name: string, values: FillValue[]): FillValue | undefined {
  const key = normalizeLabel(name)
  if (!key) return undefined
  const exact = values.find((item) => item.keys.includes(key))
  if (exact) return exact
  const tail = key.replace(/(작성|내용|기재|입력|란|서술)$/u, '')
  if (tail !== key) {
    const trimmed = values.find((item) => item.keys.includes(tail))
    if (trimmed) return trimmed
  }
  return undefined
}

/**
 * 결과가 아직 없어도 '이 양식에 채울 칸이 있는지'를 알아보기 위한 이름 목록.
 * 여기 있는 이름이 양식에 있으면 화면에 "채울 칸 N개를 찾았습니다"라고 알려 준다.
 */
export const KNOWN_LABELS: { label: string; keys: string[] }[] = [
  { label: '한 줄 요약', keys: ['한줄요약', '한줄소개', '요약', '소개', '핵심요약', '지원자소개'] },
  { label: '핵심역량', keys: ['핵심역량', '보유역량', '역량', '주요역량', '핵심강점', '강점'] },
  { label: '경력 문장', keys: ['경력', '경력사항', '주요경력', '경험', '주요활동', '경력및주요활동', '주요경험', '업무경력'] },
  { label: '자기소개서', keys: ['자기소개서', '자소서', '자기소개', '자소서전체', '자기소개서전체'] },
  { label: '지원동기', keys: ['지원동기', '지원계기', '지원한이유'] },
  { label: '직무역량', keys: ['직무역량', '직무관련역량', '업무역량', '직무능력'] },
  { label: '입사 후 포부', keys: ['입사후포부', '입사후계획', '입사후각오', '포부', '향후계획'] },
  { label: '성장 과정', keys: ['성장과정', '성장배경', '성장스토리'] },
  { label: '실패·극복 경험', keys: ['실패극복경험', '실패경험', '극복경험', '실패와극복', '실패및극복'] },
  { label: '협업·갈등 해결', keys: ['협업갈등해결', '협업경험', '갈등해결', '갈등해결경험', '협업'] },
  { label: '성격의 장단점', keys: ['성격의장단점', '성격장단점', '장단점'] },
  { label: '10년 후 포부', keys: ['10년후포부', '10년후', '장기포부', '향후10년'] },
  { label: '면접 예상 질문', keys: ['면접질문', '예상질문', '면접예상질문', '면접'] },
  { label: '지원 직무', keys: ['지원직무', '직무', '지원분야', '직무명'] },
  { label: '희망 회사', keys: ['희망회사', '회사', '지원회사', '회사명', '지원기업'] },
  { label: '작성일', keys: ['작성일', '날짜', '작성날짜'] },
]

/** 양식에서 찾은 항목명을 화면에 보여 줄 이름으로 바꾼다. */
export function knownLabelName(name: string): string | undefined {
  const key = normalizeLabel(name)
  if (!key) return undefined
  for (const item of KNOWN_LABELS) {
    if (item.keys.some((alias) => normalizeLabel(alias) === key)) return item.label
  }
  return undefined
}

/** 채워진 칸 미리보기용 — 너무 길면 줄인다. */
export function briefText(text: string, limit = 46): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  return countWithSpaces(flat) > limit ? `${Array.from(flat).slice(0, limit).join('')}…` : flat
}
