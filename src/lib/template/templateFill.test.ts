import { describe, expect, it } from 'vitest'
import JSZip from 'jszip'
import ExcelJS from 'exceljs'
import { Document, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from 'docx'
import { fillDocx, inspectDocx } from './docx'
import { fillXlsx, inspectXlsx } from './xlsx'
import { buildFillValues, matchFillValue, normalizeLabel } from './values'
import { fillUploadedTemplate } from './import'
import type { CoverPrompt, ResumeResult } from '../../types'

const LETTER = '결제 실패 한 건이 고객 이탈로 이어진다는 걸 현장에서 배웠습니다. 재시도 로직을 직접 설계했습니다.'

const RESULT: ResumeResult = {
  summary: { headline: '결제 안정성을 숫자로 증명해 온 백엔드 개발자', strengths: ['결제 API 안정화', '장애 대응 자동화', '운영 지표 관리'] },
  bullets: [
    { original: '결제 서버 3년 운영', polished: '쇼핑몰 결제 서버 3년 운영하며 결제 실패 알림을 재시도 로직으로 흡수' },
  ],
  coverLetter: [
    { title: '지원동기', body: LETTER },
    { title: '직무역량', body: '재시도 로직과 알림 묶음을 직접 설계했습니다.' },
    { title: '입사 후 포부', body: '결제 안정성을 지표로 관리하는 문화를 만들겠습니다.' },
  ],
  questions: [{ question: '결제 실패를 줄인 과정을 설명해 주세요.', tip: 'STAR 순서로 답합니다.' }],
  profile: { jobTitle: '백엔드 개발자', company: '네이버', careerLevel: '경력', tone: '성과중심' },
  source: 'gemini',
  model: 'gemini-2.5-flash',
  elapsedMs: 1000,
  missing: [],
  unverifiedNumbers: [],
}

const PROMPTS: CoverPrompt[] = [
  { id: 'p1', title: '지원동기', targetChars: 500 },
  { id: 'p2', title: '직무역량', targetChars: 700 },
  { id: 'p3', title: '입사 후 포부', targetChars: 300 },
]

const LETTERS = RESULT.coverLetter.map((item) => item.body)
const VALUES = buildFillValues(RESULT, LETTERS, PROMPTS)

function toBuffer(blob: Blob): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as ArrayBuffer)
    reader.onerror = () => reject(reader.error)
    reader.readAsArrayBuffer(blob)
  })
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function bufferOf(buffer: any): ArrayBuffer {
  if (buffer instanceof Uint8Array) {
    return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer
  }
  return buffer as ArrayBuffer
}

function cell(text: string) {
  return new TableCell({ children: [new Paragraph({ children: text ? [new TextRun(text)] : [] })] })
}

async function makeDocx(children: (Paragraph | Table)[]): Promise<ArrayBuffer> {
  const document = new Document({ sections: [{ children }] })
  return bufferOf(await Packer.toBuffer(document))
}

async function sampleDocx(): Promise<ArrayBuffer> {
  return makeDocx([
    new Paragraph({ children: [new TextRun({ text: '입사 지원서', bold: true, size: 32 })] }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({ children: [cell('지원 직무'), cell('')] }),
        new TableRow({ children: [cell('지원동기'), cell('')] }),
        new TableRow({ children: [cell('직무역량'), cell('')] }),
        new TableRow({ children: [cell('입사 후 포부'), cell('')] }),
        new TableRow({ children: [cell('경력'), cell('')] }),
      ],
    }),
    new Paragraph({ children: [new TextRun('{{ 한 줄 요약 }}')] }),
    new Paragraph({ children: [new TextRun('{{핵심역량}}')] }),
    new Paragraph({ children: [new TextRun('{{면접질문}}')] }),
  ])
}

async function docxXml(blob: Blob): Promise<string> {
  const zip = await JSZip.loadAsync(await toBuffer(blob))
  return zip.file('word/document.xml')!.async('string')
}

function flat(xml: string): string {
  return xml.replace(/<[^>]+>/g, '')
}

async function sampleXlsx(): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('입사지원서')
  ws.columns = [{ width: 18 }, { width: 52 }, { width: 20 }]
  ws.mergeCells('A1:C1')
  ws.getCell('A1').value = '입사 지원서'
  ws.getCell('A1').font = { bold: true, size: 16, color: { argb: 'FF1F3864' } }
  ws.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF2CC' } }
  ws.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' }
  ws.getRow(1).height = 30
  ws.getCell('A3').value = '지원동기'
  ws.getCell('A4').value = '직무역량'
  ws.getCell('A5').value = '핵심역량'
  ws.getCell('A6').value = '면접질문'
  ws.getCell('A8').value = '{{한 줄 요약}}'
  return bufferOf(await wb.xlsx.writeBuffer())
}

