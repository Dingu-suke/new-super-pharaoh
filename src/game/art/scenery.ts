import type Phaser from 'phaser'
import {
  ARENA_COL, COLS, CROSSING, GAPS, GROUND_ROW, HACHI_COL, OBSTACLES, PLATFORMS, PUFF, ROWS, SOFT, SUBWAY, TILE, type Platform,
} from '../../shared/level.ts'
import { DOT, INK, box, label, make, oval, poly, vertical, type Ctx, type Draw, type TextureHost } from './draw.ts'
import { drawPuff } from './items.ts'

const GROUND_Y = GROUND_ROW * TILE
const VIEW_H = ROWS * TILE

/** 毎回同じ街並みになる乱数 */
function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
}

type Building = {
  /** 幅(タイル)と高さ(px) */
  w: number
  h: number
  wall: string
  shop: string
  /** 店の光の色 */
  light: string
  signs?: { text: string; color: string; ink?: string }[]
  extra?: (c: Ctx, w: number, h: number) => void
  /** 夜でも光っている看板。街の暗さの影響を受けない */
  lit?: (c: Ctx, w: number, h: number) => void
}

function drawBuilding(b: Building, seed: number): Draw {
  return (c, w, h) => {
    const random = seeded(seed + 7)
    box(c, b.wall, 0, 0, w, h)
    box(c, '#ffffff14', 0, 0, w, 10)
    box(c, '#00000038', w - 10, 0, 10, h)
    for (let y = 30; y < h - 190; y += 54) {
      for (let x = 20; x < w - 50; x += 52) {
        box(c, random() < 0.45 ? '#ffd98a' : '#1c2a55', x, y, 34, 30, 2)
      }
    }
    // 1階の店
    const top = h - 128
    box(c, '#131a38', 0, top - 34, w, 162)
    box(c, b.light, 14, top + 14, w - 28, 114)
    box(c, '#ffffff40', 14, top + 14, w - 28, 34)
    for (let x = 14; x < w - 14; x += 62) box(c, '#131a38', x, top + 14, 5, 114)
    box(c, INK, 6, top - 30, w - 12, 42, 5)
    label(c, b.shop, b.light, w / 2, top - 9)
    b.signs?.forEach((sign, i) => {
      const x = i % 2 === 0 ? 16 : w - 66
      const height = [...sign.text].length * 32 + 18
      const y = Math.max(16, h - 190 - height)
      box(c, '#fff', x - 3, y - 3, 56, height + 6, 7)
      box(c, sign.color, x, y, 50, height, 5)
      vertical(c, sign.text, sign.ink ?? '#fff', x + 25, y + 9)
    })
    b.extra?.(c, w, h)
    // 手前のキャラが見やすいよう、街全体を夕暮れの色で落ち着かせる
    c.globalCompositeOperation = 'source-atop'
    c.fillStyle = 'rgba(31, 44, 96, 0.42)'
    c.fillRect(0, 0, w, h)
    c.globalCompositeOperation = 'source-over'
    b.lit?.(c, w, h)
  }
}

const RED = '#e23b4e', BLUE = '#2367d1', GREEN = '#149b62', YELLOW = '#f6c62d', PINK = '#ea4c93', WHITE = '#fff'

const STREETS: { from: number; buildings: Building[] }[] = [
  {
    // センター街: 看板だらけ
    from: 54,
    buildings: [
      { w: 6, h: 560, wall: '#6d5a74', shop: 'ドラッグ', light: '#fff2b8', signs: [{ text: '薬', color: YELLOW, ink: INK }, { text: '居酒屋', color: RED }] },
      { w: 6, h: 610, wall: '#4c6487', shop: 'カラオケ 24時間', light: '#ffb3d1', signs: [{ text: 'カラオケ', color: PINK }, { text: '3F', color: BLUE }] },
      { w: 5, h: 500, wall: '#87695d', shop: '牛丼 並', light: '#ffd27a', signs: [{ text: '牛丼', color: '#e8641b' }] },
      { w: 6, h: 600, wall: '#526b70', shop: '中華そば', light: '#ffc98f', signs: [{ text: 'ラーメン', color: RED }, { text: '餃子', color: YELLOW, ink: INK }] },
      { w: 6, h: 540, wall: '#625682', shop: 'まんが・ネット', light: '#a9e8ff', signs: [{ text: 'まんが', color: BLUE }, { text: '宿', color: GREEN }] },
      { w: 6, h: 620, wall: '#7a5566', shop: 'ゲームセンター', light: '#ffa8d8', signs: [{ text: 'ゲーム', color: '#7b3fe0' }, { text: 'プリ', color: PINK }] },
      { w: 5, h: 520, wall: '#4f6a80', shop: 'ハンバーガー', light: '#ffe08f', signs: [{ text: '深夜営業', color: RED }] },
      { w: 6, h: 570, wall: '#75654f', shop: '靴とスニーカー', light: '#e8f3ff', signs: [{ text: '靴', color: WHITE, ink: INK }, { text: '占い', color: '#7b3fe0' }] },
      { w: 4, h: 600, wall: '#5a5f83', shop: 'スマホ修理', light: '#b8ffe0', signs: [{ text: '即日', color: GREEN }] },
    ],
  },
  {
    // 宇田川町: 古着とレコードの落ち着いた通り
    from: 104,
    buildings: [
      { w: 7, h: 420, wall: '#8a6f5b', shop: '古着', light: '#ffdba0', signs: [{ text: '古着', color: '#8c3f2b' }] },
      { w: 6, h: 380, wall: '#55707a', shop: 'シャッター', light: '#8591ab', extra: drawGraffiti },
      { w: 7, h: 460, wall: '#6a5a78', shop: 'レコード', light: '#ffcf8a', signs: [{ text: 'レコード', color: INK, ink: YELLOW }], extra: drawRecords },
      { w: 6, h: 340, wall: '#7b7f94', shop: '交番', light: '#fff', extra: drawPoliceLamp },
      { w: 7, h: 440, wall: '#83604f', shop: '珈琲', light: '#ffc27d', signs: [{ text: '珈琲', color: '#4b2a1c' }] },
      { w: 6, h: 400, wall: '#4e6b63', shop: 'ライブハウス', light: '#d7a5ff', signs: [{ text: '満員', color: RED }], extra: drawGraffiti },
      { w: 11, h: 560, wall: '#1b57b5', shop: '家具・雑貨・ソフトクリーム', light: '#fff3b0', lit: drawIkea },
      { w: 6, h: 440, wall: '#6f6a86', shop: 'カレー', light: '#ffcc66', signs: [{ text: 'カレー', color: '#d9861a' }] },
      { w: 6, h: 380, wall: '#80675f', shop: '花', light: '#ffd3e6' },
    ],
  },
]

