import Phaser from 'phaser'
import { GameScene, VIEW_HEIGHT, VIEW_MAX, VIEW_MIN, type Callbacks, type Mode } from './GameScene.ts'
import { DOT } from './art/draw.ts'
import { loadGameFont } from './art/fonts.ts'

const size = (el: HTMLElement) => ({
  width: Math.round(
    Phaser.Math.Clamp((VIEW_HEIGHT * el.clientWidth) / Math.max(1, el.clientHeight), VIEW_MIN, VIEW_MAX) / DOT),
  height: VIEW_HEIGHT / DOT,
})

export function startGame(parent: HTMLElement, callbacks: Callbacks, mode: Mode) {
  let stop = () => {}
  let cancelled = false
  void loadGameFont().catch(() => {}).then(() => {
    if (!cancelled) stop = launch(parent, callbacks, mode)
  })
  return () => {
    cancelled = true
    stop()
  }
}

function launch(parent: HTMLElement, callbacks: Callbacks, mode: Mode) {
  const fromBoss = import.meta.env.DEV && new URLSearchParams(location.search).has('boss')
  const scene = new GameScene(callbacks, mode === 'game' && fromBoss ? 'boss' : mode)
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: '#16275c',
    banner: false,
    pixelArt: true,
    audio: { noAudio: true },
    input: { keyboard: false, mouse: false, touch: false },
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, ...size(parent) },
    physics: { default: 'arcade', arcade: { gravity: { x: 0, y: 2400 }, tileBias: 32 } },
    scene,
  })
  const observer = new ResizeObserver(() => {
    const { width, height } = size(parent)
    if (game.isBooted) game.scale.setGameSize(width, height)
  })
  observer.observe(parent)
  if (import.meta.env.DEV) Object.assign(window, { __scene: scene, __game: game })
  return () => {
    observer.disconnect()
    game.destroy(true)
  }
}
