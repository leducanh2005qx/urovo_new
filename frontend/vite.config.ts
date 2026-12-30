import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const api = process.env.UROVO_API ?? 'http://127.0.0.1:5080'
export default defineConfig({
  root: 'admin',
  base: '/admin/',
  publicDir: '../public',
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    proxy: { '/api': api, '/uploads': api, '/urovo-vi': api, '/openapi': api },
  },
  build: {
    outDir: '../dist',
    emptyOutDir: true,
  },
})
