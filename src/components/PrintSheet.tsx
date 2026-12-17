import type { ResumeResult } from '../types'

interface Props {
  result: ResumeResult
  letters: string[]
}

/**
 * 인쇄·PDF 저장 전용 화면 — 화면 UI 는 `.no-print`, 이 문서는 인쇄에서만 보인다.
 * 입력 폼·버튼·배지는 인쇄물에 나오지 않아 깔끔한 이력서 한 장이 된다.
 */
export default function PrintSheet({ result, letters }: Props) {
  const { summary, bullets, coverLetter, questions, profile } = result
  const today = new Date().toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' })
  return (
    <div className="print-sheet" aria-hidden="true">
      <div className="print-head">
        <p className="print-kicker">이력서 · 자기소개서</p>
        <h1>
          {profile.jobTitle || '지원 직무'}
          {profile.company ? <span> · {profile.company}</span> : null}
        </h1>
        <p className="print-meta">
          {profile.careerLevel ? `${profile.careerLevel} · ` : ''}
          {today}
        </p>
      </div>

      {summary ? (
        <section className="print-section">
          <h2>한 줄 소개</h2>
          <p className="print-headline">{summary.headline}</p>
          {summary.strengths.length ? (
            <ul className="print-strengths">
              {summary.strengths.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      {bullets.length ? (
        <section className="print-section">
          <h2>경력 및 주요 활동</h2>
          <ul className="print-bullets">
            {bullets.map((item, index) => (
              <li key={`${item.polished}-${index}`}>{item.polished}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {coverLetter.length ? (
        <section className="print-section">
          <h2>자기소개서</h2>
          {coverLetter.map((item, index) => (
            <div className="print-letter" key={item.title}>
              <h3>{item.title}</h3>
              <p>{letters[index] ?? item.body}</p>
            </div>
          ))}
        </section>
      ) : null}

      {questions.length ? (
        <section className="print-section print-questions">
          <h2>면접 예상 질문</h2>
          <ol>
            {questions.map((item, index) => (
              <li key={`${item.question}-${index}`}>
                <p className="print-question">{item.question}</p>
                {item.tip ? <p className="print-tip">답변 팁 · {item.tip}</p> : null}
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </div>
  )
}
