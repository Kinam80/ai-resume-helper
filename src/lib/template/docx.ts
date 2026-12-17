import JSZip from 'jszip'
import { knownLabelName, matchFillValue, type FillValue } from './values'
import { DOCX_MIME, type FillResult, type InspectResult, type TemplateSlot } from './types'

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const XML_NS = 'http://www.w3.org/XML/1998/namespace'
const TAG_RE = /\{\{\s*([^{}]{1,40}?)\s*\}\}/g

/** 양식에 쓸 수 있는 최대 크기(브라우저 메모리 보호) */
export const MAX_TEMPLATE_BYTES = 12 * 1024 * 1024

interface LoadedDocx {
  zip: JSZip
  doc: Document
  root: Element
}

function parseXml(text: string): Document {
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length) {
    throw new Error('문서 구조를 읽지 못했습니다(Word 파일이 손상됐을 수 있습니다).')
  }
  return doc
}

export async function loadDocx(bytes: ArrayBuffer): Promise<LoadedDocx> {
  const zip = await JSZip.loadAsync(bytes)
  const entry = zip.file('word/document.xml')
  if (!entry) throw new Error('Word 본문(word/document.xml)을 찾지 못했습니다. .docx 파일인지 확인해 주세요.')
  const doc = parseXml(await entry.async('string'))
  const root = doc.documentElement
  if (!root) throw new Error('Word 본문이 비어 있습니다.')
  return { zip, doc, root }
}

/** 문단 안의 `w:t` 조각들을 이어 붙인 글자 — Word 는 한 단어도 여러 조각(run)으로 쪼개 둔다. */
function runsText(p: Element): string {
  return Array.from(p.getElementsByTagName('w:t'))
    .map((node) => node.textContent ?? '')
    .join('')
}

/** 문단이 화면에 보이는 글 — 줄바꿈(w:br)·탭도 살린다. */
function paragraphText(p: Element): string {
  let out = ''
  const walk = (node: Node) => {
    node.childNodes.forEach((child) => {
      if (child.nodeType !== 1) return
      const el = child as Element
      const name = el.localName
      if (name === 't') out += el.textContent ?? ''
      else if (name === 'br' || name === 'cr') out += '\n'
      else if (name === 'tab') out += '\t'
      else if (name !== 'rPr' && name !== 'pPr' && name !== 'delText') walk(child)
    })
  }
  walk(p)
  return out
}

/** 표 안쪽 문단까지 문서 순서대로. */
function allParagraphs(root: Element): Element[] {
  return Array.from(root.getElementsByTagName('w:p'))
}

function directChildren(parent: Element, localName: string): Element[] {
  return Array.from(parent.childNodes).filter(
    (node): node is Element => node.nodeType === 1 && (node as Element).localName === localName,
  )
}

function isInsideTable(el: Element): boolean {
  let node = el.parentNode
  while (node && node.nodeType === 1) {
    if ((node as Element).localName === 'tc') return true
    node = node.parentNode
  }
  return false
}

// ------------------------------------------------------------------ 텍스트 쓰기
function makeRun(doc: Document, text: string, rPr?: Element | null): Element {
  const run = doc.createElementNS(W_NS, 'w:r')
  if (rPr) run.appendChild(rPr.cloneNode(true))
  const lines = String(text ?? '').split('\n')
  lines.forEach((line, index) => {
    if (index > 0) run.appendChild(doc.createElementNS(W_NS, 'w:br'))
    if (line === '' && index > 0) return
    const t = doc.createElementNS(W_NS, 'w:t')
    t.setAttributeNS(XML_NS, 'xml:space', 'preserve')
    t.textContent = line
    run.appendChild(t)
  })
  return run
}

/** run 하나의 글을 바꾼다 — 서식(rPr)은 그대로 두고 내용만. 줄바꿈은 w:br 로. */
function setRunText(doc: Document, run: Element, text: string): void {
  const rPr = directChildren(run, 'rPr')[0] ?? null
  Array.from(run.childNodes).forEach((child) => run.removeChild(child))
  if (rPr) run.appendChild(rPr)
  const lines = String(text ?? '').split('\n')
  lines.forEach((line, index) => {
    if (index > 0) run.appendChild(doc.createElementNS(W_NS, 'w:br'))
    const t = doc.createElementNS(W_NS, 'w:t')
    t.setAttributeNS(XML_NS, 'xml:space', 'preserve')
    t.textContent = line
    run.appendChild(t)
  })
}

