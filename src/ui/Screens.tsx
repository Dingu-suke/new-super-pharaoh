import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { fetchStanding, submitScore } from '../api.ts'
import { drawTitle } from '../game/art/title.ts'
import { KI_MAX, NAME_MAX, parseKi, parseName, scoreOf, type Standing, type Stats } from '../shared/score.ts'
import { Pyramid } from './Ranking.tsx'
import { ShareBeforeRegister } from './ShareLink.tsx'

export function Title({ onStart, onGuide, onRanking }: { onStart: () => void; onGuide: () => void; onRanking: () => void }) {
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
          <button onClick={onGuide}>操作ガイド</button>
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

type ResultProps = {
  stats: Stats
  playId: Promise<string | null>
  onRetry: () => void
  onRegistered: () => void
  onTitle: () => void
}

/** 内訳を見せたあと、自動で順位の画面に切り替わる */
export function Result(props: ResultProps) {
  const [showPlace, setShowPlace] = useState(false)
  /** 取得中は undefined、取得できなければ null */
  const [me, setMe] = useState<Standing | null>()
  const { playId, stats } = props
  useEffect(() => {
    let current = true
    fetchStanding(playId, stats).then((standing) => { if (current) setMe(standing) }, () => { if (current) setMe(null) })
    return () => { current = false }
  }, [playId, stats])
  const next = useCallback(() => setShowPlace(true), [])
  return showPlace ? <ResultPlace {...props} score={scoreOf(stats).total} me={me} /> : <Breakdown stats={stats} onNext={next} />
}

/** 1行ずつ出る間隔。style.css の animation-delay と同じ */
const ROW_MS = 400
/** スコアが出てから切り替わるまで */
const READ_MS = 2500

/** 何が点数になっているかは、あえて「ボーナスポイント」にまとめて伏せる */
function Breakdown({ stats, onNext }: { stats: Stats; onNext: () => void }) {
  const { time, bonus, complete, finish, penalty, total } = scoreOf(stats)
  const seconds = (Math.floor(stats.remainingMs / 10) / 100).toFixed(2)
  // 残り時間・ボーナス・ダメージ・スコアの4行に、特別な行が加わる
  const rows = 4 + Number(complete) + Number(finish !== null)
  useEffect(() => {
    const timer = setTimeout(onNext, (rows - 1) * ROW_MS + READ_MS)
    return () => clearTimeout(timer)
  }, [rows, onNext])
  return (
    <main className="screen">
      <section className="window result">
        <h2>ひさじゅ撃破</h2>
        <dl>
          <div><dt>残り時間 {seconds}秒</dt><dd>{time.toLocaleString()}</dd></div>
          <div><dt>ボーナスポイント</dt><dd>{bonus.toLocaleString()}</dd></div>
          {complete && <div className="special"><dt>RUNTEQ コンプリート</dt><dd>★</dd></div>}
          {finish && <div className="special"><dt>残り時間 {finish.label}</dt><dd>+{finish.points.toLocaleString()}</dd></div>}
          {stats.hits > 0
            ? <div className="damage"><dt>ダメージ {stats.hits}回</dt><dd>-{penalty.toLocaleString()}</dd></div>
            : <div className="special"><dt>ノーダメージ</dt><dd>★</dd></div>}
          <div className="total"><dt>スコア</dt><dd>{total.toLocaleString()}</dd></div>
        </dl>
        <button onClick={onNext}>次へ</button>
      </section>
    </main>
  )
}

function ResultPlace({ stats, playId, score, me, onRetry, onRegistered, onTitle }: ResultProps & { score: number; me: Standing | null | undefined }) {
  const [open, setOpen] = useState(false)
  return (
    <main className="screen">
      <section className="window place-result">
        {me && <Pyramid me={me} />}
        {me === undefined && <p>順位を集計中</p>}
        {me === null && <p className="error" role="alert">通信できず、順位は不明</p>}
        <div className="place-side">
          <p className="place-score">スコア <b>{score.toLocaleString()}</b></p>
          {open
            ? <RegisterForm stats={stats} playId={playId} onRegistered={onRegistered} />
            : (
              <div className="buttons">
                <button className="primary" onClick={() => setOpen(true)}>ランキングに登録</button>
                <ShareBeforeRegister score={score} me={me ?? null} onRegister={() => setOpen(true)} />
                <button onClick={onRetry}>もう一度</button>
                <button onClick={onTitle}>タイトルへ</button>
              </div>
            )}
        </div>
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
      {error ? <p className="error" role="alert">{error}</p> : <p>同じ名前と期は、高いほうのスコアを残す</p>}
    </form>
  )
}
