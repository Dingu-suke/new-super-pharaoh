import Phaser from 'phaser'
import {
  ARENA_COL, BOARD_STOMPS, BOSS_HP, CHECKPOINTS, COINS, COLS, CROSSING, DAMAGE, EDITORS, EDITOR_SPOTS, ENEMIES, GROUND_ROW, HACHI_COL, HACHI_WAIT_MS,
  INVINCIBLE_MS, LETTERS, OBSTACLES, PHOTO_MAX, PHPS, PLACES, PLATFORMS, PUFF, ROWS, SOFT, SUBWAY, TILE, TIME_LIMIT_MS, isGap, signalAt, type Editor, type EnemyKind,
} from '../shared/level.ts'
import { ONE_UP, POINTS, emptyStats, type Stats } from '../shared/score.ts'
import { Boss, type Held } from './Boss.ts'
import { Crowd, PhotoGroup } from './Crowd.ts'
import { DOT, makeText } from './art/draw.ts'
import { TILES, createItems } from './art/items.ts'
import { PLAYER_HEAD, RUN_FRAMES, createFace, createPeople } from './art/people.ts'
import { Scenery } from './art/scenery.ts'
import { faceImages } from './characters.ts'
import { consume, controls, isBuffered } from './controls.ts'
import { play, playCombo } from './sound.ts'

/** 最初の駅前だけで教える操作。一度できたら出さない */
export type Lesson = 'move' | 'jump' | 'stomp' | 'drop'

export type Hud = {
  lesson: Lesson | null
  remainingMs: number
  place: string
  letters: string
  bossHp: number | null
  /** ボス戦で拾って、手に持っているもの */
  held: Held | null
  /** Vim を持って後ろを向いている(投げると捨てられる) */
  discarding: boolean
  /** 持っている PHP の数 */
  phps: number
  /** ダメージの回数 */
  hits: number
  /** 無敵の残り時間 */
  invincibleMs: number
  /** シュークリームを持っていて、次のダメージを防げる */
  guarded: boolean
  /** ドカンの上にいて、下を押すと入れる */
  onPipe: boolean
}
export type Callbacks = {
  onHud: (hud: Hud) => void
  onClear: (stats: Stats) => void
  onGameOver: () => void
}

export const VIEW_HEIGHT = ROWS * TILE
export const VIEW_MIN = 1024
export const VIEW_MAX = 1664

const GROUND_Y = GROUND_ROW * TILE
const ARENA_X = ARENA_COL * TILE
const WORLD_WIDTH = COLS * TILE

// 操作感に関わる数値。速度は px/秒、加速度は px/秒²
const WALK_SPEED = 420
const DASH_SPEED = 560
/** 走り続けてダッシュになるまで */
const DASH_AFTER_MS = 650
const ACCEL = { ground: 3800, turn: 7000, stop: 4600, air: 3000 }
const JUMP_SPEED = 1140
const FALL_EXTRA_GRAVITY = 800
const DIVE_SPEED = 1300
/** ドカンに沈む時間 */
const PIPE_MS = 420
/** これだけ離れてから触れ直すと、次の写り込みになる */
const PHOTO_INTERVAL_MS = 200
/** 人混みの中での速さの割合 */
const CROWD_SLOW = 0.5
const COYOTE_MS = 90
/** 踏む前後のこの時間内にジャンプを押せば、大ジャンプになる */
const BOOST_MS = 220
/** ダメージ直後に、続けて当たらない時間 */
const HURT_SAFE_MS = 1500

const ENEMY_SPEED: Record<EnemyKind, number> = { bug: 85, rider: 130, crow: 70 }
const BOARD_SPEED = 780
const ACTIVATE_DISTANCE = 1100
/** 初期位置から左右に動く範囲 */
const ROAM_DISTANCE = 2 * TILE
const TAXI_SPEED = 200
/** 信号待ちのタクシーが発進するまで */
const TAXI_START_MS = 700

type Body = Phaser.Physics.Arcade.Body
type Sprite = Phaser.Physics.Arcade.Sprite
type Enemy = {
  sprite: Sprite
  kind: EnemyKind
  /** board: 止まったキックボード / slide: 滑っているキックボード */
  mode: 'walk' | 'board' | 'slide'
  dir: 1 | -1
  home: { x: number; y: number }
  active: boolean
  /** 蹴った直後の板が自分に当たらない時間 */
  safeUntil: number
  stomps: number
  kills: number
}

export const INITIAL_HUD: Hud = {
  lesson: null, remainingMs: TIME_LIMIT_MS, place: PLACES[0].name, letters: '', bossHp: null, held: null, discarding: false, phps: 0, hits: 0, invincibleMs: 0, guarded: false, onPipe: false,
}

/** PHP の連投間隔。まとめ投げでボス戦が一瞬で終わるのを防ぐ */
const PHP_INTERVAL_MS = 900

/** 絵の大きさに関係なく、ワールド座標で当たり判定を指定 */
const setHitbox = (sprite: Sprite, width: number, height: number) =>
  sprite.body!.setSize(width / sprite.scaleX, height / sprite.scaleY)

export class GameScene extends Phaser.Scene {
  private callbacks: Callbacks
  private startInArena: boolean
  private layer!: Phaser.Tilemaps.TilemapLayer
  private scenery!: Scenery

  private player!: Sprite
  private bodyView!: Phaser.GameObjects.Image
  private headView!: Phaser.GameObjects.Image
  private carryView!: Phaser.GameObjects.Image
  private puffView!: Phaser.GameObjects.Image
  private hint!: Phaser.GameObjects.Image
  private facing: 1 | -1 = 1
  private groundedAt = -Infinity
  private wasGrounded = true
  private hurtAt = -Infinity
  /** シュークリームを持っている */
  private guarded = false
  /** シュークリームが身代わりになった時刻 */
  private guardedAt = -Infinity
  private stompedAt = -Infinity
  private learned = new Set<Lesson>()
  /** 踏んで跳ねた直後、ジャンプを押すと上乗せできる速さ */
  private boost = 0
  /** 踏んで跳ねている間は、ジャンプを離しても低くならない */
  private bouncing = false
  private thrownAt = -Infinity
  private runMs = 0
  private runDistance = 0
  private diving = false
  /** 下を押してすり抜けている最中の段の行 */
  private dropRow: number | null = null
  private trailTimer = 0
  private chain = 0
  private held: Held | null = null
  private phps = 0
  /** 古のエディタによる無敵の残り時間 */
  private invincibleMs = 0
  /** 無敵中に連続で倒した段階 */
  private rushKills = 0
  private inArena = false
  /** シブチカを通行中 */
  private under = false
  /** ドカンに沈んでいる残り時間 */
  private sinkMs = 0
  private crowd!: Crowd
  private photo!: PhotoGroup
  /** 観光客に最後に触れていた時刻 */
  private photoTouchedAt = -Infinity
  private furthestX = 0

