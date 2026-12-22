import { describe, expect, it } from 'vitest'
import { areaForWindow, clampToDesktop, workAreaRect } from './desktop'

const pet = { w: 256, h: 256 }
const primary = { x: 0, y: 25, w: 1512, h: 957 }
const right = { x: 1512, y: 0, w: 1920, h: 1080 }
const left = { x: -1920, y: 0, w: 1920, h: 1080 }

describe('桌宠多屏位置', () => {
  it('按各自缩放把显示器工作区换算成逻辑坐标', () => {
    expect(
      workAreaRect({
        scaleFactor: 2,
        workArea: { position: { x: 0, y: 50 }, size: { width: 3024, height: 1914 } }
      })
    ).toEqual({ x: 0, y: 25, w: 1512, h: 957 })
  })

  it('允许拖到右侧屏幕，也允许停在两屏交界', () => {
    const screens = [primary, right]
    expect(clampToDesktop({ x: 1700, y: 200 }, pet, screens)).toEqual({ x: 1700, y: 200 })
    expect(clampToDesktop({ x: 1400, y: 200 }, pet, screens)).toEqual({ x: 1400, y: 200 })
  })

  it('允许拖到主屏左侧的负坐标屏幕', () => {
    expect(clampToDesktop({ x: -800, y: 120 }, pet, [left, primary])).toEqual({ x: -800, y: 120 })
  })

  it('允许拖到主屏上方、并且向左伸出的屏幕', () => {
    const above = { x: -263, y: 0, w: 1920, h: 1080 }
    const below = { x: 0, y: 1080, w: 1512, h: 950 }
    expect(clampToDesktop({ x: 200, y: 240 }, pet, [above, below])).toEqual({ x: 200, y: 240 })
    expect(clampToDesktop({ x: -180, y: 300 }, pet, [above, below])).toEqual({ x: -180, y: 300 })
  })

  it('完全离开所有屏幕后，拉回最近的一块屏幕', () => {
    expect(clampToDesktop({ x: 4000, y: 200 }, pet, [primary, right])).toEqual({
      x: right.x + right.w - pet.w,
      y: 200
    })
  })

  it('散步范围跟着小宠当前所在的屏幕', () => {
    expect(areaForWindow({ x: 1800, y: 300 }, pet, [primary, right])).toEqual(right)
    expect(areaForWindow({ x: 200, y: 300 }, pet, [primary, right])).toEqual(primary)
  })
})
