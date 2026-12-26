import Phaser from 'phaser'
import { ARENA_COL, BOSS_HP, GROUND_ROW, TILE } from '../shared/level.ts'
import { DOT, makeBubble } from './art/draw.ts'
import { BOSS_HEAD } from './art/people.ts'
import { play } from './sound.ts'

type Body = Phaser.Physics.Arcade.Body
type Sprite = Phaser.Physics.Arcade.Sprite

const GROUND_Y = GROUND_ROW * TILE
const ARENA_X = ARENA_COL * TILE

/** Vim の撃ち方。Vim と同じで j は下、k は上。:wq! は山なり */
export type Pattern = 'jjjjj' | 'kkkkk' | ':wq!'
const PATTERNS: Pattern[] = ['jjjjj', 'kkkkk', ':wq!']
const SHOTS = 5
const SHOT_INTERVAL_MS = 140
const LOB_GRAVITY = 1400
const VSCODE_DROPS = [6.5, 3, 12.5, 9.5]

export class Boss {
  readonly sprite: Sprite
  readonly vims: Phaser.Physics.Arcade.Group
  readonly items: Phaser.Physics.Arcade.Group
  hp = BOSS_HP
  state: 'wait' | 'charge' | 'fire' = 'wait'

  private scene: Phaser.Scene
  private view: Phaser.GameObjects.Image
  private head: Phaser.GameObjects.Image
  private bubble: Phaser.GameObjects.Image
  private timer = 1600
  private turn = 0
  private shots = 0
  private lobTargetX = 0
  private drops = 0
  private hitAt = -Infinity
  private down = false

  constructor(scene: Phaser.Scene) {
    this.scene = scene
    const x = ARENA_X + 17 * TILE
    this.sprite = scene.physics.add.sprite(x, GROUND_Y - 100, 'dust').setVisible(false)
    this.sprite.body!.setSize(140, 196)
    this.view = scene.add.image(x, GROUND_Y, 'boss-idle0').setOrigin(0.5, 1).setScale(DOT).setDepth(4)
    this.head = scene.add.image(x, 0, 'boss-head').setScale(DOT).setDepth(5)
    this.bubble = scene.add.image(x, 0, 'boss-head').setOrigin(0.5, 1).setScale(DOT).setDepth(7).setVisible(false)
    this.vims = scene.physics.add.group({ allowGravity: false })
    this.items = scene.physics.add.group()
  }

  get pattern() {
    return PATTERNS[this.turn % PATTERNS.length]
  }

  enter() {
    this.say('Vimはいいぞ')
  }

  update(delta: number, playerX: number, carrying: boolean) {
    this.timer -= delta
    if (this.timer > 0) return
    // 残り体力が 2/3、1/3 を切るたびに激しくなる
    const rage = Math.floor(((BOSS_HP - this.hp) / BOSS_HP) * 3)

    if (this.state === 'wait') {
      this.state = 'charge'
      this.timer = 850 - rage * 100
      this.say(this.pattern)
      if (this.pattern === 'kkkkk') this.sprite.setVelocityY(-700)
      play('charge')
    } else if (this.state === 'charge') {
      this.state = 'fire'
      this.shots = 0
      this.lobTargetX = playerX
    } else if (this.shots < SHOTS) {
      this.fire(this.shots++, 620 + rage * 70)
      this.timer = SHOT_INTERVAL_MS
    } else {
      this.state = 'wait'
      this.timer = 1500 - rage * 200
      this.turn++
      this.bubble.setVisible(false)
      if (!carrying && this.items.countActive() === 0) this.dropVsCode()
    }
  }

