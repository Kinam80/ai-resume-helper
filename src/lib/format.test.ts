import { describe, expect, it, vi } from 'vitest'
import type { ResumeResult } from '../types'
import { bulletsText, copyText, fullText, lettersText, objectParticle, questionsText, summaryText } from './format'

const RESULT: ResumeResult = {
  summary: { headline: '결제 안정성을 증명한 개발자', strengths: ['결제 안정화', '장애 대응', '지표 관리'] },
  bullets: [{ original: '결제 서버 3년 운영', polished: '결제 서버 3년 운영하며 장애 확인 시간을 3분으로 단축' }],
  coverLetter: [{ title: '지원동기', body: '결제 실패 한 건이 고객 이탈로 이어진다는 걸 배웠습니다.' }],
  questions: [{ question: '결제 실패를 줄인 과정은?', tip: 'STAR 구조로 답합니다.' }],
  profile: { jobTitle: '백엔드 개발자', company: '네이버', careerLevel: '경력', tone: '성과중심' },
  source: 'gemini',
  model: 'gemini-2.5-flash',
  elapsedMs: 21000,
  missing: [],
  unverifiedNumbers: [],
}

describe('복사용 글 만들기', () => {
  it('한 줄 요약과 핵심 역량', () => {
    const text = summaryText(RESULT)
    expect(text).toContain('결제 안정성을 증명한 개발자')
    expect(text).toContain('1. 결제 안정화')
    expect(text).toContain('3. 지표 관리')
  })

  it('경력 문장은 원문 요약을 함께 남긴다', () => {
    expect(bulletsText(RESULT)).toContain('(원문 요약: 결제 서버 3년 운영)')
  })

  it('자소서는 제목과 본문', () => {
    expect(lettersText(RESULT)).toBe('[지원동기]\n결제 실패 한 건이 고객 이탈로 이어진다는 걸 배웠습니다.')
  })

  it('면접 질문은 번호와 답변 팁', () => {
    const text = questionsText(RESULT)
    expect(text).toContain('1. 결제 실패를 줄인 과정은?')
    expect(text).toContain('답변 팁: STAR 구조로 답합니다.')
  })

  it('전체 복사는 네 항목을 순서대로 담는다', () => {
    const text = fullText(RESULT)
    expect(text).toContain('백엔드 개발자 · 네이버 (경력)')
    expect(text.indexOf('[한 줄 요약]')).toBeLessThan(text.indexOf('[경력 문장]'))
    expect(text.indexOf('[경력 문장]')).toBeLessThan(text.indexOf('[자기소개서]'))
    expect(text.indexOf('[자기소개서]')).toBeLessThan(text.indexOf('[면접 예상 질문]'))
  })

  it('편집한 자소서 본문을 그대로 쓴다', () => {
    const edited = fullText({ ...RESULT, coverLetter: [{ ...RESULT.coverLetter[0], body: '내가 고친 문장입니다.' }] })
    expect(edited).toContain('내가 고친 문장입니다.')
  })

  it('목적격 조사는 받침에 맞춰 붙는다', () => {
    expect(objectParticle('전체 내용')).toBe('을')
    expect(objectParticle('직무역량')).toBe('을')
    expect(objectParticle('자기소개서')).toBe('를')
    expect(objectParticle('이력서 한 줄 요약 & 핵심 역량')).toBe('을')
    expect(objectParticle('3')).toBe('을')
    expect(objectParticle('2')).toBe('를')
    expect(objectParticle('')).toBe('을(를)')
  })

  it('빈 글은 복사하지 않는다', async () => {
    const writeText = vi.fn()
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    expect(await copyText('   ')).toBe(false)
    expect(writeText).not.toHaveBeenCalled()
  })

  it('클립보드 API 가 있으면 writeText 로 복사한다', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    expect(await copyText('복사할 글')).toBe(true)
    expect(writeText).toHaveBeenCalledWith('복사할 글')
  })

  it('클립보드가 막히면 옛 방식으로 한 번 더 시도한다', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: () => Promise.reject(new Error('denied')),
      },
      configurable: true,
    })
    document.execCommand = vi.fn().mockReturnValue(true) as never
    expect(await copyText('폴백 글')).toBe(true)
    expect(document.execCommand).toHaveBeenCalledWith('copy')
  })
})