function drawGraffiti(c: Ctx, w: number, h: number) {
  box(c, '#8591ab', 14, h - 114, w - 28, 114)
  c.fillStyle = '#6b768f'
  for (let y = h - 104; y < h; y += 13) c.fillRect(14, y, w - 28, 3)
  for (const [dx, dy] of [[-4, 0], [4, 0], [0, -4], [0, 4]]) label(c, 'hjkl', WHITE, w / 2 + dx, h - 58 + dy, 2)
  label(c, 'hjkl', PINK, w / 2, h - 58, 2)
}

function drawRecords(c: Ctx, w: number, h: number) {
  for (const x of [90, w / 2, w - 90]) {
    oval(c, INK, x, h - 56, 34)
    oval(c, x === 90 ? RED : YELLOW, x, h - 56, 12)
    oval(c, WHITE, x, h - 56, 3)
  }
}

function drawIkea(c: Ctx, w: number) {
  box(c, '#1b57b5', w / 2 - 170, 70, 340, 150)
  oval(c, '#ffd21f', w / 2, 145, 160, 66)
  label(c, 'IKEA', '#1b57b5', w / 2, 145, 3)
}

function drawPoliceLamp(c: Ctx, w: number, h: number) {
  oval(c, '#ff5a5a', w / 2, h - 176, 17)
  oval(c, '#ffb0b0', w / 2 - 5, h - 181, 5)
  label(c, 'KOBAN', BLUE, w / 2, h - 60)
}

// ---- シブチカ ----

/** 緑のドカン。flip は天井から下向きに出ているもの */
const drawPipe = (flip: boolean): Draw => (c, w, h) => {
  const body = (color: string, x: number, width: number) => box(c, color, x, 0, width, h)
  body('#1c8a3c', 10, w - 20)
  body('#4fd06a', 20, 14)
  body('#9af0a4', 24, 5)
  body('#11622a', w - 34, 24)
  const y = flip ? h - 40 : 0
  box(c, '#1c8a3c', 0, y, w, 40, 4)
  box(c, '#4fd06a', 10, y, 16, 40)
  box(c, '#9af0a4', 15, y, 6, 40)
  box(c, '#11622a', w - 30, y, 26, 40)
  box(c, INK, 6, flip ? y - 4 : y + 40, w - 12, 4)
}

/** ドカンの上に浮かぶ案内 */
const drawPipeSign: Draw = (c, w) => {
  box(c, '#fff', 0, 0, w, 98, 8)
  box(c, '#1b4fa8', 5, 5, w - 10, 48, 6)
  label(c, 'シブチカ', WHITE, w / 2, 29)
  label(c, 'シュー+10秒', '#b0303a', w / 2, 75)
  poly(c, YELLOW, [w / 2 - 10, 104, w / 2 + 10, 104, w / 2 + 10, 120, w / 2 + 24, 120, w / 2, 144, w / 2 - 24, 120, w / 2 - 10, 120])
}

/** A6a 出口の階段 */
const drawStairs: Draw = (c, w, h) => {
  box(c, '#8d94ab', 6, 50, w - 12, h - 50, 4)
  box(c, '#0d1226', 16, 58, w - 32, h - 58)
  for (let i = 0; i < 5; i++) box(c, ['#5b6078', '#4d526a', '#40455c', '#33384e', '#272b40'][i], 16 + i * 9, h - 12 - i * 14, w - 32 - i * 18, 14)
  box(c, '#c6cede', 0, h - 8, w, 8)
  box(c, '#fff', 0, 0, w, 54, 6)
  box(c, YELLOW, 4, 4, w - 8, 46, 4)
  label(c, 'A6a', INK, w / 2, 27)
}

