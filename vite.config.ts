import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// GitHub Pages(https://kinam80.github.io/ai-resume-helper/) 에서 그대로 열리도록 base 를 맞춘다.
// 나중에 resume.hancum.com 도메인을 붙일 때는 `VITE_BASE=/ npm run build` 로 루트 경로 빌드하면 된다.
const base = process.env.VITE_BASE || '/ai-resume-helper/'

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
