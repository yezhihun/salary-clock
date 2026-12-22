import type { AccessorySlot, createClockPet, Outfit } from '../../pet-v2/clockwork/runtime.js'
import type { PetAction } from './actions'

const slotNames: Record<AccessorySlot, string> = {
  head: '头部',
  face: '脸部',
  neck: '颈部',
  back: '背部'
}

export function createPetMenu(
  scene: ReturnType<typeof createClockPet>,
  canvas: HTMLCanvasElement,
  onAction: (action: string) => void,
  saveOutfit: (outfit: Outfit) => void,
  onClose: (line?: string) => void
) {
  const menu = document.querySelector<HTMLElement>('#menu')!
  const stage = canvas.parentElement!
  const tabs = [...menu.querySelectorAll<HTMLButtonElement>('[role="tab"]')]
  const actions = menu.querySelector<HTMLElement>('#actions')!
  const outfit = menu.querySelector<HTMLElement>('#outfit')!
  const preview = menu.querySelector<HTMLButtonElement>('#try-on')!
  const slots = menu.querySelector<HTMLElement>('#slots')!
  const clear = menu.querySelector<HTMLButtonElement>('#clear-outfit')!
  let pendingLine: string | undefined

  for (const [slot, name] of Object.entries(slotNames)) {
    const row = document.createElement('div')
    row.className = 'slot-row'
    row.setAttribute('role', 'group')
    row.setAttribute('aria-label', name)
    const label = document.createElement('span')
    label.textContent = name
    const choices = document.createElement('div')
    choices.className = 'slot-options'
    for (const item of scene.accessories.filter(item => item.slot === slot)) {
      const button = document.createElement('button')
      button.dataset.item = item.id
      button.textContent = item.label
      button.onclick = () => {
        scene.toggleAccessory(item.id)
        const worn = scene.outfit()
        pendingLine = worn[item.slot] === item.id ? item.line : undefined
        saveOutfit(worn)
        updateChoices()
      }
      choices.append(button)
    }
    row.append(label, choices)
    slots.append(row)
  }

  function updateChoices() {
    const ids = Object.values(scene.outfit())
    clear.disabled = ids.length === 0
    for (const button of slots.querySelectorAll<HTMLButtonElement>('[data-item]')) {
      const equipped = ids.includes(button.dataset.item!)
      button.setAttribute('aria-pressed', String(equipped))
      button.title = equipped ? '点击卸下' : '点击佩戴，替换同部位配饰'
    }
  }

  function expand(value: boolean) {
    preview.setAttribute('aria-expanded', String(value))
    preview.setAttribute('aria-label', value ? '返回配置' : '放大预览')
    menu.querySelector('header')!.inert = value
    outfit.querySelector('footer')!.inert = value
    slots.inert = value
  }

  function selectTab(tab: HTMLButtonElement) {
    const fitting = tab.getAttribute('aria-controls') === outfit.id
    for (const button of tabs) {
      button.tabIndex = button === tab ? 0 : -1
      button.setAttribute('aria-selected', String(button === tab))
    }
    actions.hidden = fitting
    outfit.hidden = !fitting
    expand(false)
    // Use the same live WebGL canvas; the preview doesn't need another render loop.
    const container = fitting ? preview : stage
    if (canvas.parentElement !== container) container.append(canvas)
    scene.setFitting(fitting)
    if (fitting) updateChoices()
  }

  function close() {
    if (menu.hidden) return
    selectTab(tabs[0])
    menu.hidden = true
    onClose(pendingLine)
    pendingLine = undefined
  }

  function updateAction(mode: PetAction) {
    actions.querySelector('[data-action="sleep"] span')!.textContent = mode === 'sleep' ? '起床' : '睡觉'
    for (const button of actions.querySelectorAll('button[data-action]')) {
      const action = button.getAttribute('data-action')
      if (action && ['work', 'walk', 'sit', 'sleep'].includes(action)) {
        button.setAttribute('aria-pressed', String(action === mode))
      }
    }
  }

  for (const tab of tabs) {
    tab.onclick = () => selectTab(tab)
    tab.onkeydown = event => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      event.preventDefault()
      const next = tabs[tab === tabs[0] ? 1 : 0]
      selectTab(next)
      next.focus()
    }
  }
  preview.onclick = () => expand(preview.getAttribute('aria-expanded') !== 'true')
  clear.onclick = () => {
    scene.clearAccessories()
    saveOutfit(scene.outfit())
    pendingLine = undefined
    updateChoices()
  }
  for (const button of menu.querySelectorAll<HTMLButtonElement>('[data-close]')) button.onclick = close
  actions.onclick = event => {
    const action = (event.target as Element).closest('button')?.dataset.action
    if (!action) return
    pendingLine = undefined
    close()
    onAction(action)
  }
  menu.oncontextmenu = event => {
    event.preventDefault()
    close()
  }
  window.addEventListener('keydown', event => {
    if (menu.hidden || event.key !== 'Escape') return
    if (preview.getAttribute('aria-expanded') === 'true') expand(false)
    else close()
  })
  window.addEventListener('blur', close)
  return {
    get open() { return !menu.hidden },
    show(mode: PetAction) {
      scene.clearLookAt()
      scene.setAttention(0)
      updateAction(mode)
      menu.hidden = false
      tabs[0].focus({ preventScroll: true })
    },
    close,
    updateAction
  }
}
