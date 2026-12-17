import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Header from './components/Header'
import InputPanel from './components/InputPanel'
import ResultView from './components/ResultView'
import PrintSheet from './components/PrintSheet'
import TemplatePanel, { type TemplateMessage } from './components/TemplatePanel'
import ExportBar, { type ExportKind } from './components/ExportBar'
import HistoryPanel from './components/HistoryPanel'
import { ApiError, requestGenerate, requestRefine, requestSection } from './api/client'
import { INITIAL_FORM, JOB_PRESETS, exampleFor, formForPreset } from './lib/examples'
import { copyText, fullText, objectParticle } from './lib/format'
import { countWithSpaces } from './lib/charCount'
import { defaultPrompts, makePrompt, promptsForServer, targetForTitle } from './lib/prompts'
import { saveBlob, saveText } from './lib/download'
import { buildExportDoc, exportFileName, exportMarkdown, exportPlainText } from './lib/exporters/model'
import { buildResumeDocx } from './lib/exporters/docx'
import { buildResumeXlsx } from './lib/exporters/xlsx'
import { inspectFile, fillUploadedTemplate } from './lib/template/import'
import {
  clearAllStorage,
  loadDraft,
  loadHistory,
  pushHistory,
  removeHistory,
  saveDraft,
} from './lib/storage'
import type { CoverPrompt, FormState, HistoryEntry, Mode, RefineKind, ResumeResult, TemplateStyle, UploadedTemplate } from './types'

type SectionMode = Exclude<Mode, 'all'>

const STAGE_MESSAGES = [
  '경험을 읽고 있어요',
  '지원 직무에 맞는 표현을 고르는 중',
  '이력서 문장을 다듬는 중',
  '자소서 초안을 쓰는 중',
  '면접 질문을 뽑는 중',
  '마지막으로 다듬는 중',
]

