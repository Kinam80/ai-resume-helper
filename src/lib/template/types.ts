/** 양식(.xlsx/.docx) 채우기가 화면과 공유하는 모양. */

export interface TemplateSlot {
  label: string
  /** {{태그}} 로 찾은 칸인지, 항목명 옆/아래 빈칸으로 찾은 칸인지 */
  kind: 'tag' | 'label'
}

export interface InspectResult {
  /** 양식에서 읽은 글(내 경험 칸 재료) */
  text: string
  slots: TemplateSlot[]
  /** 문항처럼 보이는 제목 — 커스텀 문항 제안에 쓴다 */
  detectedQuestions: string[]
  error?: string
}

export interface FillResult {
  blob: Blob
  fileName: string
  filled: string[]
  /** 양식에는 있는데 채울 값이 없던 칸 */
  missing: string[]
}

export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
