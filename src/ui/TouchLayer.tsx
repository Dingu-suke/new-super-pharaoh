import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { consume, controls, press, releaseJump } from '../game/controls.ts'

/** この距離(px)動かすと移動開始 */
const DEAD_ZONE = 10
/** 基準点が指を追いかける距離。逆向きへの切り返しを速くするため短め */
const STICK_RANGE = 34
const DIVE_SWIPE = 38

/**
 * ボタンを狙わなくてよい操作。
 * 画面の左側: なぞった方向へ移動 / 右側: タップでジャンプ、下へはらうと急降下
 */
export function TouchLayer({ canThrow, discarding, onPipe, guides }: { canThrow: boolean; discarding: boolean; onPipe: boolean; guides: boolean }) {
  const stick = useRef<{ id: number; origin: number } | null>(null)
  const jump = useRef<{ id: number; y: number } | null>(null)
  const [knob, setKnob] = useState<{ x: number; y: number; dir: number } | null>(null)
  const [used, setUsed] = useState({ move: false, jump: false })
  useEffect(() => () => { controls.move = 0; releaseJump() }, [])

  const down = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    if (e.clientX < window.innerWidth / 2) {
      stick.current = { id: e.pointerId, origin: e.clientX }
      setKnob({ x: e.clientX, y: e.clientY, dir: 0 })
    } else {
      jump.current = { id: e.pointerId, y: e.clientY }
      press('jump')
      setUsed((u) => (u.jump ? u : { ...u, jump: true }))
    }
  }
  const move = (e: PointerEvent) => {
    if (stick.current?.id === e.pointerId) {
      const s = stick.current
      s.origin = Math.min(e.clientX + STICK_RANGE, Math.max(e.clientX - STICK_RANGE, s.origin))
      const dx = e.clientX - s.origin
      const dir = Math.abs(dx) < DEAD_ZONE ? 0 : Math.sign(dx)
      controls.move = dir
      setKnob((k) => k && (k.dir === dir ? k : { ...k, dir }))
      if (dir) setUsed((u) => (u.move ? u : { ...u, move: true }))
    }
    if (jump.current?.id === e.pointerId && e.clientY - jump.current.y > DIVE_SWIPE) {
      jump.current.y = Infinity
      consume('jump')
      releaseJump()
      press('dive')
    }
  }
  const up = (e: PointerEvent) => {
    if (stick.current?.id === e.pointerId) {
      stick.current = null
      controls.move = 0
      setKnob(null)
    }
    if (jump.current?.id === e.pointerId) {
      jump.current = null
      releaseJump()
    }
  }

  return (
    <div className="touch">
      <div className="zone" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={(e) => e.preventDefault()}>
        {guides && !used.move && <p className="guide left">◀ なぞって移動 ▶</p>}
        {guides && !used.jump && <p className="guide right">タップでジャンプ<br />下へはらって急降下</p>}
        {knob && (
          <div className="stick" style={{ left: knob.x, top: knob.y }}>
            <span className={knob.dir < 0 ? 'on' : ''}>◀</span><span className={knob.dir > 0 ? 'on' : ''}>▶</span>
          </div>
        )}
      </div>
      {onPipe && <button className="throw enter" onPointerDown={() => press('dive')}>↓ 入る</button>}
      {canThrow && <button className="throw" onPointerDown={() => press('throw')}>{discarding ? '捨てる' : '投げる'}</button>}
    </div>
  )
}
