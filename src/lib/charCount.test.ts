import { describe, expect, it } from 'vitest'
import { countWithSpaces, countWithoutSpaces, lengthStatus } from './charCount'

describe('글자 수', () => {
  it('공백 포함은 띄어쓰기·줄바꿈을 모두 센다', () => {
    expect(countWithSpaces('안녕 하세요')).toBe(6)
    expect(countWithSpaces('첫 줄\n둘째 줄')).toBe(8)
  })

  it('공백 제외는 띄어쓰기와 줄바꿈을 빼고 센다', () => {
    expect(countWithoutSpaces('안녕 하세요')).toBe(5)
    expect(countWithoutSpaces('  가 나  다  ')).toBe(3)
  })

  it('이모지도 한 글자로 센다', () => {
    expect(countWithSpaces('좋아요👍')).toBe(4)
    expect(countWithoutSpaces('좋아요 👍')).toBe(4)
  })

  it('빈 값은 0', () => {
    expect(countWithSpaces('')).toBe(0)
    expect(countWithoutSpaces('')).toBe(0)
  })

  it('권장 길이 상태는 화면의 250~500자 기준과 같다', () => {
    expect(lengthStatus(10)).toBe('short')
    expect(lengthStatus(172)).toBe('short')
    expect(lengthStatus(249)).toBe('short')
    expect(lengthStatus(250)).toBe('good')
    expect(lengthStatus(300)).toBe('good')
    expect(lengthStatus(500)).toBe('good')
    expect(lengthStatus(501)).toBe('long')
    expect(lengthStatus(900)).toBe('long')
  })
})
