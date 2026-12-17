import JSZip from 'jszip'
import { knownLabelName, matchFillValue, type FillValue } from './values'
import { detectQuestions } from './docx'
import { XLSX_MIME, type FillResult, type InspectResult, type TemplateSlot } from './types'

/**
 * `.xlsx` 양식 채우기 — 원본 파일을 열어 **값이 들어갈 칸만** 고치고 다시 묶는다.
 * (ExcelJS 로 통째로 읽고 다시 쓰면 병합 칸의 열 너비·그림이 빠지는 일이 있어,
 *  워드(.docx)와 같은 방식으로 원본 XML 을 직접 고친다.)
 */

const NS_MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const TAG_RE = /\{\{\s*([^{}]{1,40}?)\s*\}\}/g
const XML_DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n'

// ------------------------------------------------------------------ 좌표 계산
function colToIndex(col: string): number {
  let value = 0
  for (const ch of col.toUpperCase()) value = value * 26 + (ch.charCodeAt(0) - 64)
  return value
}

function indexToCol(index: number): string {
  let value = index
  let out = ''
  while (value > 0) {
    const rest = (value - 1) % 26
    out = String.fromCharCode(65 + rest) + out
    value = Math.floor((value - 1) / 26)
  }
  return out
}

export function parseRef(ref: string): { row: number; col: number } {
  const match = /^([A-Z]+)(\d+)$/i.exec(ref)
  if (!match) return { row: 0, col: 0 }
  return { row: Number(match[2]), col: colToIndex(match[1]) }
}

function makeRef(row: number, col: number): string {
  return `${indexToCol(col)}${row}`
}

// ------------------------------------------------------------------ 파일 열기
interface XlsxPackage {
  zip: JSZip
  sheets: { name: string; path: string }[]
  sharedStrings: string[]
  styles: Document | null
}

function parseXml(text: string): Document {
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length) {
    throw new Error('엑셀 문서 구조를 읽지 못했습니다(파일이 손상됐을 수 있습니다).')
  }
  return doc
}

function elements(parent: Element | Document, localName: string): Element[] {
  const list = parent.getElementsByTagNameNS(NS_MAIN, localName)
  if (list.length) return Array.from(list)
  return Array.from(parent.getElementsByTagName(localName))
}

function textOfSi(si: Element): string {
  return elements(si, 't')
    .map((node) => node.textContent ?? '')
    .join('')
}

