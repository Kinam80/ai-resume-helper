/* eslint-disable @typescript-eslint/no-explicit-any */
import { loadExcelJS } from './exceljs'
import { knownLabelName, matchFillValue, type FillValue } from './values'
import { detectQuestions } from './docx'
import { XLSX_MIME, type FillResult, type InspectResult, type TemplateSlot } from './types'

const TAG_RE = /\{\{\s*([^{}]{1,40}?)\s*\}\}/g

/** 라벨로 볼 수 있는 글(한 칸짜리 짧은 항목명) */
function usableLabel(text: string): boolean {
  const trimmed = text.trim()
  return Boolean(trimmed) && trimmed.length <= 32 && !trimmed.includes('\n')
}

function isBlankText(text: string): boolean {
  const trimmed = text.trim()
  return trimmed === '' || /^[-–—_~.\s]{1,6}$/.test(trimmed)
}

/** 병합 칸이면 실제 값이 있는 master 칸을 돌려준다. */
function masterCell(sheet: any, row: number, col: number) {
  const cell = sheet.getCell(row, col)
  const master = cell?.isMerged && cell.master ? cell.master : cell
  return { cell, master, text: String(master?.text ?? '').trim() }
}

/** 항목명 칸에서 오른쪽 → 아래 순서로 빈칸을 찾는다. */
function findSlot(sheet: any, row: number, col: number) {
  // 사용 범위(columnCount) 밖이라도 옆 칸이 비어 있으면 그곳이 채울 자리다.
  for (let c = col + 1; c <= col + 3; c += 1) {
    const info = masterCell(sheet, row, c)
    if (isBlankText(info.text)) return { row, col: c, cell: info.master }
  }
  for (let r = row + 1; r <= row + 2; r += 1) {
    const info = masterCell(sheet, r, col)
    if (isBlankText(info.text)) return { row: r, col, cell: info.master }
  }
  return null
}

function writeCell(cell: any, text: string) {
  cell.value = text
  cell.alignment = {
    ...(cell.alignment ?? {}),
    wrapText: true,
    vertical: cell.alignment?.vertical ?? 'top',
  }
}

function forEachCell(sheet: any, visit: (cell: any, row: number, col: number) => void) {
  const maxRow = Math.min(sheet.rowCount || 0, 400)
  const maxCol = Math.min(sheet.columnCount || 0, 40)
  for (let r = 1; r <= maxRow; r += 1) {
    for (let c = 1; c <= maxCol; c += 1) {
      const cell = sheet.getCell(r, c)
      if (!cell) continue
      const master = cell.isMerged && cell.master ? cell.master : cell
      if (master !== cell) continue // 병합된 나머지 칸은 master 에서 한 번만 본다
      if (master.value === null || master.value === undefined) continue
      visit(master, r, c)
    }
  }
}

async function loadWorkbook(bytes: ArrayBuffer) {
  const ExcelJS = await loadExcelJS()
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(bytes)
  return wb
}

export async function inspectXlsx(bytes: ArrayBuffer): Promise<InspectResult> {
  try {
    const wb = await loadWorkbook(bytes)
    const texts: string[] = []
    const tags: string[] = []
    const labels: string[] = []

    wb.eachSheet((sheet: any) => {
      const lines: string[] = []
      forEachCell(sheet, (cell, row, col) => {
        const text = String(cell.text ?? '').trim()
        if (!text) return
        if (text.includes('{{')) {
          TAG_RE.lastIndex = 0
          let match: RegExpExecArray | null
          while ((match = TAG_RE.exec(text))) {
            const name = match[1].trim()
            if (name && !tags.includes(name)) tags.push(name)
          }
        }
        if (usableLabel(text)) {
          const known = knownLabelName(text)
          if (known && !labels.includes(known) && findSlot(sheet, row, col)) labels.push(known)
        }
        lines.push(text)
      })
      if (lines.length) texts.push(`[${sheet.name}]\n${lines.join('\n')}`)
    })

    const text = texts.join('\n\n')
    const slots: TemplateSlot[] = [
      ...tags.map((label) => ({ label, kind: 'tag' as const })),
      ...labels.map((label) => ({ label, kind: 'label' as const })),
    ]
    return { text, slots, detectedQuestions: detectQuestions(text) }
  } catch (error) {
    return {
      text: '',
      slots: [],
      detectedQuestions: [],
      error: error instanceof Error ? error.message : '엑셀 파일을 읽지 못했습니다.',
    }
  }
}

export async function fillXlsx(
  bytes: ArrayBuffer,
  values: FillValue[],
  sourceName: string,
): Promise<FillResult> {
  const wb = await loadWorkbook(bytes)
  const filled: string[] = []
  const missing: string[] = []
  const lookup = (name: string) => matchFillValue(name, values)

  wb.eachSheet((sheet: any) => {
    // ① {{태그}}
    const tagJobs: { cell: any; text: string }[] = []
    forEachCell(sheet, (cell) => {
      const text = String(cell.text ?? '')
      if (text.includes('{{')) tagJobs.push({ cell, text })
    })
    tagJobs.forEach(({ cell, text }) => {
      let changed = false
      let next = text
      TAG_RE.lastIndex = 0
      next = next.replace(TAG_RE, (whole, rawName: string) => {
        const value = lookup(String(rawName))
        if (!value) {
          const name = String(rawName).trim()
          if (!missing.includes(name)) missing.push(name)
          return whole
        }
        changed = true
        if (!filled.includes(value.label)) filled.push(value.label)
        return value.text
      })
      if (changed) writeCell(cell, next)
    })

    // ② 항목명 칸 옆/아래 빈칸
    const used = new Set<string>()
    const jobs: { row: number; col: number; text: string; value: FillValue }[] = []
    forEachCell(sheet, (cell, row, col) => {
      const text = String(cell.text ?? '').trim()
      if (!usableLabel(text) || text.includes('{{')) return
      const value = lookup(text)
      if (!value) {
        const known = knownLabelName(text)
        if (known && !missing.includes(known)) missing.push(known)
        return
      }
      jobs.push({ row, col, text, value })
    })
    jobs.forEach(({ row, col, value }) => {
      const slot = findSlot(sheet, row, col)
      if (!slot) {
        if (!missing.includes(value.label)) missing.push(value.label)
        return
      }
      const key = slot.cell.address ?? `${slot.row}:${slot.col}`
      if (used.has(key)) return
      used.add(key)
      writeCell(slot.cell, value.text)
      if (!filled.includes(value.label)) filled.push(value.label)
    })
  })

  const buffer = await wb.xlsx.writeBuffer()
  const base = sourceName.replace(/\.[^.]+$/, '') || '양식'
  return {
    blob: new Blob([buffer], { type: XLSX_MIME }),
    fileName: `${base}_채움.xlsx`,
    filled,
    missing: missing.filter((name) => !filled.includes(name)),
  }
}
