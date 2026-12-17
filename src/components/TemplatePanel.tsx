import { useRef } from 'react'
import type { UploadedTemplate } from '../types'

export interface TemplateMessage {
  tone: 'ok' | 'warn' | 'error'
  text: string
}

interface Props {
  template: UploadedTemplate | null
  uploading: boolean
  filling: boolean
  hasResult: boolean
  message: TemplateMessage | null
  onFile: (file: File) => void
  onClear: () => void
  onFill: () => void
  onApplyQuestions: () => void
  onUseText: () => void
}

/**
 * 기존 이력서·양식 불러오기 — 올린 .xlsx/.docx 를 브라우저에만 두고,
 * AI 결과를 원본 틀·서식 그대로 채워 다시 내려받는다.
 */
export default function TemplatePanel({
  template,
  uploading,
  filling,
  hasResult,
  message,
  onFile,
  onClear,
  onFill,
  onApplyQuestions,
  onUseText,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null)

  return (
    <section className="card template-card" aria-labelledby="template-title">
      <div className="step-head">
        <span className="step-no alt">＋</span>
        <h2 id="template-title">기존 이력서·양식 불러오기</h2>
        <span className="template-badge">서버 전송 없음</span>
      </div>

      <p className="template-hint">
        회사 지원 양식(.xlsx·.docx)을 올리면 <b>원본 표·서식을 그대로 두고</b> 빈칸에 AI 결과를 채워 드립니다.
        예전 이력서(.txt·.md 포함)를 올리면 글을 읽어 <b>내 경험</b> 칸의 재료로 씁니다.
      </p>

      <div className="template-drop">
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,.docx,.txt,.md,.markdown"
          className="template-input"
          aria-label="기존 이력서·양식 파일 고르기"
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) onFile(file)
            event.target.value = ''
          }}
          disabled={uploading}
        />
        <button
          type="button"
          className="secondary-button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
        >
          {uploading ? '읽는 중…' : '파일 고르기 (.xlsx · .docx · .txt · .md)'}
        </button>
        <span className="template-drop-note">12MB 이하 · 파일은 이 브라우저에서만 열립니다</span>
      </div>

      {template ? (
        <div className="template-file">
          <div className="template-file-head">
            <b>{template.name}</b>
            <button type="button" className="mini-button" onClick={onClear} disabled={uploading}>
              양식 지우기
            </button>
          </div>
          {template.slots.length ? (
            <>
              <p className="template-slots-label">
                채울 칸 <b>{template.slots.length}개</b>를 찾았습니다
              </p>
              <div className="template-slots">
                {template.slots.map((slot) => (
                  <span key={`${slot.kind}-${slot.label}`} className="slot-chip" title={slot.kind === 'tag' ? '{{태그}} 자리' : '항목명 옆·아래 빈칸'}>
                    {slot.label}
                    <i aria-hidden="true">{slot.kind === 'tag' ? '태그' : '칸'}</i>
                  </span>
                ))}
              </div>
            </>
          ) : (
            <p className="template-slots-label">
              자동으로 채울 칸을 찾지 못했습니다 — 글은 읽어 두었으니 아래에서 '내 경험'에 넣을 수 있습니다.
            </p>
          )}

          {template.detectedQuestions.length ? (
            <div className="template-questions">
              <span>양식에서 문항을 찾았습니다: {template.detectedQuestions.join(' · ')}</span>
              <button type="button" className="mini-button" onClick={onApplyQuestions}>
                커스텀 문항으로 넣기
              </button>
            </div>
          ) : null}

          <div className="template-actions">
            <button
              type="button"
              className="primary-button compact"
              onClick={onFill}
              disabled={!hasResult || filling || !template.slots.length}
              title={!hasResult ? '먼저 초안을 만들어 주세요' : undefined}
            >
              {filling ? '채우는 중…' : `올린 양식에 채워서 .${template.kind} 다운로드`}
            </button>
            {template.textLength ? (
              <button type="button" className="ghost-button small" onClick={onUseText}>
                읽은 글을 내 경험에 넣기
              </button>
            ) : null}
          </div>
          {!template.slots.length ? (
            <p className="template-fallback">
              양식 구조가 특이해 칸을 찾지 못했습니다. 커스텀 문항으로 글을 채운 뒤 위의 <b>엑셀·워드 다운로드</b>로
              기본 양식에 내보낼 수 있습니다.
            </p>
          ) : null}
        </div>
      ) : null}

      {message ? (
        <p className={`template-message template-message-${message.tone}`} role="status">
          {message.text}
        </p>
      ) : null}

      <p className="template-note">
        양식의 표·병합·글꼴·색은 그대로 두고 글자만 넣습니다. 올린 양식에 그림·차트가 있으면 그 부분은 빠질 수 있습니다
        (워드는 원본 파일을 직접 고쳐 넣기 때문에 그림도 그대로 남습니다).
      </p>
    </section>
  )
}
