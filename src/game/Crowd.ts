import type Phaser from 'phaser'
import { CROSSING, GROUND_ROW, PHOTO_COL, TILE } from '../shared/level.ts'
import { DOT, makeBubble } from './art/draw.ts'
import { PEDESTRIANS, TOURISTS } from './art/people.ts'

const GROUND_Y = GROUND_ROW * TILE
const COUNT = 24
const START_DELAY_MS = 450
/** 赤になったら小走りで渡り切る */
const HURRY_SPEED = 430
const LEFT_KERB = (CROSSING.from - 0.3) * TILE
const RIGHT_KERB = (CROSSING.to + 1.4) * TILE

type Member = { image: Phaser.GameObjects.Image; look: number; front: boolean; speed: number; atRight: boolean; homes: [number, number] }

/** 青になると一斉に渡り出す人混み。近くを歩くと足が遅くなる */
export class Crowd {
  private members: Member[] = []
  private greenMs = 0

  constructor(scene: Phaser.Scene) {
    for (let i = 0; i < COUNT; i++) {
      const atRight = i % 2 === 1
      const row = Math.floor(i / 2)
      const homes: [number, number] = [LEFT_KERB - row * 7, RIGHT_KERB + row * 13]
      const front = i % 5 === 0
      const image = scene.add.image(homes[atRight ? 1 : 0], GROUND_Y + (front ? 8 : 0), 'ped0-0').setOrigin(0.5, 1).setScale(DOT).setDepth(-1)
      this.members.push({ image, look: i % PEDESTRIANS.length, front, speed: 200 + ((i * 37) % 90), atRight, homes })
    }
  }

  update(now: number, delta: number, green: boolean) {
    // タクシーが通り過ぎてから渡り出す
    const before = this.greenMs
    this.greenMs = green ? before + delta : 0
    if (before < START_DELAY_MS && this.greenMs >= START_DELAY_MS) for (const m of this.members) m.atRight = !m.atRight
    this.members.forEach((m, i) => {
      const goal = m.homes[m.atRight ? 1 : 0]
      const step = ((green ? m.speed : HURRY_SPEED) * delta) / 1000
      const rest = goal - m.image.x
      const moving = Math.abs(rest) > step
      // 待っている間はタクシーの奥、渡る間は一部だけ主人公の手前
      m.image.setDepth(moving && m.front ? 7 : -1)
      m.image.x = moving ? m.image.x + Math.sign(rest) * step : goal
      // 待っている間は横断歩道のほうを向く
      m.image.setFlipX(moving ? rest < 0 : m.atRight)
      m.image.setTexture(`ped${m.look}-${moving ? Math.floor(now / (green ? 150 : 90) + i) % 2 : 0}`)
    })
  }

  isCrowded = (x: number, bottom: number) =>
    bottom > GROUND_Y - 40 && this.members.some((m) => Math.abs(m.image.x - x) < 34)
}

const GROUP_WIDTH = 220
const PHOTO_X = PHOTO_COL * TILE
const WAIT_X = (CROSSING.to + 4) * TILE

/** 横断歩道の真ん中で集合写真を撮り始める観光客。撮影中は通れない */
export class PhotoGroup {
  readonly blocker: Phaser.GameObjects.Zone
  private people: { image: Phaser.GameObjects.Image; dx: number; key: string }[]
  private bubble: Phaser.GameObjects.Image
  private flash: Phaser.GameObjects.Image
  private x = WAIT_X
  private poseMs = 0
  private redMs = 0
  /** 撮影の輪の中に主人公が立っている */
  joined = false

  constructor(scene: Phaser.Scene) {
    this.people = TOURISTS.map((_, i) => {
      const dx = i === 0 ? -210 : (i - 2.5) * 54
      return { image: scene.add.image(WAIT_X + dx, GROUND_Y, `tourist${i}-0`).setOrigin(0.5, 1).setScale(DOT).setDepth(1), dx, key: `tourist${i}` }
    })
    this.bubble = scene.add.image(PHOTO_X - 200, GROUND_Y - 175, makeBubble(scene, 'Say cheese!')).setScale(DOT).setDepth(8).setVisible(false)
    this.flash = scene.add.image(PHOTO_X - 178, GROUND_Y - 88, 'flash').setScale(DOT).setDepth(8).setVisible(false)
    this.blocker = scene.add.zone(PHOTO_X, GROUND_Y - 58, GROUP_WIDTH, 116)
    scene.physics.add.existing(this.blocker)
    const body = this.blocker.body as Phaser.Physics.Arcade.Body
    body.setAllowGravity(false).setImmovable(true)
    body.enable = false
  }

  get blocking() { return (this.blocker.body as Phaser.Physics.Arcade.Body).enable }

  update(now: number, delta: number, green: boolean, player: Phaser.Geom.Rectangle) {
    this.redMs = green ? 0 : this.redMs + delta
    // 赤になっても、すぐには どかない
    const staying = green || (this.poseMs > 0 && this.redMs < 400)
    const goal = staying ? PHOTO_X : WAIT_X
    const step = ((staying ? 350 : 480) * delta) / 1000
    const rest = goal - this.x
    const moving = Math.abs(rest) > step
    this.x = moving ? this.x + Math.sign(rest) * step : goal
    const posing = staying && !moving
    this.poseMs = posing ? this.poseMs + delta : 0

    const body = this.blocker.body as Phaser.Physics.Arcade.Body
    // 体の中に主人公がいる間は、閉じ込めないよう壁にしない
    const inside = player.right > PHOTO_X - GROUP_WIDTH / 2 && player.left < PHOTO_X + GROUP_WIDTH / 2 && player.bottom > GROUND_Y - 116
    this.joined = posing && inside && !body.enable
    if (!posing) body.enable = false
    else if (!body.enable && !inside) body.enable = true

    for (const { image, dx, key } of this.people) {
      image.x = this.x + dx
      image.setFlipX(moving ? rest < 0 : dx !== -210)
      image.setTexture(`${key}-${posing ? 'pose' : moving ? Math.floor(now / 120) % 2 : 0}`)
    }
    this.bubble.setVisible(posing)
    this.flash.setVisible(posing && this.poseMs % 900 > 700)
  }
}