async function readXlsx(blob: Blob) {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(await toBuffer(blob))
  return wb
}

describe('양식 채우기 — 항목명 비교', () => {
  it('공백·번호·글자 수 표기를 걷어 내고 같은 항목으로 본다', () => {
    expect(normalizeLabel('지원 동기')).toBe(normalizeLabel('지원동기'))
    expect(normalizeLabel('1. 지원동기')).toBe('지원동기')
    expect(normalizeLabel('지원동기(500자)')).toBe('지원동기')
    expect(normalizeLabel('[필수] 성장 과정')).toBe('성장과정')
    expect(normalizeLabel('10년 후 포부')).toBe('10년후포부')
  })

  it('문항 이름으로 그 문항의 글을 찾는다', () => {
    expect(matchFillValue('지원 동기', VALUES)?.label).toBe('지원동기')
    expect(matchFillValue('지원동기 작성', VALUES)?.text).toBe(LETTER)
    expect(matchFillValue('없는 항목', VALUES)).toBeUndefined()
  })
})

describe('양식 채우기 — 워드(.docx)', () => {
  it('표의 항목명 옆 빈칸과 {{태그}} 자리에 채워 원본 틀을 유지한다', async () => {
    const source = await sampleDocx()
    const inspected = await inspectDocx(source)
    expect(inspected.error).toBeUndefined()
    expect(inspected.text).toContain('입사 지원서')
    const slotLabels = inspected.slots.map((slot) => slot.label)
    for (const label of ['지원 직무', '지원동기', '직무역량', '입사 후 포부', '경력 문장', '한 줄 요약', '핵심역량', '면접질문']) {
      expect(slotLabels, `${label} 칸을 찾아야 한다`).toContain(label)
    }

    const filled = await fillDocx(source, VALUES, '회사양식.docx')
    expect(filled.fileName).toBe('회사양식_채움.docx')
    expect(filled.filled).toEqual(expect.arrayContaining(['지원동기', '직무역량', '입사 후 포부', '한 줄 요약', '핵심역량']))

    const xml = await docxXml(filled.blob)
    const text = flat(xml)
    // 원본 틀 유지 — 표 하나에 다섯 줄이 그대로
    expect(xml).toContain('<w:tbl>')
    expect((xml.match(/<w:tr[ >]/g) ?? []).length).toBe(5)
    expect(text).toContain('입사 지원서')
    expect(text).toContain('지원동기')
    // 값이 들어갔다
    expect(text).toContain(LETTER)
    expect(text).toContain('재시도 로직과 알림 묶음을 직접 설계했습니다.')
    expect(text).toContain('결제 안정성을 지표로 관리하는 문화를 만들겠습니다.')
    expect(text).toContain('결제 안정성을 숫자로 증명해 온 백엔드 개발자')
    expect(text).toContain('결제 API 안정화')
    expect(text).toContain('결제 실패를 줄인 과정을 설명해 주세요.')
    // 태그는 자국을 남기지 않는다
    expect(text).not.toContain('{{')
    expect(text).not.toContain('}}')
    // 파일 구조(스타일)도 그대로
    const zip = await JSZip.loadAsync(await toBuffer(filled.blob))
    expect(zip.file('word/styles.xml')).toBeTruthy()
  })

  it('한 단어가 여러 조각(run)으로 쪼개진 태그도 채운다', async () => {
    const source = await makeDocx([
      new Paragraph({ children: [new TextRun('지원 동기: '), new TextRun('{{지원'), new TextRun('동기}}')] }),
    ])
    const filled = await fillDocx(source, VALUES, '쪼갠태그.docx')
    const text = flat(await docxXml(filled.blob))
    expect(text).toContain('지원 동기:')
    expect(text).toContain(LETTER)
    expect(text).not.toContain('{{')
  })

  it('채울 칸을 못 찾으면 솔직히 빈 결과를 돌려준다(폴백용)', async () => {
    const source = await makeDocx([new Paragraph({ children: [new TextRun('이력서')] })])
    const inspected = await inspectDocx(source)
    expect(inspected.slots).toEqual([])
    const filled = await fillDocx(source, VALUES, '빈양식.docx')
    expect(filled.filled).toEqual([])
    expect(flat(await docxXml(filled.blob))).toContain('이력서')
  })
})

