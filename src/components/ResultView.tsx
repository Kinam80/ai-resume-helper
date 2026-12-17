import { useEffect, useRef } from 'react'
import type { Mode, ResumeResult } from '../types'
import { countWithSpaces, countWithoutSpaces, lengthStatus, RECOMMENDED_MAX } from '../lib/charCount'
import { bulletsText, lettersText, questionsText, summaryText } from '../lib/format'

type SectionMode = Exclude<Mode, 'all'>

interface Props {
  result: ResumeResult
  letters: string[]
  onLetterChange: (index: number, value: string) => void
  onRegenerate: (mode: SectionMode) => void
  busyMode: Mode | null
  onCopy: (text: string, label: string) => void
}

function SectionHead({
  index,
  title,
  hint,
  mode,
  copyText,
  onCopy,
  onRegenerate,
  busyMode,
}: {
  index: string
  title: string
  hint: string
  mode: SectionMode
  copyText: string
  onCopy: (text: string, label: string) => void
  onRegenerate: (mode: SectionMode) => void
  busyMode: Mode | null
}) {
  const busy = busyMode === mode
  return (
    <div className="section-head">
      <div className="section-title">
        <span className="section-no">{index}</span>
        <div>
          <h3>{title}</h3>
          <p className="section-hint">{hint}</p>
        </div>
      </div>
      <div className="section-actions">
        <button type="button" className="mini-button" onClick={() => onCopy(copyText, title)} disabled={!copyText}>
          복사
        </button>
        <button type="button" className="mini-button" onClick={() => onRegenerate(mode)} disabled={busyMode !== null}>
          {busy ? '다시 쓰는 중…' : '이 항목만 다시'}
        </button>
      </div>
    </div>
  )
}

function AutoTextarea({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  const ref = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const node = ref.current
    if (!node) return
    node.style.height = 'auto'
    node.style.height = `${Math.max(node.scrollHeight, 120)}px`
  }, [value])

  return (
    <textarea
      ref={ref}
      className="letter-text"
      value={value}
      aria-label={label}
      onChange={(event) => onChange(event.target.value)}
      rows={5}
    />
  )
}

export default function ResultView({ result, letters, onLetterChange, onRegenerate, busyMode, onCopy }: Props) {
  const { summary, bullets, coverLetter, questions } = result
  return (
    <section className="results" aria-labelledby="step2-title">
      <div className="results-head">
        <span className="step-no">2</span>
        <h2 id="step2-title">결과</h2>
        <span className="engine-note">
          {result.source === 'gemini' ? 'Gemini' : result.source === 'groq' ? 'Groq' : 'AI'} · {Math.round(result.elapsedMs / 1000)}초
          {result.model ? ` · ${result.model}` : ''}
        </span>
      </div>

      {result.unverifiedNumbers.length ? (
        <p className="notice notice-number" role="status">
          <b>입력에 없던 수치가 보입니다: {result.unverifiedNumbers.join(', ')}</b>
          <br />
          AI가 만들어 낸 숫자일 수 있습니다. 그대로 내면 사실과 달라질 수 있으니, 지원서에 쓰기 전에 실제 수치로
          고치거나 지워 주세요.
        </p>
      ) : null}

      {summary ? (
        <article className="card result-card">
          <SectionHead
            index="①"
            title="이력서 한 줄 요약 & 핵심 역량"
            hint="지원 직무 맨 위에 붙이는 소개 문장입니다"
            mode="summary"
            copyText={summaryText(result)}
            onCopy={onCopy}
            onRegenerate={onRegenerate}
            busyMode={busyMode}
          />
          <p className="headline">{summary.headline}</p>
          <ul className="strength-list">
            {summary.strengths.map((item) => (
              <li key={item}>
                <span className="check" aria-hidden="true">
                  ✓
                </span>
                {item}
              </li>
            ))}
          </ul>
        </article>
      ) : null}

      {bullets.length ? (
        <article className="card result-card">
          <SectionHead
            index="②"
            title="성과형 경력 문장"
            hint="적어 주신 경험을 이력서에 바로 쓰는 문장으로 다듬었습니다"
            mode="bullets"
            copyText={bulletsText(result)}
            onCopy={onCopy}
            onRegenerate={onRegenerate}
            busyMode={busyMode}
          />
          <ol className="bullet-list">
            {bullets.map((item, index) => (
              <li key={`${item.polished}-${index}`}>
                <p className="bullet-main">{item.polished}</p>
                {item.original ? <p className="bullet-origin">원문 요약 · {item.original}</p> : null}
              </li>
            ))}
          </ol>
        </article>
      ) : null}

      {coverLetter.length ? (
        <article className="card result-card">
          <SectionHead
            index="③"
            title="자기소개서 3문항 초안"
            hint="그 자리에서 고쳐 쓰세요. 글자 수가 실시간으로 계산됩니다"
            mode="cover_letter"
            copyText={lettersText({ ...result, coverLetter: coverLetter.map((item, i) => ({ ...item, body: letters[i] ?? item.body })) })}
            onCopy={onCopy}
            onRegenerate={onRegenerate}
            busyMode={busyMode}
          />
          <div className="letter-list">
            {coverLetter.map((item, index) => {
              const body = letters[index] ?? item.body
              const withSpaces = countWithSpaces(body)
              const withoutSpaces = countWithoutSpaces(body)
              const status = lengthStatus(withSpaces)
              return (
                <div className="letter" key={item.title}>
                  <div className="letter-head">
                    <h4>
                      {index + 1}. {item.title}
                    </h4>
                    <span className={`count count-${status}`}>
                      공백 포함 <b>{withSpaces.toLocaleString()}</b>자 · 공백 제외 <b>{withoutSpaces.toLocaleString()}</b>자
                    </span>
                  </div>
                  <AutoTextarea value={body} label={`${item.title} 내용`} onChange={(value) => onLetterChange(index, value)} />
                  <p className="letter-foot">
                    <span className={`dot dot-${status}`} aria-hidden="true" />
                    {status === 'short'
                      ? '조금 짧습니다 — 구체적인 상황이나 결과를 한두 문장 더해 보세요'
                      : status === 'long'
                        ? `조금 깁니다 — ${RECOMMENDED_MAX}자 안팎으로 줄이면 읽기 좋습니다`
                        : '권장 길이(250~500자) 안에 들어왔습니다'}
                  </p>
                </div>
              )
            })}
          </div>
        </article>
      ) : null}

      {questions.length ? (
        <article className="card result-card">
          <SectionHead
            index="④"
            title="예상 면접 질문 & 답변 팁"
            hint="적어 주신 경험에서 나올 만한 질문만 골랐습니다"
            mode="interview"
            copyText={questionsText(result)}
            onCopy={onCopy}
            onRegenerate={onRegenerate}
            busyMode={busyMode}
          />
          <ol className="question-list">
            {questions.map((item, index) => (
              <li key={`${item.question}-${index}`}>
                <p className="question-main">
                  <span className="q-mark">Q{index + 1}</span>
                  {item.question}
                </p>
                {item.tip ? <p className="question-tip">{item.tip}</p> : null}
              </li>
            ))}
          </ol>
        </article>
      ) : null}

      {result.missing.length ? (
        <p className="notice">
          일부 항목은 AI가 만들지 못했습니다({result.missing.join(', ')}). 위의 <b>이 항목만 다시</b>를 눌러 보세요.
        </p>
      ) : null}
    </section>
  )
}
