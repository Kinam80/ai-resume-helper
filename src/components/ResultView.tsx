import { useEffect, useRef, useState } from 'react'
import type { CoverPrompt, Mode, RefineKind, ResumeResult, TemplateStyle } from '../types'
import { countWithSpaces, countWithoutSpaces, gaugePercent, gaugeStatus, RECOMMENDED_MAX } from '../lib/charCount'
import { headingsFor, styleMeta, targetForTitle } from '../lib/prompts'
import { bulletsText, lettersText, questionsText, summaryText } from '../lib/format'

type SectionMode = Exclude<Mode, 'all'>
type CardKey = 'summary' | 'bullets' | 'letters' | 'questions'

const REFINE_LABELS: { kind: RefineKind; label: string }[] = [
  { kind: 'shorter', label: '더 짧게' },
  { kind: 'specific', label: '더 구체적으로' },
  { kind: 'tone', label: '어조 다듬기' },
]

interface Props {
  result: ResumeResult
  letters: string[]
  prompts: CoverPrompt[]
  style: TemplateStyle
  memos: Record<number, string>
  onLetterChange: (index: number, value: string) => void
  onMemoChange: (index: number, value: string) => void
  onRegenerate: (mode: SectionMode) => void
  onRefineLetter: (index: number, kind: RefineKind) => void
  onRefineBullet: (index: number, kind: RefineKind) => void
  refining: string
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
  extra,
}: {
  index: string
  title: string
  hint: string
  mode: SectionMode
  copyText: string
  onCopy: (text: string, label: string) => void
  onRegenerate: (mode: SectionMode) => void
  busyMode: Mode | null
  extra?: React.ReactNode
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
        {extra}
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

function AutoTextarea({
  value,
  onChange,
  label,
}: {
  value: string
  onChange: (value: string) => void
  label: string
}) {
  const ref = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const node = ref.current
    if (!node) return
    node.style.height = 'auto'
    node.style.height = `${Math.max(node.scrollHeight, 140)}px`
  }, [value])

  return (
    <textarea
      ref={ref}
      className="letter-text"
      value={value}
      aria-label={label}
      onChange={(event) => onChange(event.target.value)}
      rows={6}
    />
  )
}

function RefineButtons({
  active,
  refining,
  kinds = ['shorter', 'specific', 'tone'],
  onRefine,
  disabled,
}: {
  active: string
  refining: string
  kinds?: RefineKind[]
  onRefine: (kind: RefineKind) => void
  disabled?: boolean
}) {
  return (
    <div className="refine-buttons">
      <span className="refine-label">AI 다듬기</span>
      {REFINE_LABELS.filter((item) => kinds.includes(item.kind)).map((item) => {
        const busy = refining === `${active}:${item.kind}`
        return (
          <button
            key={item.kind}
            type="button"
            className="chip chip-xs refine-chip"
            onClick={() => onRefine(item.kind)}
            disabled={disabled || Boolean(refining)}
          >
            {busy ? '다듬는 중…' : item.label}
          </button>
        )
      })}
    </div>
  )
}

