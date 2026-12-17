import type { CoverPrompt } from '../types'
import { MAX_PROMPTS, PROMPT_PRESETS, TARGET_CHARS_CHOICES, defaultPrompts, makePrompt } from '../lib/prompts'

interface Props {
  prompts: CoverPrompt[]
  onChange: (next: CoverPrompt[]) => void
  disabled?: boolean
}

/**
 * 회사별 자소서 문항 편집기 — 제목을 직접 고치고, 목표 글자 수(300/500/700/1000자)를 고르고,
 * 프리셋 칩으로 자주 나오는 문항을 한 번에 더한다.
 */
export default function PromptEditor({ prompts, onChange, disabled }: Props) {
  const has = (title: string) => prompts.some((item) => item.title.replace(/\s/g, '') === title.replace(/\s/g, ''))

  const addPreset = (title: string, targetChars: number) => {
    if (disabled || prompts.length >= MAX_PROMPTS || has(title)) return
    onChange([...prompts, makePrompt(title, targetChars)])
  }

  const update = (id: string, patch: Partial<CoverPrompt>) => {
    onChange(prompts.map((item) => (item.id === id ? { ...item, ...patch } : item)))
  }

  const remove = (id: string) => {
    if (prompts.length <= 1) return
    onChange(prompts.filter((item) => item.id !== id))
  }

  return (
    <section className="prompt-editor" aria-labelledby="prompt-title">
      <div className="prompt-head">
        <div>
          <h3 id="prompt-title">자소서 문항 맞추기</h3>
          <p className="field-hint">회사가 정한 문항 제목과 글자 수를 그대로 넣으면 그에 맞춰 씁니다. (최대 {MAX_PROMPTS}개)</p>
        </div>
        <div className="prompt-head-right">
          <span className="prompt-count">
            {prompts.length}/{MAX_PROMPTS}
          </span>
          <button type="button" className="mini-button" onClick={() => onChange(defaultPrompts())} disabled={disabled}>
            기본 3문항
          </button>
        </div>
      </div>

      <ol className="prompt-list">
        {prompts.map((item, index) => (
          <li key={item.id} className="prompt-row">
            <span className="prompt-no" aria-hidden="true">
              {index + 1}
            </span>
            <input
              type="text"
              className="prompt-input"
              value={item.title}
              aria-label={`${index + 1}번 문항 제목`}
              placeholder="예) 지원동기, 성장 과정"
              maxLength={40}
              disabled={disabled}
              onChange={(event) => update(item.id, { title: event.target.value })}
            />
            <div className="prompt-chars" role="radiogroup" aria-label={`${index + 1}번 문항 목표 글자 수`}>
              {TARGET_CHARS_CHOICES.map((choice) => (
                <button
                  key={choice}
                  type="button"
                  role="radio"
                  aria-checked={item.targetChars === choice}
                  className={item.targetChars === choice ? 'chip chip-xs chip-on' : 'chip chip-xs'}
                  onClick={() => update(item.id, { targetChars: choice })}
                  disabled={disabled}
                >
                  {choice}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="prompt-remove"
              onClick={() => remove(item.id)}
              disabled={disabled || prompts.length <= 1}
              aria-label={`${index + 1}번 문항 삭제`}
              title="이 문항 지우기"
            >
              ×
            </button>
          </li>
        ))}
      </ol>

      {prompts.some((item) => !item.title.trim()) ? (
        <p className="prompt-warning" role="note">
          제목이 빈 문항은 초안을 만들 때 빠집니다 — 제목을 적거나 '×'로 지워 주세요.
        </p>
      ) : null}

      <div className="prompt-actions">
        <button
          type="button"
          className="ghost-button small"
          onClick={() => onChange([...prompts, makePrompt()])}
          disabled={disabled || prompts.length >= MAX_PROMPTS}
        >
          + 문항 추가
        </button>
        <div className="preset-chips">
          <span className="preset-label">자주 나오는 문항</span>
          {PROMPT_PRESETS.map((preset) => (
            <button
              key={preset.title}
              type="button"
              className={has(preset.title) ? 'chip chip-xs chip-on' : 'chip chip-xs'}
              onClick={() => addPreset(preset.title, preset.targetChars)}
              disabled={disabled || prompts.length >= MAX_PROMPTS || has(preset.title)}
              aria-pressed={has(preset.title)}
            >
              {preset.title}
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
