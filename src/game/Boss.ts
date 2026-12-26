import Phaser from 'phaser'
import { ARENA_COL, BOSS_HP, DAMAGE, GROUND_ROW, SAKURA_HP, STUN_MS, TILE, VIM_HEAL } from '../shared/level.ts'
import { DOT, makeBubble } from './art/draw.ts'
import { BOSS_HEAD } from './art/people.ts'
import { play } from './sound.ts'

type Body = Phaser.Physics.Arcade.Body
type Sprite = Phaser.Physics.Arcade.Sprite

const GROUND_Y = GROUND_ROW * TILE
const ARENA_X = ARENA_COL * TILE

/**
 * Vim の撃ち方。名前は実際の Vim の操作に合わせる
 * jjjjj: 低めの扇 / kkkkk: 高めの扇 / :wq! 山なり / gg: 天井から順に落下 / G: 床を転がる巨大 Vim
 * u: 途中で止まり、来た道を戻る / :sp 途中で3つに分裂
 */
export type Pattern = 'jjjjj' | 'kkkkk' | ':wq!' | 'gg' | 'G' | 'u' | ':sp'
/** 体力5を削る間に、ひととおり見られる順番 */
export const PATTERNS: Pattern[] = ['jjjjj', ':wq!', 'G', 'gg', 'u', 'kkkkk', ':sp']
/** 口から見た角度(真横が0、下が正)。離れるほど弾のすき間が広がる */
const FANS = {
  jjjjj: [22, 3, -16, -35, -54],
  kkkkk: [13, -9, -28, -47, -66],
  u: [18, -2, -22, -42, -62],
}
const VIM_SPEED = 230
const FIRE_MS = 500
const LOB = { gravity: 620, speed: 620, gap: 220 }
const FALL = { gap: 220, everyMs: 260 }
const BIG_SPEED = 0.9
/** 床に着いた Vim の中心の高さ。消えずに左へ転がる */
const FLOOR_Y = GROUND_Y - 24
/** 急な角度で落ちた Vim は、一拍おいてから転がる。着地と同時に横から当たるのを防ぐ */
const LAND_MS = 400
/** outMs 進む → stopMs 止まる → 戻る */
const UNDO = { outMs: 2100, stopMs: 700, back: 1.25 }
/** 主人公が minDistance より近いときは、避けられないため分裂しない */
const SPLIT = { afterMs: 700, minDistance: 380, angles: [0, -28, -56] }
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
  private sakuraDropped = false
  private hitAt = -Infinity
  private stunMs = 0
  private rollSpeed = VIM_SPEED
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

  update(delta: number, player: { x: number; y: number }, held: Held | null) {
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
      this.fire(player, VIM_SPEED + rage * 25)
    } else {
      this.state = 'wait'
      this.timer = 2800 - rage * 250
      this.turn++
      this.bubble.setVisible(false)
      this.dropItems(held)
    }
  }

  private fire(player: { x: number; y: number }, speed: number) {
    const x = this.sprite.x - 48
    const y = (this.sprite.body as Body).bottom - 128
    const { pattern } = this
    this.rollSpeed = speed
    if (pattern === ':wq!') {
      // 狙った位置を中心に、すき間を空けて5か所へ着弾
      const flight = (LOB.speed + Math.sqrt(LOB.speed ** 2 + 2 * LOB.gravity * (GROUND_Y - 30 - y))) / LOB.gravity
      for (let i = -2; i <= 2; i++) {
        const body = this.spit(x, y)
        body.setAllowGravity(true).setGravityY(LOB.gravity - this.scene.physics.world.gravity.y)
        body.setVelocity((player.x + i * LOB.gap - x) / flight, -LOB.speed)
      }
    } else if (pattern === 'gg') {
      // 左から順に落ちてくる。すき間に立てば当たらない
      for (let i = 0; i < 5; i++) {
        this.spit(player.x + (i - 2) * FALL.gap, -40 - (i * FALL.everyMs * speed) / 1000).setVelocity(0, speed)
      }
    } else if (pattern === 'G') {
      this.spit(x - 40, GROUND_Y - 60, 'vim-big').setVelocity(-speed * BIG_SPEED, 0)
    } else if (pattern === ':sp') {
      const aim = Math.atan2(player.y - y, x - player.x)
      this.shoot(x, y, aim, speed).setData('splitMs', SPLIT.afterMs)
    } else {
      for (const degrees of FANS[pattern]) {
        const vim = this.shoot(x, y, Phaser.Math.DegToRad(degrees), speed)
        if (pattern === 'u') vim.setData('undoMs', UNDO.outMs)
      }
    }
    play('shot')
  }

  private spit(x: number, y: number, key: 'vim' | 'vim-big' = 'vim') {
    const vim = this.vims.create(x, y, key) as Sprite
    vim.setScale(DOT).setDepth(6).setAngularVelocity(-160)
    // 当たり判定は見た目より小さめ
    const radius = key === 'vim' ? 21 : 42
    const margin = (vim.displayWidth / 2 - radius) / DOT
    return (vim.body as Body).setCircle(radius / DOT, margin, margin)
  }

  /** 角度は左の真横が0、下が正 */
  private shoot(x: number, y: number, angle: number, speed: number) {
    const body = this.spit(x, y).setVelocity(-Math.cos(angle) * speed, Math.sin(angle) * speed)
    return body.gameObject as Sprite
  }

  updateVims(delta: number, player: { x: number; y: number }) {
    for (const vim of [...this.vims.getChildren()] as Sprite[]) {
      const body = vim.body as Body
      if (vim.getData('undoMs') !== undefined) this.undo(vim, delta)
      if (vim.getData('splitMs') !== undefined) this.split(vim, delta, player)
      if (!vim.active) continue
      if (vim.y >= FLOOR_Y && body.velocity.y > 0) this.land(vim)
      if (vim.getData('landMs') !== undefined) this.roll(vim, delta)
      const above = vim.y < -80 && body.velocity.y < 0 && !body.allowGravity
      const returned = body.velocity.x > 0 && vim.x > this.sprite.x - 48
      if (vim.x < ARENA_X - 100 || above || returned) vim.destroy()
    }
  }

  private land(vim: Sprite) {
    const body = vim.body as Body
    const steep = body.velocity.y > Math.abs(body.velocity.x)
    vim.setY(FLOOR_Y).setData('landMs', steep ? LAND_MS : 0)
    body.setAllowGravity(false).setVelocity(0, 0)
  }

  private roll(vim: Sprite, delta: number) {
    const left = (vim.getData('landMs') as number) - delta
    vim.setData('landMs', left > 0 ? left : undefined)
    if (left <= 0) vim.setVelocityX(-this.rollSpeed)
  }

  private undo(vim: Sprite, delta: number) {
    const body = vim.body as Body
    const before = vim.getData('undoMs') as number
    const after = before - delta
    vim.setData('undoMs', after)
    if (before > 0 && after <= 0) {
      vim.setData('back', { x: -body.velocity.x * UNDO.back, y: -body.velocity.y * UNDO.back })
      body.setVelocity(0, 0)
      vim.setAngularVelocity(0)
    } else if (before > -UNDO.stopMs && after <= -UNDO.stopMs) {
      const { x, y } = vim.getData('back')
      body.setVelocity(x, y)
      vim.setAngularVelocity(320)
    }
  }

  private split(vim: Sprite, delta: number, player: { x: number; y: number }) {
    const left = (vim.getData('splitMs') as number) - delta
    vim.setData('splitMs', left)
    if (left > 0) return
    vim.setData('splitMs', undefined)
    if (Phaser.Math.Distance.BetweenPoints(vim, player) < SPLIT.minDistance) return
    const { velocity } = vim.body as Body
    const angle = Math.atan2(velocity.y, -velocity.x)
    for (const degrees of SPLIT.angles) this.shoot(vim.x, vim.y, angle + Phaser.Math.DegToRad(degrees), velocity.length())
    vim.destroy()
    play('shot')
  }

  /** VS Code が残っていなければ補充。Vim を持っていても、VS Code に持ち替えられる */
  private dropItems(held: Held | null) {
    if (this.hp <= SAKURA_HP && !this.sakuraDropped) {
      this.sakuraDropped = true
      this.drop('sakura', 1.5)
    }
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

  /** 倒したら true。飛んでいる Vim も消せるのは VS Code だけ */
  hit(now: number, item: keyof typeof DAMAGE) {
    this.hp = Math.max(0, this.hp - DAMAGE[item])
    this.hitAt = now
    if (item === 'vscode' || this.hp <= 0) this.vims.clear(true, true)
    if (this.hp <= 0) {
      this.down = true
      this.stunMs = 0
      this.say(':q')
      this.scene.tweens.add({ targets: [this.view, this.head, this.bubble], alpha: 0, delay: 900, duration: 600 })
      return true
    }
    play('bossHit')
    this.say(item === 'php' ? 'php...' : 'E37!')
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
