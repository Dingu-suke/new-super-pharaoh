import { LETTERS, TILE, type Editor } from '../../shared/level.ts'
import { INK, box, drawVim, label, make, oval, poly, type Ctx, type Draw, type TextureHost } from './draw.ts'

/**
 * 0 歩道 / 1 地中 / 2 足場 / 3 テント / 4 壁 / 5 横断歩道 / 6 オフィスの床 / 8 地下街の床 / 9 地下の壁
 * 2〜4 は当たり判定だけのタイルで、絵は scenery.ts で重ねる
 */
export const TILES = { pavement: 0, under: 1, platform: 2, awning: 3, wall: 4, crossing: 5, office: 6, officeUnder: 7, subway: 8, concrete: 9 }

const drawTiles: Draw = (c) => {
  const T = TILE
  const under = (x: number, y: number) => {
    box(c, '#2b3047', x, y, T, T - y)
    box(c, '#363c57', x + 6, y + 10, 24, 8, 2)
    box(c, '#363c57', x + 38, y + 24, 20, 8, 2)
  }
  under(0, 0)
  box(c, '#b9bfd0', 0, 0, T, 22)
  box(c, '#e6e9f2', 0, 0, T, 6)
  box(c, '#8d94ab', 0, 6, 2, 16)
  box(c, '#f2c230', 0, 11, T, 6) // 点字ブロック
  for (let x = 5; x < T; x += 11) oval(c, '#c99a10', x, 14, 2)
  under(T, 0)
  under(T * 5, 0)
  box(c, '#464c66', T * 5, 0, T, 24)
  box(c, '#f4f6fb', T * 5 + 8, 0, 34, 24)
  box(c, '#3b2f33', T * 6, 0, T, T)
  box(c, '#c98f5a', T * 6, 0, T, 20)
  box(c, '#e0ac77', T * 6, 0, T, 5)
  box(c, '#a87345', T * 6 + 30, 5, 2, 15)
  box(c, '#3b2f33', T * 7, 0, T, T)
  box(c, '#4a3b40', T * 7 + 8, 14, 30, 6, 2)
  box(c, '#d9d3c4', T * 8, 0, T, T)
  box(c, '#f4efe2', T * 8, 0, T, 6)
  box(c, '#b9b19f', T * 8 + 31, 6, 2, T - 6)
  box(c, '#f2c230', T * 8, 14, T, 8)
  box(c, '#1d2136', T * 9, 0, T, T)
  box(c, '#262b44', T * 9 + 6, 12, 26, 8, 2)
  box(c, '#262b44', T * 9 + 34, 40, 22, 8, 2)
}

const drawVsCode: Draw = (c, w, h) => {
  box(c, '#fff', 0, 0, w, h, 14)
  c.save()
  c.translate(8, 8)
  c.scale((w - 16) / 100, (h - 16) / 100)
  c.lineJoin = 'round'
  c.lineWidth = 15
  c.strokeStyle = '#0a6ebd'
  c.beginPath(); c.moveTo(12, 34); c.lineTo(74, 88); c.stroke()
  c.strokeStyle = '#1f9cf0'
  c.beginPath(); c.moveTo(12, 66); c.lineTo(74, 12); c.stroke()
  poly(c, '#33a9f5', [70, 3, 98, 16, 98, 84, 70, 97])
  c.restore()
}

/** 古のエディタ。どれも本家のロゴではなく、名前から連想した絵 */
const EDITOR_ART: Record<Editor, Draw> = {
  hidemaru: (c) => {
    box(c, '#2f6fd0', 0, 0, 64, 64, 14)
    oval(c, '#fff', 32, 32, 25)
    label(c, '秀', '#c8303c', 31, 32)
  },
  terapad: (c) => {
    box(c, '#fff', 4, 6, 56, 58, 6)
    box(c, '#e0523a', 4, 6, 56, 14, 4)
    for (const x of [16, 32, 48]) box(c, INK, x - 2, 0, 5, 12, 2)
    label(c, 'TP', '#30384f', 31, 42)
  },
  sakura: (c) => {
    for (let i = 0; i < 5; i++) {
      const angle = (i / 5) * Math.PI * 2 - Math.PI / 2
      oval(c, '#ff9ac2', 32 + Math.cos(angle) * 18, 33 + Math.sin(angle) * 18, 14)
    }
    oval(c, '#ffd9e8', 32, 33, 13)
    oval(c, '#e0487f', 32, 33, 5)
  },
}

