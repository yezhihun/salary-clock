import { listen } from '@tauri-apps/api/event'

const bubble = document.querySelector<HTMLElement>('#bubble')
const text = document.querySelector<HTMLElement>('#text')

if (bubble && text) {
  listen<string>('pet-bubble-text', (event) => {
    text.textContent = event.payload
    bubble.classList.remove('in')
    // Force a reflow so the pop-in animation restarts on every click.
    void bubble.offsetWidth
    bubble.classList.add('in')
  })
}
