import '@testing-library/jest-dom/vitest'

// jsdom 에는 없는 브라우저 API — 화면 코드가 조용히 넘어가도록 최소한만 채운다.
const elementProto = Element.prototype as Element & { scrollIntoView?: (options?: ScrollIntoViewOptions) => void }
if (typeof elementProto.scrollIntoView !== 'function') {
  elementProto.scrollIntoView = () => {}
}

if (typeof window !== 'undefined' && typeof window.scrollTo !== 'function') {
  window.scrollTo = () => {}
}