/** ごつごつした皮の間から、クリームがはみ出している */
export function drawPuff(c: Ctx, x: number, y: number, scale: number) {
  const bump = (color: string, dx: number, dy: number, rx: number, ry: number) => oval(c, color, x + dx * scale, y + dy * scale, rx * scale, ry * scale)
  bump('#c98236', 0, 14, 22, 10)
  for (const dx of [-20, -8, 5, 18]) bump('#fff6cf', dx, 7, 9, 8)
  for (const [dx, dy, r] of [[-17, -2, 11], [17, -2, 11], [-8, -11, 12], [9, -11, 12], [0, -3, 14]]) bump('#dd9a45', dx, dy, r, r * 0.9)
  for (const [dx, dy] of [[-17, -6], [-6, -16], [11, -15], [18, -5]]) bump('#ffffff', dx, dy, 5, 3.5)
}

const board = (c: Ctx, y: number) => {
  box(c, '#35e0c2', 4, y, 66, 7, 3)
  box(c, '#1a9c88', 4, y + 5, 66, 3, 1)
  for (const x of [14, 60]) {
    oval(c, INK, x, y + 13, 8)
    oval(c, '#c6cede', x, y + 13, 3)
  }
}

export function createItems(scene: TextureHost) {
  make(scene, 'tiles', TILE * 10, TILE, drawTiles, {})
  make(scene, 'vim', 76, 76, (c) => drawVim(c, 38, 38))
  make(scene, 'vim-big', 132, 132, (c) => drawVim(c, 66, 66, 128, 2))
  make(scene, 'vscode', 60, 60, drawVsCode)
  // 拾えるほうの Vim。飛んでくる弾と見分けられるよう、VS Code と同じ白い枠
  make(scene, 'vim-item', 60, 60, (c, w, h) => {
    box(c, '#fff', 0, 0, w, h, 14)
    poly(c, '#24a148', [30, 5, 55, 30, 30, 55, 5, 30])
    label(c, 'V', '#fff', 29, 30)
  })

  for (const [key, draw] of Object.entries(EDITOR_ART)) make(scene, key, 64, 66, draw)

  for (const step of [0, 1]) {
    make(scene, `bug${step}`, 64, 52, (c) => {
      for (const [i, x] of [10, 28, 46].entries()) box(c, INK, x + (i % 2 === step ? 3 : -3), 38, 8, 14, 3)
      oval(c, '#e5484d', 34, 28, 28, 20)
      oval(c, INK, 12, 28, 12, 14)
      oval(c, '#fff', 9, 24, 5)
      oval(c, INK, 7, 25, 2.5)
      c.fillStyle = '#8f1d2c'
      c.fillRect(33, 9, 3, 38)
      for (const [x, y] of [[26, 20], [46, 20], [28, 36], [46, 34]]) oval(c, '#8f1d2c', x, y, 4)
    })
    // センター街名物のネズミ。キックボードに乗車中
    make(scene, `rider${step}`, 76, 78, (c) => {
      board(c, 57)
      box(c, '#c6cede', 13, 22, 5, 37, 2)
      box(c, INK, 7, 20, 18, 6, 3)
      c.strokeStyle = '#e58aa0'
      c.lineWidth = 5
      c.lineCap = 'round'
      c.beginPath(); c.moveTo(54, 50); c.quadraticCurveTo(74, 48 + step * 5, 71, 30 + step * 6); c.stroke()
      oval(c, '#8790a8', 44, 42, 15, 18)
      oval(c, '#8790a8', 34, 21, 15, 13)
      oval(c, '#6b7389', 43, 9, 9)
      oval(c, '#e58aa0', 43, 9, 5)
      oval(c, '#fff', 29, 18, 5)
      oval(c, INK, 27, 19, 2.6)
      oval(c, '#e58aa0', 19, 24, 3.5)
      box(c, '#8790a8', 18, 30, 20, 7, 3)
    })
    make(scene, `crow${step}`, 78, 60, (c) => {
      poly(c, '#0e1226', [50, 30, 76, 24, 74, 40])
      oval(c, '#1c2340', 40, 34, 22, 13)
      oval(c, '#1c2340', 20, 26, 12)
      poly(c, '#f2c230', [10, 22, 0, 28, 11, 31])
      oval(c, '#fff', 17, 23, 4.5)
      oval(c, INK, 16, 23, 2.2)
      poly(c, '#3a4570', step ? [30, 32, 54, 32, 60, 58, 44, 50] : [30, 32, 54, 32, 62, 2, 42, 10])
    })
  }
  make(scene, 'board', 74, 26, (c) => board(c, 4))

  // GitHub の「草」
  make(scene, 'coin', 34, 34, (c) => {
    box(c, '#0f5132', 0, 0, 34, 34, 8)
    box(c, '#39d353', 4, 4, 26, 26, 5)
    box(c, '#9be9a8', 8, 8, 8, 8, 2)
  })
  for (const { char } of LETTERS) {
    make(scene, `letter-${char}`, 58, 58, (c) => {
      box(c, '#fff', 0, 0, 58, 58, 16)
      box(c, '#ff5a36', 5, 5, 48, 48, 12)
      label(c, char, '#fff', 28, 28)
    })
  }

  make(scene, 'flash', 90, 90, (c) => {
    poly(c, '#fff', [45, 0, 53, 34, 90, 45, 53, 56, 45, 90, 37, 56, 0, 45, 37, 34])
    oval(c, '#fff6c8', 45, 45, 14)
  }, {})
  make(scene, 'php', 92, 58, (c) => {
    oval(c, '#fff', 46, 29, 45, 28)
    oval(c, '#6f74b8', 46, 29, 40, 23)
    label(c, 'php', '#fff', 46, 27)
  })
  // 粉砂糖とカスタードのシュークリーム。Vim の焼き印つき
  make(scene, 'puff', 64, 56, (c) => {
    drawPuff(c, 32, 30, 1)
    poly(c, '#24a148', [32, 10, 42, 20, 32, 30, 22, 20])
  })
  make(scene, 'cream', 16, 16, (c) => oval(c, '#fff1b8', 8, 8, 7))
  make(scene, 'soft', 44, 76, (c) => {
    poly(c, '#e0a052', [8, 38, 36, 38, 22, 76])
    oval(c, '#fff8ea', 22, 34, 20, 11)
    oval(c, '#fff8ea', 22, 22, 14, 10)
    oval(c, '#fff8ea', 22, 11, 8, 9)
  })

  make(scene, 'taxi', 190, 92, (c) => {
    box(c, '#ffe27a', 84, 0, 34, 14, 5)
    poly(c, '#f5b91f', [44, 44, 64, 12, 140, 12, 164, 44])
    poly(c, '#223056', [56, 42, 70, 19, 98, 19, 98, 42])
    poly(c, '#223056', [105, 42, 105, 19, 135, 19, 150, 42])
    box(c, '#f5b91f', 2, 40, 186, 38, 12)
    box(c, '#d3930a', 2, 64, 186, 14, 6)
    label(c, '空車', '#223056', 106, 58)
    oval(c, '#fffbe0', 9, 52, 7, 6)
    oval(c, '#ff4d4d', 184, 52, 5, 6)
    for (const x of [44, 148]) {
      oval(c, INK, x, 76, 16)
      oval(c, '#c6cede', x, 76, 7)
    }
  })
  // しびれているひさじゅを包む電気
  const bolt = [0, 0, 22, 0, 10, 26, 26, 26, -8, 72, 2, 36, -14, 36]
  for (const step of [0, 1]) {
    make(scene, `zap${step}`, 300, 250, (c) => {
      for (const [x, y] of step ? [[40, 30], [230, 10], [150, 160]] : [[90, 0], [250, 110], [30, 140]]) {
        poly(c, '#ffe93b', bolt.map((v, i) => v + (i % 2 ? y : x)))
      }
    })
  }
  make(scene, 'dust', 20, 20, (c) => oval(c, '#e6e9f2', 10, 10, 9))
  make(scene, 'heal', 22, 22, (c) => { box(c, '#7dffa8', 8, 0, 6, 22); box(c, '#7dffa8', 0, 8, 22, 6) })
  make(scene, 'spark', 14, 14, (c) => box(c, '#ffe27a', 0, 0, 14, 14, 3))
}
