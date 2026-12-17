import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import JSZip from 'jszip'
import ExcelJS from 'exceljs'
import { Document, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from 'docx'
import App from './App'

const LETTER_BODY = '결제 실패 한 건이 고객 이탈로 이어진다는 걸 현장에서 배웠습니다.'

const SERVER_BODY = {
  ok: true,
  version: '1.1.0',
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
  ],
}

function jsonResponse(body: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body }
}

function ui() {
  return within(document.querySelector('.app-shell') as HTMLElement)
}

function toBuffer(blob: Blob): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as ArrayBuffer)
    reader.onerror = () => reject(reader.error)
    reader.readAsArrayBuffer(blob)
  })
}

function bufferOf(buffer: Uint8Array): ArrayBuffer {
  return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer
}

let fetchMock: ReturnType<typeof vi.fn>
let writeText: ReturnType<typeof vi.fn>
let downloads: Blob[]
let downloadNames: string[]

function setupUser() {
  const user = userEvent.setup()
  writeText = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  return user
}

beforeEach(() => {
  window.localStorage.clear()
  downloads = []
  downloadNames = []
  fetchMock = vi.fn().mockImplementation(async (url: string) => {
    if (String(url).includes('/api/resume/refine')) {
      return jsonResponse({ ok: true, version: '1.1.0', kind: 'shorter', text: 'AI가 다듬은 짧은 자소서 문장입니다.' })
    }
    return jsonResponse(SERVER_BODY)
  })
  vi.stubGlobal('fetch', fetchMock)
  window.print = vi.fn()
  window.scrollTo = vi.fn()

  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    value: (blob: Blob) => {
      downloads.push(blob)
      return 'blob:mock'
    },
  })
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: () => {} })
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    downloadNames.push(this.download)
  })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function generate(user: ReturnType<typeof userEvent.setup>) {
  await user.type(ui().getByPlaceholderText('예) 백엔드 개발자'), '백엔드 개발자')
  await user.type(
    ui().getByPlaceholderText(/했던 일을 편하게 적어 주세요/),
    '쇼핑몰 결제 서버를 3년 운영했습니다. 결제 실패 알림을 줄였습니다.',
  )
  await user.click(ui().getByRole('button', { name: /이력서·자소서 초안 만들기/ }))
  await ui().findByText('결제 안정성을 숫자로 증명해 온 백엔드 개발자')
}