  private enemies: Enemy[] = []
  private enemyGroup!: Phaser.Physics.Arcade.Group
  private taxis!: Phaser.Physics.Arcade.Group
  private throws!: Phaser.Physics.Arcade.Group
  private boss!: Boss

  private stats = emptyStats()
  private letters = ''
  /** 開始からの時間。買い物で増える残り時間とは別 */
  private elapsedMs = 0
  private hachiMs = 0
  private hachiDone = false
  private shoppingMs = 0
  private crossing: 'none' | 'ok' | 'done' = 'none'
  private freezeMs = 0
  private cameraX = 0
  private hudTimer = 0
  private finished = false

  constructor(callbacks: Callbacks, startInArena = false) {
    super('game')
    this.callbacks = callbacks
    this.startInArena = startInArena
  }

  preload() {
    for (const [key, url] of Object.entries(faceImages)) if (url) this.load.image(`photo-${key}`, url)
  }

  create() {
    for (const key of Object.keys(faceImages)) {
      if (this.textures.exists(`photo-${key}`)) createFace(this, key, this.textures.get(`photo-${key}`).getSourceImage() as HTMLImageElement)
    }
    createPeople(this)
    createItems(this)
    // ドット絵と同じ解像度で描画し、画面いっぱいに拡大
    this.cameras.main.setOrigin(0).setZoom(1 / DOT)
    this.scenery = new Scenery(this, VIEW_MAX)
    this.createTiles()
    this.createPlayer()
    this.crowd = new Crowd(this)
    this.photo = new PhotoGroup(this)
    this.createEnemies()
    this.boss = new Boss(this)
    this.createCollisions()
    this.hint = this.add.image(ARENA_X + 9.5 * TILE, 250, makeText(this, 'VS Codeを拾ってぶつけろ')).setScale(DOT).setVisible(false)
    this.popup(this.player.x + 60, GROUND_Y - 170, 'ピッ')
    play('gate')
  }

  // ---- 準備 ----

  private createTiles() {
    const data: number[][] = Array.from({ length: ROWS * 2 }, (_, row) =>
      Array.from({ length: COLS }, (_, col) => {
        if (row >= ROWS) return this.subwayTile(col, row)
        if (row < GROUND_ROW || isGap(col)) return -1
        if (col >= ARENA_COL) return row > GROUND_ROW ? TILES.officeUnder : TILES.office
        if (row > GROUND_ROW) return TILES.under
        return col >= CROSSING.from && col <= CROSSING.to ? TILES.crossing : TILES.pavement
      }),
    )
    for (const p of PLATFORMS) {
      for (let i = 0; i < p.width; i++) data[p.row][p.col + i] = p.kind === 'awning' ? TILES.awning : TILES.platform
    }
    for (const row of [1, 2]) for (const col of [0, 1]) data[GROUND_ROW - row][SUBWAY.pipe + col] = TILES.wall
    for (const o of OBSTACLES) for (let i = 1; i <= o.height; i++) data[GROUND_ROW - i][o.col] = TILES.wall

    const map = this.make.tilemap({ data, tileWidth: TILE / DOT, tileHeight: TILE / DOT })
    this.layer = map.createLayer(0, map.addTilesetImage('tiles')!, 0, 0) as Phaser.Tilemaps.TilemapLayer
    this.layer.setScale(DOT).setSkipCull(true)
    this.layer.setCollision([TILES.pavement, TILES.under, TILES.crossing, TILES.office, TILES.officeUnder, TILES.wall, TILES.subway, TILES.concrete])
    this.layer.forEachTile((tile) => {
      if (tile.index === TILES.platform || tile.index === TILES.awning) tile.setCollision(false, false, true, false, false)
    })
  }

  private subwayTile(col: number, row: number) {
    const { from, to, groundRow, ceilingRow } = SUBWAY
    if (col < from || col > to) return -1
    if (row === groundRow) return TILES.subway
    return row > groundRow || row === ceilingRow || col === from || col === to ? TILES.concrete : -1
  }

  private createPlayer() {
    const x = this.startInArena ? ARENA_X - 200 : CHECKPOINTS[0] * TILE
    this.player = this.physics.add.sprite(x, GROUND_Y - 44, 'dust').setVisible(false)
    setHitbox(this.player, 48, 80)
    ;(this.player.body as Body).setMaxVelocityY(1400)
    this.bodyView = this.add.image(x, GROUND_Y, 'player-idle').setOrigin(0.5, 1).setScale(DOT).setDepth(5)
    this.headView = this.add.image(x, 0, 'player-head').setScale(DOT).setDepth(6)
    this.carryView = this.add.image(0, 0, 'vscode').setScale(DOT).setDepth(7).setVisible(false)
    this.puffView = this.add.image(0, 0, 'puff').setScale(DOT).setDepth(4).setVisible(false)
  }

  private createEnemies() {
    this.enemyGroup = this.physics.add.group()
    for (const { kind, row, col } of ENEMIES) {
      const height = { bug: 52, rider: 78, crow: 60 }[kind]
      const x = (col + 0.5) * TILE
      const y = row * TILE - height / 2
      const sprite = this.enemyGroup.create(x, y, `${kind}0`) as Sprite
      sprite.setScale(DOT).setDepth(3)
      setHitbox(sprite, { bug: 46, rider: 50, crow: 50 }[kind], kind === 'crow' ? 40 : height)
      const body = sprite.body as Body
      body.setMaxVelocityY(1200)
      body.setAllowGravity(kind !== 'crow')
      body.moves = false
      const enemy: Enemy = { sprite, kind, mode: 'walk', dir: -1, home: { x, y }, active: false, safeUntil: 0, stomps: 0, kills: 0 }
      sprite.setData('enemy', enemy)
      this.enemies.push(enemy)
    }
  }

