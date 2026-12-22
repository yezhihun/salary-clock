import * as T from 'three'

const { PI, sin, cos } = Math
const ball = new T.SphereGeometry(1, 28, 20)

export const PET_ACCESSORIES = [
  { slot: 'head', id: 'fish', label: '摸鱼搭子', build: fish, line: '你摸鱼还得躲着？我直接顶头上。' },
  { slot: 'head', id: 'pan', label: '顶锅大师', build: pan, line: '锅我顶着，谁签的字谁负责。' },
  { slot: 'face', id: 'shades', label: '已读不回', build: shades, line: '戴上了。你发的「在吗」我看不见。' },
  { slot: 'neck', id: 'tie', label: '时钟领带' },
  { slot: 'back', id: 'jet', label: '下班火箭', build: jet, line: '准点走？太慢了，我直接飞。' }
]

const presets = new Map(PET_ACCESSORIES.map(item => [item.id, item]))

// The original preference was a single unquoted id. An empty outfit is intentional.
export function readOutfit(saved) {
  if (saved === 'none') return {}
  const legacy = presets.get(saved)
  if (legacy) return { [legacy.slot]: saved }
  try {
    const parsed = JSON.parse(saved)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return Object.fromEntries(Object.entries(parsed).filter(([slot, id]) => presets.get(id)?.slot === slot))
    }
  } catch {
    // Unknown legacy id or truncated storage.
  }
  return { neck: 'tie' }
}

function mat(color, roughness = .55, metalness = 0) {
  return new T.MeshStandardMaterial({ color, roughness, metalness })
}

function pivot(parent, x, y, z) {
  const group = new T.Group()
  group.position.set(x, y, z)
  parent.add(group)
  return group
}

function mesh(group, geometry, material, x = 0, y = 0, z = 0) {
  const object = new T.Mesh(geometry, material)
  object.position.set(x, y, z)
  object.castShadow = true
  object.receiveShadow = true
  group.add(object)
  return object
}

function oval(group, material, x, y, z, w, h, d) {
  const object = mesh(group, ball, material, x, y, z)
  object.scale.set(w, h, d)
  return object
}

function tube(group, material, points, radius) {
  const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)))
  return mesh(group, new T.TubeGeometry(curve, 24, radius, 10, false), material)
}

function relief(group, material, outline, depth, bevel) {
  const shape = new T.Shape(outline.map(p => new T.Vector2(...p)))
  return mesh(group, new T.ExtrudeGeometry(shape, {
    depth, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3
  }), material)
}

// Profiles run from bottom to top, in [radius, height] pairs.
function turned(group, material, profile) {
  return mesh(group, new T.LatheGeometry(profile.map(p => new T.Vector2(...p)), 40), material)
}

function fish(head) {
  const orange = mat(0xff621c), coral = mat(0xec3821), ivory = mat(0xfff5dc), ink = mat(0x241327, .25)
  const koi = pivot(head, -.025, 1.32, .46)
  koi.rotation.y = -.34
  koi.scale.setScalar(.95)
  // Build the stripes into one continuous surface, including the narrow tail joint.
  const stripes = mat(0xffffff)
  stripes.vertexColors = true
  const body = turned(koi, stripes, [
    [0,-.51],[.082,-.48],[.10,-.39],[.15,-.29],[.155,-.28],[.198,-.2],[.203,-.19],
    [.239,-.09],[.261,.03],[.263,.04],[.263,.12],[.262,.13],[.241,.23],
    [.207,.31],[.15,.38],[.084,.425],[0,.44]
  ])
  body.rotation.z = -PI / 2
  body.scale.z = .86
  const vertices = body.geometry.attributes.position
  const colors = []
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getY(i)
    const band = (x > -.285 && x < -.195) || (x > .035 && x < .125)
    colors.push(...(band ? ivory : orange).color.toArray())
  }
  body.geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const tail = pivot(koi, -.44, 0, 0)
  oval(tail, coral, -.126, .092, 0, .214, .099, .052).rotation.z = -.65
  oval(tail, coral, -.115, -.074, 0, .186, .09, .048).rotation.z = .61
  oval(koi, coral, -.08, .222, 0, .166, .094, .045).rotation.z = -.24
  for (const s of [-1, 1]) {
    oval(koi, coral, -.04, -.095, s * .202, .13, .067, .036).rotation.z = .43
    oval(koi, ivory, .298, .04, s * .153, .092, .096, .058)
    oval(koi, ink, .32, .044, s * .191, .058, .063, .031)
    oval(koi, ivory, .336, .07, s * .219, .017, .017, .01)
    oval(koi, coral, .427, -.025 + s * .032, 0, .068, .038, .076)
  }
  function animate(time, walk, sleep) {
    tail.rotation.z = .11 + (.16 + walk * .32) * sin(time * 5) * (1 - sleep)
    koi.rotation.z = -.055 + .046 * sin(time * 3) * (1 - sleep)
  }
  return { animate }
}