/** Vim に乗っ取られ、看板も商品も変わってしまった店 */
const SUBWAY_SHOPS: { col: number; name: string; light: string }[] = [
  { col: 29, name: ':wq くつ', light: '#ffe0b0' },
  { col: 32.6, name: 'dd 古本', light: '#deefff' },
  { col: 43.4, name: 'hjkl 占い', light: '#efe0ff' },
  { col: 46.9, name: 'yy コピー', light: '#fff0c4' },
]
const VIM = { dark: '#0b5c2b', main: '#24a148', glow: '#7dffa8', screen: '#0b1a14' }

const drawVimMark = (c: Ctx, x: number, y: number, size: number) => {
  poly(c, VIM.dark, [x, y - size, x + size, y, x, y + size, x - size, y])
  poly(c, VIM.main, [x, y - size + 6, x + size - 6, y, x, y + size - 6, x - size + 6, y])
}

/** 頭が Vim になった店員や客。目だけが光る */
const drawVimPerson = (c: Ctx, x: number, floor: number, clothes: string, beard = false) => {
  box(c, '#1b2340', x - 13, floor - 30, 10, 30, 2)
  box(c, '#1b2340', x + 3, floor - 30, 10, 30, 2)
  box(c, clothes, x - 19, floor - 78, 38, 52, 10)
  drawVimMark(c, x, floor - 100, 32)
  for (const dx of [-9, 9]) box(c, '#eaffef', x + dx - 3, floor - 106, 6, 8, 2)
  if (!beard) return
  oval(c, '#fff', x, floor - 82, 21, 14)
  oval(c, '#fff', x, floor - 72, 13, 11)
  oval(c, '#e8a08a', x, floor - 94, 5, 4)
  box(c, '#b0303a', x - 6, floor - 86, 12, 4, 2)
}

/** シュークリーム屋「ビムーノパパ」。店主も Vim に支配されている */
const drawPuffShop = (c: Ctx, x: number, floor: number) => {
  const w = 5 * TILE, y = floor - 250
  box(c, INK, x - 6, y - 6, w + 12, 256)
  box(c, '#fff3cf', x, y, w, 250)
  box(c, '#f2c230', x, y, w, 62)
  box(c, '#fff3cf', x + 6, y + 6, w - 12, 50)
  label(c, 'ビムーノパパ', VIM.dark, x + w / 2, y + 31)
  for (let i = 0; i < 10; i++) box(c, i % 2 ? '#fff' : VIM.main, x + i * (w / 10), y + 62, w / 10, 22)
  drawVimPerson(c, x + 60, floor - 44, '#fff', true)
  // 焼きたてのケース
  box(c, '#8a5a32', x, floor - 62, w, 62)
  box(c, '#a87345', x, floor - 62, w, 8)
  box(c, '#cfe6ef', x + 116, floor - 118, w - 130, 56, 4)
  for (let i = 0; i < 4; i++) {
    const px = x + 146 + i * 42
    drawPuff(c, px, floor - 80, 0.62)
  }
  label(c, 'シュー :w', '#fff', x + w / 2, floor - 28)
}

const drawSubway: Draw = (c, w, h) => {
  const top = (SUBWAY.ceilingRow + 1 - ROWS) * TILE, floor = GROUND_Y
  const at = (col: number) => (col - SUBWAY.from) * TILE
  box(c, '#1d2136', 0, 0, w, h)
  box(c, '#6d8478', TILE, top, w - TILE * 2, floor - top)
  // 壁は Vim の画面のように、行頭の ~ で埋まっている
  for (let y = top + 90; y < floor; y += 44) for (let x = TILE + 26; x < w - TILE; x += 96) label(c, '~', '#8fb39f', x, y)
  box(c, '#33463d', TILE, top, w - TILE * 2, 14)
  for (let x = TILE + 40; x < w - 160; x += 190) box(c, VIM.glow, x, top + 4, 120, 9, 3)

  for (const { col, name, light } of SUBWAY_SHOPS) {
    const x = at(col), width = 3 * TILE, y = floor - 206
    box(c, '#3d4a48', x - 5, y - 5, width + 10, 211)
    box(c, light, x, y + 46, width, 160)
    // 棚の商品は、すべて Vim に入れ替わっている
    for (const shelf of [96, 146]) {
      for (let n = 0; n < 5; n++) drawVimMark(c, x + 24 + n * 36, y + shelf - 15, 14)
      box(c, '#a98f6e', x + 6, y + shelf, width - 12, 7)
    }
    box(c, VIM.dark, x - 4, y + 2, width + 8, 46, 4)
    box(c, VIM.main, x, y + 6, width, 38, 3)
    label(c, name, WHITE, x + width / 2, y + 25)
  }
  drawPuffShop(c, at(PUFF.shop), floor)
  for (const [col, clothes] of [[36.4, '#7a4b8a'], [44.9, '#3f6fa8'], [50.2, '#8a5a32']] as const) drawVimPerson(c, at(col), floor, clothes)

  // Vim の終わり方が分からず、出口の案内まで乗っ取られている
  for (const [col, text] of [[31.5, 'A6a :q →'], [36.2, 'A6a :q! →'], [46.6, 'A6a :wq →']] as const) {
    const x = at(col)
    box(c, '#33463d', x - 70, top, 5, 20)
    box(c, '#33463d', x + 70, top, 5, 20)
    box(c, INK, x - 116, top + 16, 232, 48, 5)
    box(c, YELLOW, x - 112, top + 20, 224, 40, 4)
    label(c, text, INK, x, top + 40)
  }
  const x = at(SUBWAY.exit), left = x - 66
  box(c, '#8d94ab', left - 8, floor - 196, 148, 196)
  box(c, '#20263f', left, floor - 188, 132, 188)
  for (let i = 0; i < 7; i++) box(c, ['#8d94ab', '#7f869d', '#717890', '#646a82', '#565c74', '#494e66', '#3c4158'][i], left, floor - 20 - i * 20, 132, 14)
  box(c, YELLOW, left - 8, floor - 250, 148, 52, 5)
  label(c, 'A6a ↑', INK, x, floor - 224)
}

