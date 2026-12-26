import type { Standing } from '../src/shared/score.ts'
import { CROWN, TIERS, formatNumber, percentText, rankText, tierOf } from '../src/shared/standing.ts'
import art from './card-art.json'
import { encodePng, inflate } from './png.ts'

// 共有用の画像(600×315ドット)。背景と文字の形は tools/bake-card.ts で作った card-art.json を使う
const WIDTH = 600
const HEIGHT = 315
const COLORS = {
  ink: 0x141a33, white: 0xf4f6fb, yellow: 0xffe27a, orange: 0xff6a3d,
  gold: 0xd9a520, silver: 0x8c98ba, tier: 0x4a62b8, passed: 0x33457f,
}
type Color = keyof typeof COLORS
const NAMES = Object.keys(COLORS) as Color[]

const bytes = (base64: string) => Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
/** 先頭に上の COLORS、その後ろに背景の色 */
const palette = Uint8Array.from([
  ...NAMES.flatMap((name) => [COLORS[name] >> 16, (COLORS[name] >> 8) & 255, COLORS[name] & 255]),
  ...bytes(art.palette),
])
let background: Promise<Uint8Array> | undefined

const PYRAMID = { x: 196, top: 66, row: 28, base: 100, step: 32 }
const CROWN_DOTS = ['#..#..#', '##.#.##', '#######', '#######']
/** 右側の文字の中心 */
const TEXT_X = 470

export async function renderCard(me: Standing | null) {
  background ??= inflate(bytes(art.background)).then((data) => data.map((color) => color + NAMES.length))
  const pixels = (await background).slice()

  const rect = (color: Color, x: number, y: number, w: number, h: number) => {
    for (let row = y; row < y + h; row++) pixels.fill(NAMES.indexOf(color), row * WIDTH + x, row * WIDTH + x + w)
  }
  const glyphs = art.glyphs as Record<string, { width: number; rows: number[] }>
  const widthOf = (text: string, scale: number) => [...text].reduce((sum, char) => sum + (glyphs[char]?.width ?? 0) * scale, 0)
  const write = (text: string, color: Color, left: number, top: number, scale: number) => {
    let x = left
    for (const char of text) {
      const glyph = glyphs[char]
      if (!glyph) continue
      glyph.rows.forEach((bits, y) => {
        for (let i = 0; i < glyph.width; i++) if ((bits >> i) & 1) rect(color, x + i * scale, top + y * scale, scale, scale)
      })
      x += glyph.width * scale
    }
  }
  /** ふちどりつき、中央そろえ */
  const label = (text: string, color: Color, x: number, top: number, scale = 1) => {
    const left = Math.round(x - widthOf(text, scale) / 2)
    for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2], [-1, -1], [1, -1], [-1, 1], [1, 1]]) write(text, 'ink', left + dx, top + dy, scale)
    write(text, color, left, top, scale)
  }

  const mine = me ? tierOf(me) : -1
  TIERS.forEach((limit, i) => {
    const w = PYRAMID.base + i * PYRAMID.step, x = PYRAMID.x - w / 2, y = PYRAMID.top + i * PYRAMID.row
    const on = i === mine
    rect('ink', x - 2, y - 2, w + 4, PYRAMID.row + 4)
    rect(on ? 'orange' : i === 0 ? 'gold' : i === 1 ? 'silver' : me && i > mine ? 'passed' : 'tier', x, y, w, PYRAMID.row - 2)
    const text = `${limit}%`
    const crowned = limit <= CROWN
    const left = Math.round(PYRAMID.x - (widthOf(text, 1) + (crowned ? 20 : 0)) / 2)
    if (crowned) CROWN_DOTS.forEach((line, dy) => [...line].forEach((dot, dx) => {
      if (dot === '#') rect(on ? 'ink' : 'yellow', left + dx * 2, y + 9 + dy * 2, 2, 2)
    }))
    write(text, on ? 'ink' : 'white', left + (crowned ? 20 : 0), y + 5, 1)
  })

  if (me) {
    const tip = PYRAMID.x - (PYRAMID.base + mine * PYRAMID.step) / 2 - 8
    const middle = PYRAMID.top + mine * PYRAMID.row + PYRAMID.row / 2 - 1
    for (const [color, size] of [['ink', 15], ['yellow', 12]] as const) {
      for (let dx = 0; dx < size * 1.5; dx++) {
        const half = Math.floor(dx / 1.5)
        rect(color, tip - dx + (color === 'ink' ? 3 : 0), middle - half, 1, half * 2 + 1)
      }
    }
    if (me.rank === 1) label('1位', 'yellow', TEXT_X, 66, 4)
    else {
      // 数字だけ大きく
      const number = percentText(me)
      const sizes = [widthOf('上位', 2) + 8, widthOf(number, 4)]
      const left = TEXT_X - (sizes[0] + sizes[1] + widthOf('%', 2)) / 2
      label('上位', 'white', left + widthOf('上位', 2) / 2, 96, 2)
      label(number, 'yellow', left + sizes[0] + sizes[1] / 2, 66, 4)
      label('%', 'white', left + sizes[0] + sizes[1] + widthOf('%', 2) / 2, 96, 2)
    }
    label(rankText(me), 'white', TEXT_X, 134)
    label(`スコア ${formatNumber(me.score)}`, 'yellow', TEXT_X, 156, 2)
  } else {
    label('ひさじゅを', 'white', TEXT_X, 74, 2)
    label('倒せ', 'yellow', TEXT_X, 112, 4)
  }
  return encodePng(pixels, WIDTH, HEIGHT, palette)
}