  private createCollisions() {
    const { physics } = this
    physics.add.collider(this.player, this.layer, undefined, (_, tile) => (tile as Phaser.Tilemaps.Tile).y !== this.dropRow)
    physics.add.collider(this.player, this.photo.blocker, () => this.touchPhotoGroup())
    physics.add.collider(this.enemyGroup, this.layer)
    physics.add.collider(this.boss.sprite, this.layer)
    physics.add.collider(this.boss.items, this.layer)

    const pickups = physics.add.staticGroup()
    const addPickup = (key: string, col: number, row: number) => {
      const item = pickups.create((col + 0.5) * TILE, (row + 0.5) * TILE, key) as Sprite
      item.setScale(DOT).refreshBody()
      return item
    }
    for (const { col, row } of COINS) addPickup('coin', col, row)
    for (const { char, col, row } of LETTERS) addPickup(`letter-${char}`, col, row).setData('char', char)
    for (const { col, row } of PHPS) addPickup('php', col, row).setData('php', true)
    addPickup('puff', PUFF.col, PUFF.row).setData('puff', true)
    for (const { key, col, row } of EDITOR_SPOTS) addPickup(key, col, row).setData('editor', key)
    physics.add.overlap(this.player, pickups, (_, item) => this.pickUp(item as Sprite))

    physics.add.overlap(this.player, this.enemyGroup, (_, sprite) =>
      this.touchEnemy((sprite as Sprite).getData('enemy') as Enemy))
    physics.add.overlap(this.enemyGroup, this.enemyGroup, (a, b) => {
      const first = (a as Sprite).getData('enemy') as Enemy
      const second = (b as Sprite).getData('enemy') as Enemy
      if (first.mode === 'slide') this.boardHit(first, second)
      if (second.mode === 'slide') this.boardHit(second, first)
    })

    this.taxis = physics.add.group({ allowGravity: false })
    physics.add.overlap(this.player, this.taxis, (_, taxi) => this.touchTaxi(taxi as Sprite))

    this.throws = physics.add.group({ allowGravity: false })
    physics.add.overlap(this.player, this.boss.vims, (_, vim) => {
      const { x, y } = vim as Sprite
      if (this.invincibleMs > 0) this.burst('spark', x, y, 6)
      else if (!this.hurt()) return
      ;(vim as Sprite).destroy()
    })
    physics.add.overlap(this.player, this.boss.sprite, () => { if (!this.boss.stunned) this.hurt() })
    physics.add.overlap(this.player, this.boss.items, (_, item) => {
      this.pickUpItem(item as Sprite)
    })
    physics.add.overlap(this.throws, this.boss.vims, (_, vim) => (vim as Sprite).destroy())
    physics.add.overlap(this.boss.sprite, this.throws, (_, thrown) => {
      const { x, y, texture } = thrown as Sprite
      ;(thrown as Sprite).destroy()
      if (texture.key === 'vim-item') this.healBoss(x, y)
      else this.hitBoss(x, y, texture.key as keyof typeof DAMAGE)
    })
  }

  // ---- 毎フレーム ----

  update(now: number, rawDelta: number) {
    const delta = Math.min(rawDelta, 100)
    if (this.freezeMs > 0) {
      this.freezeMs -= delta
      if (this.freezeMs <= 0) this.physics.world.resume()
    }
    if (!this.finished) {
      this.elapsedMs += delta
      this.loseTime(delta)
      this.invincibleMs = Math.max(0, this.invincibleMs - delta)
    }
    const { green } = signalAt(this.elapsedMs)
    if (!this.finished && this.freezeMs <= 0) {
      this.updatePlayer(now, delta)
      this.updateSecrets(delta, green)
      if (this.inArena) this.boss.update(delta, this.player, this.held)
    }
    this.crowd.update(now, delta, green)
    const { left, top, width, height } = this.player.body as Body
    this.photo.update(now, delta, green, new Phaser.Geom.Rectangle(left, top, width, height))
    if (this.photo.joined) this.photobomb()
    this.updateTaxis(delta, green)
    this.updateEnemies(now)
    if (this.freezeMs <= 0) this.boss.updateVims(delta, this.player)
    this.updateViews(now, delta)
    this.boss.updateView(now)
    this.updateCamera(delta)
    this.scenery.update(this.cameras.main.scrollX, now, delta, green)

    this.hudTimer -= delta
    if (this.hudTimer <= 0) {
      this.hudTimer = 50
      this.sendHud()
    }
  }

  private lesson(): Lesson | null {
    const { x } = this.player
    if (this.under || this.finished || x >= PLACES[1].col * TILE) return null
    const { learned } = this
    if (!learned.has('move')) return 'move'
    if (!learned.has('jump')) return 'jump'
    if (!learned.has('drop') && this.onPlatform()) return 'drop'
    const nearEnemy = this.enemies.some((e) => Math.abs(e.sprite.x - x) < 8 * TILE)
    return !learned.has('stomp') && nearEnemy ? 'stomp' : null
  }

  private sendHud() {
    const col = this.player.x / TILE
    this.callbacks.onHud({
      lesson: this.lesson(),
      remainingMs: this.stats.remainingMs,
      place: this.under ? SUBWAY.name : this.inArena ? PLACES[PLACES.length - 1].name : PLACES.filter((p) => p.col <= col && p.col < ARENA_COL).pop()!.name,
      letters: this.letters,
      bossHp: this.inArena ? this.boss.hp : null,
      held: this.held,
      discarding: this.discarding,
      phps: this.phps,
      hits: this.stats.hits,
      invincibleMs: this.invincibleMs,
      guarded: this.guarded,
      onPipe: this.onPipe(),
    })
  }

  private loseTime(ms: number) {
    this.stats.remainingMs = Math.max(0, this.stats.remainingMs - ms)
    if (this.stats.remainingMs === 0) this.gameOver()
  }

