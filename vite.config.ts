import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// 2026-12-18 부터 커스텀 도메인 https://resume.hancum.com/ 이 정식 주소다 — 루트 경로로 빌드한다.
// (GitHub Pages 프로젝트 주소 kinam80.github.io/ai-resume-helper/ 는 커스텀 도메인으로 넘어간다.)
const base = process.env.VITE_BASE || '/'

export default defineConfig({
  base,
  plugins: [react()],
  // 이 환경에는 /etc/hosts 가 없어 'localhost' 이름 해석이 실패한다 — 루프백 IP 로 고정한다.
  server: { host: '127.0.0.1' },
  preview: { host: '127.0.0.1' },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
  test: {
    environment: 'jsdom',
    environmentOptions: { jsdom: { url: 'http://127.0.0.1/' } },
    globals: true,
    setupFiles: ['src/test/setup.ts'],
    css: false,
  },
})
