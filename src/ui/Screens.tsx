import { useEffect, useRef, useState, type FormEvent } from 'react'
import { submitScore } from '../api.ts'
import { drawTitle } from '../game/art/title.ts'
import { KI_MAX, NAME_MAX, parseKi, parseName, scoreOf, type Stats } from '../shared/score.ts'

export function Title({ onStart, onRanking }: { onStart: () => void; onRanking: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const draw = () => { if (canvas.current) void drawTitle(canvas.current) }
    draw()
    window.addEventListener('resize', draw)
    return () => window.removeEventListener('resize', draw)
  }, [])
  return (
    <main className="title">
      <canvas ref={canvas} aria-hidden="true" />
      <h1><small>NEW</small>スーパーファラオ</h1>
      <div className="menu">
        <p>渋谷の街がVimに乗っ取られた。<br />宇田川町のビルへ向かい、<span>VS Codeでひさじゅを倒せ。</span></p>
        <div className="buttons">
          <button className="primary" onClick={onStart}>はじめる</button>
          <button onClick={onRanking}>ランキング</button>
        </div>
        <dl className="keys">
          <div><dt>移動</dt><dd>A D</dd></div>
          <div><dt>ジャンプ</dt><dd>W / Space</dd></div>
          <div><dt>急降下</dt><dd>空中で S</dd></div>
          <div><dt>投げる</dt><dd>E</dd></div>
        </dl>
      </div>
    </main>
  )
}

export function GameOver({ onRetry, onTitle }: { onRetry: () => void; onTitle: () => void }) {
  return (
    <main className="screen">
      <section className="window">
        <h2>タイムアップ</h2>
        <p>ひさじゅを倒しきれず</p>
        <div className="buttons">
          <button className="primary" onClick={onRetry}>もう一度</button>
          <button onClick={onTitle}>タイトルへ</button>
        </div>
      </section>
    </main>
  )
}

/** 何が点数になっているかは、あえて「ボーナスポイント」にまとめて伏せる */
export function Result({ stats, playId, onRetry, onRegistered, onTitle }: {
  stats: Stats
  playId: Promise<string | null>
  onRetry: () => void
  onRegistered: () => void
  onTitle: () => void
}) {
  const [open, setOpen] = useState(false)
  const { time, bonus, complete, multiplier, penalty, total } = scoreOf(stats)
  const seconds = (Math.floor(stats.remainingMs / 10) / 100).toFixed(2)
  return (
    <main className="screen">
      <section className="window result">
        <h2>ひさじゅ撃破</h2>
        <dl>
          <div><dt>残り時間 {seconds}秒</dt><dd>{time.toLocaleString()}</dd></div>
          <div><dt>ボーナスポイント</dt><dd>{bonus.toLocaleString()}</dd></div>
          {complete && <div className="special"><dt>RUNTEQ コンプリート</dt><dd>★</dd></div>}
          {multiplier && <div className="special"><dt>残り時間 {multiplier.label}</dt><dd>×{multiplier.rate}</dd></div>}
          {stats.hits > 0 && <div className="damage"><dt>ダメージ {stats.hits}回</dt><dd>-{penalty.toLocaleString()}</dd></div>}
          {stats.hits === 0 && <div className="special"><dt>ノーダメージ</dt><dd>★</dd></div>}
          <div className="total"><dt>スコア</dt><dd>{total.toLocaleString()}</dd></div>
        </dl>
        {open
          ? <RegisterForm stats={stats} playId={playId} onRegistered={onRegistered} />
          : (
            <div className="buttons">
              <button className="primary" onClick={() => setOpen(true)}>ランキングに登録</button>
              <button onClick={onRetry}>もう一度</button>
              <button onClick={onTitle}>タイトルへ</button>
            </div>
          )}
      </section>
    </main>
  )
}

function RegisterForm({ stats, playId, onRegistered }: {
  stats: Stats; playId: Promise<string | null>; onRegistered: () => void
}) {
  const [name, setName] = useState(() => localStorage.getItem('name') ?? '')
  const [ki, setKi] = useState(() => localStorage.getItem('ki') ?? '')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const validName = parseName(name)
    const validKi = parseKi(ki === '' ? null : Number(ki))
    if (!validName) return setError(`名前は1〜${NAME_MAX}文字`)
    if (validKi === undefined) return setError(`期は1〜${KI_MAX}の数字`)
    setSending(true)
    setError('')
    try {
      const id = await playId
      if (!id) throw new Error('開始時の通信に失敗したため登録不可')
      await submitScore({ playId: id, name: validName, ki: validKi, stats })
      localStorage.setItem('name', validName)
      localStorage.setItem('ki', ki)
      onRegistered()
    } catch (e) {
      setError((e as Error).message)
      setSending(false)
    }
  }

  return (
    <form className="register" onSubmit={submit}>
      <label>名前<input value={name} onChange={(e) => setName(e.target.value)} autoFocus autoComplete="off" /></label>
      <label className="ki">
        期
        <input value={ki} onChange={(e) => setKi(e.target.value)} inputMode="numeric" placeholder="なし" autoComplete="off" />
      </label>
      <button className="primary" disabled={sending}>{sending ? '登録中' : '登録'}</button>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  )
}
