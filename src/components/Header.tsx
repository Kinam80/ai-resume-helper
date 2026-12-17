import { VERSION } from '../types'

interface Props {
  onReset?: () => void
  showReset: boolean
}

export default function Header({ onReset, showReset }: Props) {
  return (
    <header className="site-header">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 64 64" width="40" height="40">
            <defs>
              <linearGradient id="brandGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#2f5bff" />
                <stop offset="1" stopColor="#12b3a8" />
              </linearGradient>
            </defs>
            <rect width="64" height="64" rx="14" fill="url(#brandGrad)" />
            <rect x="16" y="12" width="30" height="40" rx="4" fill="#ffffff" opacity="0.96" />
            <rect x="21" y="19" width="20" height="3" rx="1.5" fill="#2f5bff" />
            <rect x="21" y="27" width="16" height="2.4" rx="1.2" fill="#9aa8c7" />
            <rect x="21" y="33" width="20" height="2.4" rx="1.2" fill="#9aa8c7" />
            <rect x="21" y="39" width="13" height="2.4" rx="1.2" fill="#9aa8c7" />
            <circle cx="46" cy="45" r="11" fill="#0f172a" />
            <path d="M41.6 40.4v9.2M46 38.8v12.4M50.4 41.8v6.4" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </span>
        <div className="brand-text">
          <h1>AI 이력서·자소서 도우미</h1>
          <p>경험만 적으면 이력서 문장 · 자소서 초안 · 면접 질문까지</p>
        </div>
      </div>

      <div className="header-badges">
        <span className="badge badge-privacy" title="입력한 내용은 요청 처리에만 쓰이고 서버 DB·파일에 저장하지 않습니다.">
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
            <path
              d="M12 2 4 5v6c0 5 3.4 9.3 8 11 4.6-1.7 8-6 8-11V5l-8-3Z"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <path d="M8.8 12.2l2.3 2.3 4.1-4.6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          입력한 내용은 서버에 저장되지 않습니다
        </span>
        <span className="badge badge-version" aria-label={`버전 ${VERSION}`}>
          v{VERSION}
        </span>
        {showReset && onReset ? (
          <button type="button" className="badge badge-button" onClick={onReset}>
            처음부터
          </button>
        ) : null}
      </div>
    </header>
  )
}