export default function ResultView({
  result,
  letters,
  prompts,
  style,
  memos,
  onLetterChange,
  onMemoChange,
  onRegenerate,
  onRefineLetter,
  onRefineBullet,
  refining,
  busyMode,
  onCopy,
}: Props) {
  const { summary, bullets, coverLetter, questions } = result
  const heads = headingsFor(style)
  const meta = styleMeta(style)
  const [practice, setPractice] = useState(false)
  const [openTips, setOpenTips] = useState<Record<number, boolean>>({})

  const order: CardKey[] =
    style === 'potential'
      ? ['letters', 'summary', 'bullets', 'questions']
      : style === 'achievement'
        ? ['summary', 'bullets', 'letters', 'questions']
        : ['summary', 'bullets', 'letters', 'questions']

  const cards: Partial<Record<CardKey, React.ReactNode>> = {}

  if (summary) {
    cards.summary = (
      <article className="card result-card" key="summary">
        <SectionHead
          index="①"
          title={`${heads.summary} & ${heads.strengths}`}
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
    )
  }

  if (bullets.length) {
    cards.bullets = (
      <article className="card result-card" key="bullets">
        <SectionHead
          index="②"
          title={heads.bullets}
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
              <RefineButtons
                active={`bullet:${index}`}
                refining={refining}
                kinds={['shorter', 'specific']}
                onRefine={(kind) => onRefineBullet(index, kind)}
                disabled={Boolean(refining) || busyMode !== null}
              />
            </li>
          ))}
        </ol>
      </article>
    )
  }

  if (coverLetter.length) {
    cards.letters = (
      <article className="card result-card" key="letters">
        <SectionHead
          index="③"
          title={`자기소개서 ${coverLetter.length}문항 초안`}
          hint="그 자리에서 고쳐 쓰세요. 목표 글자 수가 실시간으로 계산됩니다"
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
            const target = targetForTitle(prompts, item.title)
            const status = gaugeStatus(withSpaces, target)
            const percent = gaugePercent(withSpaces, target)
            return (
              <div className="letter" key={`${item.title}-${index}`}>
                <div className="letter-head">
                  <h4>
                    {index + 1}. {item.title}
                  </h4>
                  <span className={`count count-${status}`}>
                    공백 포함 <b>{withSpaces.toLocaleString()}</b>자 · 공백 제외 <b>{withoutSpaces.toLocaleString()}</b>자
                  </span>
                </div>

                <div className="gauge-row">
                  <div
                    className="gauge"
                    role="progressbar"
                    aria-label={`${item.title} 글자 수`}
                    aria-valuemin={0}
                    aria-valuemax={target ?? RECOMMENDED_MAX}
                    aria-valuenow={withSpaces}
                  >
                    <span className={`gauge-fill gauge-${status}`} style={{ width: `${percent}%` }} />
                  </div>
                  <span className="gauge-text">
                    {target ? `${withSpaces} / ${target}자` : `${withSpaces}자`}
                    {target ? ` · ${percent}%` : ''}
                  </span>
                </div>

                <AutoTextarea value={body} label={`${item.title} 내용`} onChange={(value) => onLetterChange(index, value)} />

                <div className="letter-foot-row">
                  <p className="letter-foot">
                    <span className={`dot dot-${status}`} aria-hidden="true" />
                    {status === 'short'
                      ? target
                        ? `${(target - withSpaces).toLocaleString()}자 더 쓰면 목표에 닿습니다 — 구체적인 상황이나 결과를 한두 문장 더해 보세요`
                        : '조금 짧습니다 — 구체적인 상황이나 결과를 한두 문장 더해 보세요'
                      : status === 'long'
                        ? target
                          ? `목표보다 ${(withSpaces - target).toLocaleString()}자 깁니다 — 덜 중요한 문장부터 덜어내 보세요`
                          : `조금 깁니다 — ${RECOMMENDED_MAX}자 안팎으로 줄이면 읽기 좋습니다`
                        : target
                          ? `목표(${target}자)에 맞았습니다`
                          : '권장 길이(250~500자) 안에 들어왔습니다'}
                  </p>
                  <RefineButtons
                    active={`letter:${index}`}
                    refining={refining}
                    onRefine={(kind) => onRefineLetter(index, kind)}
                    disabled={Boolean(refining) || busyMode !== null}
                  />
                </div>
              </div>
            )
          })}
        </div>
      </article>
    )
  }

  if (questions.length) {
    cards.questions = (
      <article className="card result-card" key="questions">
        <SectionHead
          index="④"
          title={heads.questions}
          hint="적어 주신 경험에서 나올 만한 질문만 골랐습니다"
          mode="interview"
          copyText={questionsText(result)}
          onCopy={onCopy}
          onRegenerate={onRegenerate}
          busyMode={busyMode}
          extra={
            <button
              type="button"
              className={practice ? 'mini-button mini-button-on' : 'mini-button'}
              aria-pressed={practice}
              onClick={() => setPractice((value) => !value)}
            >
              {practice ? '연습 모드 끄기' : '면접 연습 모드'}
            </button>
          }
        />
        <ol className="question-list">
          {questions.map((item, index) => {
            const tipOpen = practice ? Boolean(openTips[index]) : true
            return (
              <li key={`${item.question}-${index}`}>
                <p className="question-main">
                  <span className="q-mark">Q{index + 1}</span>
                  {item.question}
                </p>
                {item.tip ? (
                  <div className="tip-block">
                    <button
                      type="button"
                      className="tip-toggle"
                      aria-expanded={tipOpen}
                      onClick={() => setOpenTips((current) => ({ ...current, [index]: !tipOpen }))}
                    >
                      {tipOpen ? '답변 팁 가리기' : '답변 팁 보기'}
                    </button>
                    {tipOpen ? <p className="question-tip">{item.tip}</p> : null}
                  </div>
                ) : null}
                <label className="memo-field">
                  <span>내 답변 연습 메모</span>
                  <textarea
                    value={memos[index] ?? ''}
                    onChange={(event) => onMemoChange(index, event.target.value)}
                    rows={2}
                    maxLength={600}
                    placeholder="이 질문에 쓸 내 경험·수치를 한 줄로 적어 두세요 (인쇄·엑셀에 넣을지 고를 수 있습니다)"
                  />
                </label>
              </li>
            )
          })}
        </ol>
      </article>
    )
  }

  return (
    <section className="results" aria-labelledby="step2-title">
      <div className="results-head">
        <span className="step-no">2</span>
        <h2 id="step2-title">결과</h2>
        <span className="style-badge" title={meta.description}>
          미리보기 · {meta.name}
        </span>
        <span className="engine-note">
          {result.source === 'gemini' ? 'Gemini' : result.source === 'groq' ? 'Groq' : 'AI'} ·{' '}
          {Math.round(result.elapsedMs / 1000)}초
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

      {order.map((key) => cards[key] ?? null)}

      {result.missing.length ? (
        <p className="notice">
          일부 항목은 AI가 만들지 못했습니다({result.missing.join(', ')}). 위의 <b>이 항목만 다시</b>를 눌러 보세요.
        </p>
      ) : null}
    </section>
  )
}