  private updatePlayer(now: number, delta: number) {
    const body = this.player.body as Body
    if (this.sinkMs > 0) return this.sink(delta)
    const direction = controls.move
    const grounded = body.blocked.down
    if (direction !== 0) {
      this.facing = direction > 0 ? 1 : -1
      this.learned.add('move')
    }

    if (grounded && this.onAwning()) return this.bounceOnAwning()
    if (grounded) {
      this.groundedAt = now
      this.chain = 0
      if (!this.wasGrounded) this.land()
    }
    this.wasGrounded = grounded

    const crowded = !this.under && grounded && this.crowd.isCrowded(this.player.x, body.bottom)
    if (crowded) this.runMs = 0
    // 走り続けるとダッシュ。空中では今の勢いを維持
    if (direction === 0 || Math.sign(body.velocity.x) !== direction || body.blocked.left || body.blocked.right) this.runMs = 0
    else if (grounded && Math.abs(body.velocity.x) > WALK_SPEED * 0.9) this.runMs += delta
    const top = crowded ? WALK_SPEED * CROWD_SLOW : this.runMs > DASH_AFTER_MS ? DASH_SPEED : WALK_SPEED
    if (now - this.hurtAt > 220 && !this.diving) {
      const target = direction * top
      const turning = direction !== 0 && body.velocity.x * direction < 0
      const accel = !grounded ? ACCEL.air : direction === 0 ? ACCEL.stop : turning ? ACCEL.turn : ACCEL.ground
      const step = (accel * delta) / 1000
      if (turning && grounded && Math.abs(body.velocity.x) > 300) this.dust(1, -direction)
      body.setVelocityX(body.velocity.x + Phaser.Math.Clamp(target - body.velocity.x, -step, step))
    }

    if (this.boost > 0 && !grounded && now - this.stompedAt < BOOST_MS && isBuffered('jump')) {
      consume('jump')
      body.setVelocityY(body.velocity.y - this.boost)
      this.boost = 0
      this.learned.add('stomp')
      play('jump')
    } else if (isBuffered('jump') && now - this.groundedAt < COYOTE_MS) {
      consume('jump')
      this.bouncing = false
      this.learned.add('jump')
      this.groundedAt = -Infinity
      this.wasGrounded = false
      body.setVelocityY(-JUMP_SPEED)
      this.dust(3)
      play('jump')
    } else if (!controls.jumpHeld && !this.bouncing && body.velocity.y < -450) {
      body.setVelocityY(-450)
    }
    if (isBuffered('dive')) {
      consume('dive')
      if (this.onPipe()) return this.enterPipe()
      if (grounded) this.dropThrough()
      else if (!this.diving) {
        this.diving = true
        body.setVelocity(0, DIVE_SPEED)
        play('dive')
      }
    }
    if (this.dropRow !== null && body.top > this.dropRow * TILE) this.dropRow = null
    body.setGravityY(body.velocity.y > 0 ? FALL_EXTRA_GRAVITY : 0)

    const canThrow = this.held !== null || (this.phps > 0 && now - this.thrownAt > PHP_INTERVAL_MS)
    if (isBuffered('throw') && this.inArena && canThrow) {
      consume('throw')
      this.throwItem(now)
    }

    this.player.x = Phaser.Math.Clamp(this.player.x, (this.inArena ? ARENA_X : 0) + 30, WORLD_WIDTH - 30)
    this.furthestX = Math.max(this.furthestX, this.player.x)
    if (!this.inArena && this.player.x > ARENA_X + 80) this.enterArena()
    if (this.under && this.player.x > (SUBWAY.exit - 0.4) * TILE) this.leaveUnder()
    else if (!this.under && this.player.y > VIEW_HEIGHT + 100) this.fall()
  }

  private land() {
    this.dust(this.diving ? 8 : 3)
    if (this.diving) {
      this.cameras.main.shake(110, 0.008)
      play('land')
    }
    this.diving = false
  }

  // ---- シブチカ ----

  private onPipe() {
    const body = this.player.body as Body
    return !this.under && this.sinkMs <= 0 && body.blocked.down && body.bottom < GROUND_Y - TILE
      && Math.abs(this.player.x / TILE - SUBWAY.pipe - 1) < 1.2
  }

  private enterPipe() {
    const body = this.player.body as Body
    this.sinkMs = PIPE_MS
    body.moves = false
    body.checkCollision.none = true
    for (const view of [this.bodyView, this.headView]) view.setDepth(0)
    play('pipe')
  }

  private sink(delta: number) {
    const body = this.player.body as Body
    const x = (SUBWAY.pipe + 1) * TILE
    body.reset(this.player.x + (x - this.player.x) * 0.25, this.player.y + (150 * delta) / PIPE_MS)
    this.sinkMs -= delta
    if (this.sinkMs > 0) return
    body.moves = true
    body.checkCollision.none = false
    this.bodyView.setDepth(5)
    this.headView.setDepth(6)
    this.under = true
    // 地下では、天井のドカンから落ちてくる
    this.warp(SUBWAY.arrive, SUBWAY.groundRow - 3)
  }

  private leaveUnder() {
    this.under = false
    this.warp(SUBWAY.exit, GROUND_ROW)
    this.popup(this.player.x, GROUND_Y - 230, 'A6a出口')
  }

  private warp(col: number, groundRow: number) {
    this.player.setPosition(col * TILE, groundRow * TILE - 44).setVelocity(0, 0)
    this.diving = false
    this.runMs = 0
    this.cameraX = this.cameraTarget()
    this.cameras.main.fadeIn(280, 20, 26, 51)
    play('gate')
  }

  /** 足元のタイル。何もない所は除く */
  private tilesBelow() {
    const { bottom, center } = this.player.body as Body
    return [-20, 0, 20].flatMap((dx) => this.layer.getTileAtWorldXY(center.x + dx, bottom + 6) ?? [])
  }

  private onAwning = () => this.tilesBelow().some((tile) => tile.index === TILES.awning)

  /** 下からすり抜けられる段の上に立っている */
  private onPlatform() {
    const tiles = (this.player.body as Body).blocked.down ? this.tilesBelow() : []
    return tiles.length > 0 && tiles.every((tile) => tile.index === TILES.platform)
  }

  /** 段の上で下を押すと、すり抜けて降りる */
  private dropThrough() {
    if (!this.onPlatform()) return
    this.dropRow = this.tilesBelow()[0].y
    this.learned.add('drop')
    this.groundedAt = -Infinity
    this.wasGrounded = false
    this.player.setVelocityY(220)
    play('dive')
  }

  /** 踏んで跳ねる。ジャンプを押していれば high、押していなければ low の速さ */
  private bounceUp(low: number, high: number) {
    const boosted = controls.jumpHeld || isBuffered('jump', BOOST_MS)
    this.player.setVelocityY(boosted ? -high : -low)
    this.boost = boosted ? 0 : high - low
    if (boosted) {
      consume('jump')
      this.learned.add('stomp')
    }
    this.stompedAt = this.time.now
    this.bouncing = true
    this.diving = false
  }

