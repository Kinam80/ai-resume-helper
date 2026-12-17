import { describe, expect, it } from 'vitest'
import JSZip from 'jszip'
import ExcelJS from 'exceljs'
import { buildExportDoc, exportFileName, exportMarkdown, exportPlainText } from './model'
import { buildResumeXlsx } from './xlsx'
import { buildResumeDocx } from './docx'
import type { CoverPrompt, ResumeResult } from '../../types'
import { countWithSpaces } from '../charCount'

const LETTER = '결제 실패 한 건이 고객 이탈로 이어진다는 걸 현장에서 배웠습니다. 재시도 로직을 직접 설계했습니다.'

const RESULT: ResumeResult = {
  summary: { headline: '결제 안정성을 숫자로 증명해 온 백엔드 개발자', strengths: ['결제 API 안정화', '장애 대응 자동화', '운영 지표 관리'] },
  bullets: [
    { original: '결제 서버 3년 운영', polished: '쇼핑몰 결제 서버 3년 운영하며 결제 실패 알림을 재시도 로직으로 흡수' },
    { original: '장애 확인 단축', polished: '알림 묶음 도입으로 장애 확인 시간을 30분에서 3분으로 단축' },
  ],
  coverLetter: [
    { title: '지원동기', body: LETTER },
    { title: '직무역량', body: '재시도 로직과 알림 묶음을 직접 설계했습니다.' },
    { title: '입사 후 포부', body: '결제 안정성을 지표로 관리하는 문화를 만드는 데 기여하겠습니다.' },
  ],
  questions: [
    { question: '결제 실패를 줄인 과정을 설명해 주세요.', tip: '문제-원인-조치-결과 순서로 답합니다.' },
    { question: '가장 어려웠던 장애는 무엇이었나요?', tip: '원인 파악에 걸린 시간과 배운 점을 말합니다.' },
  ],
  profile: { jobTitle: '백엔드 개발자', company: '네이버', careerLevel: '경력', tone: '성과중심' },
  source: 'gemini',
  model: 'gemini-2.5-flash',
  elapsedMs: 21500,
  missing: [],
  unverifiedNumbers: [],
}

const PROMPTS: CoverPrompt[] = [
  { id: 'p1', title: '지원동기', targetChars: 500 },
  { id: 'p2', title: '직무역량', targetChars: 700 },
  { id: 'p3', title: '입사 후 포부', targetChars: 300 },
]

function doc(style: 'standard' | 'achievement' | 'potential' = 'standard', includeMemos = false) {
  return buildExportDoc(RESULT, RESULT.coverLetter.map((item) => item.body), PROMPTS, style, { 0: '재시도 로직의 멱등키 얘기' }, includeMemos)
}

/** jsdom 의 Blob 에는 arrayBuffer() 가 없어 FileReader 로 읽는다. */
function toBuffer(blob: Blob): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as ArrayBuffer)
    reader.onerror = () => reject(reader.error)
    reader.readAsArrayBuffer(blob)
  })
}

async function readXlsx(blob: Blob) {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(await toBuffer(blob))
  return wb
}

async function readXml(blob: Blob) {
  const zip = await JSZip.loadAsync(await toBuffer(blob))
  return zip.file('word/document.xml')!.async('string')
}

function flat(xml: string) {
  return xml.replace(/<[^>]+>/g, '')
}

describe('내보내기 — 엑셀(.xlsx)', () => {
  it('요약·경력·자소서·면접 네 시트를 만들고 값을 채운다', async () => {
    const { blob, fileName } = await buildResumeXlsx(doc())
    expect(fileName).toMatch(/백엔드 개발자_네이버_이력서자소서_\d{8}\.xlsx$/)

    const wb = await readXlsx(blob)
    expect(wb.worksheets.map((sheet) => sheet.name)).toEqual(['요약·핵심역량', '경력 문장', '자소서', '면접 질문'])

    const summary = wb.getWorksheet('요약·핵심역량')!
    expect(String(summary.getCell('A1').value)).toContain('백엔드 개발자 · 네이버')
    const labels = ['A5', 'A6', 'A7', 'A8'].map((ref) => String(summary.getCell(ref).value ?? ''))
    expect(labels).toContain('한 줄 소개')
    const headlineRow = labels.indexOf('한 줄 소개') + 5
    expect(String(summary.getCell(`B${headlineRow}`).value)).toContain('결제 안정성')

    const letters = wb.getWorksheet('자소서')!
    expect(String(letters.getCell('B2').value)).toBe('지원동기')
    expect(Number(letters.getCell('C2').value)).toBe(500)
    expect(Number(letters.getCell('D2').value)).toBe(countWithSpaces(LETTER))
    expect(String(letters.getCell('E2').value)).toBe(LETTER)
    expect(Number(letters.getCell('C3').value)).toBe(700)

    const questions = wb.getWorksheet('면접 질문')!
    expect(Number(questions.getCell('A2').value)).toBe(1)
    expect(String(questions.getCell('B2').value)).toContain('결제 실패를 줄인 과정')
    expect(String(questions.getCell('C2').value)).toContain('문제-원인-조치-결과')
  })

  it('면접 메모를 켜면 메모 열에 내 답변이 들어간다', async () => {
    const wb = await readXlsx((await buildResumeXlsx(doc('standard', true))).blob)
    const questions = wb.getWorksheet('면접 질문')!
    expect(String(questions.getCell('D1').value)).toBe('내 답변 메모')
    expect(String(questions.getCell('D2').value)).toContain('멱등키')
  })

  it('성과 강조형은 핵심 역량을 요약 시트 맨 위에 둔다', async () => {
    const wb = await readXlsx((await buildResumeXlsx(doc('achievement'))).blob)
    const summary = wb.getWorksheet('요약·핵심역량')!
    expect(String(summary.getCell('A5').value)).toContain('핵심 역량')
    expect(String(summary.getCell('B5').value)).toContain('결제 API 안정화')
  })
})

