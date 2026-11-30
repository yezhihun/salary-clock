import { createApp } from 'vue'
import App from './App.vue'
import './style.css'

createApp(App).mount('#app')

const isWebOrigin = location.protocol === 'http:' || location.protocol === 'https:'
if (isWebOrigin && 'serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(console.error)
  })
}
