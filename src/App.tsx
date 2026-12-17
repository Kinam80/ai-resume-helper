import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Header from './components/Header'
import InputPanel from './components/InputPanel'
import ResultView from './components/ResultView'
import PrintSheet from './components/PrintSheet'
import { ApiError, requestGenerate, requestSection } from './api/client'
import { exampleFor, INITIAL_FORM } from './lib/examples'
import { copyText, fullText, objectParticle } from './lib/format'
import type { FormState, Mode, ResumeResult } from './types'

type SectionMode = Exclude<Mode, 'all'>

const STAGE_MESSAGES = [
  '경험을 읽고 있어요',
  '지원 직무에 맞는 표현을 고르는 중',
  '이력서 문장을 다듬는 중',
  '자소서 초안을 쓰는 중',
  '면접 질문을 뽑는 중',
  '마지막으로 다듬는 중',
]

export default function App() {
  const [form, setForm] = useState<FormState>(INITIAL_FORM)
  const [result, setResult] = useState<ResumeResult | null>(null)
  const [letters, setLetters] = useState<string[]>([])
  const [busyMode, setBusyMode] = useState<Mode | null>(null)
  const [stage, setStage] = useState(0)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const toastTimer = useRef<number | null>(null)
  const resultRef = useRef<HTMLDivElement>(null)

  const loading = busyMode !== null

  useEffect(() => {
    if (!loading) return
    setStage(0)
    const timer = window.setInterval(() => setStage((current) => Math.min(current + 1, STAGE_MESSAGES.length - 1)), 7000)
    return () => window.clearInterval(timer)
  }, [loading])

  const showToast = useCallback((message: string) => {
    setToast(message)
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(''), 2200)
  }, [])

  const patchForm = useCallback((patch: Partial<FormState>) => {
    setForm((current) => ({ ...current, ...patch }))
  }, [])

  const fillExample = useCallback(() => {
    setForm((current) => exampleFor(current.careerLevel, current.tone))
    setError('')
    showToast(
      form.careerLevel === '신입'
        ? '신입 예시를 채웠습니다 — 내 경험으로 고쳐 쓰세요'
        : '경력 예시를 채웠습니다 — 내 경험으로 고쳐 쓰세요',
    )
  }, [form.careerLevel, showToast])

  const payload = useMemo(
    () => ({
      job_title: form.jobTitle.trim(),
      company: form.company.trim(),
      career_level: form.careerLevel,
      tone: form.tone,
      experience: form.experience.trim(),
    }),
    [form],
  )

  const validate = useCallback((): string => {
    if (!payload.job_title) return '지원할 직무를 먼저 적어 주세요. 예) 백엔드 개발자'
    if (payload.experience.length < 10) {
      return '다듬을 경험을 10자 이상 적어 주세요. 예) 편의점 야간 근무 1년, 재고 관리와 발주를 맡았습니다.'
    }
    return ''
  }, [payload])

  const handleGenerate = useCallback(async () => {
    const message = validate()
    if (message) {
      setError(message)
      return
    }
    setError('')
    setBusyMode('all')
    try {
      const data = await requestGenerate({ ...payload, mode: 'all' })
      setResult(data)
      setLetters(data.coverLetter.map((item) => item.body))
      showToast('초안이 완성됐습니다')
      window.setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80)
    } catch (issue) {
      setError(issue instanceof ApiError ? issue.message : '알 수 없는 오류가 났습니다. 다시 눌러 주세요.')
    } finally {
      setBusyMode(null)
    }
  }, [payload, showToast, validate])

  const handleRegenerate = useCallback(
    async (mode: SectionMode) => {
      if (!result) return
      setError('')
      setBusyMode(mode)
      try {
        const data = await requestSection(payload, mode)
        setResult((current) => {
          if (!current) return data
          const merged: ResumeResult = {
            ...current,
            summary: mode === 'summary' ? data.summary ?? current.summary : current.summary,
            bullets: mode === 'bullets' ? (data.bullets.length ? data.bullets : current.bullets) : current.bullets,
            coverLetter: mode === 'cover_letter' ? (data.coverLetter.length ? data.coverLetter : current.coverLetter) : current.coverLetter,
            questions: mode === 'interview' ? (data.questions.length ? data.questions : current.questions) : current.questions,
            source: data.source || current.source,
            model: data.model || current.model,
            elapsedMs: data.elapsedMs || current.elapsedMs,
            // 다시 쓴 카드에서 새로 생긴 수치 경고는 더하고, 고쳐서 사라진 경고는 그대로 둔다(안전한 쪽).
            unverifiedNumbers: Array.from(new Set([...current.unverifiedNumbers, ...data.unverifiedNumbers])),
          }
          return merged
        })
        if (mode === 'cover_letter' && data.coverLetter.length) {
          setLetters(data.coverLetter.map((item) => item.body))
        }
        showToast('이 항목을 다시 썼습니다')
      } catch (issue) {
        setError(issue instanceof ApiError ? issue.message : '다시 쓰지 못했습니다. 잠시 뒤 눌러 주세요.')
      } finally {
        setBusyMode(null)
      }
    },
    [payload, result, showToast],
  )

  const handleCopy = useCallback(
    async (text: string, label: string) => {
      const ok = await copyText(text)
      showToast(ok ? `${label}${objectParticle(label)} 복사했습니다` : '복사하지 못했습니다. 글을 직접 선택해 주세요')
    },
    [showToast],
  )

  const handleCopyAll = useCallback(async () => {
    if (!result) return
    const text = fullText({ ...result, coverLetter: result.coverLetter.map((item, index) => ({ ...item, body: letters[index] ?? item.body })) })
    await handleCopy(text, '전체 내용')
  }, [handleCopy, letters, result])

  const handlePrint = useCallback(() => {
    window.print()
  }, [])

  const handleReset = useCallback(() => {
    setForm(INITIAL_FORM)
    setResult(null)
    setLetters([])
    setError('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  return (
    <>
      <div className="no-print app-shell">
        <Header showReset={Boolean(result)} onReset={handleReset} />

        <main className="container">
          <div className="hero-note">
            <p>
              회원가입 없이, <b>경험만 적으면</b> 됩니다. AI가 채용 담당자가 읽기 좋은 문장으로 바꿔 드립니다.
            </p>
            <ol className="flow">
              <li>
                <span>1</span> 입력
              </li>
              <li>
                <span>2</span> 결과 확인·수정
              </li>
              <li>
                <span>3</span> 복사·인쇄
              </li>
            </ol>
          </div>

          <InputPanel
            form={form}
            onChange={patchForm}
            onExample={fillExample}
            onSubmit={handleGenerate}
            loading={loading}
            error={error}
          />

          {busyMode === 'all' ? (
            <section className="card loading-card" aria-live="polite">
              <div className="loading-orb" aria-hidden="true" />
              <p className="loading-title">{STAGE_MESSAGES[stage]}</p>
              <p className="loading-sub">보통 20~40초 걸립니다. 이 화면을 닫지 마세요.</p>
              <div className="stage-track">
                {STAGE_MESSAGES.map((message, index) => (
                  <span key={message} className={index <= stage ? 'stage-dot stage-dot-on' : 'stage-dot'} />
                ))}
              </div>
            </section>
          ) : null}

          <div ref={resultRef}>{result ? (
            <ResultView
              result={result}
              letters={letters}
              onLetterChange={(index, value) =>
                setLetters((current) => {
                  const next = [...current]
                  next[index] = value
                  return next
                })
              }
              onRegenerate={handleRegenerate}
              busyMode={busyMode}
              onCopy={handleCopy}
            />
          ) : null}</div>

          {result ? (
            <div className="card empty-tip">
              <p>
                마음에 안 드는 문장은 <b>이 항목만 다시</b>로 한 카드씩 새로 만들 수 있습니다.
                면접 질문까지 준비됐다면 아래에서 인쇄하거나 PDF로 저장하세요.
              </p>
            </div>
          ) : null}

          <footer className="site-footer">
            <p>
              입력한 내용은 서버 DB·파일에 저장하지 않습니다(요청 처리 후 사라집니다). 그래서 새로고침하면 결과도 사라집니다 —
              필요한 부분은 꼭 복사하거나 PDF로 저장해 두세요.
            </p>
            <p className="muted">AI 이력서·자소서 도우미 · 무료 · 문의: hancum2@gmail.com</p>
          </footer>
        </main>

        {result ? (
          <div className="action-bar" role="region" aria-label="내보내기">
            <span className="action-label">3 · 내보내기</span>
            <div className="action-buttons">
              <button type="button" className="secondary-button" onClick={handleCopyAll} disabled={loading}>
                전체 복사
              </button>
              <button type="button" className="primary-button compact" onClick={handlePrint} disabled={loading}>
                인쇄 / PDF 저장
              </button>
            </div>
          </div>
        ) : null}

        {toast ? (
          <div className="toast" role="status">
            {toast}
          </div>
        ) : null}
      </div>

      {result ? <PrintSheet result={result} letters={letters} /> : null}
    </>
  )
}