async function loadPackage(bytes: ArrayBuffer): Promise<XlsxPackage> {
  const zip = await JSZip.loadAsync(bytes)
  const workbookFile = zip.file('xl/workbook.xml')
  if (!workbookFile) throw new Error('엑셀 통합 문서(xl/workbook.xml)를 찾지 못했습니다. .xlsx 파일인지 확인해 주세요.')
  const workbook = parseXml(await workbookFile.async('string'))

  const relsFile = zip.file('xl/_rels/workbook.xml.rels')
  const rels = new Map<string, string>()
  if (relsFile) {
    const relDoc = parseXml(await relsFile.async('string'))
    Array.from(relDoc.getElementsByTagName('Relationship')).forEach((rel) => {
      const id = rel.getAttribute('Id') ?? ''
      const target = rel.getAttribute('Target') ?? ''
      if (id && target && /worksheet/i.test(rel.getAttribute('Type') ?? 'worksheet')) {
        rels.set(id, target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`)
      }
    })
  }

  const sheets: { name: string; path: string }[] = []
  elements(workbook, 'sheet').forEach((sheet, index) => {
    const name = sheet.getAttribute('name') ?? `시트${index + 1}`
    const relId = sheet.getAttribute('r:id') ?? sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') ?? ''
    const path = rels.get(relId) ?? `xl/worksheets/sheet${index + 1}.xml`
    if (zip.file(path)) sheets.push({ name, path })
  })

  const sharedStrings: string[] = []
  const sharedFile = zip.file('xl/sharedStrings.xml')
  if (sharedFile) {
    const sharedDoc = parseXml(await sharedFile.async('string'))
    elements(sharedDoc, 'si').forEach((si) => sharedStrings.push(textOfSi(si)))
  }

  const stylesFile = zip.file('xl/styles.xml')
  const styles = stylesFile ? parseXml(await stylesFile.async('string')) : null
  return { zip, sheets, sharedStrings, styles }
}

// ------------------------------------------------------------------ 칸 읽기
interface CellInfo {
  ref: string
  element: Element | null
  text: string
  style: string | null
}

function cellText(cell: Element, sharedStrings: string[]): string {
  const type = cell.getAttribute('t') ?? ''
  if (type === 'inlineStr') {
    const is = elements(cell, 'is')[0]
    return is ? elements(is, 't').map((node) => node.textContent ?? '').join('') : ''
  }
  const v = elements(cell, 'v')[0]
  const raw = v?.textContent ?? ''
  if (type === 's') {
    const index = Number(raw)
    return Number.isFinite(index) ? sharedStrings[index] ?? '' : ''
  }
  return raw
}

function sheetCells(sheetDoc: Document, sharedStrings: string[]): Map<string, CellInfo> {
  const map = new Map<string, CellInfo>()
  elements(sheetDoc, 'c').forEach((cell) => {
    const ref = cell.getAttribute('r') ?? ''
    if (!ref) return
    map.set(ref.toUpperCase(), {
      ref: ref.toUpperCase(),
      element: cell,
      text: cellText(cell, sharedStrings),
      style: cell.getAttribute('s'),
    })
  })
  return map
}

interface MergeMap {
  masterOf: (ref: string) => string | null // 이 칸을 덮는 병합의 기준 칸
  rangeOf: (ref: string) => { start: string; end: string } | null
}

function mergeMap(sheetDoc: Document): MergeMap {
  const ranges: { start: string; end: string; startRow: number; startCol: number; endRow: number; endCol: number }[] = []
  const containers = [
    ...Array.from(sheetDoc.getElementsByTagNameNS(NS_MAIN, 'mergeCells')),
    ...Array.from(sheetDoc.getElementsByTagName('mergeCells')),
  ]
  const seen = new Set<Element>()
  containers.forEach((container) => {
    if (seen.has(container)) return
    seen.add(container)
    Array.from(container.getElementsByTagName('mergeCell')).forEach((merge) => {
      const ref = merge.getAttribute('ref') ?? ''
      const [start, end] = ref.split(':')
      if (!start || !end) return
      const a = parseRef(start)
      const b = parseRef(end)
      ranges.push({ start, end, startRow: Math.min(a.row, b.row), startCol: Math.min(a.col, b.col), endRow: Math.max(a.row, b.row), endCol: Math.max(a.col, b.col) })
    })
  })

  return {
    rangeOf(ref) {
      const { row, col } = parseRef(ref)
      const found = ranges.find((r) => row >= r.startRow && row <= r.endRow && col >= r.startCol && col <= r.endCol)
      return found ? { start: found.start, end: found.end } : null
    },
    masterOf(ref) {
      const { row, col } = parseRef(ref)
      const found = ranges.find((r) => row >= r.startRow && row <= r.endRow && col >= r.startCol && col <= r.endCol)
      return found ? makeRef(found.startRow, found.startCol) : null
    },
  }
}

function isBlank(text: string): boolean {
  const trimmed = text.trim()
  return trimmed === '' || /^[-–—_~.\s]{1,6}$/.test(trimmed)
}

// ------------------------------------------------------------------ 칸 쓰기
function ensureRow(sheetDoc: Document, row: number): Element {
  const sheetData = elements(sheetDoc, 'sheetData')[0]
  if (!sheetData) throw new Error('시트 데이터를 찾지 못했습니다.')
  const rows = elements(sheetData, 'row')
  const existing = rows.find((item) => Number(item.getAttribute('r')) === row)
  if (existing) return existing
  const created = sheetDoc.createElementNS(NS_MAIN, 'row')
  created.setAttribute('r', String(row))
  const next = rows.find((item) => Number(item.getAttribute('r')) > row)
  if (next) sheetData.insertBefore(created, next)
  else sheetData.appendChild(created)
  return created
}

function ensureCell(sheetDoc: Document, ref: string, sharedStrings: string[]): CellInfo {
  const { row, col } = parseRef(ref)
  const rowElement = ensureRow(sheetDoc, row)
  const cells = elements(rowElement, 'c')
  const existing = cells.find((cell) => (cell.getAttribute('r') ?? '').toUpperCase() === ref)
  if (existing) {
    return { ref, element: existing, text: cellText(existing, sharedStrings), style: existing.getAttribute('s') }
  }
  const created = sheetDoc.createElementNS(NS_MAIN, 'c')
  created.setAttribute('r', ref)
  const next = cells.find((cell) => parseRef(cell.getAttribute('r') ?? '').col > col)
  if (next) rowElement.insertBefore(created, next)
  else rowElement.appendChild(created)
  return { ref, element: created, text: '', style: null }
}

/** 칸에 글을 넣는다 — 원래 서식(s)은 그대로 두고 값만 인라인 문자열로 바꾼다. */
function writeCell(sheetDoc: Document, ref: string, text: string, sharedStrings: string[], newStyle?: string | null): string | null {
  const cell = ensureCell(sheetDoc, ref, sharedStrings)
  const element = cell.element as Element
  Array.from(element.childNodes).forEach((child) => element.removeChild(child))
  element.setAttribute('t', 'inlineStr')
  // 서식이 없던 칸은 글을 넣으며 줄바꿈 서식을 새로 붙인다(기본 서식 0 은 읽는 쪽이 무시하기도 한다).
  if (!element.getAttribute('s') && newStyle) element.setAttribute('s', newStyle)
  const is = sheetDoc.createElementNS(NS_MAIN, 'is')
  const t = sheetDoc.createElementNS(NS_MAIN, 't')
  t.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve')
  t.textContent = text
  is.appendChild(t)
  element.appendChild(is)
  return element.getAttribute('s')
}

/** 글을 넣을 칸에 쓸 '줄바꿈 + 위쪽 정렬' 서식을 만든다(한 번만 추가). */
function wrappedStyleIndex(styles: Document | null): string | null {
  if (!styles) return null
  const cellXfs = elements(styles, 'cellXfs')[0]
  if (!cellXfs) return null
  const index = cellXfs.children.length
  const base = cellXfs.children[0] as Element | undefined
  const xf = base ? (base.cloneNode(true) as Element) : styles.createElementNS(NS_MAIN, 'xf')
  Array.from(xf.getElementsByTagName('alignment')).forEach((node) => xf.removeChild(node))
  const alignment = styles.createElementNS(NS_MAIN, 'alignment')
  alignment.setAttribute('vertical', 'top')
  alignment.setAttribute('wrapText', '1')
  xf.appendChild(alignment)
  xf.setAttribute('applyAlignment', '1')
  cellXfs.appendChild(xf)
  cellXfs.setAttribute('count', String(index + 1))
  return String(index)
}

function ensureWrap(styles: Document | null, style: string | null): void {
  if (!styles) return
  const cellXfs = elements(styles, 'cellXfs')[0]
  if (!cellXfs) return
  const index = Number(style ?? 0)
  const xf = cellXfs.children[index] as Element | undefined
  if (!xf) return
  let alignment = Array.from(xf.getElementsByTagName('alignment'))[0]
  if (!alignment) {
    alignment = styles.createElementNS(NS_MAIN, 'alignment')
    const protection = Array.from(xf.getElementsByTagName('protection'))[0]
    if (protection) xf.insertBefore(alignment, protection)
    else xf.appendChild(alignment)
  }
  alignment.setAttribute('wrapText', '1')
  if (!alignment.getAttribute('vertical')) alignment.setAttribute('vertical', 'top')
  xf.setAttribute('applyAlignment', '1')
}

// ------------------------------------------------------------------ 찾기
function forEachCell(sheetDoc: Document, sharedStrings: string[], visit: (info: CellInfo, row: number, col: number) => void): void {
  const cells = sheetCells(sheetDoc, sharedStrings)
  cells.forEach((info) => {
    const { row, col } = parseRef(info.ref)
    visit(info, row, col)
  })
}

function findSlot(
  cells: Map<string, CellInfo>,
  merges: MergeMap,
  row: number,
  col: number,
): { ref: string; style: string | null } | null {
  const pick = (r: number, c: number) => {
    const ref = makeRef(r, c)
    const master = merges.masterOf(ref)
    if (master && master !== ref) return null // 병합된 나머지 칸은 건너뛴다
    const info = cells.get(ref)
    if (info && !isBlank(info.text)) return null
    return { ref, style: info?.style ?? null }
  }
  for (let c = col + 1; c <= col + 3; c += 1) {
    const found = pick(row, c)
    if (found) return found
  }
  for (let r = row + 1; r <= row + 2; r += 1) {
    const found = pick(r, col)
    if (found) return found
  }
  return null
}

// ------------------------------------------------------------------ 공개 API
export async function inspectXlsxXml(bytes: ArrayBuffer): Promise<InspectResult> {
  try {
    const pkg = await loadPackage(bytes)
    const texts: string[] = []
    const tags: string[] = []
    const labels: string[] = []

    for (const sheet of pkg.sheets) {
      const sheetDoc = parseXml(await pkg.zip.file(sheet.path)!.async('string'))
      const cells = sheetCells(sheetDoc, pkg.sharedStrings)
      const merges = mergeMap(sheetDoc)
      const lines: string[] = []
      forEachCell(sheetDoc, pkg.sharedStrings, (info, row, col) => {
        const text = info.text.trim()
        if (!text) return
        if (text.includes('{{')) {
          TAG_RE.lastIndex = 0
          let match: RegExpExecArray | null
          while ((match = TAG_RE.exec(text))) {
            const name = match[1].trim()
            if (name && !tags.includes(name)) tags.push(name)
          }
        }
        if (text.length <= 32 && !text.includes('\n')) {
          const known = knownLabelName(text)
          if (known && !labels.includes(known) && findSlot(cells, merges, row, col)) labels.push(known)
        }
        lines.push(text)
      })
      if (lines.length) texts.push(`[${sheet.name}]\n${lines.join('\n')}`)
    }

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

export async function fillXlsxXml(bytes: ArrayBuffer, values: FillValue[], sourceName: string): Promise<FillResult> {
  const pkg = await loadPackage(bytes)
  const filled: string[] = []
  const missing: string[] = []
  const lookup = (name: string) => matchFillValue(name, values)
  const changedSheets: { path: string; doc: Document }[] = []
  let spareStyle: string | null | undefined
  /** 서식이 없던 칸에 쓸 줄바꿈 서식(한 번 만들어 재사용). */
  const wrapStyle = () => {
    if (spareStyle === undefined) spareStyle = wrappedStyleIndex(pkg.styles)
    return spareStyle
  }

  for (const sheet of pkg.sheets) {
    const entry = pkg.zip.file(sheet.path)
    if (!entry) continue
    const sheetDoc = parseXml(await entry.async('string'))
    const cells = sheetCells(sheetDoc, pkg.sharedStrings)
    const merges = mergeMap(sheetDoc)
    let changed = false

    // ① {{태그}}
    cells.forEach((info) => {
      if (!info.text.includes('{{')) return
      let next = info.text
      let touched = false
      TAG_RE.lastIndex = 0
      next = next.replace(TAG_RE, (whole, rawName: string) => {
        const value = lookup(String(rawName))
        if (!value) {
          const name = String(rawName).trim()
          if (!missing.includes(name)) missing.push(name)
          return whole
        }
        touched = true
        if (!filled.includes(value.label)) filled.push(value.label)
        return value.text
      })
      if (!touched) return
      // 태그가 글 중간에 있던 칸은 나머지 글을 살린다.
      const style = writeCell(sheetDoc, info.ref, next, pkg.sharedStrings, wrapStyle())
      ensureWrap(pkg.styles, style)
      changed = true
    })

    // ② 항목명 칸 옆/아래 빈칸
    const used = new Set<string>()
    const jobs: { row: number; col: number; value: FillValue; style: string | null }[] = []
    forEachCell(sheetDoc, pkg.sharedStrings, (info, row, col) => {
      const text = info.text.trim()
      if (!text || text.length > 32 || text.includes('\n') || text.includes('{{')) return
      const value = lookup(text)
      if (!value) {
        const known = knownLabelName(text)
        if (known && !missing.includes(known)) missing.push(known)
        return
      }
      jobs.push({ row, col, value, style: info.style })
    })
    jobs.forEach(({ row, col, value, style }) => {
      const slot = findSlot(cells, merges, row, col)
      if (!slot) {
        if (!missing.includes(value.label)) missing.push(value.label)
        return
      }
      if (used.has(slot.ref)) return
      used.add(slot.ref)
      const usedStyle = writeCell(sheetDoc, slot.ref, value.text, pkg.sharedStrings, slot.style ?? style ?? wrapStyle())
      ensureWrap(pkg.styles, usedStyle)
      if (!filled.includes(value.label)) filled.push(value.label)
      changed = true
    })

    if (changed) changedSheets.push({ path: sheet.path, doc: sheetDoc })
  }

  for (const { path, doc } of changedSheets) {
    const xml = new XMLSerializer().serializeToString(doc)
    pkg.zip.file(path, xml.startsWith('<?xml') ? xml : `${XML_DECL}${xml}`)
  }
  if (changedSheets.length && pkg.styles) {
    const stylesXml = new XMLSerializer().serializeToString(pkg.styles)
    pkg.zip.file('xl/styles.xml', stylesXml.startsWith('<?xml') ? stylesXml : `${XML_DECL}${stylesXml}`)
  }

  const buffer = await pkg.zip.generateAsync({
    type: 'arraybuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
    mimeType: XLSX_MIME,
  })
  const base = sourceName.replace(/\.[^.]+$/, '') || '양식'
  return {
    blob: new Blob([buffer], { type: XLSX_MIME }),
    fileName: `${base}_채움.xlsx`,
    filled,
    missing: missing.filter((name) => !filled.includes(name)),
  }
}
