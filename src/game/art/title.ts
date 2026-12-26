import { DOT, type TextureHost } from './draw.ts'
import { loadFaces } from '../characters.ts'
import { loadGameFont } from './fonts.ts'
import { createItems } from './items.ts'
import { BOSS_HEAD, PLAYER_HEAD, createFace, createPeople } from './people.ts'
import { createBackdrop } from './scenery.ts'

type Art = Map<string, HTMLCanvasElement>

/** 一枚絵に使う部品をまとめて用意 */
export async function loadArt() {
  await loadGameFont().catch(() => {})
  const art: Art = new Map()
  const host: TextureHost = {
    textures: { exists: (key) => art.has(key), addCanvas: (key, image) => art.set(key, image) },
  }
  createBackdrop(host)
  for (const [key, image] of await loadFaces()) createFace(host, key, image)
  createPeople(host)
  createItems(host)
  return art
}

/** 部品を置く関数を作る。x は中央、bottom は下端(どちらもドット単位) */
export const stamper = (c: CanvasRenderingContext2D, art: Art) =>
  (key: string, x: number, bottom: number, flip = false, angle = 0) => {
    const image = art.get(key)!
    c.save()
    c.translate(Math.round(x), Math.round(bottom - image.height / 2))
    c.scale(flip ? -1 : 1, 1)
    c.rotate(angle)
    c.drawImage(image, -Math.floor(image.width / 2), -Math.floor(image.height / 2))
    c.restore()
  }

/** タイトル画面の一枚絵。ゲーム内と同じ絵を、画面の縦横比に合わせて配置 */
export async function drawTitle(canvas: HTMLCanvasElement) {
  const art = await loadArt()
  const { innerWidth, innerHeight } = window
  const portrait = innerWidth < innerHeight
  const short = innerHeight < 500
  canvas.height = portrait ? Math.round((250 * innerHeight) / innerWidth) : 384
  canvas.width = portrait ? 250 : Math.round((384 * innerWidth) / innerHeight)
  const c = canvas.getContext('2d')!
  const { width: W, height: H } = canvas
  const ground = portrait ? Math.round(H * 0.64) : short ? H - 70 : H - 136
  c.imageSmoothingEnabled = false
  const put = stamper(c, art)
  c.fillStyle = c.createPattern(art.get('sky')!, 'repeat')!
  c.fillRect(0, 0, W, H)
  for (let x = 0; x < W + 256; x += 512) {
    put('skyline-far', x, ground)
    put('skyline-near', x + 90, ground)
  }
  put('screen-a', W * 0.5 - 214, ground + 84)
  put('screen-b', W * 0.5 + 200, ground + 84)
  put('round-tower', W * 0.5 - 6, ground + 90)
  put('vision-a1', W * 0.5 - 214, ground + 84 - 295 + 21 + 99)
  put('vision-b0', W * 0.5 + 200, ground + 84 - 305 + 21 + 99)
  const tiles = art.get('tiles')!
  for (let x = 0; x < W; x += 32) {
    c.drawImage(tiles, 160, 0, 32, 32, x, ground, 32, 32)
    for (let y = ground + 32; y < H; y += 32) c.drawImage(tiles, 32, 0, 32, 32, x, y, 32, 32)
  }
  const px = W * 0.5 - (portrait ? 78 : short ? W * 0.5 - 90 : 140)
  const bx = W * 0.5 + (portrait ? 62 : short ? W * 0.5 - 100 : 130)
  const vims = short ? [] : portrait ? [64, 100] : [64, 104, 144]
  put('player-run1', px, ground)
  put('player-head', px + (PLAYER_HEAD.x + 8) / DOT, ground + PLAYER_HEAD.y / DOT + 16)
  put('vscode', px + 2, ground - 74, false, 0.2)
  put('boss-fire', bx, ground)
  put('boss-head-open', bx + (BOSS_HEAD.x - 34) / DOT, ground + (BOSS_HEAD.y + 12) / DOT + 33)
  for (const [i, x] of vims.entries()) put('vim', bx - x, ground - 34 - (i % 2) * 10, false, i * 0.6)
}