function pan(head) {
  const steel = mat(0xbad1dc, .32, .52), iron = mat(0x313148, .38, .32)
  const wok = pivot(head, 0, .97, .045)
  wok.rotation.set(0, .19, -.105)
  turned(wok, iron, [[0,0],[.758,0],[.77,.045],[.734,.135],[.649,.249],
    [.534,.33],[.433,.374],[.39,.393],[.38,.415],[.34,.425],[0,.425]])
  mesh(wok, new T.TorusGeometry(.762, .032, 10, 56), steel, 0, .024, 0).rotation.x = PI / 2
  const handle = pivot(wok, -.672, .104, .04)
  handle.rotation.z = 1.21
  mesh(handle, new T.CylinderGeometry(.07, .104, .32, 24), steel, 0, .101, 0)
  turned(handle, mat(0xbb4724), [[0,.196],[.077,.196],[.096,.224],[.087,.32],
    [.108,.66],[.106,.737],[.082,.78],[0,.794]])
  mesh(handle, new T.TorusGeometry(.062, .023, 10, 24), steel, 0, .82, 0)
  // A fried egg drapes over the front lip; the horns still peek out at the back.
  const egg = pivot(wok, -.042, .24, .65)
  egg.rotation.set(-.68, -.04, -.18)
  const white = mat(0xfff9e6)
  oval(egg, white, 0, 0, 0, .344, .246, .081)
  oval(egg, white, -.20, -.073, .006, .2, .139, .064)
  oval(egg, white, .14, .123, 0, .168, .169, .067)
  oval(egg, mat(0xffab09, .28), .012, .012, .068, .159, .154, .11)
}

function jet(body) {
  const red = mat(0xeb2744, .39), white = mat(0xfff7df), metal = mat(0x313049, .4, .36)
  const gold = mat(0xffcf29, .39, .2), fire = mat(0xff6214), glass = mat(0x47d8ff, .2)
  const flames = []
  const harness = pivot(body, 0, 0, 0)
  harness.name = 'Rocket harness'
  for (const s of [-1, 1]) {
    tube(harness, red, [[s*.337,1.1,-.23],[s*.384,1.31,.04],[s*.255,1.2,.36],[0,1.055,.505]], .053)
    const wing = pivot(body, 0, 1, -.33)
    wing.scale.x = s
    relief(wing, red, [[.22,.14],[1.08,.09],[1.15,-.065],[.24,-.348]], .096, .028)
    relief(wing, white, [[.42,.075],[1.0,.045],[.967,-.012],[.42,-.047]], .016, .005).position.z = .133
    const rocket = pivot(body, s * 1.08, 1.004, -.138)
    rocket.rotation.z = s * .52
    turned(rocket, white, [[0,-.348],[.145,-.348],[.193,-.195],[.194,.174],[0,.18]])
    turned(rocket, red, [[.19,.152],[.202,.177],[.174,.254],[.112,.348],[.033,.43],[0,.436]])
    turned(rocket, metal, [[0,-.47],[.15,-.47],[.114,-.358],[.162,-.332],[.18,-.274]])
    relief(rocket, red, [[.115,-.324],[.176,-.054],[.297,-.212],[.319,-.397]], .05, .016).scale.x = s
    oval(rocket, metal, 0, -.023, .182, .103, .103, .043)
    oval(rocket, glass, 0, -.023, .211, .072, .072, .03)
    const flame = pivot(rocket, 0, -.447, 0)
    turned(flame, fire, [[0,-.45],[.087,-.25],[.13,-.107],[.118,0],[0,0]])
    oval(flame, gold, 0, -.106, .083, .08, .154, .056)
    flames.push(flame)
  }
  oval(harness, red, 0, 1.042, .52, .182, .182, .048)
  relief(harness, gold, [[-.012,.15],[-.113,-.03],[-.018,-.03],[-.054,-.161],[.113,.036],[.03,.036],[.074,.15]], .024, .008)
    .position.set(0, 1.042, .57)
  function animate(time, walk, sleep, drag) {
    flames.forEach((f, i) => {
      f.scale.y = (.78 + .25 * walk + .28 * drag + .12 * sin(time * 19 + i)) * (1 - sleep)
      f.visible = f.scale.y > .025
    })
  }
  return { animate, harness }
}

