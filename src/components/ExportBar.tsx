export type ExportKind = 'xlsx' | 'docx' | 'txt' | 'md'

interface Props {
  busy: ExportKind | ''
  disabled: boolean
  includeMemos: boolean
  onIncludeMemos: (value: boolean) => void
  onExport: (kind: ExportKind) => void
  onCopyAll: () => void
  onPrint: () => void
}

const LABELS: { kind: ExportKind; label: string; title: string }[] = [
  { kind: 'xlsx', label: '엑셀', title: '요약·경력·자소서·면접을 시트로 나눈 .xlsx' },
  { kind: 'docx', label: '워드', title: 'Word·한글에서 바로 고치는 .docx' },
  { kind: 'txt', label: 'TXT', title: '메모장에 붙일 .txt' },
  { kind: 'md', label: 'MD', title: '노션·깃허브에 붙일 .md' },
]

/** 4단계 내보내기 — 엑셀·워드·텍스트·마크다운·전체 복사·인쇄(PDF). */
export default function ExportBar({ busy, disabled, includeMemos, onIncludeMemos, onExport, onCopyAll, onPrint }: Props) {
  return (
    <div className="action-bar" role="region" aria-label="내보내기">
      <div className="action-top">
        <span className="action-label">4 · 내보내기</span>
        <label className="memo-toggle">
          <input
            type="checkbox"
            checked={includeMemos}
            onChange={(event) => onIncludeMemos(event.target.checked)}
          />
          면접 메모 포함
        </label>
      </div>
      <div className="action-buttons">
        {LABELS.map((item) => (
          <button
            key={item.kind}
            type="button"
            className="secondary-button export-button"
            onClick={() => onExport(item.kind)}
            disabled={disabled || Boolean(busy)}
            title={item.title}
          >
            {busy === item.kind ? '만드는 중…' : item.label}
          </button>
        ))}
        <button type="button" className="secondary-button export-button" onClick={onCopyAll} disabled={disabled}>
          전체 복사
        </button>
        <button type="button" className="primary-button compact export-button" onClick={onPrint} disabled={disabled}>
          인쇄 / PDF
        </button>
      </div>
    </div>
  )
}
