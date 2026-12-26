import { useEffect, useRef, useState } from 'react'
import { INITIAL_HUD, type Callbacks, type Mode } from '../game/GameScene.ts'
import { listenKeyboard } from '../game/controls.ts'
import { isMuted, setMuted, startMusic } from '../game/sound.ts'
import { startGame } from '../game/start.ts'
import { BOSS_HP, LETTERS, SUBWAY } from '../shared/level.ts'
import { TouchLayer } from './TouchLayer.tsx'

const THROW_NAMES = { vscode: 'VS Code', vim: 'Vim', php: 'php' }

/** 操作ガイドの表示。上に空中、下に地上の操作 */
const GUIDE = {
  top: [
    { name: 'ジャンプ', keys: 'Space(長く押すと高い)', touch: '右側をタップ(長く押すと高い)' },
    { name: '大ジャンプ', keys: '敵を踏むときに Space', touch: '敵を踏むときに右側をタップ' },
    { name: '急降下', keys: '空中で S', touch: '空中で右側を下へはらう' },
  ],
  bottom: [
    { name: '移動', keys: 'A D', touch: '左側をなぞる' },
    { name: '段から降りる', keys: '段の上で S', touch: '段の上で右側を下へはらう' },
    { name: '投げる', keys: 'E(ボス戦)', touch: '「投げる」ボタン(ボス戦)' },
  ],
}

type Props = Omit<Callbacks, 'onHud'> & { mode: Mode; onQuit: () => void }

export function GameScreen({ mode, onClear, onGameOver, onQuit }: Props) {
  const stage = useRef<HTMLDivElement>(null)
  const music = useRef<ReturnType<typeof startMusic>>(null)
  const [hud, setHud] = useState(INITIAL_HUD)
  const [mute, setMute] = useState(isMuted)

  useEffect(() => {
    const stopKeyboard = listenKeyboard()
    music.current = startMusic()
    const stopGame = startGame(stage.current!, { onHud: setHud, onClear, onGameOver }, mode)
    return () => {
      stopGame()
      music.current?.stop()
      stopKeyboard()
    }
  }, [mode, onClear, onGameOver])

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
          {mode === 'guide' ? <span /> : (
            <span className="letters" aria-label={`集めた文字 ${hud.letters}`}>
              {LETTERS.map(({ char }) => <i key={char} className={hud.letters.includes(char) ? 'on' : ''}>{char}</i>)}
              {hud.phps > 0 && <b aria-label={`PHP ${hud.phps}個`}>php×{hud.phps}</b>}
              {hud.invincibleMs > 0 && <b className="invincible">無敵 {Math.ceil(hud.invincibleMs / 1000)}</b>}
              {hud.guarded && <b className="guarded">シュー</b>}
              <span className="hits">ダメージ {hud.hits}</span>
            </span>
          )}
          {mode === 'guide' ? <span className="heading">操作ガイド</span> : <span className={seconds < 10 ? 'time danger' : 'time'}>{seconds.toFixed(1)}</span>}
          <span className="tools">
            <button onClick={(e) => { setMuted(!mute); setMute(!mute); e.currentTarget.blur() }}>
              {mute ? '音なし' : '音あり'}
            </button>
            <button onClick={onQuit}>{mode === 'guide' ? 'タイトルへ' : 'やめる'}</button>
          </span>
        </div>
        {hud.bossHp !== null && (
          <div className="boss" aria-label={`ひさじゅ 残り ${hud.bossHp}`}>
            ひさじゅ
            {Array.from({ length: BOSS_HP }, (_, i) => <i key={i} className={hud.bossHp! >= i + 1 ? 'on' : hud.bossHp! > i ? 'half' : ''} />)}
          </div>
        )}
        {!inBoss && mode !== 'guide' && <p className="place" key={hud.place}>{hud.place}</p>}
        {mode === 'guide' && (['top', 'bottom'] as const).map((side) => (
          <dl key={side} className={`controls ${side}`}>
            {GUIDE[side].map(({ name, keys, touch }) => (
              <div key={name}><dt>{name}</dt><dd className="for-keys">{keys}</dd><dd className="for-touch">{touch}</dd></div>
            ))}
          </dl>
        ))}
        {hud.onPipe && <p className="key-hint">↓ か S キーで入る</p>}
        {canThrow && <p className="key-hint">E キーで {THROW_NAMES[hud.held ?? 'php']} を{hud.discarding ? '捨てる' : '投げる'}{hud.held === 'vim' && !hud.discarding && '(後ろを向くと捨てる)'}</p>}
      </div>
      <TouchLayer canThrow={canThrow} discarding={hud.discarding} onPipe={hud.onPipe} guides={mode !== 'guide'} />
    </main>
  )
}
