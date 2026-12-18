import * as T from 'three'

// Use the mesh for the initial grab. Continuous mouse movement only needs a
// forgiving ellipse following the head, not a ray test against every triangle.
export function touchZones(canvas, camera, pet) {
  const ray = new T.Raycaster()
  const pointer = new T.Vector2()
  const center = new T.Vector3()
  const headPoint = new T.Vector3(0, .71, .18)
  camera.updateMatrixWorld()
  return {
    hitTest(x, y) {
      const b = canvas.getBoundingClientRect()
      pointer.set(2 * (x - b.left) / b.width - 1, 1 - 2 * (y - b.top) / b.height)
      pet.root.updateMatrixWorld(true)
      ray.setFromCamera(pointer, camera)
      for (const { object } of ray.intersectObject(pet.root)) {
        let part = 'body'
        for (let node = object; node && node.visible; node = node.parent) {
          if (node === pet.head) part = 'head'
          if (node === pet.root) return part
        }
      }
      return null
    },
    headOffset(x, y) {
      const b = canvas.getBoundingClientRect()
      center.copy(headPoint).applyMatrix4(pet.head.matrixWorld).project(camera)
      const size = Math.min(b.width, b.height)
      const dx = (x - b.left - (center.x + 1) * b.width / 2) / size
      const dy = (y - b.top - (1 - center.y) * b.height / 2) / size
      return (dx / .245) ** 2 + (dy / .18) ** 2 <= 1 ? dx : null
    }
  }
}

function icon(path, color, edge) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')
  const shape = new Path2D(path)
  ctx.fillStyle = color
  ctx.lineJoin = 'round'
  ctx.lineWidth = 5
  ctx.strokeStyle = edge
  ctx.stroke(shape)
  ctx.fill(shape)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  return texture
}

// One reusable burst, even for rapid taps. Its origin follows the horns rather
// than the cursor, so it doesn't obscure the eyes or escape the pet window.
export function touchFeedback(scene, head) {
  const heart = icon('M32 55 C-16 23 18 -2 32 17 C46 -2 80 23 32 55Z', '#ff847c', '#fff1db')
  const star = icon('M32 4 L40 23 L60 32 L40 40 L32 60 L24 40 L4 32 L24 23Z', '#ffd067', '#96542b')
  const origin = new T.Vector3()
  const sprites = [-1, 1, -1].map(() => {
    const sprite = new T.Sprite(new T.SpriteMaterial({
      map: heart, transparent: true, depthWrite: false, depthTest: false, toneMapped: false
    }))
    sprite.renderOrder = 3
    sprite.visible = false
    scene.add(sprite)
    return sprite
  })
  let age = Infinity, duration = 0, count = 0
  return {
    start(kind, strength) {
      age = 0
      duration = kind === 'pet' ? 1.12 : .54
      count = kind === 'pet' ? 3 : Math.min(3, strength + 1)
      for (const s of sprites) s.material.map = kind === 'pet' ? heart : star
    },
    update(dt) {
      if (age >= duration) return
      age += dt
      head.localToWorld(origin.set(0, .98, 0))
      sprites.forEach((s, i) => {
        const t = (age / duration - i * .12) / (1 - i * .12)
        s.visible = i < count && t >= 0 && t < 1
        if (!s.visible) return
        const side = i === 1 ? -1 : 1
        const heartBeat = s.material.map === heart
        const travel = heartBeat ? t : 1 - (1 - t) ** 3
        s.position.set(
          origin.x + side * (.68 + .32 * travel - .18 * i),
          Math.min(3.35, origin.y + .04 + .55 * travel + .12 * i),
          2
        )
        s.material.opacity = Math.min(1, 3 * (1 - t))
        s.material.rotation = side * (heartBeat ? .18 * Math.sin(7 * t) : t * 2)
        s.scale.setScalar((.29 - .04 * i) * Math.min(1, t * 7, 3 * (1 - t)))
      })
    }
  }
}
