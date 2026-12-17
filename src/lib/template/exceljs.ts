/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * ExcelJS 로더 — 브라우저 빌드(dist/exceljs.min.js)를 한 번만 불러온다.
 * 엑셀은 무겁기 때문에 첫 화면 번들에 넣지 않고, 내보내기/양식 채우기를 누를 때 동적 import 한다.
 */
let cached: any = null

export async function loadExcelJS(): Promise<any> {
  if (cached) return cached
  const mod: any = await import('exceljs')
  cached = mod?.default?.Workbook ? mod.default : mod
  if (!cached?.Workbook) throw new Error('엑셀 라이브러리를 불러오지 못했습니다.')
  return cached
}
