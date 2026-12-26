import Phaser from 'phaser'
import { ARENA_COL, BOSS_HP, GROUND_ROW, STUN_MS, TILE, VIM_HEAL } from '../shared/level.ts'
import { DOT, makeBubble } from './art/draw.ts'
import { BOSS_HEAD } from './art/people.ts'
import { play } from './sound.ts'

type Body = Phaser.Physics.Arcade.Body
type Sprite = Phaser.Physics.Arcade.Sprite

const GROUND_Y = GROUND_ROW * TILE
const ARENA_X = ARENA_COL * TILE

/** Vim の撃ち方。Vim と同じで j は低め、k は高めの扇状。:wq! は山なり */
export type Pattern = 'jjjjj' | 'kkkkk' | ':wq!'
const PATTERNS: Pattern[] = ['jjjjj', 'kkkkk', ':wq!']
/** 口から見た角度(真横が0、下が正)。離れるほど弾のすき間が広がる */
const FANS: Record<Exclude<Pattern, ':wq!'>, number[]> = {
  jjjjj: [22, 3, -16, -35, -54],
  kkkkk: [13, -9, -28, -47, -66],
}
const VIM_SPEED = 230
const FIRE_MS = 500
const LOB = { gravity: 620, speed: 620, gap: 220 }
/** 落とす列。2回目からは、まぎらわしい Vim も一緒に落ちる */
const DROPS: { vscode: number; vim?: number }[] = [
  { vscode: 6.5 }, { vscode: 3, vim: 7 }, { vscode: 11.5, vim: 9 }, { vscode: 9.5, vim: 5.5 }, { vscode: 6.5, vim: 3 },
]

