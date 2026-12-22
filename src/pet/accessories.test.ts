import { describe, expect, it } from 'vitest'
import { Group } from 'three'
import { createAccessories, readOutfit } from '../../pet-v2/clockwork/accessories.js'

describe('小薪分部位换装', () => {
  const makePet = () => ({ head: new Group(), body: new Group(), tie: new Group(), tuft: new Group() })

  it('兼容旧版单选和无配饰，损坏的存档回退到领带', () => {
    expect(readOutfit('none')).toEqual({})
    expect(readOutfit('fish')).toEqual({ head: 'fish' })
    expect(readOutfit('shades')).toEqual({ face: 'shades' })
    for (const raw of [null, 'badge', 'unknown', '{', '[]']) expect(readOutfit(raw)).toEqual({ neck: 'tie' })
    expect(readOutfit('{"head":"jet","face":"shades","back":"old","extra":"fish"}')).toEqual({ face: 'shades' })
  })

  it('四件同时生效，替换头饰不影响脸、脖子和背部', () => {
    const pet = makePet()
    const wardrobe = createAccessories(pet, 'tie')
    for (const id of ['fish', 'shades', 'jet']) wardrobe.toggleAccessory(id)
    wardrobe.animate(1, 1, 0, 0)
    expect(wardrobe.outfit()).toEqual({ head: 'fish', face: 'shades', neck: 'tie', back: 'jet' })
    const [fish, glasses] = pet.head.children
    const [rocket] = pet.body.children
    wardrobe.toggleAccessory('pan')
    expect(fish.parent).toBeNull()
    expect(pet.tuft.visible).toBe(false)
    expect(pet.head.children).toHaveLength(2)
    expect(glasses.parent).toBe(pet.head)
    expect(rocket.parent).toBe(pet.body)
    expect(pet.tie.visible).toBe(true)
    expect(wardrobe.outfit()).toEqual({ head: 'pan', face: 'shades', neck: 'tie', back: 'jet' })
    wardrobe.toggleAccessory('pan')
    expect(pet.tuft.visible).toBe(true)
    expect(pet.head.children).toEqual([glasses])
    wardrobe.toggleAccessory('fish')
    expect(fish.parent).toBe(pet.head)
  })

  it('恢复整套造型，卸下领带时才显示火箭胸扣，清空后再次启动不自动穿戴', () => {
    const pet = makePet()
    const saved = { head: 'pan', face: 'shades', neck: 'tie', back: 'jet' }
    const wardrobe = createAccessories(pet, JSON.stringify(saved))
    expect(wardrobe.outfit()).toEqual(saved)
    const harness = pet.body.getObjectByName('Rocket harness')!
    expect(harness.visible).toBe(false)
    wardrobe.toggleAccessory('tie')
    expect(harness.visible).toBe(true)
    expect(pet.tie.visible).toBe(false)
    wardrobe.clearAccessories()
    expect(pet.body.children).toHaveLength(0)
    expect(pet.head.children).toHaveLength(0)
    expect(pet.tuft.visible).toBe(true)
    expect(readOutfit(JSON.stringify(wardrobe.outfit()))).toEqual({})
  })
})
