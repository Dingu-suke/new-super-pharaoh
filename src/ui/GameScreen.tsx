import { useEffect, useRef, useState } from 'react'
import { INITIAL_HUD, type Callbacks } from '../game/GameScene.ts'
import { listenKeyboard } from '../game/controls.ts'
import { isMuted, setMuted, startMusic } from '../game/sound.ts'
import { startGame } from '../game/start.ts'
import { BOSS_HP, LETTERS, SUBWAY } from '../shared/level.ts'
import { Controls } from './Controls.tsx'
import { TouchLayer } from './TouchLayer.tsx'

const THROW_NAMES = { vscode: 'VS Code', vim: 'Vim', php: 'php' }

type Props = Omit<Callbacks, 'onHud'> & { onQuit: () => void }

export function GameScreen({ onClear, onGameOver, onQuit }: Props) {
  const stage = useRef<HTMLDivElement>(null)
  const music = useRef<ReturnType<typeof startMusic>>(null)
  const [hud, setHud] = useState(INITIAL_HUD)
  const game = useRef<ReturnType<typeof startGame>>(null)
  /** 操作ガイドを開いている間は、時間も敵も曲も止める */
  const [paused, setPaused] = useState(false)
  const [mute, setMute] = useState(isMuted)

  useEffect(() => {
    music.current = startMusic()
    game.current = startGame(stage.current!, { onHud: setHud, onClear, onGameOver })
    return () => {
      game.current?.stop()
      music.current?.stop()
    }
  }, [onClear, onGameOver])

  useEffect(() => {
    game.current?.setPaused(paused)
    music.current?.setPaused(paused)
    if (!paused) return listenKeyboard()
  }, [paused])

  const inBoss = hud.bossHp !== null
  // ひさじゅの体力が減るほど曲も速くなる
  const rush = 1 + (BOSS_HP - Math.ceil(hud.bossHp ?? BOSS_HP)) * 0.03
  const song = inBoss ? 'boss' : hud.place === SUBWAY.name ? 'subway' : 'street'
  useEffect(() => music.current?.change(song, rush), [song, rush])

  const seconds = Math.floor(hud.remainingMs / 100) / 10
  const canThrow = inBoss && (hud.held !== null || hud.phps > 0)

  return (
    <main className="play">
      <div className="stage">
        <div className="canvas" ref={stage} />
        <div className="hud">
          <span className="letters" aria-label={`集めた文字 ${hud.letters}`}>
            {LETTERS.map(({ char }) => <i key={char} className={hud.letters.includes(char) ? 'on' : ''}>{char}</i>)}
            {hud.phps > 0 && <b aria-label={`PHP ${hud.phps}個`}>php×{hud.phps}</b>}
            {hud.invincibleMs > 0 && <b className="invincible">無敵 {Math.ceil(hud.invincibleMs / 1000)}</b>}
            {hud.guarded && <b className="guarded">シュー</b>}
            <span className="hits">ダメージ {hud.hits}</span>
          </span>
          <span className={seconds < 10 ? 'time danger' : 'time'}>{seconds.toFixed(1)}</span>
          <span className="tools">
            <button onClick={(e) => { setMuted(!mute); setMute(!mute); e.currentTarget.blur() }}>
              {mute ? '音なし' : '音あり'}
            </button>
            <Controls onToggle={setPaused} />
            <button onClick={onQuit}>やめる</button>
          </span>
        </div>
        {hud.bossHp !== null && (
          <div className="boss" aria-label={`ひさじゅ 残り ${hud.bossHp}`}>
            ひさじゅ
            {Array.from({ length: BOSS_HP }, (_, i) => <i key={i} className={hud.bossHp! >= i + 1 ? 'on' : hud.bossHp! > i ? 'half' : ''} />)}
          </div>
        )}
        {!inBoss && <p className="place" key={hud.place}>{hud.place}</p>}
        {hud.onPipe && <p className="key-hint">↓ か S キーで入る</p>}
        {canThrow && <p className="key-hint">E キーで {THROW_NAMES[hud.held ?? 'php']} を{hud.discarding ? '捨てる' : '投げる'}{hud.held === 'vim' && !hud.discarding && '(後ろを向くと捨てる)'}</p>}
      </div>
      <TouchLayer canThrow={canThrow} discarding={hud.discarding} onPipe={hud.onPipe} />
    </main>
  )
}
