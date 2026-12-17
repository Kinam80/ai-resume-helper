import type { HistoryEntry } from '../types'

interface Props {
  entries: HistoryEntry[]
  draftSaved: boolean
  onRestore: (entry: HistoryEntry) => void
  onRemove: (id: string) => void
  onClearAll: () => void
  disabled?: boolean
}

function when(ts: number): string {
  const diff = Date.now() - ts
  const minutes = Math.round(diff / 60000)
  if (minutes < 1) return '방금'
  if (minutes < 60) return `${minutes}분 전`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours}시간 전`
  return new Date(ts).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

/**
 * 최근 작업 — localStorage 에만 남는다. 새로고침해도 이어 쓸 수 있고, 한 번에 지울 수 있다.
 */
export default function HistoryPanel({ entries, draftSaved, onRestore, onRemove, onClearAll, disabled }: Props) {
  return (
    <section className="card history-card" aria-labelledby="history-title">
      <div className="step-head">
        <span className="step-no alt">⟲</span>
        <h2 id="history-title">최근 작업</h2>
        <span className="history-badge">이 기기에만 임시 저장</span>
        <button type="button" className="ghost-button small right" onClick={onClearAll} disabled={disabled || (!entries.length && !draftSaved)}>
          입력 기록 지우기
        </button>
      </div>

      <p className="history-hint">
        입력한 글은 서버에 저장되지 않고, <b>이 브라우저(localStorage)</b>에만 남습니다. 공용 PC에서는 쓰고 난 뒤
        <b> 입력 기록 지우기</b>를 눌러 주세요.
      </p>

      {entries.length ? (
        <ul className="history-list">
          {entries.map((entry) => (
            <li key={entry.id}>
              <div className="history-meta">
                <b>{entry.form.jobTitle || '이름 없는 작업'}</b>
                {entry.form.company ? <span> · {entry.form.company}</span> : null}
                <span className="history-time">{when(entry.savedAt)}</span>
                {entry.result ? <span className="history-done">결과 있음</span> : null}
              </div>
              <div className="history-actions">
                <button type="button" className="mini-button" onClick={() => onRestore(entry)} disabled={disabled}>
                  불러오기
                </button>
                <button type="button" className="mini-button" onClick={() => onRemove(entry.id)} disabled={disabled}>
                  삭제
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="history-empty">
          아직 저장된 작업이 없습니다. 글을 쓰기 시작하면 자동으로 남고, 최근 5건까지 되살릴 수 있습니다.
        </p>
      )}
    </section>
  )
}
