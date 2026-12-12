import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // GitHub Pages 처럼 하위 경로(/pinly/)에 올릴 때만 BASE_PATH 로 바꾼다. 개발 서버와 E2E 는 루트(/)
  base: process.env.BASE_PATH ?? '/',
  plugins: [react()],
  optimizeDeps: {
    // 기본값은 루트 아래 모든 **/*.html을 스캔한다. frontend-demo/(React 18 스파이크)의
    // index.html까지 읽히지 않도록 본 앱의 진입점만 지정한다.
    entries: ['index.html'],
  },
})
