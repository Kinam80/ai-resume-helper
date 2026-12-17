/** 파일 내려받기 — 서버를 거치지 않고 브라우저에서 만든 Blob 을 바로 저장한다. */

export function safeFileName(base: string, fallback = '이력서'): string {
  const cleaned = (base ?? '')
    .replace(/[\\/:*?"<>|\n\r\t]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return (cleaned || fallback).slice(0, 80)
}

/** 2026-12-18 → 20261218 */
export function stamp(date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`
}

export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  // Safari 는 click 직후 바로 지우면 저장이 취소되기도 해 잠시 뒤 정리한다.
  window.setTimeout(() => URL.revokeObjectURL(url), 4000)
}

export function saveText(text: string, fileName: string, mime = 'text/plain;charset=utf-8'): void {
  saveBlob(new Blob([text], { type: mime }), fileName)
}

export function fileSizeLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 102.4) / 10}KB`
  return `${Math.round(bytes / 104857.6) / 10}MB`
}
