import { INK, box, label, limb, make, oval, poly, type Ctx, type Draw, type TextureHost } from './draw.ts'

// 体は関節ごとに描画、顔は別画像。顔写真を差し替えても体の動きはそのまま使える。

const SKIN = '#f3c6a0'
const HOODIE = '#1e1f2b'
const ORANGE = '#ff7a2f'

type Angles = [upper: number, lower: number]
type Pose = { armF: Angles; armB: Angles; legF: Angles; legB: Angles; lean?: number; drop?: number }

export const RUN_FRAMES = 8
const PLAYER = { w: 140, h: 132 }
/** 体の画像の下端(足元)から見た、顔の中心の位置 */
export const PLAYER_HEAD = { x: 2, y: -88, size: 62 }
export const BOSS_HEAD = { x: -8, y: -170, size: 132 }

const runPose = (i: number): Pose => {
  const p = (i / RUN_FRAMES) * Math.PI * 2
  const leg = (q: number): Angles => {
    const thigh = Math.sin(q) * 0.95 + 0.1
    return [thigh, thigh - Math.max(0, Math.cos(q)) * 1.5 - 0.15]
  }
  const arm = (q: number): Angles => [Math.sin(q) * 0.95, Math.sin(q) * 0.95 + 1.35]
  return {
    legF: leg(p), legB: leg(p + Math.PI), armF: arm(p + Math.PI), armB: arm(p),
    lean: 6, drop: Math.abs(Math.sin(p)) * 4,
  }
}

const PLAYER_POSES: Record<string, Pose> = {
  idle: { armF: [-0.5, -0.1], armB: [-0.3, 0], legF: [0.18, 0.05], legB: [-0.2, -0.2] },
  jump: { armF: [2.6, 2.9], armB: [-0.9, -0.3], legF: [1.3, -0.3], legB: [-0.5, -1.1], lean: 4 },
  fall: { armF: [2.0, 2.5], armB: [-2.0, -2.5], legF: [0.7, 0.1], legB: [-0.4, -0.9] },
  dive: { armF: [2.9, 3.1], armB: [-2.9, -3.1], legF: [0.1, 0], legB: [-0.1, 0] },
  hurt: { armF: [1.9, 1.4], armB: [-1.9, -1.4], legF: [1.0, 0.7], legB: [0.3, 0.5], lean: -8 },
  throw: { armF: [1.6, 1.6], armB: [-1.1, -0.4], legF: [0.8, 0.1], legB: [-0.6, -0.8], lean: 9 },
}

const drawPlayer = (pose: Pose): Draw => (c, w, h) => {
  const lean = pose.lean ?? 0
  const drop = pose.drop ?? 0
  const hip = { x: w / 2, y: h - 38 + drop }
  const chest = { x: hip.x + lean, y: hip.y - 24 }
  const leg = (angles: Angles, pants: string) => {
    const foot = limb(c, pants, 13, hip.x, hip.y, 16, ...angles)
    box(c, '#f4f6fb', foot.x - 7, foot.y - 2, 19, 9, 4)
    box(c, '#9aa1b5', foot.x - 7, foot.y + 4, 19, 3, 1)
  }
  const arm = (angles: Angles, sleeve: string) => {
    const hand = limb(c, sleeve, 11, chest.x, chest.y - 2, 13, ...angles)
    oval(c, SKIN, hand.x, hand.y, 6)
  }
  arm(pose.armB, '#23242f')
  leg(pose.legB, '#4a5138')
  // 黒いリュック
  box(c, '#4b5068', chest.x - 28, chest.y - 10, 20, 32, 7)
  box(c, '#363a4e', chest.x - 28, chest.y + 6, 13, 13, 4)
  leg(pose.legF, '#6b7450')
  // 黒いパーカー。胸のオレンジの四角に、RUNTEQ のキャラクター
  c.strokeStyle = '#3a3d4d'
  c.lineWidth = 30
  c.lineCap = 'round'
  c.beginPath(); c.moveTo(hip.x, hip.y - 6); c.lineTo(chest.x, chest.y); c.stroke()
  const print = { x: chest.x - 4, y: chest.y - 2 }
  box(c, ORANGE, print.x, print.y, 18, 20)
  poly(c, '#5b3fb0', [print.x + 2, print.y + 2, print.x + 8, print.y + 8, print.x + 2, print.y + 10])
  poly(c, '#5b3fb0', [print.x + 16, print.y + 2, print.x + 10, print.y + 8, print.x + 16, print.y + 10])
  box(c, '#fff', print.x + 3, print.y + 8, 12, 10, 3)
  for (const dx of [5, 11]) box(c, INK, print.x + dx, print.y + 11, 2, 3)
  arm(pose.armF, '#4a4e61')
}