// ---- 渋谷駅前 ----

const drawStation: Draw = (c, w, h) => {
  drawBuilding({ w: 0, h, wall: '#7d8299', shop: '改札', light: '#fff4cf' }, 3)(c, w, h)
  box(c, '#1a9152', 0, h - 262, w, 54)
  label(c, '渋谷駅 ハチ公口', WHITE, w / 2, h - 235)
  oval(c, WHITE, w / 2, 70, 38)
  oval(c, '#dfe6f7', w / 2, 70, 32)
  c.strokeStyle = INK
  c.lineWidth = 5
  c.beginPath(); c.moveTo(w / 2, 46); c.lineTo(w / 2, 70); c.lineTo(w / 2 + 17, 80); c.stroke()
}

const drawHachi: Draw = (c, w, h) => {
  box(c, '#8b8fa3', 12, h - 66, w - 24, 66, 4)
  box(c, '#a9adbf', 4, h - 72, w - 8, 12, 3)
  box(c, '#5b6078', 32, h - 52, w - 64, 38, 3)
  label(c, '忠犬', '#e6e9f2', w / 2, h - 33)
  // 座った犬の像
  const bronze = '#5e6a62', shade = '#48534c'
  oval(c, shade, 92, h - 92, 27, 24)
  c.strokeStyle = shade
  c.lineWidth = 11
  c.lineCap = 'round'
  c.beginPath(); c.arc(116, h - 102, 13, 1.8, 5.6); c.stroke()
  poly(c, bronze, [48, h - 72, 56, h - 126, 88, h - 128, 104, h - 72])
  oval(c, bronze, 62, h - 144, 23, 20)
  poly(c, bronze, [46, h - 154, 47, h - 178, 61, h - 161])
  poly(c, bronze, [66, h - 162, 80, h - 176, 82, h - 150])
  oval(c, '#738077', 44, h - 138, 13, 9)
  oval(c, INK, 33, h - 141, 4)
  oval(c, INK, 55, h - 149, 3)
}

const drawTree: Draw = (c, w, h) => {
  box(c, '#5b4238', w / 2 - 8, h - 90, 16, 90)
  for (const [x, y, r] of [[50, 80, 46], [104, 74, 50], [78, 46, 44]]) oval(c, '#1f6b57', x, y, r)
  for (const [x, y, r] of [[44, 68, 24], [98, 56, 28]]) oval(c, '#2c8a6e', x, y, r)
}

const drawTrain: Draw = (c, w, h) => {
  for (let i = 0; i < 4; i++) {
    const x = i * (w / 4)
    box(c, '#d5dbe8', x + 3, 0, w / 4 - 6, h, 8)
    box(c, '#8cc63f', x + 3, h - 20, w / 4 - 6, 9)
    for (let n = 0; n < 4; n++) box(c, '#ffe9a8', x + 18 + n * 46, 13, 32, 24, 4)
  }
}

const drawScreenBuilding = (wall: string, side: string): Draw => (c, w, h) => {
  drawBuilding({ w: 0, h, wall, shop: side, light: '#d9ecff' }, 11)(c, w, h)
  box(c, '#0b1024', 34, 34, w - 68, 214, 8)
}

const drawRoundTower: Draw = (c, w, h) => {
  const g = c.createLinearGradient(0, 0, w, 0)
  g.addColorStop(0, '#5a6791')
  g.addColorStop(0.35, '#aebbdc')
  g.addColorStop(1, '#47527c')
  c.fillStyle = g
  c.beginPath(); c.roundRect(0, 0, w, h + 40, [90, 90, 0, 0]); c.fill()
  for (let y = 90; y < h - 160; y += 34) box(c, '#2d386222', 0, y, w, 4)
  box(c, '#cf4a78', w / 2 - 54, 70, 108, 108, 54)
  label(c, '渋', WHITE, w / 2, 124, 2)
  box(c, '#131a38', 0, h - 140, w, 140)
  box(c, '#ffd6e8', 16, h - 112, w - 32, 112)
}