export type Held = 'vscode' | 'vim'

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
  private zap: Phaser.GameObjects.Image
  private timer = 1600
  private turn = 0
  private drops = 0
  private hitAt = -Infinity
  private stunMs = 0
  private down = false

  constructor(scene: Phaser.Scene) {
    this.scene = scene
    const x = ARENA_X + 17 * TILE
    this.sprite = scene.physics.add.sprite(x, GROUND_Y - 100, 'dust').setVisible(false)
    this.sprite.body!.setSize(140, 196)
    this.view = scene.add.image(x, GROUND_Y, 'boss-idle0').setOrigin(0.5, 1).setScale(DOT).setDepth(4)
    this.head = scene.add.image(x, 0, 'boss-head').setScale(DOT).setDepth(5)
    this.bubble = scene.add.image(x, 0, 'boss-head').setOrigin(0.5, 1).setScale(DOT).setDepth(7).setVisible(false)
    this.zap = scene.add.image(x, 0, 'zap0').setOrigin(0.5, 1).setScale(DOT).setDepth(6).setVisible(false)
    this.vims = scene.physics.add.group({ allowGravity: false })
    this.items = scene.physics.add.group()
  }

  get stunned() {
    return this.stunMs > 0
  }

  get pattern() {
    return PATTERNS[this.turn % PATTERNS.length]
  }

  enter() {
    this.say('Vimはいいぞ')
  }

  update(delta: number, playerX: number, held: Held | null) {
    if (this.stunMs > 0) {
      this.stunMs -= delta
      if (this.stunMs <= 0) this.bubble.setVisible(false)
      return
    }
    this.timer -= delta
    if (this.timer > 0) return
    // 残り体力が 2/3、1/3 を切るたびに激しくなる
    const rage = Math.floor(((BOSS_HP - this.hp) / BOSS_HP) * 3)

    if (this.state === 'wait') {
      this.state = 'charge'
      this.timer = 1000
      this.say(this.pattern)
      play('charge')
    } else if (this.state === 'charge') {
      this.state = 'fire'
      this.timer = FIRE_MS
      this.fire(playerX, VIM_SPEED + rage * 25)
    } else {
      this.state = 'wait'
      this.timer = 2800 - rage * 250
      this.turn++
      this.bubble.setVisible(false)
      this.dropItems(held)
    }
  }

  /** 5個を同時に吐き出す */
  private fire(playerX: number, speed: number) {
    const x = this.sprite.x - 48
    const y = (this.sprite.body as Body).bottom - 128
    if (this.pattern === ':wq!') {
      // 狙った位置を中心に、すき間を空けて5か所へ着弾
      const flight = (LOB.speed + Math.sqrt(LOB.speed ** 2 + 2 * LOB.gravity * (GROUND_Y - 30 - y))) / LOB.gravity
      for (let i = -2; i <= 2; i++) {
        const body = this.spit(x, y)
        body.setAllowGravity(true).setGravityY(LOB.gravity - this.scene.physics.world.gravity.y)
        body.setVelocity((playerX + i * LOB.gap - x) / flight, -LOB.speed)
      }
    } else {
      for (const degrees of FANS[this.pattern]) {
        const angle = Phaser.Math.DegToRad(degrees)
        this.spit(x, y).setVelocity(-Math.cos(angle) * speed, Math.sin(angle) * speed)
      }
    }
    play('shot')
  }

  private spit(x: number, y: number) {
    const vim = this.vims.create(x, y, 'vim') as Sprite
    vim.setScale(DOT).setDepth(6).setAngularVelocity(-160)
    return (vim.body as Body).setCircle(21 / DOT, 17 / DOT, 17 / DOT)
  }

  updateVims() {
    for (const vim of [...this.vims.getChildren()] as Sprite[]) {
      const rising = (vim.body as Body).velocity.y < 0
      if (vim.x < ARENA_X - 100 || vim.y > GROUND_Y - 24 || (vim.y < -80 && rising && !(vim.body as Body).allowGravity)) vim.destroy()
    }
  }

  /** VS Code が残っていなければ補充。Vim を持っていても、VS Code に持ち替えられる */
  private dropItems(held: Held | null) {
    const items = [...this.items.getChildren()] as Sprite[]
    if (held === 'vscode' || items.some((item) => item.texture.key === 'vscode')) return
    const { vscode, vim } = DROPS[this.drops++ % DROPS.length]
    this.drop('vscode', vscode)
    for (const item of items.filter((item) => item.texture.key === 'vim-item')) item.destroy()
    if (vim !== undefined && held === null) this.drop('vim-item', vim)
  }

  private drop(key: string, col: number) {
    const item = this.items.create(ARENA_X + col * TILE, -40, key) as Sprite
    item.setScale(DOT).setDepth(4).setMaxVelocity(0, 700)
  }

  heal() {
    this.hp = Math.min(BOSS_HP, this.hp + VIM_HEAL)
    if (!this.stunned) this.say('Vimはいいぞ')
    play('heal')
  }

  /** 倒したら true */
  hit(now: number, damage: number, cry: string) {
    this.hp = Math.max(0, this.hp - damage)
    this.hitAt = now
    this.vims.clear(true, true)
    if (this.hp <= 0) {
      this.down = true
      this.stunMs = 0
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

  /** しびれている間は何もできない。その隙に VS Code を拾って当てられる */
  stun(held: Held | null) {
    this.stunMs = STUN_MS
    this.say('ビリビリ')
    play('zap')
    this.dropItems(held)
  }

  private say(text: string) {
    this.bubble.setTexture(makeBubble(this.scene, text)).setVisible(true)
  }

  updateView(now: number) {
    const bottom = (this.sprite.body as Body).bottom
    const flinching = now - this.hitAt < 500
    const pose = this.down || flinching || this.stunned ? 'down'
      : this.state === 'charge' ? 'charge'
      : this.state === 'fire' ? 'fire'
      : `idle${Math.floor(now / 380) % 2}`
    const shake = pose === 'charge' || this.stunned ? Math.round(Math.sin(now / 18)) * DOT * 2 : 0
    const [headX, headY] = { charge: [20, -6], fire: [-34, 12], down: [26, 4] }[pose] ?? [0, pose === 'idle1' ? DOT : 0]
    const x = Math.round(this.sprite.x / DOT) * DOT + shake
    this.view.setTexture(`boss-${pose}`).setPosition(x, bottom)
    this.head
      .setTexture(pose === 'fire' || pose === 'down' ? 'boss-head-open' : 'boss-head')
      .setPosition(x + BOSS_HEAD.x + headX, bottom + BOSS_HEAD.y + headY)
      .setAngle(pose === 'charge' ? 10 : pose === 'fire' ? -8 : pose === 'down' ? 18 : 0)
    this.bubble.setPosition(this.sprite.x, bottom - 250)
    this.zap.setVisible(this.stunned).setTexture(`zap${Math.floor(now / 90) % 2}`).setPosition(x, bottom)
    if (!this.down) {
      const alpha = now - this.hitAt < 900 && Math.floor(now / 70) % 2 ? 0.3 : 1
      this.view.setAlpha(alpha)
      this.head.setAlpha(alpha)
    }
  }
}
