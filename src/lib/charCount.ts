/** 글자 수 세기 — 지원서마다 기준이 달라 공백 포함·제외를 함께 보여 준다. */

/** 공백 포함 글자 수(이모지·서로게이트 문자도 1자). */
export function countWithSpaces(text: string): number {
  return Array.from(text ?? '').length
}

/** 공백 제외 글자 수(줄바꿈·탭도 공백으로 본다). */
export function countWithoutSpaces(text: string): number {
  return Array.from((text ?? '').replace(/\s/g, '')).length
}

/** 자소서 항목 권장 길이 — 화면 힌트용(강제하지 않는다). */
export const RECOMMENDED_MIN = 250
export const RECOMMENDED_MAX = 500

/** 권장 길이 대비 상태 — 화면에 보여 주는 250~500자 기준과 정확히 맞춘다. */
export function lengthStatus(count: number): 'short' | 'good' | 'long' {
  if (count < RECOMMENDED_MIN) return 'short'
  if (count > RECOMMENDED_MAX) return 'long'
  return 'good'
}