// ---- RUNTEQ教室のビル ----

const drawWorldBuilding: Draw = (c, w, h) => {
  box(c, '#a89c93', 0, 0, w, h)
  const floor = (h - 150) / 9
  for (let i = 0; i < 9; i++) {
    const y = i * floor
    const number = 10 - i
    box(c, '#8a7f79', 0, y + floor - 7, w, 7)
    for (let x = 60; x < w - 60; x += 104) {
      box(c, number === 5 ? '#7dffa8' : '#27365f', x, y + 9, 86, floor - 23, 3)
      if (number === 5) label(c, '~', '#0b5c2b', x + 20, y + 26)
    }
    label(c, `${number}F`, number === 5 ? '#0b5c2b' : '#5c534f', 30, y + floor / 2)
  }
  box(c, '#3a3431', 0, h - 150, w, 150)
  label(c, 'RUNTEQ教室', '#ffe9b8', w / 2, h - 125)
  box(c, '#ffe9b8', w - 300, h - 100, 210, 100)
  box(c, '#9fd4e8', w - 292, h - 92, 94, 92)
  box(c, '#9fd4e8', w - 192, h - 92, 94, 92)
  // 郵便受け
  for (let i = 0; i < 10; i++) box(c, i === 4 ? '#24a148' : '#b9bfd0', 60 + (i % 5) * 44, h - 88 + Math.floor(i / 5) * 32, 38, 26, 3)
}

const drawOffice: Draw = (c, w, h) => {
  box(c, '#e9dcc8', 0, 0, w, h)
  box(c, '#cdbda5', 0, h - 16, w, 16)
  // 夜の渋谷が見える窓
  const random = seeded(5)
  for (let i = 0; i < 4; i++) {
    const x = 70 + i * 304
    box(c, '#8c7b66', x - 8, 212, 246, 196, 6)
    box(c, '#22336b', x, 220, 230, 180)
    for (let n = 0; n < 5; n++) {
      const top = 262 + random() * 80
      box(c, '#152247', x + n * 46, top, 42, 400 - top)
      for (let y = top + 10; y < 388; y += 18) if (random() < 0.6) box(c, '#ffd98a', x + n * 46 + 8 + (random() < 0.5 ? 14 : 0), y, 9, 9)
    }
    box(c, '#8c7b66', x + 111, 220, 8, 180)
  }
  box(c, '#fff', w / 2 - 250, 122, 500, 72, 10)
  box(c, '#ff5a36', w / 2 - 250, 122, 14, 72, 4)
  label(c, 'RUNTEQ教室', INK, w / 2, 158, 2)
  // 机とモニター。どの画面も Vim
  for (let i = 0; i < 4; i++) {
    const x = 60 + i * 316
    box(c, '#a87345', x, h - 82, 230, 12, 3)
    box(c, '#7d5433', x + 10, h - 70, 10, 70)
    box(c, '#7d5433', x + 210, h - 70, 10, 70)
    for (const m of [22, 124]) {
      box(c, INK, x + m, h - 150, 84, 58, 5)
      box(c, '#0f2a1c', x + m + 5, h - 145, 74, 48, 2)
      for (let n = 0; n < 4; n++) box(c, '#5ee08d', x + m + 10, h - 139 + n * 9, n === 0 ? 44 : 6, 4)
      box(c, '#5ee08d', x + m + 5, h - 103, 74, 6)
      box(c, INK, x + m + 36, h - 94, 12, 13)
    }
  }
  c.fillStyle = 'rgba(38, 42, 84, 0.3)'
  c.fillRect(0, 0, w, h)
}

// ---- 足場・壁・穴 ----

const drawPlatform = ({ kind, text }: Platform): Draw => (c, w) => {
  if (kind === 'awning') {
    box(c, INK, 0, 0, w, 10, 4)
    for (let i = 0; i * 32 < w; i++) {
      const color = i % 2 ? '#fff' : RED
      box(c, color, i * 32, 5, 32, 34)
      oval(c, color, i * 32 + 16, 39, 16, 13)
    }
    return
  }
  if (kind === 'scaffold') {
    box(c, '#8d94ab', 0, 0, w, 16, 3)
    box(c, '#c6cede', 0, 0, w, 6, 3)
    for (let x = 0; x < w; x += 32) poly(c, x % 64 ? INK : YELLOW, [x + 8, 16, x + 40, 16, x + 32, 32, x, 32])
    return
  }
  if (kind === 'shelf') {
    box(c, '#d99a5f', 0, 0, w, 18, 4)
    box(c, '#f0bd85', 0, 0, w, 6, 3)
    box(c, '#7d5433', 14, 18, 10, 16)
    box(c, '#7d5433', w - 24, 18, 10, 16)
    return
  }
  const color = kind === 'shelter' ? GREEN : { カラオケ: PINK, ラーメン: RED, まんが喫茶: BLUE, ゲーム: '#7b3fe0', 古着: '#8c3f2b', レコード: INK, 家具と雑貨: '#1b57b5' }[text!] ?? BLUE
  box(c, '#fff', 0, 0, w, 58, 10)
  box(c, color, 5, 6, w - 10, 47, 7)
  label(c, text!, '#fff', w / 2, 29)
}

