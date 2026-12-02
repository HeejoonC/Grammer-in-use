import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: { host: true },
  build: {
    chunkSizeWarningLimit: 700,
    rolldownOptions: {
      output: {
        // 예문·강의 데이터는 따로 묶어서, 앱 코드만 바뀐 배포에서는 폰이 데이터를 다시 받지 않게 한다.
        codeSplitting: {
          groups: [{ name: 'content', test: /[\\/]src[\\/]data[\\/]/ }],
        },
      },
    },
  },
})
