// キーボードとタッチの入力をまとめる場所
const BUFFER_MS = 130

export const controls = {
  /** -1: 左 / 0: 止まる / 1: 右 */
  move: 0,
  jumpHeld: false,
}
const pressedAt = { jump: -Infinity, throw: -Infinity, dive: -Infinity }
type Action = keyof typeof pressedAt

export function press(action: Action) {
  pressedAt[action] = performance.now()
  if (action === 'jump') controls.jumpHeld = true
}
export const releaseJump = () => { controls.jumpHeld = false }

/** 少し早く押しても受け付ける(先行入力) */
export const isBuffered = (action: Action, withinMs = BUFFER_MS) => performance.now() - pressedAt[action] < withinMs
export const consume = (action: Action) => { pressedAt[action] = -Infinity }

export function resetControls() {
  controls.move = 0
  controls.jumpHeld = false
  consume('jump'); consume('throw'); consume('dive')
}

// WASD と矢印のほか、Vim 使い向けに hjkl も対応
const LEFT = ['KeyA', 'ArrowLeft', 'KeyH']
const RIGHT = ['KeyD', 'ArrowRight', 'KeyL']
const JUMP = ['KeyW', 'ArrowUp', 'Space', 'KeyK']
const DIVE = ['KeyS', 'ArrowDown', 'KeyJ']
const THROW = ['KeyE', 'KeyX', 'Enter']
const ALL = [...LEFT, ...RIGHT, ...JUMP, ...DIVE, ...THROW]

export function listenKeyboard() {
  /** 押している方向キー。最後に押したほうを優先 */
  let held: string[] = []
  const updateMove = () => {
    const last = held[held.length - 1]
    controls.move = !last ? 0 : LEFT.includes(last) ? -1 : 1
  }
  const down = (e: KeyboardEvent) => {
    if (!ALL.includes(e.code) || e.metaKey || e.ctrlKey || e.altKey) return
    e.preventDefault()
    if (e.repeat) return
    if (LEFT.includes(e.code) || RIGHT.includes(e.code)) {
      held = [...held.filter((code) => code !== e.code), e.code]
      updateMove()
    } else if (JUMP.includes(e.code)) press('jump')
    else press(DIVE.includes(e.code) ? 'dive' : 'throw')
  }
  const up = (e: KeyboardEvent) => {
    if (JUMP.includes(e.code)) releaseJump()
    if (!held.includes(e.code)) return
    held = held.filter((code) => code !== e.code)
    updateMove()
  }
  const blur = () => { held = []; resetControls() }
  resetControls()
  window.addEventListener('keydown', down)
  window.addEventListener('keyup', up)
  window.addEventListener('blur', blur)
  return () => {
    window.removeEventListener('keydown', down)
    window.removeEventListener('keyup', up)
    window.removeEventListener('blur', blur)
    resetControls()
  }
}
