import type { HistoryEntry } from '../types'

/** 이 브라우저에만 남는 임시 저장 — 서버는 아무것도 저장하지 않는다. */
const DRAFT_KEY = 'arh.draft.v1'
const HISTORY_KEY = 'arh.history.v1'
export const HISTORY_LIMIT = 5

function safeStorage(): Storage | null {
  try {
    const store = window.localStorage
    const probe = '__arh_probe__'
    store.setItem(probe, '1')
    store.removeItem(probe)
    return store
  } catch {
    return null // 사생활 보호 모드·용량 초과 등 — 저장 기능만 조용히 꺼진다
  }
}

function readJson<T>(key: string): T | null {
  const store = safeStorage()
  if (!store) return null
  try {
    const raw = store.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

function writeJson(key: string, value: unknown): boolean {
  const store = safeStorage()
  if (!store) return false
  try {
    store.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export interface Draft {
  savedAt: number
  form: { jobTitle: string; company: string; careerLevel: '신입' | '경력'; tone: '깔끔' | '성과중심' | '진솔'; experience: string }
  prompts: { id: string; title: string; targetChars: number }[]
  style: 'standard' | 'achievement' | 'potential'
}

export function loadDraft(): Draft | null {
  const draft = readJson<Draft>(DRAFT_KEY)
  if (!draft || typeof draft !== 'object') return null
  if (!draft.form || typeof draft.form.jobTitle !== 'string') return null
  return draft
}

export function saveDraft(draft: Omit<Draft, 'savedAt'>): void {
  writeJson(DRAFT_KEY, { ...draft, savedAt: Date.now() })
}

export function loadHistory(): HistoryEntry[] {
  const list = readJson<HistoryEntry[]>(HISTORY_KEY)
  if (!Array.isArray(list)) return []
  return list.filter((item) => item && typeof item.id === 'string' && item.form).slice(0, HISTORY_LIMIT)
}

/** 최근 작업 5건 — 같은 작업(직무·회사·경험)은 새 기록으로 올리고 하나만 남긴다. */
export function pushHistory(entry: HistoryEntry): HistoryEntry[] {
  const rest = loadHistory().filter((item) => item.id !== entry.id && fingerprint(item) !== fingerprint(entry))
  const next = [entry, ...rest].slice(0, HISTORY_LIMIT)
  writeJson(HISTORY_KEY, next)
  return next
}

export function fingerprint(entry: Pick<HistoryEntry, 'form'>): string {
  return [entry.form.jobTitle, entry.form.company, entry.form.experience.slice(0, 40)].join('|')
}

export function removeHistory(id: string): HistoryEntry[] {
  const next = loadHistory().filter((item) => item.id !== id)
  writeJson(HISTORY_KEY, next)
  return next
}

/** '입력 기록 지우기' — 임시 저장과 최근 작업을 한 번에 지운다. */
export function clearAllStorage(): void {
  const store = safeStorage()
  if (!store) return
  store.removeItem(DRAFT_KEY)
  store.removeItem(HISTORY_KEY)
}

export function storageStatus(): { draftSaved: boolean; historyCount: number } {
  return { draftSaved: Boolean(loadDraft()), historyCount: loadHistory().length }
}
