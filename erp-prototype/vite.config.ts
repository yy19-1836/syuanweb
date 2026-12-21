import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// base: './' 讓建置結果可直接部署在任意子路徑（例如 GitHub Pages 的 /erp-prototype/）
// `npm run build:share`：把 JS/CSS 全部內嵌成單一 index.html（dist-share/），方便以單一網頁分享
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), tailwindcss(), ...(mode === 'share' ? [viteSingleFile()] : [])],
  build: mode === 'share' ? { outDir: 'dist-share', chunkSizeWarningLimit: 2000 } : undefined,
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
}))