describe('v1.1.0 — 커스텀 문항', () => {
  it('프리셋 칩으로 문항을 더하면 그 제목·글자 수가 요청에 담긴다', async () => {
    const user = setupUser()
    render(<App />)

    await user.click(ui().getByRole('button', { name: '성장 과정' }))
    // 새로 추가된 문항은 프리셋이 정한 목표 글자 수(700자)로 들어온다.
    const rows = document.querySelectorAll('.prompt-row')
    expect(rows.length).toBe(4)
    expect((rows[3].querySelector('input') as HTMLInputElement).value).toBe('성장 과정')
    expect((rows[3].querySelector('.chip-on') as HTMLElement).textContent).toBe('700')

    // 목표 글자 수를 300자로 바꾼다.
    const chips = within(rows[3] as HTMLElement).getAllByRole('radio')
    await user.click(chips[0])

    await generate(user)
    const body = JSON.parse(String(fetchMock.mock.calls[0][1].body))
    expect(body.cover_letter_prompts).toHaveLength(4)
    expect(body.cover_letter_prompts[3]).toEqual({ title: '성장 과정', target_chars: 300 })
    expect(body.cover_letter_prompts[0]).toEqual({ title: '지원동기', target_chars: 500 })
  })

  it('제목이 빈 문항은 안내만 하고, 생성에서는 빠진다', async () => {
    const user = setupUser()
    render(<App />)
    await user.type(ui().getByPlaceholderText('예) 백엔드 개발자'), '백엔드 개발자')
    await user.type(
      ui().getByPlaceholderText(/했던 일을 편하게 적어 주세요/),
      '쇼핑몰 결제 서버를 3년 운영했습니다. 결제 실패 알림을 줄였습니다.',
    )
    const first = document.querySelectorAll('.prompt-row input')[0] as HTMLInputElement
    await user.clear(first)
    expect(ui().getByRole('note')).toHaveTextContent('제목이 빈 문항은')
    await user.click(ui().getByRole('button', { name: /이력서·자소서 초안 만들기/ }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    const body = JSON.parse(String(fetchMock.mock.calls[0][1].body))
    expect(body.cover_letter_prompts.map((item: { title: string }) => item.title)).toEqual(['직무역량', '입사 후 포부'])
  })

  it('자소서 문항마다 목표 글자 수 게이지를 보여 준다', async () => {
    const user = setupUser()
    render(<App />)
    await generate(user)
    const letter = ui().getByLabelText('지원동기 내용').closest('.letter') as HTMLElement
    expect(letter.querySelector('[role="progressbar"]')).toBeTruthy()
    expect(letter.textContent).toContain('500자')
    expect(letter.textContent).toContain('공백 포함')
  })
})

describe('v1.1.0 — 원클릭 다듬기', () => {
  it('더 짧게를 누르면 /refine 으로 보내고 그 문단만 바뀐다', async () => {
    const user = setupUser()
    render(<App />)
    await generate(user)

    const letter = ui().getByLabelText('지원동기 내용').closest('.letter') as HTMLElement
    await user.click(within(letter).getByRole('button', { name: '더 짧게' }))

    await waitFor(() => {
      expect((ui().getByLabelText('지원동기 내용') as HTMLTextAreaElement).value).toBe('AI가 다듬은 짧은 자소서 문장입니다.')
    })
    const refineCall = fetchMock.mock.calls.find(([url]) => String(url).includes('/api/resume/refine'))
    expect(refineCall).toBeTruthy()
    const body = JSON.parse(String(refineCall![1].body))
    expect(body).toMatchObject({ kind: 'shorter', job_title: '백엔드 개발자', target_chars: 500 })
    expect(body.text).toBe(LETTER_BODY)
    // 다른 문항은 그대로
    expect((ui().getByLabelText('직무역량 내용') as HTMLTextAreaElement).value).toContain('재시도 로직')
  })

  it('경력 문장도 그 자리에서 다듬는다', async () => {
    const user = setupUser()
    render(<App />)
    await generate(user)

    const bullets = document.querySelector('.bullet-list') as HTMLElement
    await user.click(within(bullets).getAllByRole('button', { name: '더 짧게' })[0])
    await waitFor(() => expect(document.querySelector('.bullet-list')?.textContent).toContain('AI가 다듬은 짧은 자소서 문장입니다.'))
    const refineCall = fetchMock.mock.calls.find(([url]) => String(url).includes('/api/resume/refine'))
    expect(JSON.parse(String(refineCall![1].body)).kind).toBe('shorter')
  })
})

describe('v1.1.0 — 내보내기', () => {
  it('엑셀 파일을 만들어 내려받는다', async () => {
    const user = setupUser()
    render(<App />)
    await generate(user)

    await user.click(ui().getByRole('button', { name: '엑셀' }))
    await waitFor(() => expect(downloadNames.length).toBe(1))
    expect(downloadNames[0]).toMatch(/\.xlsx$/)

    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(await toBuffer(downloads[0]))
    const letters = wb.getWorksheet('자소서')!
    expect(String(letters.getCell('B2').value)).toBe('지원동기')
    expect(String(letters.getCell('E2').value)).toBe(LETTER_BODY)
    expect(wb.getWorksheet('면접 질문')).toBeTruthy()
  })

  it('워드 파일을 만들어 내려받는다', async () => {
    const user = setupUser()
    render(<App />)
    await generate(user)

    await user.click(ui().getByRole('button', { name: '워드' }))
    await waitFor(() => expect(downloadNames.length).toBe(1))
    expect(downloadNames[0]).toMatch(/\.docx$/)
    const zip = await JSZip.loadAsync(await toBuffer(downloads[0]))
    const xml = await zip.file('word/document.xml')!.async('string')
    expect(xml.replace(/<[^>]+>/g, '')).toContain(LETTER_BODY)
  })

  it('텍스트·마크다운도 내려받는다', async () => {
    const user = setupUser()
    render(<App />)
    await generate(user)

    await user.click(ui().getByRole('button', { name: 'TXT' }))
    await user.click(ui().getByRole('button', { name: 'MD' }))
    await waitFor(() => expect(downloadNames.length).toBe(2))
    expect(downloadNames[0]).toMatch(/\.txt$/)
    expect(downloadNames[1]).toMatch(/\.md$/)
  })

  it('양식을 고르면 미리보기 제목과 내보내기 내용에 그 양식이 적용된다', async () => {
    const user = setupUser()
    render(<App />)
    await user.click(ui().getByRole('radio', { name: /경력직 성과 강조형/ }))
    await generate(user)
    expect(ui().getByText(/미리보기 · 경력직 성과 강조형/)).toBeInTheDocument()
    await user.click(ui().getByRole('button', { name: 'TXT' }))
    await waitFor(() => expect(downloadNames.length).toBe(1))
    expect(downloadNames[0]).toMatch(/\.txt$/)
  })
})

describe('v1.1.0 — 면접 연습 모드', () => {
  it('연습 모드에서는 팁을 가리고, 메모는 인쇄에 넣을지 고른다', async () => {
    const user = setupUser()
    const { container } = render(<App />)
    await generate(user)

    expect(ui().getByText(/문제-원인-조치-결과/)).toBeInTheDocument()
    await user.click(ui().getByRole('button', { name: '면접 연습 모드' }))
    expect(ui().queryByText(/문제-원인-조치-결과/)).toBeNull()
    await user.click(ui().getAllByRole('button', { name: '답변 팁 보기' })[0])
    expect(ui().getByText(/문제-원인-조치-결과/)).toBeInTheDocument()

    const memo = ui().getAllByLabelText('내 답변 연습 메모')[0] as HTMLTextAreaElement
    await user.type(memo, '멱등키 설계로 중복 결제를 막은 이야기')

    const sheet = container.querySelector('.print-sheet') as HTMLElement
    expect(sheet.textContent).not.toContain('멱등키 설계로')

    await user.click(ui().getByLabelText('면접 메모 포함'))
    await waitFor(() => expect(container.querySelector('.print-sheet')?.textContent).toContain('멱등키 설계로'))
  })
})

describe('v1.1.0 — 올린 양식에 채우기', () => {
  async function sampleDocx(): Promise<ArrayBuffer> {
    const cell = (text: string) => new TableCell({ children: [new Paragraph({ children: text ? [new TextRun(text)] : [] })] })
    const document = new Document({
      sections: [
        {
          children: [
            new Paragraph({ children: [new TextRun({ text: '입사 지원서', bold: true })] }),
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: [
                new TableRow({ children: [cell('지원 직무'), cell('')] }),
                new TableRow({ children: [cell('지원동기'), cell('')] }),
                new TableRow({ children: [cell('직무역량'), cell('')] }),
              ],
            }),
            new Paragraph({ children: [new TextRun('{{한 줄 요약}}')] }),
          ],
        },
      ],
    })
    return bufferOf(await Packer.toBuffer(document))
  }

  it('문서를 올리면 채울 칸을 알려 주고, 생성 뒤 원본 틀에 채워 내려받는다', async () => {
    const user = setupUser()
    render(<App />)

    const file = new File([await sampleDocx()], '회사지원서.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    })
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    await user.upload(input, file)

    await ui().findByText('회사지원서.docx')
    expect(document.querySelector('.template-slots')?.textContent).toContain('지원동기')
    expect(ui().getByText(/채울 칸 4개를 찾았습니다/)).toBeInTheDocument()
    // 회사 양식은 라벨 글만 있어 '내 경험'을 덮어쓰지 않는다 — 읽은 글은 버튼으로 넣는다.
    expect((ui().getByPlaceholderText(/했던 일을 편하게 적어 주세요/) as HTMLTextAreaElement).value).toBe('')
    await user.click(ui().getByRole('button', { name: '읽은 글을 내 경험에 넣기' }))
    expect((ui().getByPlaceholderText(/했던 일을 편하게 적어 주세요/) as HTMLTextAreaElement).value).toContain('입사 지원서')

    await user.type(ui().getByPlaceholderText('예) 백엔드 개발자'), '백엔드 개발자')
    await user.click(ui().getByRole('button', { name: /이력서·자소서 초안 만들기/ }))
    await ui().findByText('결제 안정성을 숫자로 증명해 온 백엔드 개발자')

    await user.click(ui().getByRole('button', { name: /올린 양식에 채워서 \.docx 다운로드/ }))
    await waitFor(() => expect(downloadNames.some((name) => name.endsWith('_채움.docx'))).toBe(true))
    expect(ui().getByText(/칸을 채워/)).toBeInTheDocument()

    const zip = await JSZip.loadAsync(await toBuffer(downloads[0]))
    const xml = await zip.file('word/document.xml')!.async('string')
    const text = xml.replace(/<[^>]+>/g, '')
    expect(text).toContain('입사 지원서')
    expect(text).toContain(LETTER_BODY)
    expect(text).toContain('결제 안정성을 숫자로 증명해 온 백엔드 개발자')
    expect(text).not.toContain('{{')
  })
})

describe('v1.1.0 — 이 기기에만 임시 저장', () => {
  it('입력은 localStorage 에 임시 저장되고, 최근 작업에서 되살릴 수 있다', async () => {
    const user = setupUser()
    render(<App />)
    await generate(user)

    await waitFor(() => expect(window.localStorage.getItem('arh.draft.v1')).toBeTruthy())
    expect(window.localStorage.getItem('arh.history.v1')).toBeTruthy()
    expect(ui().getByText('이 기기에만 임시 저장')).toBeInTheDocument()
    expect(document.querySelector('.history-list')?.textContent).toContain('백엔드 개발자')

    // 처음부터 → 결과가 사라지고, 기록에서 되살리면 결과가 돌아온다.
    await user.click(ui().getByRole('button', { name: '처음부터' }))
    expect(ui().queryByText('결제 안정성을 숫자로 증명해 온 백엔드 개발자')).toBeNull()
    await user.click(ui().getByRole('button', { name: '불러오기' }))
    expect(await ui().findByText('결제 안정성을 숫자로 증명해 온 백엔드 개발자')).toBeInTheDocument()
  })

  it('입력 기록 지우기를 누르면 이 브라우저의 저장이 모두 사라진다', async () => {
    const user = setupUser()
    render(<App />)
    await generate(user)

    await user.click(ui().getByRole('button', { name: '입력 기록 지우기' }))
    expect(window.localStorage.getItem('arh.history.v1')).toBeNull()
    expect(window.localStorage.getItem('arh.draft.v1')).toBeNull()
    expect(document.querySelector('.history-list')).toBeNull()
    expect((ui().getByPlaceholderText('예) 백엔드 개발자') as HTMLInputElement).value).toBe('')
  })
})
