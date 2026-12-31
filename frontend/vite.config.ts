import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

const api = process.env.UROVO_API ?? 'http://127.0.0.1:5080'
export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    proxy: { '/api': api, '/uploads': api, '/urovo-vi': api, '/openapi': api },
  },
  build: {
    // Hai điểm vào độc lập để khách truy cập không tải mã quản trị.
    rollupOptions: {
      input: {
        site: fileURLToPath(new URL('./index.html', import.meta.url)),
        admin: fileURLToPath(new URL('./admin/index.html', import.meta.url)),
      },
    },
  },
})