describe('내보내기 — 워드(.docx)', () => {
  it('Word 에서 열 수 있는 문서에 네 항목이 모두 들어간다', async () => {
    const { blob, fileName } = await buildResumeDocx(doc())
    expect(fileName).toMatch(/\.docx$/)
    const zip = await JSZip.loadAsync(await toBuffer(blob))
    expect(zip.file('[Content_Types].xml')).toBeTruthy()
    expect(zip.file('word/styles.xml')).toBeTruthy()

    const text = flat(await readXml(blob))
    expect(text).toContain('이력서 · 자기소개서')
    expect(text).toContain('백엔드 개발자 · 네이버')
    expect(text).toContain('결제 안정성을 숫자로 증명해 온 백엔드 개발자')
    expect(text).toContain('결제 API 안정화')
    expect(text).toContain('쇼핑몰 결제 서버 3년 운영하며')
    expect(text).toContain('지원동기')
    expect(text).toContain(LETTER)
    expect(text).toContain('결제 실패를 줄인 과정을 설명해 주세요.')
    expect(text).toContain('문제-원인-조치-결과')
    // 기본형은 메모를 넣지 않는다.
    expect(text).not.toContain('멱등키')
  })

  it('성과 강조형은 핵심 역량을 표(상자)로 앞세우고, 잠재력형은 자소서를 먼저 둔다', async () => {
    const achievementXml = await readXml((await buildResumeDocx(doc('achievement'))).blob)
    expect(achievementXml).toContain('<w:tbl>')
    const achievementText = flat(achievementXml)
    expect(achievementText.indexOf('핵심 역량 · 주요 성과')).toBeLessThan(achievementText.indexOf('경력 및 주요 활동') === -1 ? Infinity : achievementText.indexOf('성과 하이라이트'))

    const potentialText = flat(await readXml((await buildResumeDocx(doc('potential'))).blob))
    expect(potentialText.indexOf('자기소개서')).toBeLessThan(potentialText.indexOf('한 줄 소개'))
  })

  it('메모 포함을 켜면 내 답변 메모가 문서에 들어간다', async () => {
    const text = flat(await readXml((await buildResumeDocx(doc('standard', true))).blob))
    expect(text).toContain('내 답변 메모 · 재시도 로직의 멱등키 얘기')
  })
})

describe('내보내기 — 텍스트·마크다운', () => {
  it('텍스트는 양식 순서대로 네 항목을 담는다', () => {
    const text = exportPlainText(doc())
    expect(text).toContain('[한 줄 소개]')
    expect(text).toContain('[핵심 역량]')
    expect(text).toContain('[경력 및 주요 활동]')
    expect(text).toContain('[자기소개서]')
    expect(text).toContain('[면접 예상 질문]')
    expect(text).toContain('지원동기 (500자)')
    expect(text.indexOf('[한 줄 소개]')).toBeLessThan(text.indexOf('[자기소개서]'))
  })

  it('마크다운은 제목 단계와 목록으로 만든다', () => {
    const md = exportMarkdown(doc('potential'))
    expect(md.startsWith('# 이력서 · 자기소개서')).toBe(true)
    expect(md).toContain('## 자기소개서')
    expect(md).toContain('### 지원동기 (500자)')
    expect(md).toContain('- 결제 API 안정화')
    // 잠재력형은 자소서가 먼저
    expect(md.indexOf('## 자기소개서')).toBeLessThan(md.indexOf('## 한 줄 소개'))
  })

  it('파일 이름은 직무·회사·날짜로 만든다', () => {
    expect(exportFileName(doc(), 'txt')).toMatch(/^백엔드 개발자_네이버_이력서자소서_\d{8}\.txt$/)
  })
})