  /** 口から吐き出し、すぐに決まった高さへ移って直進 */
  private fire(index: number, speed: number) {
    const x = this.sprite.x - 48
    const y = (this.sprite.body as Body).bottom - 128
    const vim = this.vims.create(x, y, 'vim') as Sprite
    vim.setScale(DOT).setDepth(6).setAngularVelocity(-360)
    const body = vim.body as Body
    body.setCircle(23 / DOT, 15 / DOT, 15 / DOT)
    if (this.pattern === ':wq!') {
      // 狙った位置を中心に、すき間を空けて5か所へ着弾
      const targetX = this.lobTargetX + (index - 2) * 200
      const vy = -900
      const flight = (-vy + Math.sqrt(vy * vy + 2 * LOB_GRAVITY * (GROUND_Y - 30 - y))) / LOB_GRAVITY
      body.setAllowGravity(true)
      body.setGravityY(LOB_GRAVITY - this.scene.physics.world.gravity.y)
      body.setVelocity((targetX - x) / flight, vy)
    } else {
      const lane = this.pattern === 'jjjjj' ? GROUND_Y - 45 : GROUND_Y - 232
      vim.setData('lane', lane)
      body.setVelocity(-speed, (lane - y) / 0.16)
    }
    play('shot')
  }

  updateVims() {
    for (const vim of [...this.vims.getChildren()] as Sprite[]) {
      const body = vim.body as Body
      const lane = vim.getData('lane') as number | undefined
      if (lane !== undefined && body.velocity.y !== 0 && (lane - vim.y) * body.velocity.y <= 0) {
        vim.y = lane
        body.setVelocityY(0)
      }
      if (vim.x < ARENA_X - 100 || (lane === undefined && vim.y > GROUND_Y - 24)) vim.destroy()
    }
  }

  private dropVsCode() {
    const col = VSCODE_DROPS[this.drops++ % VSCODE_DROPS.length]
    const item = this.items.create(ARENA_X + col * TILE, -40, 'vscode') as Sprite
    item.setScale(DOT).setDepth(4).setMaxVelocity(0, 700)
  }

  /** 倒したら true */
  hit(now: number, damage: number, cry: string) {
    this.hp = Math.max(0, this.hp - damage)
    this.hitAt = now
    this.vims.clear(true, true)
    if (this.hp <= 0) {
      this.down = true
      this.say(':q')
      this.scene.tweens.add({ targets: [this.view, this.head, this.bubble], alpha: 0, delay: 900, duration: 600 })
      return true
    }
    play('bossHit')
    this.say(cry)
    this.state = 'wait'
    this.timer = 1300
    return false
  }

  private say(text: string) {
    this.bubble.setTexture(makeBubble(this.scene, text)).setVisible(true)
  }

  updateView(now: number) {
    const bottom = (this.sprite.body as Body).bottom
    const flinching = now - this.hitAt < 500
    const pose = this.down || flinching ? 'down'
      : this.state === 'charge' ? 'charge'
      : this.state === 'fire' ? 'fire'
      : `idle${Math.floor(now / 380) % 2}`
    const shake = pose === 'charge' ? Math.round(Math.sin(now / 18)) * DOT * 2 : 0
    const [headX, headY] = { charge: [20, -6], fire: [-34, 12], down: [26, 4] }[pose] ?? [0, pose === 'idle1' ? DOT : 0]
    const x = Math.round(this.sprite.x / DOT) * DOT + shake
    this.view.setTexture(`boss-${pose}`).setPosition(x, bottom)
    this.head
      .setTexture(pose === 'fire' || pose === 'down' ? 'boss-head-open' : 'boss-head')
      .setPosition(x + BOSS_HEAD.x + headX, bottom + BOSS_HEAD.y + headY)
      .setAngle(pose === 'charge' ? 10 : pose === 'fire' ? -8 : pose === 'down' ? 18 : 0)
    this.bubble.setPosition(this.sprite.x, bottom - 250)
    if (!this.down) {
      const alpha = now - this.hitAt < 900 && Math.floor(now / 70) % 2 ? 0.3 : 1
      this.view.setAlpha(alpha)
      this.head.setAlpha(alpha)
    }
  }
}