interface RunRef {
  t: Element
  run: Element
  start: number
  end: number
  text: string
}

function collectTextRuns(p: Element): RunRef[] {
  const refs: RunRef[] = []
  let offset = 0
  Array.from(p.getElementsByTagName('w:t')).forEach((t) => {
    const text = t.textContent ?? ''
    const parent = t.parentNode as Element | null
    if (!parent) return
    refs.push({ t, run: parent, start: offset, end: offset + text.length, text })
    offset += text.length
  })
  return refs
}

/** [start, end) 구간 글을 value 로 바꾼다 — 조각(run)이 쪼개져 있어도 된다. */
function replaceSpan(doc: Document, refs: RunRef[], start: number, end: number, value: string): boolean {
  if (!refs.length) return false
  let firstIdx = -1
  for (let i = 0; i < refs.length; i += 1) {
    if (start >= refs[i].start && start < refs[i].end) {
      firstIdx = i
      break
    }
  }
  if (firstIdx < 0) return false
  let lastIdx = refs.length - 1
  for (let i = firstIdx; i < refs.length; i += 1) {
    if (end <= refs[i].end) {
      lastIdx = i
      break
    }
  }
  const first = refs[firstIdx]
  const last = refs[lastIdx]
  const prefix = first.text.slice(0, Math.max(0, start - first.start))
  const suffix = lastIdx === firstIdx ? last.text.slice(Math.max(0, end - first.start)) : last.text.slice(Math.max(0, end - last.start))

  if (lastIdx === firstIdx) {
    setRunText(doc, first.run, prefix + value + suffix)
  } else {
    setRunText(doc, first.run, prefix + value)
    for (let i = firstIdx + 1; i < lastIdx; i += 1) setRunText(doc, refs[i].run, '')
    setRunText(doc, last.run, suffix)
  }
  return true
}

/** 한 문단의 `{{태그}}` 를 모두 바꾼다. 모르는 태그는 그대로 두고 missing 에 남긴다. */
function replaceTagsInParagraph(
  doc: Document,
  p: Element,
  lookup: (name: string) => FillValue | undefined,
  filled: string[],
  missing: string[],
): boolean {
  let changed = false
  for (let guard = 0; guard < 40; guard += 1) {
    const refs = collectTextRuns(p)
    if (!refs.length) break
    const text = refs.map((item) => item.text).join('')
    TAG_RE.lastIndex = 0
    let match: RegExpExecArray | null = null
    let value: FillValue | undefined
    while ((match = TAG_RE.exec(text))) {
      const found = lookup(match[1])
      if (found) {
        value = found
        break
      }
      if (!missing.includes(match[1].trim())) missing.push(match[1].trim())
    }
    if (!match || !value) break
    const ok = replaceSpan(doc, refs, match.index, match.index + match[0].length, value.text)
    if (!ok) break
    filled.push(value.label)
    changed = true
  }
  return changed
}

// ------------------------------------------------------------------ 칸 채우기
/** 표의 한 칸 내용을 여러 줄로 채운다 — 기존 문단의 서식(글꼴·크기·정렬)을 물려받는다. */
function fillCell(doc: Document, tc: Element, text: string, fallbackRPr: Element | null): void {
  const paragraphs = directChildren(tc, 'p')
  const template = paragraphs[0]
  const templateRun = template ? directChildren(template, 'r')[0] : undefined
  const rPr = directChildren(templateRun ?? (template as Element) ?? tc, 'rPr')[0] ?? fallbackRPr
  const pPr = template ? directChildren(template, 'pPr')[0] : undefined

  paragraphs.forEach((p) => tc.removeChild(p))

  const lines = String(text ?? '').split('\n')
  lines.forEach((line) => {
    const p = doc.createElementNS(W_NS, 'w:p')
    if (pPr) p.appendChild(pPr.cloneNode(true))
    if (line.trim() !== '') {
      p.appendChild(makeRun(doc, line, rPr ?? null))
    }
    tc.appendChild(p)
  })
  if (!lines.length) tc.appendChild(doc.createElementNS(W_NS, 'w:p'))
}