/** 茶色い髪の前髪を下ろした顔 */
const drawPlayerHead: Draw = (c) => {
  const hair = '#6b4028', shade = '#4e2c1c', shine = '#94603c'
  oval(c, shade, 30, 32, 28, 27)
  oval(c, SKIN, 35, 38, 22, 20)
  // 上と横の髪
  c.fillStyle = hair
  c.beginPath(); c.ellipse(31, 28, 28, 25, 0, Math.PI, 0); c.fill()
  poly(c, hair, [3, 26, 20, 26, 20, 38, 15, 54, 8, 48, 3, 38])
  poly(c, hair, [54, 24, 59, 28, 58, 42, 54, 40])
  // 目の上まで下ろした前髪
  poly(c, hair, [12, 22, 58, 22, 58, 32, 53, 29, 50, 35, 44, 29, 39, 35, 33, 29, 27, 36, 22, 30, 17, 38])
  // 頭頂とえり足の、はねた毛束
  poly(c, hair, [20, 8, 24, 0, 31, 5, 38, 0, 42, 7])
  poly(c, hair, [5, 40, 0, 52, 10, 50, 9, 60, 18, 52, 18, 40])
  for (const [x, y, dx] of [[16, 14, -6], [27, 10, -3], [38, 10, 3], [48, 14, 5]]) {
    c.strokeStyle = shade
    c.lineWidth = 2.5
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + dx, y + 8, x + dx, y + 17); c.stroke()
    c.strokeStyle = shine
    c.beginPath(); c.moveTo(x + 4, y + 1); c.quadraticCurveTo(x + dx + 4, y + 6, x + dx + 4, y + 11); c.stroke()
  }
  for (const x of [31, 48]) {
    oval(c, '#fff', x, 40, 5, 6)
    oval(c, INK, x + 1, 40, 3.4, 5)
    box(c, '#fff', x + 1, 37, 2, 2)
  }
  oval(c, '#f2a88e', 24, 47, 4, 3)
  oval(c, '#f2a88e', 53, 47, 3.5, 3)
  c.strokeStyle = '#a4502f'
  c.lineWidth = 2.5
  c.beginPath(); c.arc(40, 45, 5, 0.3, Math.PI - 0.3); c.stroke()
}

type BossPose = { armL: Angles; armR: Angles; lean: number; cape: number }
const BOSS_POSES: Record<string, BossPose> = {
  idle0: { armL: [-0.35, 0.1], armR: [0.35, -0.1], lean: 0, cape: 0 },
  idle1: { armL: [-0.42, 0.05], armR: [0.42, -0.05], lean: 0, cape: 12 },
  charge: { armL: [-1.9, -2.7], armR: [1.9, 2.7], lean: 16, cape: 22 },
  fire: { armL: [-1.5, -1.7], armR: [1.1, 1.9], lean: -22, cape: 44 },
  down: { armL: [-2.3, -1.6], armR: [2.3, 1.6], lean: 24, cape: 30 },
}

