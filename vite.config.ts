/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'node:path'

export default defineConfig({
  base: './',
  plugins: [vue()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        extensionNewtab: resolve(__dirname, 'extension/newtab.html'),
        extensionPopup: resolve(__dirname, 'extension/popup.html'),
        pet: resolve(__dirname, 'pet.html'),
        petBubble: resolve(__dirname, 'pet-bubble.html')
      }
    }
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts']
  }
})