function uid(): string {
  try {
    return crypto.randomUUID()
  } catch {
    return `h${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
  }
}

const REFINE_TOAST: Record<RefineKind, string> = {
  shorter: '짧게 다듬었습니다',
  specific: '구체적으로 다듬었습니다',
  tone: '어조를 다듬었습니다',
}

export default function App() {
  const [form, setForm] = useState<FormState>(INITIAL_FORM)
  const [prompts, setPrompts] = useState<CoverPrompt[]>(defaultPrompts)
  const [style, setStyle] = useState<TemplateStyle>('standard')
  const [result, setResult] = useState<ResumeResult | null>(null)
  const [letters, setLetters] = useState<string[]>([])
  const [memos, setMemos] = useState<Record<number, string>>({})
  const [includeMemos, setIncludeMemos] = useState(false)
  const [busyMode, setBusyMode] = useState<Mode | null>(null)
  const [stage, setStage] = useState(0)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const [refining, setRefining] = useState('')
  const [exportBusy, setExportBusy] = useState<ExportKind | ''>('')
  const [template, setTemplate] = useState<UploadedTemplate | null>(null)
  const [uploading, setUploading] = useState(false)
  const [filling, setFilling] = useState(false)
  const [templateMessage, setTemplateMessage] = useState<TemplateMessage | null>(null)
  const [importedText, setImportedText] = useState('')
  const [importNotice, setImportNotice] = useState('')
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [draftSaved, setDraftSaved] = useState(false)

  const toastTimer = useRef<number | null>(null)
  const resultRef = useRef<HTMLDivElement>(null)
  const currentEntryId = useRef('')

  const loading = busyMode !== null

  useEffect(() => {
    if (!loading) return
    setStage(0)
    const timer = window.setInterval(() => setStage((current) => Math.min(current + 1, STAGE_MESSAGES.length - 1)), 7000)
    return () => window.clearInterval(timer)
  }, [loading])

  // ── 이 브라우저에서만: 지난 입력 되살리기
  useEffect(() => {
    const draft = loadDraft()
    if (draft) {
      setForm({ ...INITIAL_FORM, ...draft.form })
      if (Array.isArray(draft.prompts) && draft.prompts.length) {
        setPrompts(draft.prompts.map((item) => makePrompt(item.title, item.targetChars)))
      }
      if (draft.style) setStyle(draft.style)
      setDraftSaved(true)
    }
    setHistory(loadHistory())
  }, [])

  // ── 입력 자동 임시 저장(0.4초 쉬면)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveDraft({ form, prompts, style })
      setDraftSaved(Boolean(form.jobTitle || form.experience))
    }, 400)
    return () => window.clearTimeout(timer)
  }, [form, prompts, style])

  const showToast = useCallback((message: string) => {
    setToast(message)
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(''), 2600)
  }, [])

  const patchForm = useCallback((patch: Partial<FormState>) => {
    setForm((current) => ({ ...current, ...patch }))
  }, [])

  const fillExample = useCallback(() => {
    setForm((current) => exampleFor(current.careerLevel, current.tone))
    setError('')
    showToast(
      form.careerLevel === '신입' ? '신입 예시를 채웠습니다 — 내 경험으로 고쳐 쓰세요' : '경력 예시를 채웠습니다 — 내 경험으로 고쳐 쓰세요',
    )
  }, [form.careerLevel, showToast])

  const fillJobPreset = useCallback(
    (index: number) => {
      const preset = JOB_PRESETS[index]
      if (!preset) return
      setForm((current) => formForPreset(preset, current.company))
      setError('')
      showToast(`${preset.label} 예시를 채웠습니다 — 숫자와 기간은 내 것으로 바꿔 주세요`)
    },
    [showToast],
  )

  const payload = useMemo(
    () => ({
      job_title: form.jobTitle.trim(),
      company: form.company.trim(),
      career_level: form.careerLevel,
      tone: form.tone,
      experience: form.experience.trim(),
      cover_letter_prompts: promptsForServer(prompts),
    }),
    [form, prompts],
  )

  const validate = useCallback((): string => {
    if (!payload.job_title) return '지원할 직무를 먼저 적어 주세요. 예) 백엔드 개발자'
    if (payload.experience.length < 10) {
      return '다듬을 경험을 10자 이상 적어 주세요. 예) 편의점 야간 근무 1년, 재고 관리와 발주를 맡았습니다.'
    }
    if (!prompts.some((item) => item.title.trim())) return '자소서 문항 제목을 하나 이상 적어 주세요.'
    return ''
  }, [payload, prompts])

  const remember = useCallback(
    (data: ResumeResult, bodies: string[]) => {
      const entry: HistoryEntry = {
        id: currentEntryId.current || uid(),
        savedAt: Date.now(),
        form,
        prompts,
        style,
        result: data,
        letters: bodies,
        memos: {},
        includeMemos,
      }
      currentEntryId.current = entry.id
      setHistory(pushHistory(entry))
    },
    [form, includeMemos, prompts, style],
  )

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
      const bodies = data.coverLetter.map((item) => item.body)
      setResult(data)
      setLetters(bodies)
      setMemos({})
      remember(data, bodies)
      showToast('초안이 완성됐습니다')
      window.setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80)
    } catch (issue) {
      setError(issue instanceof ApiError ? issue.message : '알 수 없는 오류가 났습니다. 다시 눌러 주세요.')
    } finally {
      setBusyMode(null)
    }
  }, [payload, remember, showToast, validate])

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
            summary: mode === 'summary' ? (data.summary ?? current.summary) : current.summary,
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

  // ── 원클릭 AI 다듬기
  const handleRefineLetter = useCallback(
    async (index: number, kind: RefineKind) => {
      if (!result) return
      const item = result.coverLetter[index]
      const body = letters[index] ?? item?.body ?? ''
      setRefining(`letter:${index}:${kind}`)
      try {
        const text = await requestRefine({
          text: body,
          kind,
          job_title: form.jobTitle,
          tone: form.tone,
          target_chars: targetForTitle(prompts, item?.title ?? ''),
        })
        setLetters((current) => current.map((value, i) => (i === index ? text : value)))
        showToast(`${REFINE_TOAST[kind]} — ${countWithSpaces(text).toLocaleString()}자`)
      } catch (issue) {
        showToast(issue instanceof ApiError ? issue.message : '다듬지 못했습니다. 잠시 뒤 다시 눌러 주세요.')
      } finally {
        setRefining('')
      }
    },
    [form.jobTitle, form.tone, letters, prompts, result, showToast],
  )

  const handleRefineBullet = useCallback(
    async (index: number, kind: RefineKind) => {
      if (!result?.bullets[index]) return
      setRefining(`bullet:${index}:${kind}`)
      try {
        const text = await requestRefine({
          text: result.bullets[index].polished,
          kind,
          job_title: form.jobTitle,
          tone: form.tone,
        })
        setResult((current) =>
          current
            ? {
                ...current,
                bullets: current.bullets.map((item, i) => (i === index ? { ...item, polished: text } : item)),
              }
            : current,
        )
        showToast(REFINE_TOAST[kind])
      } catch (issue) {
        showToast(issue instanceof ApiError ? issue.message : '다듬지 못했습니다. 잠시 뒤 다시 눌러 주세요.')
      } finally {
        setRefining('')
      }
    },
    [form.jobTitle, form.tone, result, showToast],
  )

  const handleCopy = useCallback(
    async (text: string, label: string) => {
      const ok = await copyText(text)
      showToast(ok ? `${label}${objectParticle(label)} 복사했습니다` : '복사하지 못했습니다. 글을 직접 선택해 주세요')
    },
    [showToast],
  )

  const docForExport = useCallback(
    () => (result ? buildExportDoc(result, letters, prompts, style, memos, includeMemos) : null),
    [includeMemos, letters, memos, prompts, result, style],
  )

  const handleCopyAll = useCallback(async () => {
    if (!result) return
    const doc = docForExport()
    if (!doc) return
    if (includeMemos) {
      await handleCopy(exportPlainText(doc), '전체 내용')
      return
    }
    const text = fullText({ ...result, coverLetter: result.coverLetter.map((item, index) => ({ ...item, body: letters[index] ?? item.body })) })
    await handleCopy(text, '전체 내용')
  }, [docForExport, handleCopy, includeMemos, letters, result])

  const handleExport = useCallback(
    async (kind: ExportKind) => {
      const doc = docForExport()
      if (!doc) return
      setExportBusy(kind)
      try {
        if (kind === 'txt') {
          saveText(exportPlainText(doc), exportFileName(doc, 'txt'))
        } else if (kind === 'md') {
          saveText(exportMarkdown(doc), exportFileName(doc, 'md'), 'text/markdown;charset=utf-8')
        } else if (kind === 'xlsx') {
          const { blob, fileName } = await buildResumeXlsx(doc)
          saveBlob(blob, fileName)
        } else {
          const { blob, fileName } = await buildResumeDocx(doc)
          saveBlob(blob, fileName)
        }
        showToast(`${kind.toUpperCase()} 파일을 내려받았습니다`)
      } catch (issue) {
        showToast(issue instanceof Error ? `파일을 만들지 못했습니다: ${issue.message}` : '파일을 만들지 못했습니다.')
      } finally {
        setExportBusy('')
      }
    },
    [docForExport, showToast],
  )

  const handlePrint = useCallback(() => {
    window.print()
  }, [])

  const handleReset = useCallback(() => {
    setForm(INITIAL_FORM)
    setPrompts(defaultPrompts())
    setStyle('standard')
    setResult(null)
    setLetters([])
    setMemos({})
    setError('')
    setTemplate(null)
    setTemplateMessage(null)
    setImportedText('')
    setImportNotice('')
    currentEntryId.current = ''
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  // ── 올린 양식
  const handleTemplateFile = useCallback(
    async (file: File) => {
      setUploading(true)
      setTemplateMessage(null)
      try {
        const inspected = await inspectFile(file)
        if (inspected.error) {
          setTemplateMessage({ tone: 'error', text: inspected.error })
          return
        }
        const text = inspected.text.trim()
        setImportedText(text)
        const isTemplate = (inspected.kind === 'docx' || inspected.kind === 'xlsx') && inspected.bytes
        if (isTemplate) {
          setTemplate({
            name: inspected.name,
            kind: inspected.kind as 'docx' | 'xlsx',
            bytes: inspected.bytes as ArrayBuffer,
            slots: inspected.slots,
            textLength: text.length,
            detectedQuestions: inspected.detectedQuestions,
          })
        } else {
          setTemplate(null)
        }

        // 회사 양식(채울 칸이 있는 파일)은 라벨 글만 있으므로 '내 경험'을 건드리지 않는다.
        const looksLikeResume = !isTemplate || inspected.slots.length === 0
        if (text && looksLikeResume && !form.experience.trim()) {
          patchForm({ experience: text.slice(0, 4000) })
          setImportNotice(`${file.name}에서 ${text.length.toLocaleString()}자를 읽어 '내 경험' 칸에 넣었습니다.`)
        } else if (text && looksLikeResume) {
          setImportNotice(
            `${file.name}에서 ${text.length.toLocaleString()}자를 읽었습니다. '내 경험' 칸에 이미 글이 있어 그대로 두었습니다 — 아래 '읽은 글을 내 경험에 넣기'로 바꿀 수 있습니다.`,
          )
        }
        if (isTemplate) {
          setTemplateMessage({
            tone: inspected.slots.length ? 'ok' : 'warn',
            text: inspected.slots.length
              ? `${inspected.name}에서 채울 칸 ${inspected.slots.length}개를 찾았습니다. 초안을 만든 뒤 '올린 양식에 채워서 다운로드'를 누르면 원본 틀에 채워집니다.`
              : `${inspected.name}에서 글은 읽었지만 자동으로 채울 칸을 찾지 못했습니다. 커스텀 문항으로 옮긴 뒤 기본 양식으로 내보낼 수 있습니다.`,
          })
        } else {
          setTemplateMessage({
            tone: 'ok',
            text: `${file.name}에서 글 ${text.length.toLocaleString()}자를 읽었습니다. 초안을 만든 뒤 양식 칸에 옮겨 드립니다.`,
          })
        }
      } catch (issue) {
        setTemplateMessage({
          tone: 'error',
          text: issue instanceof Error ? issue.message : '파일을 읽지 못했습니다.',
        })
      } finally {
        setUploading(false)
      }
    },
    [form.experience, patchForm],
  )

  const handleUseImportedText = useCallback(() => {
    if (!importedText) return
    patchForm({ experience: importedText.slice(0, 4000) })
    setImportNotice(`읽은 글 ${importedText.length.toLocaleString()}자를 '내 경험' 칸에 넣었습니다.`)
    showToast("'내 경험' 칸에 넣었습니다")
  }, [importedText, patchForm, showToast])

  const handleApplyQuestions = useCallback(() => {
    if (!template?.detectedQuestions.length) return
    const next = template.detectedQuestions.slice(0, 6).map((title) => makePrompt(title, 500))
    setPrompts(next)
    showToast(`문항 ${next.length}개를 커스텀 문항으로 넣었습니다`)
    setTemplateMessage({ tone: 'ok', text: '양식에서 찾은 문항을 커스텀 문항으로 넣었습니다. 이제 초안을 만들면 그 문항으로 씁니다.' })
  }, [template, showToast])

  const handleFillTemplate = useCallback(async () => {
    if (!template || !result) return
    setFilling(true)
    try {
      const filled = await fillUploadedTemplate(template, result, letters, prompts)
      saveBlob(filled.blob, filled.fileName)
      const missingNote = filled.missing.length ? ` (${filled.missing.join(', ')} 칸은 채울 내용이 없어 비워 두었습니다)` : ''
      setTemplateMessage({
        tone: filled.filled.length ? 'ok' : 'warn',
        text: filled.filled.length
          ? `${filled.filled.join(', ')} 칸을 채워 '${filled.fileName}' 파일을 내려받았습니다.${missingNote}`
          : "채울 수 있는 칸을 찾지 못했습니다. 커스텀 문항으로 옮긴 뒤 '엑셀·워드'로 기본 양식 내보내기를 이용해 주세요.",
      })
      showToast(filled.filled.length ? `양식에 채워 ${filled.fileName}을 내려받았습니다` : '채울 칸을 찾지 못했습니다')
    } catch (issue) {
      setTemplateMessage({
        tone: 'error',
        text: issue instanceof Error ? `양식에 채우지 못했습니다: ${issue.message}` : '양식에 채우지 못했습니다.',
      })
    } finally {
      setFilling(false)
    }
  }, [letters, prompts, result, showToast, template])

  // ── 최근 작업
  const handleRestore = useCallback((entry: HistoryEntry) => {
    setForm({ ...INITIAL_FORM, ...entry.form })
    setPrompts(
      entry.prompts?.length ? entry.prompts.map((item) => makePrompt(item.title, item.targetChars)) : defaultPrompts(),
    )
    setStyle(entry.style ?? 'standard')
    setResult(entry.result ?? null)
    setLetters(entry.letters ?? [])
    setMemos(entry.memos ?? {})
    setIncludeMemos(Boolean(entry.includeMemos))
    currentEntryId.current = entry.id
    setError('')
    showToast('저장된 작업을 불러왔습니다')
    if (entry.result) window.setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80)
  }, [showToast])

  const handleRemoveHistory = useCallback((id: string) => {
    setHistory(removeHistory(id))
  }, [])

  const handleClearStorage = useCallback(() => {
    clearAllStorage()
    setHistory([])
    setDraftSaved(false)
    setForm(INITIAL_FORM)
    setPrompts(defaultPrompts())
    setResult(null)
    setLetters([])
    setMemos({})
    setTemplate(null)
    setTemplateMessage(null)
    setImportedText('')
    setImportNotice('')
    currentEntryId.current = ''
    showToast('이 브라우저에 저장된 기록을 모두 지웠습니다')
  }, [showToast])

  // 결과를 고친 내용도 이 기기에만 남긴다(1.2초 쉬면).
  useEffect(() => {
    if (!result || !currentEntryId.current) return
    const timer = window.setTimeout(() => {
      setHistory(
        pushHistory({
          id: currentEntryId.current,
          savedAt: Date.now(),
          form,
          prompts,
          style,
          result,
          letters,
          memos,
          includeMemos,
        }),
      )
    }, 1200)
    return () => window.clearTimeout(timer)
  }, [form, includeMemos, letters, memos, prompts, result, style])

  return (
    <>
      <div className="no-print app-shell">
        <Header showReset={Boolean(result || form.experience)} onReset={handleReset} />

        <main className="container">
          <div className="hero-note">
            <p>
              회원가입 없이, <b>경험만 적으면</b> 됩니다. AI가 채용 담당자가 읽기 좋은 문장으로 바꿔 드리고,
              <b> 올린 회사 양식에 그대로 채워</b> 드립니다.
            </p>
            <ol className="flow">
              <li>
                <span>1</span> 입력·양식 올리기
              </li>
              <li>
                <span>2</span> 결과 확인·다듬기
              </li>
              <li>
                <span>3</span> 양식에 채우기
              </li>
              <li>
                <span>4</span> 엑셀·워드·PDF
              </li>
            </ol>
          </div>

          <InputPanel
            form={form}
            onChange={patchForm}
            prompts={prompts}
            onPromptsChange={setPrompts}
            style={style}
            onStyleChange={setStyle}
            onJobPreset={fillJobPreset}
            onExample={fillExample}
            onSubmit={handleGenerate}
            loading={loading}
            error={error}
            importNotice={importNotice}
            onDismissNotice={() => setImportNotice('')}
          />

          <TemplatePanel
            template={template}
            uploading={uploading}
            filling={filling}
            hasResult={Boolean(result)}
            message={templateMessage}
            onFile={handleTemplateFile}
            onClear={() => {
              setTemplate(null)
              setTemplateMessage(null)
            }}
            onFill={handleFillTemplate}
            onApplyQuestions={handleApplyQuestions}
            onUseText={handleUseImportedText}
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

          <div ref={resultRef}>
            {result ? (
              <ResultView
                result={result}
                letters={letters}
                prompts={prompts}
                style={style}
                memos={memos}
                onLetterChange={(index, value) =>
                  setLetters((current) => {
                    const next = [...current]
                    next[index] = value
                    return next
                  })
                }
                onMemoChange={(index, value) => setMemos((current) => ({ ...current, [index]: value }))}
                onRegenerate={handleRegenerate}
                onRefineLetter={handleRefineLetter}
                onRefineBullet={handleRefineBullet}
                refining={refining}
                busyMode={busyMode}
                onCopy={handleCopy}
              />
            ) : null}
          </div>

          {result ? (
            <div className="card empty-tip">
              <p>
                마음에 안 드는 문장은 <b>이 항목만 다시</b>로 한 카드씩 새로 만들거나, <b>AI 다듬기</b>로 그 문장만
                고칠 수 있습니다. 회사 양식이 있으면 위에서 올려 <b>원본 틀에 채워</b> 내려받으세요.
              </p>
            </div>
          ) : null}

          <HistoryPanel
            entries={history}
            draftSaved={draftSaved}
            onRestore={handleRestore}
            onRemove={handleRemoveHistory}
            onClearAll={handleClearStorage}
            disabled={loading}
          />

          <footer className="site-footer">
            <p>
              입력한 내용은 서버 DB·파일에 저장하지 않습니다(요청 처리 후 사라집니다). 다만 이 브라우저에는 <b>임시 저장</b>과
              <b> 최근 작업 5건</b>이 남습니다 — 공용 PC에서는 <b>입력 기록 지우기</b>를 눌러 주세요.
            </p>
            <p className="muted">AI 이력서·자소서 도우미 · 무료 · 문의: hancum2@gmail.com</p>
          </footer>
        </main>

        {result ? (
          <ExportBar
            busy={exportBusy}
            disabled={loading}
            includeMemos={includeMemos}
            onIncludeMemos={setIncludeMemos}
            onExport={handleExport}
            onCopyAll={handleCopyAll}
            onPrint={handlePrint}
          />
        ) : null}

        {toast ? (
          <div className="toast" role="status">
            {toast}
          </div>
        ) : null}
      </div>

      {result ? (
        <PrintSheet
          result={result}
          letters={letters}
          prompts={prompts}
          style={style}
          memos={memos}
          includeMemos={includeMemos}
        />
      ) : null}
    </>
  )
}