/** 黒いパーカーに、オレンジの RUNTEQ を3段重ねたロゴ。背中の緑のマントだけが Vim に支配された証 */
const drawBoss = ({ armL, armR, lean, cape }: BossPose): Draw => (c, w, h) => {
  const x = w / 2
  const top = { x: x + lean, y: h - 118 }
  poly(c, '#0b5c2b', [top.x - 34, top.y - 12, top.x + 40, top.y - 12, x + 78 + cape, h - 14, x + 36 + cape, h - 26, x + 10, h - 12, x - 40 + cape / 2, h - 24, x - 66 + cape / 2, h - 10])
  for (const side of [-1, 1]) {
    limb(c, '#33416b', 34, x + side * 26, h - 52, 18, side * 0.12, 0)
    box(c, '#f4f6fb', x + side * 26 - 28, h - 16, 48, 16, 8)
    box(c, ORANGE, x + side * 26 - 28, h - 6, 48, 6, 3)
  }
  c.strokeStyle = HOODIE
  c.lineWidth = 104
  c.lineCap = 'round'
  c.beginPath(); c.moveTo(x, h - 74); c.lineTo(top.x, top.y + 22); c.stroke()
  for (const [side, angles] of [[1, armR], [-1, armL]] as const) {
    const hand = limb(c, '#2c2e3d', 28, top.x + side * 44, top.y + 8, 32, ...angles)
    oval(c, SKIN, hand.x, hand.y, 16)
  }
  // フードとひも
  oval(c, '#2c2e3d', top.x - 4, top.y - 2, 48, 18)
  oval(c, '#12131b', top.x - 6, top.y - 6, 34, 11)
  for (const dx of [-22, 10]) box(c, '#e6e9f2', top.x + dx, top.y + 8, 4, 22, 2)
  // 上の段ほど手前に重なる
  for (const [i, color] of ['#8f431f', '#c2571f', ORANGE].entries()) {
    const logo = { x: x + lean * 0.4, y: h - 48 - i * 16 }
    for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) label(c, 'RUNTEQ', HOODIE, logo.x + dx, logo.y + dy)
    label(c, 'RUNTEQ', color, logo.x, logo.y)
  }
}

/** くしゃっとした巻き毛の束。中心から外へ向かう向きに、うねった線で描く */
const CURLS = Array.from({ length: 46 }, (_, i) => {
  const ring = i < 17 ? 0 : i < 33 ? 1 : 2
  const [start, count] = [[0, 17], [17, 16], [33, 13]][ring]
  const angle = Math.PI * (0.95 + (1.1 * (i - start)) / (count - 1))
  const [rx, ry] = [[51, 46], [41, 34], [31, 21]][ring]
  return { x: 67 + Math.cos(angle) * rx, y: 58 + Math.sin(angle) * ry, angle: angle + Math.sin(i * 2.4) * 0.9, flip: i % 2 ? 1 : -1 }
})

const drawCurl = (c: Ctx, { x, y, angle, flip }: (typeof CURLS)[number], color: string, width: number, shift = 0) => {
  c.save()
  c.translate(x + shift, y + shift)
  c.rotate(angle)
  c.strokeStyle = color
  c.lineWidth = width
  c.lineCap = 'round'
  c.beginPath(); c.moveTo(-9, 0); c.bezierCurveTo(-4, -9 * flip, 3, 8 * flip, 9, -3 * flip); c.stroke()
  c.restore()
}

