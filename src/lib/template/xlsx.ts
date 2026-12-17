/**
 * `.xlsx` 양식 채우기 — 원본 XML 을 직접 고치는 구현(xlsxXml)을 그대로 내보낸다.
 * ExcelJS 로 다시 쓰면 병합 칸의 열 너비·그림이 빠져, 원본 파일을 열어 값만 바꾼다.
 */
export { inspectXlsxXml as inspectXlsx, fillXlsxXml as fillXlsx } from './xlsxXml'
