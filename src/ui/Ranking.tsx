import { useEffect, useState, type CSSProperties } from 'react'
import { fetchRanking } from '../api.ts'
import type { RankingRow, Standing } from '../shared/score.ts'
import { formatPercent, percentOf } from '../shared/standing.ts'
import { ShareLink } from './ShareLink.tsx'

export function Ranking({ onStart, onTitle }: { onStart: () => void; onTitle: () => void }) {
  const [data, setData] = useState<{ scores: RankingRow[]; me: Standing | null }>()
  const [error, setError] = useState('')
  useEffect(() => {
    fetchRanking().then(setData, (e: Error) => setError(e.message))
  }, [])

  return (
    <main className="screen">
      <section className="window ranking">
        <h2>ランキング</h2>
        {error && <p className="error" role="alert">{error}</p>}
        {!data && !error && <p>読み込み中</p>}
        {data?.scores.length === 0 && <p>まだ登録なし。最初の1人になるチャンス</p>}
        {data && data.scores.length > 0 && (
          <div className="ranking-body">
            {data.me && <Pyramid me={data.me} />}
            <div className="list">
              <table>
                <thead><tr><th>順位</th><th>名前</th><th>期</th><th>ダメージ</th><th>スコア</th></tr></thead>
                <tbody>
                  {data.scores.map((row) => (
                    <tr key={row.id} className={row.id === data.me?.id ? 'me' : ''}>
                      <td>{row.rank}</td><td>{row.name}</td><td>{row.ki ? `${row.ki}期` : '-'}</td>
                      <td>{row.hits}</td>
                      <td>{row.score.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        <div className="buttons">
          <button className="primary" onClick={onStart}>遊ぶ</button>
          {data?.me && <ShareLink score={data.me.score} me={data.me} />}
          <button onClick={onTitle}>タイトルへ</button>
        </div>
      </section>
    </main>
  )
}

const TIERS = [1, 5, 10, 20, 30, 50, 100]
/** この順位率までは王冠つき */
const CROWN = 5

/** 下から矢印が駆け上がり、自分の位置で止まる */
export function Pyramid({ me }: { me: Standing }) {
  const goal = percentOf(me)
  // 人数が少ないうちも、1位は必ず頂上
  const tier = me.rank === 1 ? 0 : TIERS.findIndex((limit) => goal <= limit)
  const [step, setStep] = useState(TIERS.length - 1)
  const arrived = step === tier

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return setStep(tier)
    if (step === tier) return
    const timer = setTimeout(() => setStep(step - 1), step === TIERS.length - 1 ? 600 : 190)
    return () => clearTimeout(timer)
  }, [step, tier])

  return (
    <div className="pyramid" style={{ '--step': step } as CSSProperties}>
      <ol>
        {TIERS.map((limit, i) => (
          <li key={limit} className={i === step ? 'on' : i > step ? 'passed' : ''} style={{ '--i': i } as CSSProperties}>
            <span>{limit <= CROWN && <Crown />}{limit}%</span>
          </li>
        ))}
      </ol>
      <div className={arrived ? 'arrow arrived' : 'arrow'} aria-hidden="true">▶</div>
      <p className="standing" aria-live="polite">
        {arrived
          ? <>{me.rank === 1 ? <><b>1</b>位</> : <>上位 <b>{formatPercent(goal)}</b>%</>}<small>{me.total.toLocaleString()}人中 {me.rank.toLocaleString()}位</small></>
          : <>上位 <b>{TIERS[step]}</b>%<small>集計中</small></>}
      </p>
    </div>
  )
}

const CROWN_DOTS = ['#..#..#', '##.#.##', '#######', '#######']
function Crown() {
  return (
    <svg className="crown" viewBox="0 0 7 4" role="img" aria-label="王冠" shapeRendering="crispEdges">
      {CROWN_DOTS.flatMap((line, y) => [...line].map((dot, x) => dot === '#' && <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" />))}
    </svg>
  )
}
