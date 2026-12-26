import { Hono } from 'hono'
import { parseKi, parseName, parseStats, playedMs, scoreOf, type RankingRow, type Standing } from '../src/shared/score.ts'

type Env = { Bindings: { DB: D1Database } }

const PLAY_EXPIRES_MS = 60 * 60 * 1000
/** 通信の遅れなどで開始時刻がずれる分の許容 */
const CLOCK_TOLERANCE_MS = 2000
const RANKING_SIZE = 100

const app = new Hono<Env>()

app.post('/api/plays', async (c) => {
  const id = crypto.randomUUID()
  await c.env.DB.prepare('INSERT INTO plays (id, started_at) VALUES (?, ?)').bind(id, Date.now()).run()
  return c.json({ id }, 201)
})

const findStanding = (db: D1Database, id: number) =>
  db.prepare(
    `SELECT me.id, me.score,
       (SELECT COUNT(*) FROM scores WHERE score > me.score) + 1 AS rank,
       (SELECT COUNT(*) FROM scores) AS total
     FROM scores AS me WHERE me.id = ?`,
  ).bind(id).first<Standing>()

app.get('/api/scores', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT id, name, ki, score, json_extract(stats, '$.hits') AS hits, RANK() OVER (ORDER BY score DESC) AS rank
     FROM scores ORDER BY score DESC, id ASC LIMIT ?`,
  ).bind(RANKING_SIZE).all<RankingRow>()
  const id = Number(c.req.query('me'))
  const me = Number.isInteger(id) && id > 0 ? await findStanding(c.env.DB, id) : null
  return c.json({ scores: results, me })
})

/** 登録する前に、登録した場合の順位を返す。total は自分を含む人数 */
app.get('/api/standing', async (c) => {
  const score = Number(c.req.query('score') || NaN)
  if (!Number.isSafeInteger(score) || score < 0) return c.json({ error: 'スコアが正しくない' }, 400)
  const standing = await c.env.DB.prepare(
    `SELECT ? AS score, (SELECT COUNT(*) FROM scores WHERE score > ?) + 1 AS rank, (SELECT COUNT(*) FROM scores) + 1 AS total`,
  ).bind(score, score).first<Standing>()
  return c.json(standing)
})

app.post('/api/scores', async (c) => {
  const body = await c.req.json<Record<string, unknown>>().catch(() => null)
  const name = parseName(body?.name)
  const ki = parseKi(body?.ki)
  const stats = parseStats(body?.stats)
  const playId = body?.playId
  if (!name || ki === undefined) return c.json({ error: '名前か期の入力が正しくない' }, 400)
  if (!stats || typeof playId !== 'string') return c.json({ error: 'スコアが正しくない' }, 400)

  const play = await c.env.DB.prepare('SELECT started_at FROM plays WHERE id = ?')
    .bind(playId).first<{ started_at: number }>()
  const now = Date.now()
  if (!play || now - play.started_at > PLAY_EXPIRES_MS) {
    return c.json({ error: 'プレイの有効期限切れ' }, 400)
  }
  if (now - play.started_at + CLOCK_TOLERANCE_MS < playedMs(stats)) {
    return c.json({ error: 'スコアが正しくない' }, 400)
  }

  const score = scoreOf(stats).total
  const saved = await c.env.DB.prepare(
    `INSERT INTO scores (play_id, name, ki, score, remaining_ms, stats, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (play_id) DO NOTHING RETURNING id`,
  ).bind(playId, name, ki, score, stats.remainingMs, JSON.stringify(stats), now).first<{ id: number }>()
  if (!saved) return c.json({ error: 'このプレイは登録済み' }, 409)

  return c.json({ id: saved.id }, 201)
})

app.all('/api/*', (c) => c.json({ error: 'Not Found' }, 404))

app.onError((error, c) => {
  console.error(error)
  return c.json({ error: 'サーバーエラー' }, 500)
})

export default app