describe('양식 채우기 — 엑셀(.xlsx)', () => {
  it('항목명 칸 옆 빈칸과 태그 칸에 채우고 병합·서식·너비를 지킨다', async () => {
    const source = await sampleXlsx()
    const inspected = await inspectXlsx(source)
    expect(inspected.error).toBeUndefined()
    expect(inspected.text).toContain('입사 지원서')
    const slotLabels = inspected.slots.map((slot) => slot.label)
    for (const label of ['지원동기', '직무역량', '핵심역량', '면접 예상 질문', '한 줄 요약']) {
      expect(slotLabels, `${label} 칸을 찾아야 한다`).toContain(label)
    }

    const filled = await fillXlsx(source, VALUES, '회사양식.xlsx')
    expect(filled.fileName).toBe('회사양식_채움.xlsx')
    expect(filled.filled).toEqual(expect.arrayContaining(['지원동기', '직무역량', '핵심역량', '한 줄 요약']))

    const wb = await readXlsx(filled.blob)
    const ws = wb.getWorksheet('입사지원서')!
    // 원본 틀: 병합·글꼴·채우기·너비 그대로
    expect(ws.getCell('A1').isMerged).toBe(true)
    expect(ws.getCell('A1').master?.address).toBe('A1')
    expect(ws.getCell('A1').font?.bold).toBe(true)
    expect(ws.getCell('A1').font?.size).toBe(16)
    expect((ws.getCell('A1').fill as ExcelJS.FillPattern).fgColor?.argb).toBe('FFFFF2CC')
    expect(ws.getColumn(1).width).toBe(18)
    expect(ws.getColumn(2).width).toBe(52)
    // 항목명은 그대로, 옆 칸에 값이 들어간다
    expect(String(ws.getCell('A3').value)).toBe('지원동기')
    expect(String(ws.getCell('B3').value)).toBe(LETTER)
    expect(String(ws.getCell('B4').value)).toContain('재시도 로직')
    expect(String(ws.getCell('B5').value)).toContain('결제 API 안정화')
    expect(String(ws.getCell('B6').value)).toContain('결제 실패를 줄인 과정')
    // 태그 칸은 값으로 바뀐다
    expect(String(ws.getCell('A8').value)).toBe('결제 안정성을 숫자로 증명해 온 백엔드 개발자')
    expect(ws.getCell('B3').alignment?.wrapText).toBe(true)
  })

  it('항목명 아래 빈칸에도 채운다', async () => {
    const wb = new ExcelJS.Workbook()
    const ws = wb.addWorksheet('양식')
    ws.getCell('A1').value = '지원동기'
    ws.getCell('A2').value = '직무역량'
    const source = bufferOf(await wb.xlsx.writeBuffer())
    const filled = await fillXlsx(source, VALUES, '아래칸.xlsx')
    const out = await readXlsx(filled.blob)
    const sheet = out.getWorksheet('양식')!
    // A1 은 항목명, 오른쪽(B1)이 비어 있으므로 오른쪽에 들어간다.
    expect(String(sheet.getCell('B1').value)).toBe(LETTER)
    expect(String(sheet.getCell('A1').value)).toBe('지원동기')
  })

  it('채울 칸이 없는 양식은 빈 결과를 돌려준다', async () => {
    const wb = new ExcelJS.Workbook()
    const ws = wb.addWorksheet('메모')
    ws.getCell('A1').value = '그냥 메모'
    const source = bufferOf(await wb.xlsx.writeBuffer())
    const inspected = await inspectXlsx(source)
    expect(inspected.slots).toEqual([])
    const filled = await fillXlsx(source, VALUES, '메모.xlsx')
    expect(filled.filled).toEqual([])
  })
})

describe('양식 채우기 — 진입점', () => {
  it('올린 양식 종류에 맞는 채움 파일을 만든다', async () => {
    const docx = await fillUploadedTemplate(
      { kind: 'docx', name: '지원서.docx', bytes: await sampleDocx() },
      RESULT,
      LETTERS,
      PROMPTS,
    )
    expect(docx.fileName.endsWith('_채움.docx')).toBe(true)
    expect(flat(await docxXml(docx.blob))).toContain(LETTER)

    const xlsx = await fillUploadedTemplate(
      { kind: 'xlsx', name: '지원서.xlsx', bytes: await sampleXlsx() },
      RESULT,
      LETTERS,
      PROMPTS,
    )
    expect(xlsx.fileName.endsWith('_채움.xlsx')).toBe(true)
    const wb = await readXlsx(xlsx.blob)
    expect(String(wb.getWorksheet('입사지원서')!.getCell('B3').value)).toBe(LETTER)
  })
})
