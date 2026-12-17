import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'
import { countWithSpaces, countWithoutSpaces } from './lib/charCount'

const LETTER_BODY = '결제 실패 한 건이 고객 이탈로 이어진다는 걸 현장에서 배웠습니다.'

const SERVER_BODY = {
  ok: true,
  version: '1.0.0',
  mode: 'all',
  source: 'gemini',
  engine: 'Gemini',
  model: 'gemini-2.5-flash',
  fallback: false,
  elapsed_ms: 21500,
  profile: { job_title: '백엔드 개발자', company: '네이버', career_level: '경력', tone: '성과중심' },
  missing: [],
  unverified_numbers: [],
  summary: {
    headline: '결제 안정성을 숫자로 증명해 온 백엔드 개발자',
    strengths: ['결제 API 안정화', '장애 대응 자동화', '운영 지표 관리'],
  },
  polished_bullets: [
    { original: '결제 서버 3년 운영', polished: '쇼핑몰 결제 서버 3년 운영하며 일 200건 실패 알림을 재시도 로직으로 흡수' },
    { original: '장애 확인 시간 단축', polished: '알림 묶음 도입으로 장애 확인 시간을 30분에서 3분으로 단축' },
  ],
  cover_letter: [
    { title: '지원동기', body: LETTER_BODY },
    { title: '직무역량', body: '재시도 로직과 알림 묶음을 직접 설계해 장애 확인 시간을 3분으로 줄였습니다.' },
    { title: '입사 후 포부', body: '결제 안정성을 지표로 관리하는 문화를 만드는 데 기여하겠습니다.' },
  ],
  interview_questions: [
    { question: '결제 실패를 줄인 과정을 설명해 주세요.', tip: '문제-원인-조치-결과 순서로 30분→3분 수치를 넣어 답합니다.' },
    { question: '재시도 로직의 부작용은 없었나요?', tip: '중복 결제 위험과 멱등키 설계를 함께 설명합니다.' },
    { question: '장애 대응 자동화를 어떻게 확장할 건가요?', tip: '알림 피로도를 낮춘 경험과 연결합니다.' },
    { question: '가장 어려웠던 장애는 무엇이었나요?', tip: '원인 파악에 걸린 시간과 배운 점을 말합니다.' },
    { question: '왜 우리 회사의 결제 시스템인가요?', tip: '지원 회사의 결제 규모를 조사해 연결합니다.' },
  ],
}

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  }
}

/** 화면 UI 영역만 조회한다 — 인쇄용 문서(.print-sheet)에도 같은 글이 들어 있어서다. */
function ui() {
  const root = document.querySelector('.app-shell') as HTMLElement
  return within(root)
}

let fetchMock: ReturnType<typeof vi.fn>
let writeText: ReturnType<typeof vi.fn>

/** userEvent 는 setup() 때 navigator.clipboard 를 자기 스텁으로 갈아 끼운다 — 그 뒤에 우리 mock 을 꽂는다. */
function setupUser() {
  const user = userEvent.setup()
  writeText = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  return user
}

