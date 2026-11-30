import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
// Web/PWA icons only. Desktop icons are generated with `npm run desktop:icons`.
const outDirs = [join(root, 'public', 'icons')]
for (const outDir of outDirs) mkdirSync(outDir, { recursive: true })

function crc32(buf) {
  let c = ~0
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i]
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
  }
  return ~c >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const typeBuf = Buffer.from(type)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])))
  return Buffer.concat([len, typeBuf, data, crc])
}

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v))
}

function dist(ax, ay, bx, by) {
  const dx = ax - bx
  const dy = ay - by
  return Math.sqrt(dx * dx + dy * dy)
}

function angNorm(a) {
  while (a < 0) a += Math.PI * 2
  while (a >= Math.PI * 2) a -= Math.PI * 2
  return a
}

/** Rounded-squircle app icon: dark gauge + neon ring + ¥ */
function png(size) {
  const rows = []
  const cx = size / 2
  const cy = size / 2
  const R = size * 0.42
  const corner = size * 0.22
  const progress = 0.68 // arc fill ratio for icon silhouette

  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 4)
    for (let x = 0; x < size; x++) {
      const px = x + 0.5
      const py = y + 0.5
      const i = 1 + x * 4

      // Squircle / rounded-rect mask
      const lx = Math.min(px, size - px)
      const ly = Math.min(py, size - py)
      let inside = true
      if (lx < corner && ly < corner) {
        inside = dist(lx, ly, corner, corner) <= corner
      }
      if (!inside) {
        row[i] = 0
        row[i + 1] = 0
        row[i + 2] = 0
        row[i + 3] = 0
        continue
      }

      // Background: deep green with soft top glow
      const gy = py / size
      const glow = Math.exp(-((px / size - 0.5) ** 2 + (gy - 0.28) ** 2) / 0.18)
      let r = 14 + glow * 28
      let g = 22 + glow * 36
      let b = 16 + glow * 22

      const dx = px - cx
      const dy = py - cy
      const rad = Math.sqrt(dx * dx + dy * dy)
      const ang = angNorm(Math.atan2(dy, dx)) // 0 at +x, CW-ish from atan2
      // Progress arc starts at top (-PI/2) going clockwise in screen coords = increasing ang from -PI/2
      const start = -Math.PI / 2
      const span = progress * Math.PI * 2
      let fromStart = angNorm(ang - start)
      const onProgress = fromStart <= span

      // Outer bezel ring (track)
      const outer = R
      const inner = R * 0.78
      const mid = (outer + inner) / 2
      const halfW = (outer - inner) / 2

      if (Math.abs(rad - mid) < halfW + size * 0.004) {
        if (onProgress) {
          // neon accent arc
          const edge = 1 - Math.abs(rad - mid) / (halfW + 0.001)
          const neon = 0.55 + edge * 0.45
          r = 184 * neon + r * (1 - neon)
          g = 244 * neon + g * (1 - neon)
          b = 119 * neon + b * (1 - neon)
        } else {
          r = 38
          g = 52
          b = 42
        }
      }

      // Fine tick marks on bezel
      const tickOuter = outer + size * 0.01
      const tickInner = outer - size * 0.045
      if (rad >= tickInner && rad <= tickOuter) {
        const tickEvery = (Math.PI * 2) / 12
        const snapped = Math.round(angNorm(ang + Math.PI / 2) / tickEvery) * tickEvery
        const diff = Math.abs(angNorm(ang + Math.PI / 2) - snapped)
        if (diff < 0.04 || diff > Math.PI * 2 - 0.04) {
          r = 168
          g = 190
          b = 150
        }
      }

      // Inner face disk
      if (rad < inner - size * 0.01) {
        const faceGlow = Math.exp(-((rad / (inner * 1.2)) ** 2))
        r = 18 + faceGlow * 10
        g = 28 + faceGlow * 14
        b = 20 + faceGlow * 8
      }

      // Soft center highlight
      if (rad < R * 0.55) {
        const core = Math.exp(-((rad / (R * 0.35)) ** 2)) * 0.18
        r = clamp(r + core * 40, 0, 255)
        g = clamp(g + core * 60, 0, 255)
        b = clamp(b + core * 30, 0, 255)
      }

      // ¥ — Y fork + stem + double bars (readable at small sizes)
      const s = size
      const yenInk = () => {
        r = 184
        g = 244
        b = 119
      }
      const stroke = s * 0.042
      const stemTop = cy - s * 0.02
      const stemBot = cy + s * 0.175
      if (Math.abs(px - cx) <= stroke && py >= stemTop && py <= stemBot) yenInk()

      // Left / right arms of Y
      const armTop = cy - s * 0.175
      const armJoin = cy - s * 0.01
      if (py >= armTop && py <= armJoin) {
        const t = (py - armTop) / (armJoin - armTop || 1)
        const spread = s * 0.13 * (1 - t)
        if (Math.abs(px - (cx - spread)) <= stroke) yenInk()
        if (Math.abs(px - (cx + spread)) <= stroke) yenInk()
      }

      for (const by of [cy + s * 0.035, cy + s * 0.1]) {
        if (Math.abs(py - by) <= stroke * 0.72 && Math.abs(px - cx) <= s * 0.125) yenInk()
      }

      row[i] = clamp(Math.round(r), 0, 255)
      row[i + 1] = clamp(Math.round(g), 0, 255)
      row[i + 2] = clamp(Math.round(b), 0, 255)
      row[i + 3] = 255
    }
    rows.push(row)
  }

  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(Buffer.concat(rows))),
    chunk('IEND', Buffer.alloc(0))
  ])
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <defs>
    <radialGradient id="bg" cx="50%" cy="32%" r="70%">
      <stop offset="0%" stop-color="#24352a"/>
      <stop offset="100%" stop-color="#0e1410"/>
    </radialGradient>
    <radialGradient id="face" cx="50%" cy="45%" r="55%">
      <stop offset="0%" stop-color="#1a281c"/>
      <stop offset="100%" stop-color="#121a14"/>
    </radialGradient>
  </defs>
  <rect width="128" height="128" rx="28" fill="url(#bg)"/>
  <circle cx="64" cy="64" r="46" fill="none" stroke="#26342a" stroke-width="10"/>
  <path d="M64 18 A46 46 0 1 1 28.5 92" fill="none" stroke="#b8f477" stroke-width="10" stroke-linecap="round"/>
  <circle cx="64" cy="64" r="34" fill="url(#face)"/>
  <g fill="none" stroke="#b8f477" stroke-width="5" stroke-linecap="round">
    <path d="M48 42 L64 58 L80 42"/>
    <path d="M64 48 V86"/>
    <path d="M50 66 H78"/>
    <path d="M50 76 H78"/>
  </g>
</svg>`

for (const outDir of outDirs) {
  for (const size of [16, 32, 48, 128, 192, 512]) {
    writeFileSync(join(outDir, `icon-${size}.png`), png(size))
  }
  writeFileSync(join(outDir, 'icon.svg'), svg)
}

console.log('icons generated in public/icons')
