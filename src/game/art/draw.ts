export type Ctx = CanvasRenderingContext2D
export type Draw = (c: Ctx, w: number, h: number) => void

/** ドット1つの大きさ(ワールド座標)。1タイル64なので、32ドット = 1タイル */
export const DOT = 2
export const INK = '#141a33'
export const FONT = 'DotGothic16'
/** フォント本来のドットと一致する大きさ。これ以外の倍率では文字が崩れる */
const FONT_SIZE = 16 * DOT

type Options = {
  /** 輪郭線と陰影(キャラや小物向け) */
  outline?: boolean
  /** 色数をしぼらず、点描で階調を表現(空や写真向け) */
  dither?: boolean
}

/** ゲーム画面とタイトル画面の両方から使えるよう、登録先は最小限の形で受け取る */
export type TextureHost = { textures: { exists(key: string): boolean; addCanvas(key: string, canvas: HTMLCanvasElement): unknown } }

const cache = new Map<string, HTMLCanvasElement>()

/** 普通に描いた絵を、色数をしぼったドット絵に変換して登録。表示側は setScale(DOT) */
export function make(scene: TextureHost, key: string, w: number, h: number, draw: Draw, options: Options = { outline: true }) {
  if (scene.textures.exists(key)) return
  let canvas = cache.get(key)
  if (!canvas) {
    const source = document.createElement('canvas')
    source.width = w
    source.height = h
    const c = source.getContext('2d', { willReadFrequently: true })!
    draw(c, w, h)
    canvas = pixelate(c, w, h, options)
    cache.set(key, canvas)
  }
  scene.textures.addCanvas(key, canvas)
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]

function pixelate(source: Ctx, w: number, h: number, { outline, dither }: Options) {
  const src = source.getImageData(0, 0, w, h).data
  const width = Math.ceil(w / DOT)
  const height = Math.ceil(h / DOT)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const c = canvas.getContext('2d')!
  const image = c.createImageData(width, height)
  const out = image.data

  const palette = dither ? null : mainColors(src)
  const matched = new Map<number, number>()
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const from = (Math.min(h - 1, y * DOT) * w + Math.min(w - 1, x * DOT)) * 4
      const to = (y * width + x) * 4
      if (src[from + 3] < 128) continue
      out[to + 3] = 255
      if (palette) {
        const color = (src[from] << 16) | (src[from + 1] << 8) | src[from + 2]
        let best = matched.get(color)
        if (best === undefined) matched.set(color, (best = nearest(palette, color)))
        out[to] = best >> 16
        out[to + 1] = (best >> 8) & 255
        out[to + 2] = best & 255
      } else {
        const threshold = (BAYER[(y % 4) * 4 + (x % 4)] / 16 - 0.5) * 20
        for (let i = 0; i < 3; i++) out[to + i] = Math.round((src[from + i] + threshold) / 20) * 20
      }
    }
  }
  if (outline) addOutline(out, width, height)
  c.putImageData(image, 0, 0)
  return canvas
}

/** よく使われている色だけを残し、輪郭のにじみ(中間色)を捨てる */
function mainColors(src: Uint8ClampedArray) {
  const counts = new Map<number, number>()
  for (let i = 0; i < src.length; i += 4) {
    if (src[i + 3] < 250) continue
    const color = (src[i] << 16) | (src[i + 1] << 8) | src[i + 2]
    counts.set(color, (counts.get(color) ?? 0) + 1)
  }
  return [...counts].filter(([, n]) => n >= 8).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([color]) => color)
}

function nearest(palette: number[], color: number) {
  let best = color, distance = Infinity
  for (const p of palette) {
    const d = ((p >> 16) - (color >> 16)) ** 2 + (((p >> 8) & 255) - ((color >> 8) & 255)) ** 2 + ((p & 255) - (color & 255)) ** 2
    if (d < distance) [best, distance] = [p, d]
  }
  return best
}

function addOutline(out: Uint8ClampedArray, width: number, height: number) {
  const solid = new Uint8Array(width * height)
  for (let i = 0; i < solid.length; i++) solid[i] = out[i * 4 + 3] ? 1 : 0
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height && solid[y * width + x] === 1
  const edge = (x: number, y: number) => at(x, y) && !(at(x - 1, y) && at(x + 1, y) && at(x, y - 1) && at(x, y + 1))
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!at(x, y)) continue
      const i = (y * width + x) * 4
      // 輪郭は元の色を暗くした色、その内側は左上に光・右下に影
      let shade: [scale: number, add: number]
      if (edge(x, y)) shade = [0.28, 8]
      else if (edge(x, y + 1) || edge(x + 1, y)) shade = [0.78, 0]
      else if (edge(x, y - 1)) shade = [0.85, 44]
      else continue
      out[i] = out[i] * shade[0] + shade[1]
      out[i + 1] = out[i + 1] * shade[0] + shade[1]
      out[i + 2] = out[i + 2] * shade[0] + shade[1] * 1.3
    }
  }
}