const drawVending: Draw = (c, w, h) => {
  box(c, '#fff', 0, 0, w, h, 6)
  box(c, '#2f7fe0', 3, 3, w - 6, h - 6, 5)
  box(c, '#eaf4ff', 8, 10, w - 16, 60, 3)
  for (let i = 0; i < 8; i++) {
    const color = [RED, GREEN, YELLOW, '#8c3f2b'][i % 4]
    box(c, color, 12 + (i % 4) * 11, 16 + Math.floor(i / 4) * 27, 8, 19, 3)
  }
  box(c, INK, 10, 92, w - 20, 22, 3)
  box(c, YELLOW, w - 18, 76, 8, 10, 2)
}

const drawFence: Draw = (c, w, h) => {
  box(c, '#fff', 0, 0, w, h, 4)
  for (let y = -20; y < h; y += 44) poly(c, '#f08a24', [3, y + 40, w - 3, y, w - 3, y + 22, 3, y + 62])
  box(c, '#fff', 8, 44, w - 16, 108, 4)
  vertical(c, '工事中', RED, w / 2, 50)
  c.clearRect(0, h, w, 40)
}

const drawPit: Draw = (c, w, h) => {
  const g = c.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, '#10152c')
  g.addColorStop(1, '#0b2740')
  c.fillStyle = g
  c.fillRect(0, 0, w, h)
  box(c, '#2c7fa8', 0, h - 26, w, 26)
  for (let x = 10; x < w; x += 58) box(c, '#8fd6ee', x, h - 20, 28, 4, 2)
  label(c, '宇田川', '#7f9bd0', w / 2, h - 60)
}

const drawSoftStand: Draw = (c, w, h) => {
  box(c, '#1b57b5', 8, h - 58, w - 16, 58, 4)
  box(c, '#ffd21f', 2, h - 66, w - 4, 14, 3)
  label(c, '50円', '#ffd21f', w / 2, h - 28)
  box(c, '#fff', 12, 0, w - 24, 52, 8)
  label(c, 'ソフト', '#1b57b5', w / 2, 25)
  box(c, '#8d94ab', 18, 50, 6, h - 114)
  box(c, '#8d94ab', w - 24, 50, 6, h - 114)
}

const drawCone: Draw = (c) => {
  poly(c, '#ff6a3d', [22, 0, 30, 0, 44, 52, 8, 52])
  poly(c, '#fff', [18, 18, 34, 18, 38, 32, 14, 32])
  box(c, '#d94c22', 0, 50, 52, 9, 3)
}

const drawSignal = (green: boolean): Draw => (c, _w, h) => {
  box(c, '#5b6078', 27, 40, 9, h - 40)
  box(c, INK, 6, 0, 50, 98, 8)
  box(c, green ? '#4a1c24' : '#ff4d4d', 12, 7, 38, 38, 5)
  box(c, green ? '#3df0a0' : '#153d31', 12, 52, 38, 38, 5)
  const person = (y: number, color: string, walk: boolean) => {
    oval(c, color, 31, y, 5)
    box(c, color, 27, y + 6, 8, 12, 2)
    box(c, color, walk ? 21 : 27, y + 17, 4, 11)
    box(c, color, walk ? 37 : 31, y + 17, 4, 11)
  }
  person(15, green ? '#2a1016' : '#fff', false)
  person(60, green ? '#fff' : '#0c241d', true)
}

const drawGate: Draw = (c, w, h) => {
  for (const x of [14, w - 40]) box(c, '#c94a3a', x, 40, 26, h - 40)
  box(c, '#fff', 0, 10, w, 92, 18)
  box(c, '#1b4fa8', 6, 16, w - 12, 80, 14)
  label(c, '渋谷センター街', '#fff', w / 2, 55)
  for (let x = 24; x < w; x += 34) oval(c, '#ffe27a', x, 104, 6)
}

/** 大型ビジョンの映像。ひさじゅに乗っ取られている */
const VISION_ADS = [
  ['~', '~', ':set shibuya', '~'],
  ['Vimは', 'いいぞ', '', '-- INSERT --'],
  ['hjkl', '← ↓ ↑ →', '', ''],
]

const drawVision = (lines: string[]): Draw => (c, w, h) => {
  box(c, '#0f2a1c', 0, 0, w, h, 4)
  lines.forEach((line, i) => label(c, line, '#7dffa8', w / 2, 34 + i * 44))
}

