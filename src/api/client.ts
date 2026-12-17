import type { GeneratePayload, Mode, RefineKind, ResumeResult } from '../types'

/**
 * 사무실 PC 24시간 서버(office-server-v2)의 이력서 API.
 * 빌드할 때 VITE_API_BASE 로 바꿀 수 있다(로컬 개발용).
 */
export const API_BASE = (import.meta.env?.VITE_API_BASE as string | undefined)?.replace(/\/$/, '') || 'https://api.hancum.com'

/** 서버 응답이 30~40초 걸릴 때가 있어 여유를 둔다(Cloudflare 100초 한도). */
const TIMEOUT_MS = 95_000

export class ApiError extends Error {
  code: string
  status: number

  constructor(message: string, code = 'unknown', status = 0) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
  }
}

interface ServerBody {
  ok?: boolean
  message?: string
  error?: string
  summary?: { headline?: string; strengths?: string[] }
  polished_bullets?: { original?: string; polished?: string }[]
  cover_letter?: { title?: string; body?: string }[]
  interview_questions?: { question?: string; tip?: string }[]
  profile?: { job_title?: string; company?: string; career_level?: string; tone?: string }
  source?: string
  model?: string
  elapsed_ms?: number
  missing?: string[]
  unverified_numbers?: string[]
}

export function toResult(body: ServerBody): ResumeResult {
  return {
    summary: body.summary
      ? {
          headline: String(body.summary.headline ?? ''),
          strengths: (body.summary.strengths ?? []).map(String).filter(Boolean),
        }
      : null,
    bullets: (body.polished_bullets ?? [])
      .map((item) => ({ original: String(item.original ?? ''), polished: String(item.polished ?? '') }))
      .filter((item) => item.polished),
    coverLetter: (body.cover_letter ?? [])
      .map((item) => ({ title: String(item.title ?? ''), body: String(item.body ?? '') }))
      .filter((item) => item.body),
    questions: (body.interview_questions ?? [])
      .map((item) => ({ question: String(item.question ?? ''), tip: String(item.tip ?? '') }))
      .filter((item) => item.question),
    profile: {
      jobTitle: String(body.profile?.job_title ?? ''),
      company: String(body.profile?.company ?? ''),
      careerLevel: String(body.profile?.career_level ?? ''),
      tone: String(body.profile?.tone ?? ''),
    },
    source: String(body.source ?? ''),
    model: String(body.model ?? ''),
    elapsedMs: Number(body.elapsed_ms ?? 0),
    missing: (body.missing ?? []).map(String),
    unverifiedNumbers: (body.unverified_numbers ?? []).map(String),
  }
}

/**
 * `POST /api/resume/generate` — 실패하면 화면에 그대로 띄울 한국어 메시지를 담은 ApiError.
 * 입력은 이 요청 한 번에만 쓰이고 서버에 저장되지 않는다.
 */
export async function requestGenerate(payload: GeneratePayload, signal?: AbortSignal): Promise<ResumeResult> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  const onAbort = () => controller.abort()
  signal?.addEventListener('abort', onAbort)
  try {
    let response: Response
    try {
      response = await fetch(`${API_BASE}/api/resume/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      })
    } catch (error) {
      if ((error as Error)?.name === 'AbortError') {
        throw new ApiError('응답이 너무 오래 걸려 멈췄습니다. 잠시 뒤 다시 눌러 주세요.', 'timeout')
      }
      throw new ApiError('AI 서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.', 'network')
    }

    let body: ServerBody & { detail?: unknown } = {}
    try {
      body = (await response.json()) as ServerBody
    } catch {
      body = {}
    }

    if (!response.ok || body.ok === false) {
      const message =
        typeof body.message === 'string' && body.message.trim()
          ? body.message
          : response.status === 429
            ? '요청이 너무 많습니다. 잠시(1분쯤) 뒤 다시 눌러 주세요.'
            : 'AI가 초안을 만들지 못했습니다. 잠시 뒤 다시 눌러 주세요.'
      throw new ApiError(message, String(body.error ?? 'http_error'), response.status)
    }

    const result = toResult(body)
    if (!result.summary && result.bullets.length === 0 && result.coverLetter.length === 0 && result.questions.length === 0) {
      throw new ApiError('AI가 빈 답을 보냈습니다. 다시 한 번 눌러 주세요.', 'empty_result')
    }
    return result
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
}

/** 항목만 다시 만들 때(mode) 쓰는 요청 — 받은 결과를 해당 카드에만 덮어쓴다. */
export async function requestSection(
  payload: Omit<GeneratePayload, 'mode'>,
  mode: Exclude<Mode, 'all'>,
): Promise<ResumeResult> {
  return requestGenerate({ ...payload, mode }, undefined)
}

export interface RefinePayload {
  text: string
  kind: RefineKind
  job_title?: string
  tone?: string
  target_chars?: number
}

/**
 * `POST /api/resume/refine` — 자소서 문단·경력 문장 한 토막만 다시 다듬는다.
 * 사실·수치는 그대로 두고 표현만 고친 결과 본문을 돌려받는다.
 */
export async function requestRefine(payload: RefinePayload): Promise<string> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    let response: Response
    try {
      response = await fetch(`${API_BASE}/api/resume/refine`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      })
    } catch (error) {
      if ((error as Error)?.name === 'AbortError') {
        throw new ApiError('다듬는 데 시간이 너무 오래 걸려 멈췄습니다. 잠시 뒤 다시 눌러 주세요.', 'timeout')
      }
      throw new ApiError('AI 서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.', 'network')
    }

    let body: (ServerBody & { text?: string; detail?: unknown }) = {}
    try {
      body = await response.json()
    } catch {
      body = {}
    }
    if (!response.ok || body.ok === false) {
      const message =
        typeof body.message === 'string' && body.message.trim()
          ? body.message
          : response.status === 429
            ? '요청이 너무 많습니다. 잠시(1분쯤) 뒤 다시 눌러 주세요.'
            : 'AI가 글을 다듬지 못했습니다. 잠시 뒤 다시 눌러 주세요.'
      throw new ApiError(message, String(body.error ?? 'http_error'), response.status)
    }
    const text = String(body.text ?? '').trim()
    if (!text) throw new ApiError('AI가 빈 답을 보냈습니다. 다시 눌러 주세요.', 'empty_refine')
    return text
  } finally {
    clearTimeout(timer)
  }
}