export function box(c: Ctx, color: string, x: number, y: number, w: number, h: number, r = 0) {
  c.fillStyle = color
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  c.fill()
}

export function oval(c: Ctx, color: string, x: number, y: number, rx: number, ry = rx) {
  c.fillStyle = color
  c.beginPath()
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
  c.fill()
}

export function poly(c: Ctx, color: string, points: number[]) {
  c.fillStyle = color
  c.beginPath()
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1])
  c.closePath()
  c.fill()
}

/** 中央そろえのドット文字。scale は整数倍 */
export function label(c: Ctx, text: string, color: string, x: number, y: number, scale = 1, bold = true) {
  const size = FONT_SIZE * scale
  c.fillStyle = color
  c.font = `${size}px ${FONT}`
  c.textAlign = 'left'
  c.textBaseline = 'alphabetic'
  const snap = (value: number) => Math.round(value / DOT) * DOT
  const left = snap(x - c.measureText(text).width / 2)
  const base = snap(y + size * 0.36)
  c.fillText(text, left, base)
  if (bold) c.fillText(text, left + DOT, base)
}

/** 縦書きの看板文字 */
export function vertical(c: Ctx, text: string, color: string, x: number, top: number) {
  ;[...text].forEach((char, i) => {
    const y = top + FONT_SIZE * (i + 0.5)
    if (char === 'ー') box(c, color, Math.round(x / DOT) * DOT - 2, y - 12, 4, 24)
    else label(c, char, color, x, y)
  })
}

/** 関節1つの手足。角度は真下が0、向いている側が正 */
export function limb(c: Ctx, color: string, width: number, x: number, y: number, len: number, a1: number, a2: number) {
  const kneeX = x + Math.sin(a1) * len
  const kneeY = y + Math.cos(a1) * len
  const endX = kneeX + Math.sin(a2) * len
  const endY = kneeY + Math.cos(a2) * len
  c.strokeStyle = color
  c.lineWidth = width
  c.lineCap = c.lineJoin = 'round'
  c.beginPath()
  c.moveTo(x, y); c.lineTo(kneeX, kneeY); c.lineTo(endX, endY)
  c.stroke()
  return { x: endX, y: endY }
}

export function drawVim(c: Ctx, x: number, y: number, size = 76, scale = 1) {
  const h = size / 2
  poly(c, '#0b5c2b', [x, y - h, x + h, y, x, y + h, x - h, y])
  poly(c, '#24a148', [x, y - h + 8, x + h - 8, y, x, y + h - 8, x - h + 8, y])
  label(c, 'Vim', '#fff', x, y, scale)
}

/** ゲーム中に出す文字。白文字に濃いふちどり */
export function makeText(scene: TextureHost, text: string, color = '#fff') {
  const key = `text:${color}:${text}`
  const lines = text.split('\n')
  const width = Math.max(...lines.map((line) => [...line].length)) * FONT_SIZE + 24
  make(scene, key, width, lines.length * 40 + 16, (c, w) => {
    lines.forEach((line, i) => {
      const y = 28 + i * 40
      for (const [dx, dy] of [[-4, 0], [4, 0], [0, -4], [0, 4], [-2, -2], [2, -2], [-2, 2], [2, 2]]) label(c, line, INK, w / 2 + dx, y + dy)
      label(c, line, color, w / 2, y)
    })
  }, {})
  return key
}

/** 白い吹き出し */
export function makeBubble(scene: TextureHost, text: string) {
  const key = `bubble:${text}`
  const width = [...text].reduce((sum, char) => sum + (char < '\u0100' ? 16 : 32), 0) + 44
  make(scene, key, width, 72, (c, w) => {
    box(c, '#fff', 0, 0, w, 54, 10)
    poly(c, '#fff', [w / 2 - 22, 50, w / 2 + 4, 50, w / 2 - 20, 70])
    label(c, text, '#0b5c2b', w / 2, 27)
  })
  return key
}