beforeEach(() => {
  window.localStorage.clear()
  fetchMock = vi.fn().mockResolvedValue(jsonResponse(SERVER_BODY))
  vi.stubGlobal('fetch', fetchMock)
  window.print = vi.fn()
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function fillRequired(user: ReturnType<typeof userEvent.setup>) {
  await user.type(ui().getByPlaceholderText('예) 백엔드 개발자'), '백엔드 개발자')
  await user.type(
    ui().getByPlaceholderText(/했던 일을 편하게 적어 주세요/),
    '쇼핑몰 결제 서버를 3년 운영했습니다. 결제 실패 알림을 줄였습니다.',
  )
}

async function generate(user: ReturnType<typeof userEvent.setup>) {
  await fillRequired(user)
  await user.click(ui().getByRole('button', { name: /이력서·자소서 초안 만들기/ }))
  await ui().findByText('결제 안정성을 숫자로 증명해 온 백엔드 개발자')
}

describe('첫 화면', () => {
  it('개인정보 저장 안 함 배지와 버전 배지를 보여 준다', () => {
    render(<App />)
    expect(ui().getByText('입력한 내용은 서버에 저장되지 않습니다')).toBeInTheDocument()
    expect(ui().getByLabelText('버전 1.1.0')).toBeInTheDocument()
    expect(ui().getByRole('button', { name: /이력서·자소서 초안 만들기/ })).toBeInTheDocument()
  })

  it('예시 채우기 한 번으로 입력칸이 채워진다', async () => {
    const user = setupUser()
    render(<App />)
    await user.click(ui().getByRole('button', { name: /예시 채우기/ }))
    expect(ui().getByDisplayValue('프론트엔드 개발자')).toBeInTheDocument()
    expect((ui().getByPlaceholderText(/했던 일을 편하게 적어 주세요/) as HTMLTextAreaElement).value).toContain('중고 거래 앱')
    // 경력으로 바꾸면 경력 예시가 들어간다.
    await user.click(ui().getByRole('radio', { name: '경력' }))
    await user.click(ui().getByRole('button', { name: /예시 채우기/ }))
    expect(ui().getByDisplayValue('백엔드 개발자')).toBeInTheDocument()
  })
})

describe('입력 검사', () => {
  it('직무가 비면 한국어 안내를 띄우고 요청을 보내지 않는다', async () => {
    const user = setupUser()
    render(<App />)
    await user.click(ui().getByRole('button', { name: /이력서·자소서 초안 만들기/ }))
    expect(ui().getByRole('alert')).toHaveTextContent('지원할 직무를 먼저 적어 주세요')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('경험이 너무 짧으면 안내한다', async () => {
    const user = setupUser()
    render(<App />)
    await user.type(ui().getByPlaceholderText('예) 백엔드 개발자'), '백엔드 개발자')
    await user.type(ui().getByPlaceholderText(/했던 일을 편하게 적어 주세요/), '짧음')
    await user.click(ui().getByRole('button', { name: /이력서·자소서 초안 만들기/ }))
    expect(ui().getByRole('alert')).toHaveTextContent('10자 이상')
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('생성과 결과', () => {
  it('네 항목 카드를 모두 보여 준다', async () => {
    const user = setupUser()
    render(<App />)
    await generate(user)

    expect(ui().getByText('결제 안정성을 숫자로 증명해 온 백엔드 개발자')).toBeInTheDocument()
    expect(ui().getByText('결제 API 안정화')).toBeInTheDocument()
    expect(ui().queryByText('장애 확인 시간 단축')).toBeNull() // 원문 요약만 남는다
    expect(ui().getByText(/원문 요약 · 결제 서버 3년 운영/)).toBeInTheDocument()
    const letterList = document.querySelector('.letter-list') as HTMLElement
    expect(letterList).toBeTruthy()
    expect(letterList.textContent).toContain('지원동기')
    expect(letterList.textContent).toContain('직무역량')
    expect(letterList.textContent).toContain('입사 후 포부')
    expect(ui().getByText('결제 실패를 줄인 과정을 설명해 주세요.')).toBeInTheDocument()
    expect(ui().getByText(/문제-원인-조치-결과 순서로/)).toBeInTheDocument()
  })

  it('요청 본문에 입력값과 mode=all 을 담아 보낸다', async () => {
    const user = setupUser()
    render(<App />)
    await generate(user)

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://api.hancum.com/api/resume/generate')
    const body = JSON.parse(String(init.body))
    expect(body).toMatchObject({ job_title: '백엔드 개발자', career_level: '신입', tone: '성과중심', mode: 'all' })
    expect(body.experience).toContain('결제 서버를 3년')
  })

  it('자소서를 고치면 공백 포함·제외 글자 수가 즉시 바뀐다', async () => {
    const user = setupUser()
    render(<App />)
    await generate(user)

    const area = ui().getByLabelText('지원동기 내용')
    const card = area.closest('.letter') as HTMLElement
    expect(card.textContent).toContain(`공백 포함 ${countWithSpaces(LETTER_BODY)}자`)
    expect(card.textContent).toContain(`공백 제외 ${countWithoutSpaces(LETTER_BODY)}자`)

    await user.clear(area)
    await user.type(area, '가나 다라')
    expect(card.textContent).toContain('공백 포함 5자')
    expect(card.textContent).toContain('공백 제외 4자')
  })

  it('항목 복사 버튼은 그 항목 글만 클립보드로 보낸다', async () => {
    const user = setupUser()
    render(<App />)
    await generate(user)

    const summaryCard = ui().getByText('한 줄 소개 & 핵심 역량').closest('.result-card') as HTMLElement
    await user.click(within(summaryCard).getByRole('button', { name: '복사' }))
    await waitFor(() => expect(writeText).toHaveBeenCalled())
    expect(writeText.mock.calls[0][0]).toContain('결제 안정성을 숫자로 증명해 온 백엔드 개발자')
    expect(writeText.mock.calls[0][0]).toContain('3. 운영 지표 관리')
  })

  it('전체 복사는 네 항목을 함께 보낸다', async () => {
    const user = setupUser()
    render(<App />)
    await generate(user)

    await user.click(ui().getByRole('button', { name: '전체 복사' }))
    await waitFor(() => expect(writeText).toHaveBeenCalled())
    const text = String(writeText.mock.calls[0][0])
    expect(text).toContain('[한 줄 요약]')
    expect(text).toContain('[경력 문장]')
    expect(text).toContain('[자기소개서]')
    expect(text).toContain('[면접 예상 질문]')
  })

  it('인쇄 버튼은 브라우저 인쇄를 부른다', async () => {
    const user = setupUser()
    render(<App />)
    await generate(user)
    await user.click(ui().getByRole('button', { name: '인쇄 / PDF' }))
    expect(window.print).toHaveBeenCalledTimes(1)
  })

  it('인쇄용 문서에는 입력 폼·버튼이 없고 결과만 담긴다', async () => {
    const user = setupUser()
    const { container } = render(<App />)
    await generate(user)
    const sheet = container.querySelector('.print-sheet') as HTMLElement
    expect(sheet).toBeTruthy()
    expect(sheet.textContent).toContain('백엔드 개발자')
    expect(sheet.textContent).toContain('자기소개서')
    expect(sheet.querySelector('button')).toBeNull()
    expect(sheet.querySelector('textarea')).toBeNull()
  })

  it('한 항목만 다시 쓰면 그 카드만 바뀌고 다른 카드는 남는다', async () => {
    const user = setupUser()
    render(<App />)
    await generate(user)

    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        ...SERVER_BODY,
        mode: 'summary',
        summary: { headline: '다시 쓴 한 줄 소개입니다', strengths: ['새 역량 하나'] },
        polished_bullets: undefined,
        cover_letter: undefined,
        interview_questions: undefined,
      }),
    )

    const summaryCard = ui().getByText('한 줄 소개 & 핵심 역량').closest('.result-card') as HTMLElement
    await user.click(within(summaryCard).getByRole('button', { name: '이 항목만 다시' }))

    await ui().findByText('다시 쓴 한 줄 소개입니다')
    expect(ui().getByText('새 역량 하나')).toBeInTheDocument()
    // 다른 카드는 그대로
    expect(document.querySelector('.letter-list')?.textContent).toContain('지원동기')
    expect(ui().getByText('결제 실패를 줄인 과정을 설명해 주세요.')).toBeInTheDocument()

    const body = JSON.parse(String(fetchMock.mock.calls[1][1].body))
    expect(body.mode).toBe('summary')
  })

  it('입력에 없던 수치가 오면 지원서에 쓰기 전에 확인하라고 알려 준다', async () => {
    const user = setupUser()
    const { container } = render(<App />)
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        ...SERVER_BODY,
        unverified_numbers: ['99.9%', '90%'],
        polished_bullets: [
          { original: '결제 서버 3년 운영', polished: '결제 서버 3년 운영, 가용성 99.9% 유지' },
        ],
      }),
    )
    await fillRequired(user)
    await user.click(ui().getByRole('button', { name: /이력서·자소서 초안 만들기/ }))
    const warning = await ui().findByText(/AI가 만들어 낸 숫자일 수 있습니다/)
    expect(warning).toHaveTextContent('입력에 없던 수치가 보입니다')
    expect(warning).toHaveTextContent('99.9%')
    expect(warning).toHaveTextContent('90%')
    expect(warning).toHaveTextContent('실제 수치로')
    // 경고는 지원서 본문(인쇄물)에는 들어가지 않는다.
    const sheet = container.querySelector('.print-sheet') as HTMLElement
    expect(sheet.textContent).not.toContain('입력에 없던 수치')
  })

  it('서버가 보낸 한국어 안내문을 그대로 보여 준다', async () => {
    const user = setupUser()
    render(<App />)
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ ok: false, error: 'ai_unavailable', message: 'AI 무료 한도가 잠시 찼습니다. 1~2분 뒤 다시 눌러 주세요.' }, 503),
    )
    await fillRequired(user)
    await user.click(ui().getByRole('button', { name: /이력서·자소서 초안 만들기/ }))
    expect(await ui().findByRole('alert')).toHaveTextContent('AI 무료 한도가 잠시 찼습니다')
  })

  it('연결 실패도 한국어로 알려 준다', async () => {
    const user = setupUser()
    render(<App />)
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await fillRequired(user)
    await user.click(ui().getByRole('button', { name: /이력서·자소서 초안 만들기/ }))
    expect(await ui().findByRole('alert')).toHaveTextContent('AI 서버에 연결하지 못했습니다')
  })
})
