import { INK, box, drawVim, limb, make, oval, poly, type Ctx, type Draw, type TextureHost } from './draw.ts'

// 体は関節ごとに描画、顔は別画像。顔写真を差し替えても体の動きはそのまま使える。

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
  idle: { armF: [0.25, 0.5], armB: [-0.3, 0], legF: [0.18, 0.05], legB: [-0.2, -0.2] },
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
    box(c, '#fff', foot.x - 7, foot.y - 2, 19, 9, 4)
    box(c, '#ff5a36', foot.x - 7, foot.y + 4, 19, 3, 1)
  }
  const arm = (angles: Angles, sleeve: string) => {
    const hand = limb(c, sleeve, 11, chest.x, chest.y - 2, 13, ...angles)
    oval(c, '#f0bd93', hand.x, hand.y, 6)
  }
  arm(pose.armB, '#c9421f')
  leg(pose.legB, '#1c2750')
  // リュック
  box(c, '#1fa39a', chest.x - 28, chest.y - 10, 20, 32, 7)
  box(c, '#167a74', chest.x - 28, chest.y + 6, 13, 13, 4)
  leg(pose.legF, '#2b3a73')
  // パーカー
  c.strokeStyle = '#ff6a3d'
  c.lineWidth = 29
  c.lineCap = 'round'
  c.beginPath(); c.moveTo(hip.x, hip.y - 6); c.lineTo(chest.x, chest.y); c.stroke()
  box(c, '#fff', chest.x + 4, chest.y - 2, 3, 12)
  box(c, '#fff', chest.x + 11, chest.y - 2, 3, 9)
  arm(pose.armF, '#ff7d54')
}

const drawPlayerHead: Draw = (c) => {
  oval(c, '#f0bd93', 32, 36, 23, 22)
  oval(c, '#f0bd93', 11, 38, 5, 6)
  c.fillStyle = '#2a2230'
  c.beginPath(); c.ellipse(31, 26, 26, 21, 0, Math.PI, 0); c.fill()
  poly(c, '#2a2230', [6, 24, 58, 24, 52, 33, 40, 26, 30, 32, 20, 26, 12, 36])
  for (const x of [30, 46]) {
    oval(c, '#fff', x, 38, 6, 7)
    oval(c, INK, x + 2, 39, 3.2, 4.6)
  }
  c.strokeStyle = '#a4502f'
  c.lineWidth = 2.5
  c.beginPath(); c.arc(39, 47, 6, 0.2, Math.PI - 0.2); c.stroke()
  // ヘッドホン
  c.strokeStyle = '#1fa39a'
  c.lineWidth = 5
  c.beginPath(); c.arc(31, 30, 28, Math.PI * 1.02, Math.PI * 1.75); c.stroke()
  box(c, '#1fa39a', 5, 29, 11, 19, 5)
}

type BossPose = { armL: Angles; armR: Angles; lean: number; cape: number }
const BOSS_POSES: Record<string, BossPose> = {
  idle0: { armL: [-0.35, 0.1], armR: [0.35, -0.1], lean: 0, cape: 0 },
  idle1: { armL: [-0.42, 0.05], armR: [0.42, -0.05], lean: 0, cape: 12 },
  charge: { armL: [-1.9, -2.7], armR: [1.9, 2.7], lean: 16, cape: 22 },
  fire: { armL: [-1.5, -1.7], armR: [1.1, 1.9], lean: -22, cape: 44 },
  down: { armL: [-2.3, -1.6], armR: [2.3, 1.6], lean: 24, cape: 30 },
}

const drawBoss = ({ armL, armR, lean, cape }: BossPose): Draw => (c, w, h) => {
  const x = w / 2
  const top = { x: x + lean, y: h - 118 }
  poly(c, '#0b5c2b', [top.x - 34, top.y - 12, top.x + 40, top.y - 12, x + 78 + cape, h - 14, x + 36 + cape, h - 26, x + 10, h - 12, x - 40 + cape / 2, h - 24, x - 66 + cape / 2, h - 10])
  for (const side of [-1, 1]) {
    limb(c, '#1a1c2c', 34, x + side * 26, h - 52, 18, side * 0.12, 0)
    box(c, '#0d0e18', x + side * 26 - 28, h - 16, 48, 16, 8)
  }
  c.strokeStyle = '#262a40'
  c.lineWidth = 84
  c.lineCap = 'round'
  c.beginPath(); c.moveTo(x, h - 74); c.lineTo(top.x, top.y + 22); c.stroke()
  for (const [side, angles] of [[1, armR], [-1, armL]] as const) {
    const hand = limb(c, '#323755', 28, top.x + side * 44, top.y + 8, 32, ...angles)
    oval(c, '#e8b48b', hand.x, hand.y, 16)
  }
  drawVim(c, (x + top.x) / 2 - 4, h - 80)
}

const drawBossHead = (open: boolean): Draw => (c) => {
  oval(c, '#e8b48b', 66, 74, 50, 50)
  oval(c, '#e8b48b', 116, 78, 9, 13)
  c.fillStyle = '#20181c'
  c.beginPath(); c.ellipse(68, 54, 55, 46, 0, Math.PI, 0); c.fill()
  poly(c, '#20181c', [13, 50, 123, 50, 120, 82, 108, 62, 84, 56, 56, 64, 30, 56, 18, 68])
  // メガネ
  for (const x of [40, 80]) {
    box(c, '#fff', x - 15, 66, 31, 22, 8)
    oval(c, open ? '#24a148' : INK, x - 4, 77, 6)
    c.strokeStyle = INK
    c.lineWidth = 4
    c.beginPath(); c.roundRect(x - 16, 65, 33, 24, 8); c.stroke()
  }
  if (open) {
    oval(c, '#5c1420', 52, 107, 17, 14)
    oval(c, '#7dffa8', 48, 107, 10, 8)
  } else {
    c.strokeStyle = '#7a3324'
    c.lineWidth = 5
    c.beginPath(); c.moveTo(38, 105); c.quadraticCurveTo(56, 114, 72, 100); c.stroke()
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