function shades(head) {
  const black = mat(0x100f21, .32), ice = mat(0xc4faff, .26)
  const bridge = pivot(head, 0, .585, .784)
  mesh(bridge, new T.BoxGeometry(.29, .103, .065), black, 0, .129, 0)
  const pixel = new T.BoxGeometry(.071, .071, .012)
  for (const s of [-1, 1]) {
    const lens = pivot(bridge, s * .076, 0, 0)
    lens.rotation.y = s * .249
    lens.scale.x = s
    relief(lens, black, [[0,.185],[.658,.185],[.658,.056],[.591,.056],[.591,-.076],
      [.523,-.076],[.523,-.143],[.454,-.143],[.454,-.21],[.128,-.21],[.128,-.143],
      [.062,-.143],[.062,-.076],[0,-.076]], .056, .008)
    for (const [x, y] of [[0,0],[1,1],[2,2],[3,0],[4,1]]) {
      mesh(lens, pixel, ice, .145 + (s === 1 ? x : 4 - x) * .069, .088 - y * .069, .065)
    }
    tube(head, black, [[s*.706,.729,.655],[s*.768,.706,.343],[s*.75,.668,-.09]], .042)
  }
}

export function createAccessories(pet, initial) {
  const cache = new Map()
  const worn = readOutfit(initial)
  const active = new Map()

  function sync() {
    pet.tie.visible = worn.neck === 'tie'
    pet.tuft.visible = worn.head !== 'pan'
    for (const [slot, model] of active) {
      if (worn[slot] === model.id) continue
      model.group.removeFromParent()
      active.delete(slot)
    }
    for (const [slot, id] of Object.entries(worn)) {
      const item = presets.get(id)
      if (!item.build || active.has(slot)) continue
      if (!cache.has(id)) {
        const group = new T.Group()
        group.name = `Accessory · ${id}`
        cache.set(id, { id, group, ...item.build(group) })
      }
      const model = cache.get(id)
      const parent = slot === 'back' ? pet.body : pet.head
      parent.add(model.group)
      active.set(slot, model)
    }
    // The clock knot replaces the rocket clasp when both are equipped.
    const jetPack = active.get('back')
    if (jetPack?.harness) jetPack.harness.visible = !pet.tie.visible
  }
  sync()
  return {
    accessories: PET_ACCESSORIES,
    outfit: () => ({ ...worn }),
    toggleAccessory(id) {
      const item = presets.get(id)
      if (!item) return
      if (worn[item.slot] === id) delete worn[item.slot]
      else worn[item.slot] = id
      sync()
    },
    clearAccessories() {
      for (const slot of Object.keys(worn)) delete worn[slot]
      sync()
    },
    animate(time, walk, sleep, drag) {
      for (const model of active.values()) model.animate?.(time, walk, sleep, drag)
    }
  }
}