  private bounceOnAwning() {
    // 急降下で乗ると、いちばん高く跳ねる
    if (this.diving) this.bounceUp(1560, 1560)
    else this.bounceUp(820, 1400)
    this.wasGrounded = false
    this.dust(4)
    play('bounce')
  }

  private enterArena() {
    this.inArena = true
    this.hint.setVisible(true)
    this.cameras.main.fadeIn(350, 20, 26, 51)
    this.boss.enter()
    play('gate')
  }

  private fall() {
    this.hurt(true)
    if (this.finished) return
    const col = CHECKPOINTS.filter((c) => c * TILE <= this.furthestX).pop()!
    this.player.setPosition(col * TILE, GROUND_Y - 60)
    this.player.setVelocity(0, 0)
    this.diving = false
  }

  // ---- 街の仕掛け ----

  private updateSecrets(delta: number, green: boolean) {
    const body = this.player.body as Body
    const col = this.player.x / TILE

    const waiting = Math.abs(col - HACHI_COL - 0.5) < 1.4 && body.blocked.down && Math.abs(body.velocity.x) < 10
    const before = this.hachiMs
    this.hachiMs = waiting ? this.hachiMs + delta : 0
    if (!this.hachiDone && before < 1200 && this.hachiMs >= 1200) this.popup((HACHI_COL + 0.3) * TILE, GROUND_Y - 220, 'ワン?')
    if (!this.hachiDone && this.hachiMs >= HACHI_WAIT_MS) {
      this.hachiDone = true
      this.secret('待ち合わせ成立')
      play('bark')
    }

    const shopping = this.stats.softs === 0 && Math.abs(col - SOFT.col) < 1.2 && body.blocked.down && Math.abs(body.velocity.x) < 10
    this.shoppingMs = shopping ? this.shoppingMs + delta : 0
    if (this.shoppingMs >= SOFT.buyMs) this.buySoft()

    if (this.crossing === 'done') return
    if (!green || this.under || col < CROSSING.from) this.crossing = 'none'
    // 渡り始めも青だったときだけ成立
    if (green && !this.under && this.crossing === 'none' && col >= CROSSING.from && col < CROSSING.from + 1) this.crossing = 'ok'
    if (this.crossing === 'ok' && col > CROSSING.to + 1) {
      this.crossing = 'done'
      this.secret('青信号で横断')
      play('letter')
    }
  }

  private buySoft() {
    this.stats.softs++
    this.stats.remainingMs += SOFT.gainMs
    const soft = this.add.image(this.player.x, this.player.y - 110, 'soft').setScale(DOT).setDepth(8)
    this.tweens.add({ targets: soft, y: soft.y - 30, alpha: 0, delay: 500, duration: 500, onComplete: () => soft.destroy() })
    this.popup(this.player.x, this.player.y - 190, `+${SOFT.gainMs / 1000}秒`, '#7dffa8')
    this.burst('spark', this.player.x, this.player.y - 90, 10)
    play('pickup')
  }

  private eatPuff() {
    this.stats.puffs++
    this.stats.remainingMs += PUFF.gainMs
    this.guarded = true
    this.popup(this.player.x, this.player.y - 150, `+${PUFF.gainMs / 1000}秒`, '#7dffa8')
    this.popup(this.player.x, this.player.y - 105, 'ダメージ1回無効')
    this.burst('spark', this.player.x, this.player.y - 40, 14)
    play('heal')
  }

  private secret(message: string) {
    this.stats.secrets++
    this.popup(this.player.x, this.player.y - 120, message, '#7dffa8')
    this.burst('spark', this.player.x, this.player.y - 40, 10)
  }

  /** 青の間は停止線で待ち、赤になると1台ずつゆっくり発進。青に戻ったら走り去る */
  private updateTaxis(delta: number, green: boolean) {
    const stopX = CROSSING.taxiCol * TILE
    const taxis = [...this.taxis.getChildren()] as Sprite[]
    if (taxis.every((taxi) => stopX - taxi.x > 6 * TILE)) {
      const taxi = this.taxis.create(stopX, GROUND_Y - 46, 'taxi') as Sprite
      taxi.setScale(DOT).setDepth(2).setAlpha(0).setData('waitMs', TAXI_START_MS)
      setHitbox(taxi, 150, 70)
    }
    for (const taxi of taxis) {
      const parked = taxi.getData('waitMs') > 0
      if (parked && !green) {
        taxi.setData('waitMs', taxi.getData('waitMs') - delta)
        if (taxi.getData('waitMs') <= 0 && Math.abs(this.player.x - taxi.x) < 14 * TILE) this.popup(taxi.x, taxi.y - 80, 'プップー')
      }
      const leaving = !parked && (green || taxi.x < CROSSING.from * TILE)
      taxi.setData('harmless', parked || leaving)
      taxi.setVelocityX(parked ? 0 : leaving ? -TAXI_SPEED * 2 : -TAXI_SPEED)
      taxi.alpha = Phaser.Math.Clamp(taxi.alpha + (leaving ? -delta : delta) / 350, 0, 1)
      if (leaving && taxi.alpha === 0) taxi.destroy()
    }
  }

  private touchTaxi(taxi: Sprite) {
    // 当たるのは、赤信号で走っている車だけ
    if (this.finished || taxi.getData('harmless')) return
    const now = this.time.now
    const player = this.player.body as Body
    if (player.velocity.y > 60 && player.bottom - (taxi.body as Body).top < 48) {
      // 屋根で大ジャンプ
      this.bounceUp(this.diving ? 1500 : 1050, 1500)
      this.dust(4)
      play('bounce')
    } else if (now - this.stompedAt > 200) this.hurt()
  }

  /** 触れるか踏むたびに、写真に写り込む。触れ続けている間は1回と数える */
  private photobomb() {
    if (this.finished) return
    const now = this.time.now
    if (now - this.photoTouchedAt > PHOTO_INTERVAL_MS) {
      const scored = this.stats.photos < PHOTO_MAX
      if (scored) this.stats.photos++
      this.popup(this.player.x, this.player.y - 100, scored ? `写り込み +${POINTS.photo}` : '写り込み')
      play(scored ? 'letter' : 'coin')
    }
    this.photoTouchedAt = now
  }