const drawBossHead = (open: boolean): Draw => (c) => {
  oval(c, '#b98328', 67, 52, 53, 44)
  for (const x of [19, 115]) oval(c, SKIN, x, 80, 9, 13)
  oval(c, SKIN, 66, 74, 47, 46)
  oval(c, SKIN, 65, 89, 45, 36)
  for (const x of [32, 92]) oval(c, '#f2ab90', x, 95, 9, 6)
  oval(c, '#b98328', 67, 35, 46, 18)
  for (const curl of CURLS) drawCurl(c, curl, '#b98328', 11, 1)
  for (const curl of CURLS) drawCurl(c, curl, '#e9bd4c', 7)
  for (const curl of CURLS) drawCurl(c, curl, '#fbe9a0', 2.5, -2)
  c.lineCap = 'round'
  for (const [x, dir] of [[42, 1], [82, -1]] as const) {
    c.strokeStyle = '#6b4a34'
    c.lineWidth = 5
    c.beginPath(); c.moveTo(x - 11, 65 + (open ? -dir * 3 : dir)); c.lineTo(x + 11, 65 + (open ? dir * 3 : -dir)); c.stroke()
    if (open) {
      oval(c, '#fff', x, 77, 11, 7)
      oval(c, '#24a148', x - 3, 77, 6)
    } else {
      // 笑うと細くなる目
      c.strokeStyle = INK
      c.lineWidth = 5
      c.beginPath(); c.moveTo(x - 10, 79); c.quadraticCurveTo(x, 71, x + 10, 79); c.stroke()
    }
  }
  oval(c, '#e0a27c', 60, 90, 9, 6)
  oval(c, SKIN, 60, 87, 8, 5)
  if (open) {
    oval(c, '#5c1420', 58, 108, 18, 13)
    oval(c, '#7dffa8', 54, 109, 11, 8)
  } else {
    c.fillStyle = '#8a2f2a'
    c.beginPath(); c.moveTo(36, 100); c.quadraticCurveTo(60, 106, 84, 100); c.quadraticCurveTo(78, 119, 60, 119); c.quadraticCurveTo(42, 119, 36, 100); c.fill()
    c.fillStyle = '#fff'
    c.beginPath(); c.moveTo(41, 102); c.quadraticCurveTo(60, 107, 79, 102); c.lineTo(75, 110); c.quadraticCurveTo(60, 114, 45, 110); c.closePath(); c.fill()
  }
}

type Look = { skin: string; hair: string; top: string; bottom: string; bag?: string; hat?: string }

/** 交差点の人混み */
export const PEDESTRIANS: Look[] = [
  { skin: '#f0c39a', hair: '#2a2024', top: '#30384f', bottom: '#1d2338', bag: '#6b4a34' },
  { skin: '#f3cba6', hair: '#6b3f2a', top: '#d8687c', bottom: '#39425e' },
  { skin: '#e8b48b', hair: '#1f1a1e', top: '#f0f2f7', bottom: '#30384f', bag: '#20253a' },
  { skin: '#f0c39a', hair: '#c98a3c', top: '#6f9e6a', bottom: '#8a7a60' },
  { skin: '#e8b48b', hair: '#3a2b2b', top: '#e0b13e', bottom: '#2f4a78', hat: '#2f4a78' },
  { skin: '#f3cba6', hair: '#2a2024', top: '#7a68b0', bottom: '#20253a', bag: '#d8687c' },
]

/** 集合写真の観光客。先頭が撮影役 */
export const TOURISTS: Look[] = [
  { skin: '#e2aa82', hair: '#7a4a28', top: '#3f8fc4', bottom: '#b9a27c', bag: '#d9582f', hat: '#f0e6d0' },
  { skin: '#f6d3b4', hair: '#e0b050', top: '#e5484d', bottom: '#4a6690', bag: '#2c8a6e' },
  { skin: '#8d5b3d', hair: '#241a1c', top: '#f6c62d', bottom: '#30384f', hat: '#fff' },
  { skin: '#f3cba6', hair: '#a8502c', top: '#35b59c', bottom: '#d9cdb4' },
  { skin: '#c98d62', hair: '#2c2022', top: '#f2f4fa', bottom: '#5a6c93', bag: '#7b3fe0', hat: '#e5484d' },
]

type Gesture = 'walk0' | 'walk1' | 'peace' | 'shoot'

