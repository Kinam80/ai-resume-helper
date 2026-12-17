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
export const DEFAULT_TARGET = 500

/** 권장 길이 대비 상태 — 화면에 보여 주는 250~500자 기준과 정확히 맞춘다. */
export function lengthStatus(count: number): 'short' | 'good' | 'long' {
  if (count < RECOMMENDED_MIN) return 'short'
  if (count > RECOMMENDED_MAX) return 'long'
  return 'good'
}

/**
 * 목표 글자 수 대비 상태 — 회사가 정한 목표(300·500·700·1000자)의 ±10%를 '맞음'으로 본다.
 * 목표가 없으면 v1.0.0 과 같이 250~500자를 기준으로 한다.
 */
export function gaugeStatus(count: number, target?: number): 'short' | 'good' | 'long' {
  if (!target || target < 50) return lengthStatus(count)
  if (count < Math.round(target * 0.9)) return 'short'
  if (count > Math.round(target * 1.1)) return 'long'
  return 'good'
}

/** 게이지 바 채움 비율(0~100). 목표의 100%를 넘어도 가득 찬 채로 둔다. */
export function gaugePercent(count: number, target?: number): number {
  const limit = target && target >= 50 ? target : RECOMMENDED_MAX
  return Math.max(0, Math.min(100, Math.round((count / limit) * 100)))
}