  private touchPhotoGroup() {
    this.photobomb()
    const body = this.player.body as Body
    // 上から乗ると跳ねる
    if (!body.touching.down) return
    this.bounceUp(820, 1150)
    play('bounce')
  }

  private pickUp(item: Sprite) {
    if (this.finished) return
    const char = item.getData('char') as string | undefined
    const { x, y } = item
    const php = item.getData('php') as boolean | undefined
    const editor = item.getData('editor') as Editor | undefined
    const puff = item.getData('puff') as boolean | undefined
    item.destroy()
    if (puff) return this.eatPuff()
    if (editor) return this.becomeInvincible(editor)
    if (php) {
      this.phps++
      this.burst('spark', x, y, 8)
      play('pickup')
      return
    }
    if (!char) {
      this.stats.coins++
      play('coin')
      return
    }
    this.stats.letters++
    this.letters += char
    this.burst('spark', x, y, 12)
    this.popup(x, y - 50, this.stats.letters === LETTERS.length ? 'RUNTEQ!' : char)
    play(this.stats.letters === LETTERS.length ? 'oneUp' : 'letter')
  }

  private becomeInvincible(editor: Editor) {
    this.invincibleMs = INVINCIBLE_MS
    this.rushKills = 0
    this.popup(this.player.x, this.player.y - 150, EDITORS[editor], '#ffb3d1')
    this.popup(this.player.x, this.player.y - 105, '無敵')
    this.burst('spark', this.player.x, this.player.y, 16)
    play('invincible')
  }

  // ---- 敵 ----

  private updateEnemies(now: number) {
    for (const enemy of [...this.enemies]) {
      const { sprite, kind, home } = enemy
      const body = sprite.body as Body
      if (!enemy.active) {
        if (sprite.x - this.player.x > ACTIVATE_DISTANCE) continue
        enemy.active = true
        body.moves = true
      }
      if (sprite.y > VIEW_HEIGHT + 100) {
        this.removeEnemy(enemy)
        continue
      }
      if (enemy.mode === 'board') {
        body.setVelocityX(0)
        continue
      }
      if (enemy.mode === 'slide' && (body.blocked.left || body.blocked.right)) {
        // 跳ね返って自分に当たる事故を防ぐため、壁で壊れる
        this.burst('dust', sprite.x, sprite.y, 8)
        this.removeEnemy(enemy)
        continue
      }
      if (body.blocked.left || sprite.x < 40) enemy.dir = 1
      else if (body.blocked.right || sprite.x > ARENA_X - 60) enemy.dir = -1
      else if (enemy.mode === 'walk') {
        const frontX = sprite.x + enemy.dir * (body.width / 2 + 4)
        const cliff = body.blocked.down && !this.layer.hasTileAtWorldXY(frontX, body.bottom + 8)
        if (cliff) enemy.dir = enemy.dir === 1 ? -1 : 1
        else if (sprite.x < home.x - ROAM_DISTANCE) enemy.dir = 1
        else if (sprite.x > home.x + ROAM_DISTANCE) enemy.dir = -1
      }
      body.setVelocityX(enemy.dir * (enemy.mode === 'slide' ? BOARD_SPEED : ENEMY_SPEED[kind]))
      if (enemy.mode === 'slide') continue
      if (kind === 'crow') body.setVelocityY((home.y + Math.sin(this.elapsedMs / 480 + home.x) * 20 - sprite.y) * 6)
      sprite.setFlipX(enemy.dir === 1).setTexture(`${kind}${Math.floor(now / (kind === 'crow' ? 110 : 160)) % 2}`)
    }
  }

  private removeEnemy(enemy: Enemy) {
    this.enemies = this.enemies.filter((e) => e !== enemy)
    enemy.sprite.destroy()
  }

  private touchEnemy(enemy: Enemy) {
    if (this.finished) return
    const now = this.time.now
    const player = this.player.body as Body
    const body = enemy.sprite.body as Body
    const falling = player.velocity.y > 60 && player.bottom - body.top < 44

    if (falling) return this.stomp(enemy, now)
    if (this.invincibleMs > 0 && enemy.mode === 'walk') {
      this.rushKills = this.combo(this.rushKills, enemy.sprite.x, enemy.sprite.y - 50)
      this.tossAway(enemy.sprite)
      this.removeEnemy(enemy)
      return
    }
    if (now < enemy.safeUntil) return
    if (enemy.mode === 'board') {
      this.kick(enemy, now)
      return
    }
    // 2匹同時に触れたとき、踏んだ直後にもう1匹でダメージを受けるのを防止
    if (now - this.stompedAt > 150) this.hurt()
  }

  private kick(enemy: Enemy, now: number) {
    const dx = enemy.sprite.x - this.player.x
    enemy.mode = 'slide'
    enemy.dir = Math.abs(dx) < 8 ? this.facing : dx > 0 ? 1 : -1
    enemy.kills = 0
    enemy.safeUntil = now + 250
    play('kick')
  }

  private stomp(enemy: Enemy, now: number) {
    const { sprite } = enemy
    this.bounceUp(680, 950)
    this.freeze(45)
    this.burst('spark', sprite.x, sprite.y - 10, 5)
    play('stomp')
    this.chain = this.combo(this.chain, sprite.x, sprite.y - 70)

    if (enemy.kind !== 'rider') {
      this.squash(sprite)
      this.removeEnemy(enemy)
      return
    }
    if (enemy.mode === 'walk') {
      // ネズミだけ飛んでいき、キックボードが残る
      this.tossAway(sprite)
      enemy.mode = 'board'
      sprite.setTexture('board')
      setHitbox(sprite, 60, 26)
      sprite.y += 26
      enemy.safeUntil = now + 200
      return
    }
    if (++enemy.stomps >= BOARD_STOMPS) {
      this.burst('dust', sprite.x, sprite.y, 10)
      this.removeEnemy(enemy)
    } else if (enemy.mode === 'slide') {
      enemy.mode = 'board'
      enemy.safeUntil = now + 200
    } else this.kick(enemy, now)
  }

  private boardHit(board: Enemy, target: Enemy) {
    if (target.mode !== 'walk' || !target.sprite.active || !board.sprite.active) return
    board.kills = this.combo(board.kills, target.sprite.x, target.sprite.y - 50)
    this.tossAway(target.sprite)
    this.removeEnemy(target)
  }