/** 右向きの通行人 */
const drawPerson = (look: Look, gesture: Gesture) => (c: Ctx) => {
  const s = gesture === 'walk1' ? 0.5 : gesture === 'walk0' ? 0.12 : 0.16
  if (look.bag) box(c, look.bag, 18, 48, 20, 34, 7)
  limb(c, look.skin, 9, 40, 54, 15, -s, -s + 0.3)
  limb(c, look.bottom, 13, 40, 88, 20, -s, -s * 1.6)
  limb(c, look.bottom, 13, 40, 88, 20, s, s * 0.5)
  box(c, look.top, 26, 44, 28, 48, 10)
  const arm: [number, number] = gesture === 'peace' ? [2.3, 3] : gesture === 'shoot' ? [1.3, 2] : [s, s + 0.5]
  const hand = limb(c, look.skin, 9, 44, 54, 16, ...arm)
  if (gesture === 'peace') {
    limb(c, look.skin, 4, hand.x - 2, hand.y, 6, 3.5, 3.5)
    limb(c, look.skin, 4, hand.x + 2, hand.y, 6, 2.8, 2.8)
  }
  if (gesture === 'shoot') box(c, INK, hand.x - 2, hand.y - 16, 10, 22, 3)
  oval(c, look.skin, 41, 26, 16, 17)
  c.fillStyle = look.hair
  c.beginPath(); c.ellipse(39, 21, 18, 15, 0, Math.PI, 0); c.fill()
  box(c, look.hair, 21, 19, 10, 17, 4)
  if (look.hat) {
    box(c, look.hat, 23, 4, 34, 14, 7)
    box(c, look.hat, 40, 14, 26, 5, 2)
  }
  oval(c, INK, 49, 27, 2.5, 3.5)
  if (gesture === 'peace') {
    c.strokeStyle = '#7a3324'
    c.lineWidth = 3
    c.beginPath(); c.arc(47, 33, 5, 0.3, 2.6); c.stroke()
  }
}

/** 横断歩道を渡る人影 */
const drawWalker = (step: boolean, tint: string) => (c: Ctx) => {
  const s = step ? 0.45 : -0.1
  limb(c, tint, 11, 30, 82, 22, s, s * 0.6)
  limb(c, tint, 11, 30, 82, 22, -s, -s * 1.5)
  box(c, tint, 17, 36, 26, 52, 11)
  oval(c, tint, 30, 20, 13, 14)
  box(c, tint, 38, 56, 15, 18, 3)
}

export function createPeople(scene: TextureHost) {
  for (let i = 0; i < RUN_FRAMES; i++) make(scene, `player-run${i}`, PLAYER.w, PLAYER.h, drawPlayer(runPose(i)))
  for (const [name, pose] of Object.entries(PLAYER_POSES)) make(scene, `player-${name}`, PLAYER.w, PLAYER.h, drawPlayer(pose))
  make(scene, 'player-head', 64, 64, drawPlayerHead)
  for (const [name, pose] of Object.entries(BOSS_POSES)) make(scene, `boss-${name}`, 320, 230, drawBoss(pose))
  make(scene, 'boss-head', 132, 132, drawBossHead(false))
  make(scene, 'boss-head-open', 132, 132, drawBossHead(true))
  PEDESTRIANS.forEach((look, i) => {
    for (const step of [0, 1] as const) make(scene, `ped${i}-${step}`, 76, 132, drawPerson(look, `walk${step}`))
  })
  TOURISTS.forEach((look, i) => {
    for (const step of [0, 1] as const) make(scene, `tourist${i}-${step}`, 76, 132, drawPerson(look, `walk${step}`))
    make(scene, `tourist${i}-pose`, 76, 132, drawPerson(look, i === 0 ? 'shoot' : 'peace'))
  })
  for (const step of [0, 1]) make(scene, `walker${step}`, 60, 132, drawWalker(step === 1, '#182650'))
}

/** 顔写真を正方形のドット絵に変換 */
export function createFace(scene: TextureHost, key: string, photo: HTMLImageElement) {
  const size = key === 'player-head' ? 64 : 132
  make(scene, key, size, size, (c) => {
    c.imageSmoothingQuality = 'high'
    const side = Math.min(photo.width, photo.height)
    c.drawImage(photo, (photo.width - side) / 2, (photo.height - side) / 2, side, side, 0, 0, size, size)
  }, { dither: true, outline: true })
}