/** 空・遠景・駅前のビル。タイトル画面でも使用 */
export function createBackdrop(scene: TextureHost) {
  make(scene, 'sky', 16, VIEW_H, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, '#16275c')
    g.addColorStop(0.45, '#3f69a8')
    g.addColorStop(0.72, '#f3a66b')
    g.addColorStop(1, '#ffd79a')
    c.fillStyle = g
    c.fillRect(0, 0, w, h)
  }, { dither: true })
  const skyline = (seed: number, color: string, min: number, max: number, light: string): Draw => (c, w, h) => {
    const random = seeded(seed)
    for (let x = 0; x < w;) {
      const width = Math.min(w - x, 60 + random() * 90)
      const top = h - (min + random() * (max - min))
      box(c, color, x, top, width + 1, h - top)
      for (let y = top + 16; y < h; y += 22) {
        for (let wx = x + 9; wx < x + width - 14; wx += 19) if (random() < 0.3) box(c, light, wx, y, 9, 11)
      }
      x += width
    }
  }
  make(scene, 'skyline-far', 1024, 470, skyline(21, '#54719f', 150, 450, '#8fa7c8'), {})
  make(scene, 'skyline-near', 1024, 400, skyline(77, '#33497d', 120, 330, '#e8c48a'), {})
  make(scene, 'screen-a', 8 * TILE, 590, drawScreenBuilding('#5a6c93', '書店とカフェ'), {})
  make(scene, 'round-tower', 5 * TILE, 560, drawRoundTower)
  make(scene, 'screen-b', 9 * TILE, 610, drawScreenBuilding('#6a5f8a', '駅前ビル'), {})
  VISION_ADS.forEach((lines, i) => {
    make(scene, `vision-a${i}`, 8 * TILE - 84, 198, drawVision(lines))
    make(scene, `vision-b${i}`, 9 * TILE - 84, 198, drawVision(lines))
  })
}

export class Scenery {
  private scene: Phaser.Scene
  private far!: Phaser.GameObjects.TileSprite
  private near!: Phaser.GameObjects.TileSprite
  private visions: Phaser.GameObjects.Image[] = []
  private signals: Phaser.GameObjects.Image[] = []
  private walkers: { image: Phaser.GameObjects.Image; speed: number }[] = []
  private train!: Phaser.GameObjects.Image

  constructor(scene: Phaser.Scene, viewMax: number) {
    this.scene = scene
    this.createSky(viewMax)
    this.createStreets()
    this.createGimmicks()
  }

  private place(key: string, col: number, bottom = GROUND_Y, depth = -6) {
    return this.scene.add.image(col * TILE, bottom, key).setOrigin(0, 1).setScale(DOT).setDepth(depth)
  }

  private createSky(viewMax: number) {
    const { scene } = this
    createBackdrop(scene)
    scene.add.tileSprite(0, 0, viewMax / DOT, VIEW_H / DOT, 'sky').setOrigin(0).setScale(DOT).setScrollFactor(0).setDepth(-10)
    const layer = (key: string, height: number, depth: number) =>
      scene.add.tileSprite(0, GROUND_Y - height, viewMax / DOT, height / DOT, key).setOrigin(0).setScale(DOT).setScrollFactor(0).setDepth(depth)
    this.far = layer('skyline-far', 470, -9)
    this.near = layer('skyline-near', 400, -8)
  }

  private createStreets() {
    const { scene } = this
    // 駅前
    make(scene, 'train', 900, 62, drawTrain)
    make(scene, 'viaduct', 512, 40, (c, w) => {
      box(c, '#5f6a8c', 0, 0, w, 24)
      box(c, '#7a86a8', 0, 0, w, 5)
      for (let x = 10; x < w; x += 128) poly(c, '#4c5677', [x, 24, x + 40, 24, x + 28, 40, x + 12, 40])
    }, {})
    this.train = scene.add.image(-1000, 246, 'train').setOrigin(0, 1).setScale(DOT).setDepth(-7)
    scene.add.tileSprite(0, 246, (28 * TILE) / DOT, 40 / DOT, 'viaduct').setOrigin(0).setScale(DOT).setDepth(-7)
    make(scene, 'station', 6 * TILE, 540, drawStation, {})
    this.place('station', 0)
    make(scene, 'hachi', 146, 190, drawHachi)
    scene.add.image((HACHI_COL + 0.5) * TILE, GROUND_Y, 'hachi').setOrigin(0.5, 1).setScale(DOT).setDepth(-4)
    make(scene, 'tree', 156, 220, drawTree)
    for (const col of [9.6, 18.6]) this.place('tree', col, GROUND_Y, -5)

    // スクランブル交差点
    this.place('screen-a', 28)
    this.place('round-tower', 37)
    this.place('screen-b', 43)
    this.visions = [
      scene.add.image(28 * TILE + 42, GROUND_Y - 590 + 42, 'vision-a0').setOrigin(0).setScale(DOT).setDepth(-5),
      scene.add.image(43 * TILE + 42, GROUND_Y - 610 + 42, 'vision-b1').setOrigin(0).setScale(DOT).setDepth(-5),
    ]

    STREETS.forEach(({ from, buildings }, s) => {
      let col = from
      buildings.forEach((building, i) => {
        const key = `building-${s}-${i}`
        make(scene, key, building.w * TILE, building.h, drawBuilding(building, s * 31 + i * 5 + 1), {})
        this.place(key, col)
        col += building.w
      })
    })
    make(scene, 'gate', 420, 460, drawGate)
    this.place('gate', 53, GROUND_Y, -4)

    // ゴール
    make(scene, 'world', 10 * TILE, GROUND_Y, drawWorldBuilding, {})
    this.place('world', 166, GROUND_Y, -5)
    make(scene, 'office', (COLS - ARENA_COL) * TILE, GROUND_Y, drawOffice, {})
    this.place('office', ARENA_COL, GROUND_Y, -4)
  }

