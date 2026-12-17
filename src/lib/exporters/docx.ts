import { countWithSpaces } from '../charCount'
import { exportFileName, type ExportDoc } from './model'

/* eslint-disable @typescript-eslint/no-explicit-any */
let cached: any = null

/** `docx` 는 무겁다 — 워드 내보내기를 누를 때만 불러온다(첫 화면 번들을 가볍게). */
async function loadDocxLib(): Promise<any> {
  if (cached) return cached
  cached = await import('docx')
  return cached
}

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const BLUE = '1B3A8A'
const INK = '111827'
const GRAY = '6B7280'
const FONT = 'Malgun Gothic'

/**
 * `.docx` 내보내기 — Word·한글에서 바로 열어 고칠 수 있는 이력서·자소서 문서.
 * 선택한 양식(표준·성과 강조·잠재력)에 따라 순서와 머리말이 달라진다.
 */
export async function buildResumeDocx(doc: ExportDoc): Promise<{ blob: Blob; fileName: string }> {
  const { AlignmentType, BorderStyle, Document, Packer, Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, WidthType } =
    await loadDocxLib()

  const heading = (text: string) =>
    new Paragraph({
      spacing: { before: 300, after: 140 },
      border: { bottom: { color: 'C7D2FE', size: 6, style: BorderStyle.SINGLE, space: 4 } },
      children: [new TextRun({ text, bold: true, size: 24, color: BLUE, font: FONT })],
    })

  const subHeading = (text: string, note?: string) =>
    new Paragraph({
      spacing: { before: 180, after: 60 },
      children: [
        new TextRun({ text, bold: true, size: 21, color: INK, font: FONT }),
        ...(note ? [new TextRun({ text: `   ${note}`, size: 17, color: GRAY, font: FONT })] : []),
      ],
    })

  const body = (text: string, options: { italic?: boolean; color?: string; size?: number } = {}) =>
    new Paragraph({
      spacing: { after: 90, line: 320 },
      alignment: AlignmentType.JUSTIFIED,
      children: [
        new TextRun({
          text,
          size: options.size ?? 21,
          color: options.color ?? INK,
          italics: options.italic,
          font: FONT,
        }),
      ],
    })

  const bullet = (text: string) =>
    new Paragraph({
      spacing: { after: 60, line: 300 },
      indent: { left: 260, hanging: 220 },
      children: [new TextRun({ text: `•  ${text}`, size: 21, color: INK, font: FONT })],
    })

  const grey = (text: string) =>
    new Paragraph({
      spacing: { after: 120 },
      children: [new TextRun({ text, size: 17, color: GRAY, font: FONT })],
    })

  const spacer = (after = 120) => new Paragraph({ spacing: { after }, children: [new TextRun({ text: '', size: 12 })] })

  /** 성과 강조형 머리의 옅은 파란 상자 — 핵심 역량을 표(table)로 감싼다. */
  const highlightBox = (lines: string[]) =>
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: {
        top: { style: BorderStyle.SINGLE, size: 4, color: 'BFDBFE' },
        bottom: { style: BorderStyle.SINGLE, size: 4, color: 'BFDBFE' },
        left: { style: BorderStyle.SINGLE, size: 4, color: 'BFDBFE' },
        right: { style: BorderStyle.SINGLE, size: 4, color: 'BFDBFE' },
        insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'EFF6FF' },
              margins: { top: 160, bottom: 160, left: 200, right: 200 },
              children: lines.map(
                (line, index) =>
                  new Paragraph({
                    spacing: { after: index === lines.length - 1 ? 0 : 70, line: 300 },
                    children: [new TextRun({ text: line, size: 21, color: INK, font: FONT })],
                  }),
              ),
            }),
          ],
        }),
      ],
    })

  const children: any[] = [
    new Paragraph({
      spacing: { after: 40 },
      children: [new TextRun({ text: doc.title, bold: true, size: 34, color: INK, font: FONT })],
    }),
    new Paragraph({
      spacing: { after: 40 },
      children: [new TextRun({ text: doc.subtitle, bold: true, size: 24, color: BLUE, font: FONT })],
    }),
    new Paragraph({
      spacing: { after: 200 },
      border: { bottom: { color: 'CBD5E1', size: 8, style: BorderStyle.SINGLE, space: 6 } },
      children: [new TextRun({ text: `${doc.meta}  ·  ${doc.date}`, size: 17, color: GRAY, font: FONT })],
    }),
  ]

  if (doc.style === 'achievement' && doc.summary?.strengths.length) {
    children.push(
      new Paragraph({
        spacing: { after: 100 },
        children: [new TextRun({ text: doc.heads.strengths, bold: true, size: 20, color: BLUE, font: FONT })],
      }),
      highlightBox(doc.summary.strengths.map((item: string) => `·  ${item}`)),
      spacer(140),
    )
  }

  for (const key of doc.order) {
    if (key === 'summary' && doc.summary) {
      children.push(heading(doc.heads.summary), body(doc.summary.headline))
      if (doc.summary.strengths.length && doc.style !== 'achievement') {
        children.push(heading(doc.heads.strengths))
        doc.summary.strengths.forEach((item: string) => children.push(bullet(item)))
      }
    }

    if (key === 'bullets' && doc.bullets.length) {
      children.push(heading(doc.heads.bullets))
      doc.bullets.forEach((item) => children.push(bullet(item)))
    }

    if (key === 'letters' && doc.letters.length) {
      children.push(heading(doc.heads.letters))
      doc.letters.forEach((letter) => {
        children.push(
          subHeading(
            letter.title,
            letter.targetChars ? `${countWithSpaces(letter.body)}자 / 목표 ${letter.targetChars}자` : undefined,
          ),
        )
        letter.body
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean)
          .forEach((line) => children.push(body(line)))
      })
    }

    if (key === 'questions' && doc.questions.length) {
      children.push(heading(doc.heads.questions))
      doc.questions.forEach((item, index) => {
        children.push(
          new Paragraph({
            spacing: { before: 120, after: 40, line: 300 },
            children: [
              new TextRun({ text: `Q${index + 1}. ${item.question}`, bold: true, size: 21, color: INK, font: FONT }),
            ],
          }),
        )
        if (item.tip) children.push(body(`답변 팁 · ${item.tip}`, { italic: true, color: GRAY, size: 19 }))
        if (doc.includeMemos && item.memo) {
          children.push(body(`내 답변 메모 · ${item.memo.replace(/\n/g, ' / ')}`, { color: BLUE, size: 19 }))
        }
      })
    }
  }

  children.push(grey('AI 이력서·자소서 도우미로 만든 초안입니다. 지원 전에 사실 관계와 수치를 꼭 확인하세요.'))

  const document = new Document({
    creator: 'AI 이력서·자소서 도우미',
    title: `${doc.title} — ${doc.subtitle}`,
    description: doc.styleName,
    styles: {
      default: {
        document: {
          run: { font: FONT, size: 21, color: INK },
          paragraph: { spacing: { after: 80, line: 300 } },
        },
      },
    },
    sections: [
      {
        properties: { page: { margin: { top: 850, bottom: 850, left: 900, right: 900 } } },
        children,
      },
    ],
  })

  const blob = await Packer.toBlob(document)
  return {
    blob: new Blob([blob], { type: DOCX_MIME }),
    fileName: exportFileName(doc, 'docx'),
  }
}
