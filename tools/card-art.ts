import { BOSS_HEAD, PLAYER_HEAD } from '../src/game/art/people.ts'
import { DOT, FONT } from '../src/game/art/draw.ts'
import { loadArt, stamper } from '../src/game/art/title.ts'

const WIDTH = 600
const HEIGHT = 315
/** worker/card.ts が文字と図形に使う色数を引いた、背景に使える色数 */
const MAX_COLORS = 240
const CHARS = '0123456789.,% 上位人中スコアひさじゅを倒せ'

const base64 = (data: Uint8Array) => {
  let text = ''
  for (const byte of data) text += String.fromCharCode(byte)
  return btoa(text)
}

export async function bakeCard(canvas: HTMLCanvasElement) {
  const art = await loadArt()
  await document.fonts.load(`16px ${FONT}`, CHARS)
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const c = canvas.getContext('2d', { willReadFrequently: true })!
  c.imageSmoothingEnabled = false
  const put = stamper(c, art)
  const ground = 291
  c.fillStyle = c.createPattern(art.get('sky')!, 'repeat')!
  c.fillRect(0, 0, WIDTH, HEIGHT)
  for (let x = 0; x < WIDTH + 256; x += 512) {
    put('skyline-far', x, ground)
    put('skyline-near', x + 90, ground)
  }
  // 数字を読みやすくするため、街は暗く沈める
  c.fillStyle = 'rgba(20, 26, 51, 0.62)'
  c.fillRect(0, 0, WIDTH, HEIGHT)
  const tiles = art.get('tiles')!
  for (let x = 0; x < WIDTH; x += 32) c.drawImage(tiles, 160, 0, 32, 32, x, ground, 32, 32)

  put('player-run1', 392, ground)
  put('player-head', 392 + (PLAYER_HEAD.x + 8) / DOT, ground + PLAYER_HEAD.y / DOT + 16)
  put('vscode', 420, ground - 44, false, 0.2)
  put('boss-fire', 530, ground + 14)
  put('boss-head-open', 530 + (BOSS_HEAD.x - 34) / DOT, ground + 14 + (BOSS_HEAD.y + 12) / DOT + 33)
  put('vim', 462, ground - 26, false, 0.6)

  c.font = `32px ${FONT}`
  c.textAlign = 'center'
  c.textBaseline = 'top'
  const title = (color: string, dx: number, dy: number) => {
    c.fillStyle = color
    c.fillText('NEW スーパーファラオ', WIDTH / 2 + dx, 14 + dy)
  }
  for (const dx of [-3, 0, 3]) for (const dy of [-3, 0, 3]) title('#141a33', dx, dy)
  title('#c9421f', 2, 2)
  title('#ffe27a', 0, 0)

  const { palette, pixels } = indexed(c)
  const packed = new Blob([pixels]).stream().pipeThrough(new CompressionStream('deflate'))
  const background = base64(new Uint8Array(await new Response(packed).arrayBuffer()))
  return { palette, background, glyphs: glyphs() }
}

/** 色番号の並びと色の一覧にする。使われる回数の少ない色は、近い色で代用 */
function indexed(c: CanvasRenderingContext2D) {
  const { data } = c.getImageData(0, 0, WIDTH, HEIGHT)
  const counts = new Map<number, number>()
  const colorAt = (i: number) => (data[i] << 16) | (data[i + 1] << 8) | data[i + 2]
  for (let i = 0; i < data.length; i += 4) counts.set(colorAt(i), (counts.get(colorAt(i)) ?? 0) + 1)
  const palette = [...counts].sort((a, b) => b[1] - a[1]).slice(0, MAX_COLORS).map(([color]) => color)
  const rgb = (color: number) => [color >> 16, (color >> 8) & 255, color & 255]
  const distance = (a: number, b: number) => rgb(a).reduce((sum, value, i) => sum + (value - rgb(b)[i]) ** 2, 0)
  const matched = new Map(palette.map((color, i) => [color, i]))
  const pixels = new Uint8Array(WIDTH * HEIGHT)
  for (let i = 0; i < pixels.length; i++) {
    const color = colorAt(i * 4)
    let index = matched.get(color)
    if (index === undefined) {
      index = palette.reduce((best, other, at) => (distance(other, color) < distance(palette[best], color) ? at : best), 0)
      matched.set(color, index)
    }
    pixels[i] = index
  }
  return { palette: base64(Uint8Array.from(palette.flatMap(rgb))), pixels }
}

/** 文字の形。1行を1つの整数で表し、下の桁が左のドット */
function glyphs() {
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
  return Object.fromEntries([...CHARS].map((char) => {
    c.font = `16px ${FONT}`
    c.textBaseline = 'top'
    c.clearRect(0, 0, 16, 16)
    c.fillText(char, 0, 0)
    const width = Math.round(c.measureText(char).width)
    const { data } = c.getImageData(0, 0, 16, 16)
    const rows = Array.from({ length: 16 }, (_, y) =>
      Array.from({ length: width }, (_, x) => (data[(y * 16 + x) * 4 + 3] > 127 ? 1 << x : 0)).reduce((a, b) => a | b, 0))
    return [char, { width, rows }]
  }))
}