  private createGimmicks() {
    const { scene } = this
    PLATFORMS.forEach((platform, i) => {
      const key = `platform-${i}`
      make(scene, key, platform.width * TILE, 60, drawPlatform(platform))
      scene.add.image(platform.col * TILE, platform.row * TILE, key).setOrigin(0).setScale(DOT).setDepth(1)
    })
    make(scene, 'vending', TILE, TILE * 2, drawVending)
    make(scene, 'fence', TILE, TILE * 3, drawFence)
    for (const { col, height } of OBSTACLES) this.place(height === 2 ? 'vending' : 'fence', col, GROUND_Y, 1)

    make(scene, 'cone', 52, 60, drawCone)
    for (const [from, to] of GAPS) {
      const key = `pit-${to - from}`
      make(scene, key, (to - from + 1) * TILE, VIEW_H - GROUND_Y, drawPit, {})
      this.place(key, from, VIEW_H, -3)
      this.place('cone', from - 0.95, GROUND_Y, -2)
      this.place('cone', to + 1.15, GROUND_Y, -2)
    }

    make(scene, 'pipe', TILE * 2, TILE * 2, drawPipe(false))
    make(scene, 'pipe-down', TILE * 2, 110, drawPipe(true))
    make(scene, 'pipe-sign', 206, 146, drawPipeSign)
    make(scene, 'subway-out', 150, 190, drawStairs)
    this.place('pipe', SUBWAY.pipe, GROUND_Y, 1)
    scene.add.image(SUBWAY.arrive * TILE, (SUBWAY.ceilingRow + 1) * TILE, 'pipe-down').setOrigin(0.5, 0).setScale(DOT).setDepth(8)
    const sign = scene.add.image((SUBWAY.pipe + 1) * TILE, 242, 'pipe-sign').setScale(DOT).setDepth(3)
    scene.tweens.add({ targets: sign, y: sign.y + 14, duration: 420, yoyo: true, repeat: -1 })
    scene.add.image(SUBWAY.exit * TILE, GROUND_Y, 'subway-out').setOrigin(0.5, 1).setScale(DOT).setDepth(-2)
    make(scene, 'subway', (SUBWAY.to - SUBWAY.from + 1) * TILE, VIEW_H, drawSubway, {})
    this.place('subway', SUBWAY.from, VIEW_H * 2, -4)
    // 床下に、Vim のモード表示
    make(scene, 'vim-mode', (SUBWAY.to - SUBWAY.from + 1) * TILE, 52, (c, w, h) => {
      box(c, VIM.screen, 0, 0, w, h)
      for (let x = 230; x < w; x += 640) label(c, '-- INSERT --', VIM.glow, x, h / 2)
    }, {})
    this.place('vim-mode', SUBWAY.from, VIEW_H * 2, 2)

    make(scene, 'soft-stand', 150, 150, drawSoftStand)
    scene.add.image(SOFT.col * TILE, GROUND_Y, 'soft-stand').setOrigin(0.5, 1).setScale(DOT).setDepth(-2)

    make(scene, 'signal-red', 62, 250, drawSignal(false))
    make(scene, 'signal-green', 62, 250, drawSignal(true))
    this.signals = [this.place('signal-red', CROSSING.from - 1.2, GROUND_Y, -2), this.place('signal-red', CROSSING.to + 1.2, GROUND_Y, -2)]
    const random = seeded(9)
    for (let i = 0; i < 18; i++) {
      const col = CROSSING.from + random() * (CROSSING.to - CROSSING.from)
      const image = this.place('walker0', col, GROUND_Y, -3).setOrigin(0.5, 1).setAlpha(0)
      const speed = (60 + random() * 70) * (i % 2 ? 1 : -1)
      this.walkers.push({ image: image.setFlipX(speed < 0), speed })
    }
  }

  update(scrollX: number, now: number, delta: number, green: boolean) {
    this.far.tilePositionX = (scrollX * 0.12) / DOT
    this.near.tilePositionX = (scrollX * 0.32) / DOT
    this.train.x = 28 * TILE + 600 - ((now * 0.42) % 6200)

    const ad = Math.floor(now / 2600)
    this.visions[0].setTexture(`vision-a${ad % VISION_ADS.length}`)
    this.visions[1].setTexture(`vision-b${(ad + 1) % VISION_ADS.length}`)

    for (const signal of this.signals) signal.setTexture(green ? 'signal-green' : 'signal-red')
    const left = CROSSING.from * TILE, right = (CROSSING.to + 1) * TILE
    this.walkers.forEach(({ image, speed }, i) => {
      image.alpha += ((green ? 0.75 : 0) - image.alpha) * Math.min(1, delta / 220)
      if (image.alpha < 0.02) return
      image.x += (speed * delta) / 1000
      if (image.x < left) image.x = right
      if (image.x > right) image.x = left
      image.setTexture(`walker${Math.floor(now / 170 + i) % 2}`)
    })
  }
}