  /** 連続の段階を1つ記録し、次の段階を返す */
  private combo(step: number, x: number, y: number) {
    this.stats.combos[step]++
    if (step === ONE_UP) {
      this.popup(x, y, '1UP', '#7dffa8')
      play('oneUp')
      return 0
    }
    if (step > 0) this.popup(x, y, `${step + 1}連続`)
    playCombo(step)
    return step + 1
  }

  /** ダメージの直後で、続けて当たらない状態 */
  private isSafe = (now: number) => now - Math.max(this.hurtAt, this.guardedAt) < HURT_SAFE_MS

  /** 当たったら true。落下だけは、無敵やシュークリームでも防げない */
  private hurt(fell = false) {
    const now = this.time.now
    if (this.finished || (!fell && (this.isSafe(now) || this.invincibleMs > 0))) return false
    if (this.guarded && !fell) {
      this.guarded = false
      this.guardedAt = now
      this.popup(this.player.x, this.player.y - 90, 'シュークリームが身代わり', '#ffe7b0')
      this.burst('cream', this.puffView.x, this.puffView.y, 14)
      play('bounce')
      return true
    }
    this.hurtAt = now
    this.stats.hits++
    this.runMs = 0
    this.diving = false
    play('hurt')
    this.cameras.main.shake(120, 0.012)
    this.popup(this.player.x, this.player.y - 90, 'ダメージ', '#ff8f7d')
    this.player.setVelocity(-this.facing * 260, -380)
    return true
  }

  // ---- ボス ----

  /** VS Code を持っている間は、Vim に触れても拾わない */
  private pickUpItem(item: Sprite) {
    if (this.finished) return
    const { key } = item.texture
    if (key in EDITORS) {
      item.destroy()
      return this.becomeInvincible(key as Editor)
    }
    const landed = (item.body as Body).blocked.down
    const picked: Held = key === 'vscode' ? 'vscode' : 'vim'
    if (this.held === 'vscode' || this.held === picked || (picked === 'vim' && !landed)) return
    item.destroy()
    this.held = picked
    this.hint.setVisible(false)
    play('pickup')
  }

  /** Vim だけは向いている方向へ飛ぶ。ひさじゅに背を向けていれば捨てられる */
  private get discarding() {
    return this.held === 'vim' && (this.boss.sprite.x - this.player.x) * this.facing < 0
  }

  /** 手に持っているものを優先し、なければ PHP を投げる */
  private throwItem(now: number) {
    const key = this.held === 'vscode' ? 'vscode' : this.held === 'vim' ? 'vim-item' : 'php'
    const { discarding } = this
    if (this.held) this.held = null
    else this.phps--
    this.thrownAt = now
    const thrown = this.throws.create(this.player.x, this.player.y - 20, key) as Sprite
    thrown.setScale(DOT).setDepth(6).setAngularVelocity(720)
    if (discarding) {
      thrown.setVelocity(this.facing * 700, -500)
      ;(thrown.body as Body).setAllowGravity(true)
      // 捨てたものは何にも当たらず、床の下へ消える
      ;(thrown.body as Body).checkCollision.none = true
      this.time.delayedCall(1200, () => thrown.destroy())
    } else this.physics.moveToObject(thrown, this.boss.sprite, 950)
    play('kick')
  }

  private healBoss(x: number, y: number) {
    if (this.finished) return
    this.burst('heal', x, y, 10)
    this.popup(this.boss.sprite.x - 170, GROUND_Y - 190, '体力回復', '#7dffa8')
    this.boss.heal()
  }

  private hitBoss(x: number, y: number, item: keyof typeof DAMAGE) {
    if (this.finished) return
    this.burst('spark', x, y, 16)
    this.cameras.main.shake(220, 0.016)
    if (this.boss.hit(this.time.now, DAMAGE[item], item === 'php' ? 'php...' : 'E37!')) this.clear()
    else {
      if (item === 'php') this.boss.stun(this.held)
      this.freeze(90)
    }
  }

  // ---- 終了 ----

  private clear() {
    this.finished = true
    this.stats.remainingMs = Math.max(1, Math.floor(this.stats.remainingMs))
    this.player.setVelocityX(0)
    this.sendHud()
    play('clear')
    this.time.delayedCall(1800, () => this.callbacks.onClear(this.stats))
  }

  private gameOver() {
    if (this.finished) return
    this.finished = true
    this.sendHud()
    play('over')
    const body = this.player.body as Body
    body.checkCollision.none = true
    body.setVelocity(0, -800)
    this.time.delayedCall(1300, () => this.callbacks.onGameOver())
  }

  // ---- 見た目 ----

  /** 当たった瞬間だけ動きを止めて手ごたえを出す */
  private freeze(ms: number) {
    this.freezeMs = ms
    this.physics.world.pause()
  }

  private dust(count: number, direction = 0) {
    const { center, bottom } = this.player.body as Body
    for (let i = 0; i < count; i++) {
      const image = this.add.image(center.x + Phaser.Math.Between(-16, 16), bottom - 6, 'dust').setScale(DOT).setDepth(4)
      this.tweens.add({
        targets: image, x: image.x + (direction || Phaser.Math.FloatBetween(-1, 1)) * 44, y: image.y - Phaser.Math.Between(4, 26),
        scale: 0.6, alpha: 0, duration: 320, onComplete: () => image.destroy(),
      })
    }
  }