function cellText(tc: Element): string {
  return directChildren(tc, 'p')
    .map((p) => paragraphText(p))
    .join('\n')
    .trim()
}

function isEmptyCell(tc: Element): boolean {
  return cellText(tc) === ''
}

/** 표 안에서 항목명 칸의 오른쪽 → 아래 순서로 빈 칸을 찾는다. */
function findSlotCell(tbl: Element, tc: Element): Element | null {
  const rows = directChildren(tbl, 'tr')
  let rowIndex = -1
  let colIndex = -1
  for (let r = 0; r < rows.length; r += 1) {
    const cells = directChildren(rows[r], 'tc')
    const c = cells.indexOf(tc)
    if (c >= 0) {
      rowIndex = r
      colIndex = c
      break
    }
  }
  if (rowIndex < 0) return null
  const currentRow = directChildren(rows[rowIndex], 'tc')

  // ① 같은 줄 오른쪽 (최대 3칸 — 병합 칸을 건너뛴다)
  for (let c = colIndex + 1; c <= colIndex + 3 && c < currentRow.length; c += 1) {
    if (isEmptyCell(currentRow[c])) return currentRow[c]
  }
  // ② 바로 아래 줄 같은 위치
  for (let r = rowIndex + 1; r <= rowIndex + 2 && r < rows.length; r += 1) {
    const cells = directChildren(rows[r], 'tc')
    const target = cells[colIndex]
    if (target && isEmptyCell(target)) return target
  }
  return null
}

function firstRPr(node: Element): Element | null {
  const run = node.getElementsByTagName('w:r')[0]
  const fromRun = run ? directChildren(run, 'rPr')[0] : undefined
  if (fromRun) return fromRun
  return null
}

// ------------------------------------------------------------------ 찾기
function collectTags(root: Element): string[] {
  const out: string[] = []
  allParagraphs(root).forEach((p) => {
    const text = runsText(p)
    if (!text.includes('{{')) return
    TAG_RE.lastIndex = 0
    let match: RegExpExecArray | null
    while ((match = TAG_RE.exec(text))) {
      const name = match[1].trim()
      if (name && !out.includes(name)) out.push(name)
    }
  })
  return out
}

function collectLabels(root: Element): string[] {
  const out: string[] = []
  const add = (raw: string) => {
    const trimmed = raw.trim()
    if (!trimmed || trimmed.length > 32) return
    const name = knownLabelName(trimmed)
    if (name && !out.includes(name)) out.push(name)
  }
  // 표 칸
  Array.from(root.getElementsByTagName('w:tbl')).forEach((tbl) => {
    directChildren(tbl, 'tr').forEach((tr) => {
      directChildren(tr, 'tc').forEach((tc) => {
        if (directChildren(tc, 'p').length <= 1) add(cellText(tc))
      })
    })
  })
  // 표 밖 문단(예: "지원동기:")
  allParagraphs(root).forEach((p) => {
    if (isInsideTable(p)) return
    const text = paragraphText(p).trim()
    if (text.endsWith(':') || text.endsWith('：')) add(text.replace(/[:：]\s*$/, ''))
  })
  return out
}

export async function inspectDocx(bytes: ArrayBuffer): Promise<InspectResult> {
  try {
    const { root } = await loadDocx(bytes)
    const text = allParagraphs(root)
      .map((p) => paragraphText(p).trim())
      .filter(Boolean)
      .join('\n')
    const slots: TemplateSlot[] = [
      ...collectTags(root).map((label) => ({ label, kind: 'tag' as const })),
      ...collectLabels(root).map((label) => ({ label, kind: 'label' as const })),
    ]
    return { text, slots, detectedQuestions: detectQuestions(text) }
  } catch (error) {
    return {
      text: '',
      slots: [],
      detectedQuestions: [],
      error: error instanceof Error ? error.message : 'Word 파일을 읽지 못했습니다.',
    }
  }
}

