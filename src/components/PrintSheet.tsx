import type { CoverPrompt, ResumeResult, TemplateStyle } from '../types'
import { buildExportDoc } from '../lib/exporters/model'

interface Props {
  result: ResumeResult
  letters: string[]
  prompts: CoverPrompt[]
  style: TemplateStyle
  memos: Record<number, string>
  includeMemos: boolean
}

/**
 * 인쇄·PDF 저장 전용 화면 — 화면 UI 는 `.no-print`, 이 문서는 인쇄에서만 보인다.
 * 고른 양식(표준·성과 강조·잠재력)에 따라 섹션 순서와 제목이 바뀐다.
 */
export default function PrintSheet({ result, letters, prompts, style, memos, includeMemos }: Props) {
  const doc = buildExportDoc(result, letters, prompts, style, memos, includeMemos)

  return (
    <div className="print-sheet" aria-hidden="true">
      <div className="print-head">
        <p className="print-kicker">{doc.title}</p>
        <h1>{doc.subtitle}</h1>
        <p className="print-meta">
          {doc.meta} · {doc.date}
        </p>
      </div>

      {doc.order.map((key) => {
        if (key === 'summary' && doc.summary) {
          return (
            <section className="print-section" key={key}>
              <h2>{doc.heads.summary}</h2>
              <p className="print-headline">{doc.summary.headline}</p>
              {doc.summary.strengths.length ? (
                <>
                  <h2>{doc.heads.strengths}</h2>
                  <ul className="print-strengths">
                    {doc.summary.strengths.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </>
              ) : null}
            </section>
          )
        }
        if (key === 'bullets' && doc.bullets.length) {
          return (
            <section className="print-section" key={key}>
              <h2>{doc.heads.bullets}</h2>
              <ul className="print-bullets">
                {doc.bullets.map((item, index) => (
                  <li key={`${item}-${index}`}>{item}</li>
                ))}
              </ul>
            </section>
          )
        }
        if (key === 'letters' && doc.letters.length) {
          return (
            <section className="print-section" key={key}>
              <h2>{doc.heads.letters}</h2>
              {doc.letters.map((letter) => (
                <div className="print-letter" key={letter.title}>
                  <h3>
                    {letter.title}
                    {letter.targetChars ? <span className="print-chars"> · 목표 {letter.targetChars}자</span> : null}
                  </h3>
                  <p>{letter.body}</p>
                </div>
              ))}
            </section>
          )
        }
        if (key === 'questions' && doc.questions.length) {
          return (
            <section className="print-section print-questions" key={key}>
              <h2>{doc.heads.questions}</h2>
              <ol>
                {doc.questions.map((item, index) => (
                  <li key={`${item.question}-${index}`}>
                    <p className="print-question">{item.question}</p>
                    {item.tip ? <p className="print-tip">답변 팁 · {item.tip}</p> : null}
                    {doc.includeMemos && item.memo ? <p className="print-tip">내 답변 메모 · {item.memo}</p> : null}
                  </li>
                ))}
              </ol>
            </section>
          )
        }
        return null
      })}
    </div>
  )
}