  private burst(key: string, x: number, y: number, count: number) {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2
      const image = this.add.image(x, y, key).setScale(DOT).setDepth(8)
      this.tweens.add({
        targets: image, x: x + Math.cos(angle) * 80, y: y + Math.sin(angle) * 80, alpha: 0, duration: 380,
        ease: 'Quad.easeOut', onComplete: () => image.destroy(),
      })
    }
  }

  private squash(sprite: Sprite) {
    const ghost = this.add.image(sprite.x, sprite.y + sprite.displayHeight / 2, sprite.texture.key)
      .setOrigin(0.5, 1).setScale(DOT * 1.25, DOT * 0.35).setDepth(3)
    this.tweens.add({ targets: ghost, alpha: 0, delay: 160, duration: 160, onComplete: () => ghost.destroy() })
  }

  private tossAway(sprite: Sprite) {
    const ghost = this.add.image(sprite.x, sprite.y, sprite.texture.key).setScale(DOT).setFlipX(sprite.flipX).setDepth(8)
    const away = sprite.x < this.player.x ? -1 : 1
    this.tweens.add({ targets: ghost, x: ghost.x + away * 170, angle: away * 400, duration: 700 })
    this.tweens.add({ targets: ghost, y: ghost.y - 130, duration: 260, ease: 'Quad.easeOut', onComplete: () =>
      this.tweens.add({ targets: ghost, y: VIEW_HEIGHT + 80, duration: 440, ease: 'Quad.easeIn', onComplete: () => ghost.destroy() }) })
  }

  private popup(x: number, y: number, message: string, color = '#ffe27a') {
    const text = this.add.image(x, Math.max(60, y), makeText(this, message, color)).setScale(DOT).setDepth(9)
    this.tweens.add({ targets: text, y: text.y - 56, duration: 900, ease: 'Quad.easeOut', onComplete: () => text.destroy() })
  }

  private playerPose(now: number) {
    const body = this.player.body as Body
    if (now - this.hurtAt < 300 || this.stats.remainingMs === 0) return 'hurt'
    if (now - this.thrownAt < 200) return 'throw'
    if (this.diving) return 'dive'
    if (!body.blocked.down && !this.wasGrounded) return body.velocity.y < 0 ? 'jump' : 'fall'
    if (Math.abs(body.velocity.x) > 40) return `run${Math.floor(this.runDistance / 34) % RUN_FRAMES}`
    return 'idle'
  }

  private updateViews(now: number, delta: number) {
    const body = this.player.body as Body
    this.runDistance += (Math.abs(body.velocity.x) * delta) / 1000
    const snap = (value: number) => Math.round(value / DOT) * DOT
    const pose = this.playerPose(now)
    const x = snap(this.player.x)
    const y = snap(body.bottom)
    const alpha = this.isSafe(now) && !this.finished && Math.floor(now / 80) % 2 ? 0.35 : 1
    const bob = pose.startsWith('run') ? (Math.floor(this.runDistance / 68) % 2) * DOT * 2 : pose === 'idle' ? (Math.floor(now / 420) % 2) * DOT : 0
    const lean = pose.startsWith('run') ? 8 : pose === 'hurt' ? -8 : pose === 'throw' ? 8 : 0
    this.bodyView.setTexture(`player-${pose}`).setPosition(x, y).setFlipX(this.facing < 0).setAlpha(alpha)
    this.headView
      .setPosition(x + (PLAYER_HEAD.x + lean) * this.facing, y + PLAYER_HEAD.y + bob)
      .setFlipX(this.facing < 0).setAlpha(alpha)
    this.tintPlayer(now)
    this.carryView.setVisible(this.held !== null).setTexture(this.held === 'vim' ? 'vim-item' : 'vscode').setPosition(x, y - 156)
    // 主人公の後ろを、ふわふわついてくる
    this.puffView.setVisible(this.guarded).setPosition(x - 58 * this.facing, snap(y - 96 + Math.sin(now / 260) * 8))

    this.trailTimer -= delta
    if (Math.abs(body.velocity.x) > WALK_SPEED + 60 && this.trailTimer <= 0) {
      this.trailTimer = 60
      const ghosts = [
        this.add.image(x, y, `player-${pose}`).setOrigin(0.5, 1),
        this.add.image(this.headView.x, this.headView.y, 'player-head'),
      ]
      for (const ghost of ghosts) ghost.setScale(DOT).setFlipX(this.facing < 0).setAlpha(0.3).setDepth(2)
      this.tweens.add({ targets: ghosts, alpha: 0, duration: 180, onComplete: () => ghosts.forEach((ghost) => ghost.destroy()) })
    }
  }

  /** 無敵中は虹色に点滅。終わりの2秒は点滅を遅くして知らせる */
  private tintPlayer(now: number) {
    const views = [this.bodyView, this.headView]
    if (this.invincibleMs <= 0) {
      for (const view of views) view.clearTint()
      return
    }
    const step = Math.floor(now / (this.invincibleMs < 2000 ? 200 : 70))
    const color = [0xffffff, 0xff9ac2, 0xffe27a, 0x8dffb0, 0x8fd3ff][step % 5]
    for (const view of views) view.setTint(color)
  }

  private cameraTarget() {
    const view = this.scale.gameSize.width * DOT
    if (this.inArena) {
      const target = Math.min((this.player.x + this.boss.sprite.x - view) / 2, this.player.x - 160)
      return Phaser.Math.Clamp(target, Math.min(ARENA_X, WORLD_WIDTH - view), WORLD_WIDTH - view)
    }
    // 進む方向を少し広く見せる
    const target = this.player.x - view * (this.facing > 0 ? 0.36 : 0.5)
    if (this.under) return Phaser.Math.Clamp(target, SUBWAY.from * TILE, (SUBWAY.to + 1) * TILE - view)
    return Phaser.Math.Clamp(target, 0, WORLD_WIDTH - view)
  }

  private updateCamera(delta: number) {
    this.cameraX += (this.cameraTarget() - this.cameraX) * (1 - Math.exp(-delta / 120))
    this.cameras.main.setScroll(Math.round(this.cameraX / DOT) * DOT, this.under ? VIEW_HEIGHT : 0)
  }

  /** 開発中の動作確認用 */
  debugState() {
    const list = (group: Phaser.Physics.Arcade.Group) => (group.getChildren() as Sprite[]).map(({ x, y }) => ({ x, y }))
    return {
      under: this.under, guarded: this.guarded, photo: this.photo.blocking,
      x: this.player.x, y: this.player.y, inArena: this.inArena, bossHp: this.boss.hp, bossState: this.boss.state,
      pattern: this.boss.pattern, held: this.held, phps: this.phps, stats: { ...this.stats, combos: [...this.stats.combos] }, finished: this.finished,
      grounded: (this.player.body as Body).blocked.down, letters: this.letters, elapsedMs: this.elapsedMs,
      items: list(this.boss.items), vims: list(this.boss.vims), taxis: list(this.taxis),
      enemies: this.enemies.map((e) => ({ kind: e.kind, mode: e.mode, x: e.sprite.x, y: e.sprite.y })),
      maxHp: BOSS_HP,
    }
  }
}
