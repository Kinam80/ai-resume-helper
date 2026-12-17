import { countWithSpaces } from '../charCount'
import { exportFileName, type ExportDoc } from './model'
import { loadExcelJS } from '../template/exceljs'

const HEAD_FILL = 'FF1B3A8A'
const SOFT_FILL = 'FFEFF3FF'
const LINE = 'FFCBD5E1'

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

function styleHeadCell(cell: any) {
  cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 }
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEAD_FILL } }
  cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true }
  cell.border = { bottom: { style: 'thin', color: { argb: LINE } } }
}

function styleLabelCell(cell: any) {
  cell.font = { bold: true, color: { argb: 'FF1F2937' }, size: 10 }
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SOFT_FILL } }
  cell.alignment = { vertical: 'top', horizontal: 'left', wrapText: true }
}

function styleBodyCell(cell: any, wrap = true) {
  cell.font = { size: 10, color: { argb: 'FF111827' } }
  cell.alignment = { vertical: 'top', horizontal: 'left', wrapText: wrap }
}

/**
 * `.xlsx` 내보내기 — 요약·핵심역량 / 경력 문장 / 자소서 문항별 / 면접 질문+팁+내 메모.
 * 서버를 거치지 않고 브라우저에서 파일을 만든다.
 */
export async function buildResumeXlsx(doc: ExportDoc): Promise<{ blob: Blob; fileName: string }> {
  const ExcelJS = await loadExcelJS()
  const wb = new ExcelJS.Workbook()
  wb.creator = 'AI 이력서·자소서 도우미'
  wb.created = new Date()

  // ---------------------------------------------------------------- 1. 요약
  const summary = wb.addWorksheet('요약·핵심역량', {
    views: [{ state: 'frozen', ySplit: 1 }],
    properties: { defaultRowHeight: 18 },
  })
  summary.columns = [{ width: 18 }, { width: 46 }, { width: 24 }]

  summary.mergeCells('A1:C1')
  summary.getCell('A1').value = `${doc.title} — ${doc.subtitle}`
  styleHeadCell(summary.getCell('A1'))
  summary.getRow(1).height = 26

  summary.getCell('A2').value = '작성일'
  summary.getCell('B2').value = doc.date
  summary.mergeCells('B2:C2')
  styleLabelCell(summary.getCell('A2'))
  styleBodyCell(summary.getCell('B2'), false)

  summary.getCell('A3').value = '경력 구분 · 문체'
  summary.getCell('B3').value = doc.meta
  summary.mergeCells('B3:C3')
  styleLabelCell(summary.getCell('A3'))
  styleBodyCell(summary.getCell('B3'), false)

  let row = 5
  if (doc.summary) {
    if (doc.style === 'achievement') {
      // 성과 강조형: 핵심 역량을 맨 위에
      summary.getCell(`A${row}`).value = doc.heads.strengths
      styleLabelCell(summary.getCell(`A${row}`))
      summary.mergeCells(`B${row}:C${row}`)
      summary.getCell(`B${row}`).value = doc.summary.strengths.join('\n')
      styleBodyCell(summary.getCell(`B${row}`))
      summary.getRow(row).height = Math.max(20, doc.summary.strengths.length * 18)
      row += 2
    }

    summary.getCell(`A${row}`).value = doc.heads.summary
    styleLabelCell(summary.getCell(`A${row}`))
    summary.mergeCells(`B${row}:C${row}`)
    summary.getCell(`B${row}`).value = doc.summary.headline
    styleBodyCell(summary.getCell(`B${row}`))
    summary.getRow(row).height = 34
    row += 2

    if (doc.summary.strengths.length && doc.style !== 'achievement') {
      summary.getCell(`A${row}`).value = doc.heads.strengths
      styleLabelCell(summary.getCell(`A${row}`))
      doc.summary.strengths.forEach((item, index) => {
        const line = row + index
        summary.getCell(`B${line}`).value = item
        styleBodyCell(summary.getCell(`B${line}`))
      })
      row += doc.summary.strengths.length + 1
    }
  }

  // ---------------------------------------------------------------- 2. 경력 문장
  const bullets = wb.addWorksheet('경력 문장', { views: [{ state: 'frozen', ySplit: 1 }] })
  bullets.columns = [{ width: 7 }, { width: 40 }, { width: 60 }]
  ;['번호', '원문 요약', doc.heads.bullets].forEach((value, index) => {
    const cell = bullets.getCell(1, index + 1)
    cell.value = value
    styleHeadCell(cell)
  })
  bullets.getRow(1).height = 24
  doc.bullets.forEach((item, index) => {
    bullets.getCell(index + 2, 1).value = index + 1
    bullets.getCell(index + 2, 2).value = ''
    bullets.getCell(index + 2, 3).value = item
    for (let col = 1; col <= 3; col += 1) styleBodyCell(bullets.getCell(index + 2, col))
  })
  if (!doc.bullets.length) bullets.getCell('A2').value = '경력 문장이 없습니다.'

  // ---------------------------------------------------------------- 3. 자소서
  const letters = wb.addWorksheet('자소서', { views: [{ state: 'frozen', ySplit: 1 }] })
  letters.columns = [{ width: 7 }, { width: 20 }, { width: 11 }, { width: 11 }, { width: 70 }]
  ;['번호', '문항', '목표(자)', '현재(자)', '내용'].forEach((value, index) => {
    const cell = letters.getCell(1, index + 1)
    cell.value = value
    styleHeadCell(cell)
  })
  letters.getRow(1).height = 24
  doc.letters.forEach((letter, index) => {
    const line = index + 2
    letters.getCell(line, 1).value = index + 1
    letters.getCell(line, 2).value = letter.title
    letters.getCell(line, 3).value = letter.targetChars ?? ''
    letters.getCell(line, 4).value = countWithSpaces(letter.body)
    letters.getCell(line, 5).value = letter.body
    for (let col = 1; col <= 5; col += 1) styleBodyCell(letters.getCell(line, col))
    letters.getCell(line, 2).font = { bold: true, size: 10 }
    // 내용 길이에 맞춰 줄 높이를 잡아 둔다(엑셀에서 잘려 보이지 않게).
    const lines = letter.body.split('\n').length + Math.ceil(countWithSpaces(letter.body) / 48)
    letters.getRow(line).height = Math.min(320, Math.max(30, lines * 16))
  })

  // ---------------------------------------------------------------- 4. 면접
  const questions = wb.addWorksheet('면접 질문', { views: [{ state: 'frozen', ySplit: 1 }] })
  questions.columns = [{ width: 7 }, { width: 50 }, { width: 45 }, { width: 34 }]
  ;['번호', '예상 질문', '답변 팁', doc.includeMemos ? '내 답변 메모' : '면접 포인트'].forEach((value, index) => {
    const cell = questions.getCell(1, index + 1)
    cell.value = value
    styleHeadCell(cell)
  })
  questions.getRow(1).height = 24
  doc.questions.forEach((item, index) => {
    const line = index + 2
    questions.getCell(line, 1).value = index + 1
    questions.getCell(line, 2).value = item.question
    questions.getCell(line, 3).value = item.tip
    questions.getCell(line, 4).value = doc.includeMemos ? item.memo : '중심 답변(STAR)을 한 줄로 적어 두세요'
    for (let col = 1; col <= 4; col += 1) styleBodyCell(questions.getCell(line, col))
    questions.getRow(line).height = 42
  })

  const buffer = await wb.xlsx.writeBuffer()
  return {
    blob: new Blob([buffer], { type: XLSX_MIME }),
    fileName: exportFileName(doc, 'xlsx'),
  }
}