/** 글에서 '1. 지원동기' 같은 문항 제목을 뽑는다(커스텀 문항 제안용). */
export function detectQuestions(text: string): string[] {
  const out: string[] = []
  const lines = String(text ?? '').split('\n')
  for (const raw of lines) {
    const line = raw.trim()
    if (!line || line.length > 34) continue
    const numbered = line.match(/^(?:\d{1,2}\s*[.)]|[①-⑩]|Q\s*\d*[.)]?)\s*(.+)$/i)
    const candidate = (numbered ? numbered[1] : line).replace(/[:：]\s*$/, '').trim()
    if (!candidate || candidate.length < 2 || candidate.length > 24) continue
    if (/[.!?]$/.test(candidate)) continue
    const known =
      /(지원동기|직무역량|입사\s*후|포부|성장\s*과정|성장\s*배경|실패|극복|협업|갈등|성격|장단점|자기소개|경험|역량|동기|목표)/.test(
        candidate,
      )
    const sectionOnly = /^(핵심역량|역량|경력|경험|요약|한줄요약|면접|질문|자기소개|자기소개서|날짜|회사|직무|지원직무)$/.test(
      candidate.replace(/\s/g, ''),
    )
    if ((numbered || known) && !sectionOnly) {
      if (!out.includes(candidate)) out.push(candidate)
    }
    if (out.length >= 6) break
  }
  return out
}

// ------------------------------------------------------------------ 채우기
export async function fillDocx(
  bytes: ArrayBuffer,
  values: FillValue[],
  sourceName: string,
): Promise<FillResult> {
  const { zip, doc, root } = await loadDocx(bytes)
  const filled: string[] = []
  const missing: string[] = []
  const lookup = (name: string) => matchFillValue(name, values)

  // ① {{태그}} — 표 안팎 모두
  allParagraphs(root).forEach((p) => {
    if (runsText(p).includes('{{')) replaceTagsInParagraph(doc, p, lookup, filled, missing)
  })

  // ② 표: 항목명 칸 옆/아래 빈칸
  const usedCells = new Set<Element>()
  Array.from(root.getElementsByTagName('w:tbl')).forEach((tbl) => {
    directChildren(tbl, 'tr').forEach((tr) => {
      const cells = directChildren(tr, 'tc')
      cells.forEach((tc) => {
        if (usedCells.has(tc)) return
        const label = cellText(tc)
        if (!label || label.length > 32 || label.includes('\n')) return
        const value = lookup(label)
        if (!value) {
          const known = knownLabelName(label)
          if (known && !missing.includes(known)) missing.push(known)
          return
        }
        const target = findSlotCell(tbl, tc)
        if (!target) {
          if (!missing.includes(value.label)) missing.push(value.label)
          return
        }
        fillCell(doc, target, value.text, firstRPr(tc))
        usedCells.add(target)
        if (!filled.includes(value.label)) filled.push(value.label)
      })
    })
  })

  // ③ 표 밖 "지원동기:" 문단 — 다음 빈 문단에 채운다.
  allParagraphs(root).forEach((p) => {
    if (isInsideTable(p)) return
    const raw = paragraphText(p).trim()
    if (!raw.endsWith(':') && !raw.endsWith('：')) return
    const name = raw.replace(/[:：]\s*$/, '')
    if (name.length > 32) return
    const value = lookup(name)
    if (!value) return
    const body = p.parentNode as Element | null
    if (!body) return
    const siblings = directChildren(body, 'p')
    const index = siblings.indexOf(p)
    const next = siblings[index + 1]
    if (!next || paragraphText(next).trim() !== '') return
    const rPr = firstRPr(p)
    while (next.firstChild) next.removeChild(next.firstChild)
    makeRun(doc, value.text, rPr).childNodes.forEach((node) => next.appendChild(node.cloneNode(true)))
    if (!filled.includes(value.label)) filled.push(value.label)
  })

  const xml = new XMLSerializer().serializeToString(doc)
  const withDeclaration = xml.startsWith('<?xml')
    ? xml
    : `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n${xml}`
  zip.file('word/document.xml', withDeclaration)
  const buffer = await zip.generateAsync({
    type: 'arraybuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
    mimeType: DOCX_MIME,
  })

  const base = sourceName.replace(/\.[^.]+$/, '') || '양식'
  return {
    blob: new Blob([buffer], { type: DOCX_MIME }),
    fileName: `${base}_채움.docx`,
    filled,
    missing: missing.filter((name) => !filled.includes(name)),
  }
}

