import type { CareerLevel, CoverPrompt, FormState, TemplateStyle, Tone } from '../types'
import { countWithSpaces } from '../lib/charCount'
import { JOB_PRESETS } from '../lib/examples'
import { STYLES } from '../lib/prompts'
import PromptEditor from './PromptEditor'

const CAREER_LEVELS: CareerLevel[] = ['신입', '경력']
const TONES: Tone[] = ['깔끔', '성과중심', '진솔']
const TONE_HINT: Record<Tone, string> = {
  깔끔: '짧고 담백하게',
  성과중심: '숫자·결과를 앞세워',
  진솔: '겪은 일과 배운 점을 솔직하게',
}

interface Props {
  form: FormState
  onChange: (patch: Partial<FormState>) => void
  prompts: CoverPrompt[]
  onPromptsChange: (next: CoverPrompt[]) => void
  style: TemplateStyle
  onStyleChange: (style: TemplateStyle) => void
  onJobPreset: (index: number) => void
  onExample: () => void
  onSubmit: () => void
  loading: boolean
  error: string
  importNotice: string
  onDismissNotice: () => void
}

export default function InputPanel({
  form,
  onChange,
  prompts,
  onPromptsChange,
  style,
  onStyleChange,
  onJobPreset,
  onExample,
  onSubmit,
  loading,
  error,
  importNotice,
  onDismissNotice,
}: Props) {
  const experienceCount = countWithSpaces(form.experience)
  return (
    <section className="card input-card" aria-labelledby="step1-title">
      <div className="step-head">
        <span className="step-no">1</span>
        <h2 id="step1-title">초간단 입력</h2>
        <button type="button" className="ghost-button" onClick={onExample} disabled={loading}>
          <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
            <path d="M12 3v3M12 18v3M4.2 7.5l2.6 1.5M17.2 15l2.6 1.5M4.2 16.5l2.6-1.5M17.2 9l2.6-1.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            <circle cx="12" cy="12" r="3.4" fill="none" stroke="currentColor" strokeWidth="1.8" />
          </svg>
          예시 채우기
        </button>
      </div>

      <div className="job-chips" role="group" aria-label="직무별 빠른 예시">
        <span className="job-chips-label">직무별 예시</span>
        {JOB_PRESETS.map((preset, index) => (
          <button
            key={preset.label}
            type="button"
            className={form.jobTitle === preset.jobTitle ? 'chip chip-xs chip-on' : 'chip chip-xs'}
            onClick={() => onJobPreset(index)}
            disabled={loading}
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div className="field-grid">
        <label className="field">
          <span className="field-label">
            지원 직무 <b className="required">필수</b>
          </span>
          <input
            type="text"
            value={form.jobTitle}
            onChange={(event) => onChange({ jobTitle: event.target.value })}
            placeholder="예) 백엔드 개발자"
            maxLength={60}
            autoComplete="off"
            disabled={loading}
          />
        </label>

        <label className="field">
          <span className="field-label">
            희망 회사 <span className="optional">선택</span>
          </span>
          <input
            type="text"
            value={form.company}
            onChange={(event) => onChange({ company: event.target.value })}
            placeholder="예) 네이버 (없어도 됩니다)"
            maxLength={60}
            autoComplete="off"
            disabled={loading}
          />
        </label>
      </div>

      <div className="field-grid">
        <div className="field">
          <span className="field-label" id="career-label">
            경력 구분
          </span>
          <div className="chip-group" role="radiogroup" aria-labelledby="career-label">
            {CAREER_LEVELS.map((level) => (
              <button
                key={level}
                type="button"
                role="radio"
                aria-checked={form.careerLevel === level}
                className={form.careerLevel === level ? 'chip chip-on' : 'chip'}
                onClick={() => onChange({ careerLevel: level })}
                disabled={loading}
              >
                {level}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <span className="field-label" id="tone-label">
            문체
          </span>
          <div className="chip-group" role="radiogroup" aria-labelledby="tone-label">
            {TONES.map((tone) => (
              <button
                key={tone}
                type="button"
                role="radio"
                aria-checked={form.tone === tone}
                className={form.tone === tone ? 'chip chip-on' : 'chip'}
                onClick={() => onChange({ tone })}
                disabled={loading}
                title={TONE_HINT[tone]}
              >
                {tone}
              </button>
            ))}
          </div>
          <p className="field-hint">{TONE_HINT[form.tone]}</p>
        </div>
      </div>

      <div className="field">
        <span className="field-label" id="style-label">
          출력 양식 <span className="optional">미리보기·워드·인쇄에 함께 적용</span>
        </span>
        <div className="style-grid" role="radiogroup" aria-labelledby="style-label">
          {STYLES.map((item) => (
            <button
              key={item.id}
              type="button"
              role="radio"
              aria-checked={style === item.id}
              className={style === item.id ? 'style-card style-card-on' : 'style-card'}
              onClick={() => onStyleChange(item.id)}
              disabled={loading}
            >
              <b>{item.name}</b>
              <span>{item.description}</span>
            </button>
          ))}
        </div>
      </div>

      <PromptEditor prompts={prompts} onChange={onPromptsChange} disabled={loading} />

      <label className="field field-wide">
        <span className="field-label">
          내 경험 · 기존 글 <b className="required">필수</b>
        </span>
        {importNotice ? (
          <div className="import-notice" role="status">
            <span>{importNotice}</span>
            <button type="button" className="mini-button" onClick={onDismissNotice}>
              닫기
            </button>
          </div>
        ) : null}
        <textarea
          value={form.experience}
          onChange={(event) => onChange({ experience: event.target.value })}
          rows={8}
          maxLength={4000}
          placeholder={
            '했던 일을 편하게 적어 주세요. 회사·기간·맡은 일·결과가 섞여 있어도 됩니다.\n' +
            '예) 쇼핑몰 결제 서버를 3년 운영했습니다. 결제 실패 알림이 하루 200건 나와서 재시도 로직을 만들어 30분 걸리던 장애 확인을 3분으로 줄였습니다.'
          }
          disabled={loading}
        />
        <span className="field-foot">
          <span>{experienceCount.toLocaleString()} / 4,000자</span>
          <span className="muted">많이 적을수록 문장이 구체적으로 나옵니다</span>
        </span>
      </label>

      {error ? (
        <p className="error-box" role="alert">
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <path d="M12 7.6v5.2M12 16.3v.1" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
          </svg>
          {error}
        </p>
      ) : null}

      <button type="button" className="primary-button" onClick={onSubmit} disabled={loading}>
        {loading ? (
          <>
            <span className="spinner" aria-hidden="true" />
            AI가 만들고 있어요…
          </>
        ) : (
          <>
            <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
              <path d="M12 3.5 13.9 9l5.6 1.9-5.6 1.9L12 18.4l-1.9-5.6L4.5 10.9 10.1 9 12 3.5Z" fill="currentColor" />
            </svg>
            이력서·자소서 초안 만들기
          </>
        )}
      </button>
      <p className="field-hint center">무료 · 회원가입 없음 · 보통 20~40초 걸립니다</p>
    </section>
  )
}
