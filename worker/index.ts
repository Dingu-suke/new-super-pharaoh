import { Hono, type Context } from 'hono'
import { parseKi, parseName, parseStats, playedMs, scoreOf, type RankingRow, type Standing, type Stats } from '../src/shared/score.ts'
import { formatNumber, placeText, rankText } from '../src/shared/standing.ts'
import { renderCard } from './card.ts'

type Env = { Bindings: { DB: D1Database; ASSETS: Fetcher } }

const PLAY_EXPIRES_MS = 60 * 60 * 1000
/** 通信の遅れなどで開始時刻がずれる分の許容 */
const CLOCK_TOLERANCE_MS = 2000
const RANKING_SIZE = 100
const SITE = 'NEW スーパーファラオ'

const app = new Hono<Env>()

app.post('/api/plays', async (c) => {
  const id = crypto.randomUUID()
  await c.env.DB.prepare('INSERT INTO plays (id, started_at) VALUES (?, ?)').bind(id, Date.now()).run()
  return c.json({ id }, 201)
})

/** 実際に遊んだ時間と矛盾する成績を拒否。問題があれば理由を返す */
async function checkPlay(db: D1Database, playId: string, stats: Stats) {
  const play = await db.prepare('SELECT started_at FROM plays WHERE id = ?').bind(playId).first<{ started_at: number }>()
  const elapsed = play ? Date.now() - play.started_at : Infinity
  if (elapsed > PLAY_EXPIRES_MS) return 'プレイの有効期限切れ'
  return elapsed + CLOCK_TOLERANCE_MS < playedMs(stats) ? 'スコアが正しくない' : null
}

/** 登録番号。未登録や不正な値は null */
function parseId(input: unknown) {
  const id = Number(input)
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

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
  const id = parseId(c.req.query('me'))
  const me = id ? await findStanding(c.env.DB, id) : null
  const share = me && await c.env.DB.prepare(
    `SELECT id AS shareId, score, rank, total FROM shares WHERE play_id = (SELECT play_id FROM scores WHERE id = ?)`,
  ).bind(id).first<Standing>()
  return c.json({ scores: results, me, share })
})

const findShare = (db: D1Database, id: string) =>
  db.prepare('SELECT id AS shareId, score, rank, total FROM shares WHERE id = ?').bind(id).first<Standing>()

/** リンクを貼ったときに画像つきで表示されるよう、index.html にタグを足して返す */
async function page(c: Context<Env>, share: Standing | null) {
  const { origin } = new URL(c.req.url)
  const title = share ? `${placeText(share)} | ${SITE}` : SITE
  const description = share
    ? `スコア ${formatNumber(share.score)}(${rankText(share)})。渋谷を駆け抜けて、ひさじゅを倒せ`
    : '渋谷の街がVimに乗っ取られた。駆け抜けて、ひさじゅを倒せ'
  const tags = {
    'og:type': 'website', 'og:site_name': SITE, 'og:title': title, 'og:description': description,
    'og:url': share ? `${origin}/s/${share.shareId}` : `${origin}/`,
    'og:image': `${origin}/og/${share?.shareId ?? 'top'}.png`,
    'og:image:width': '1200', 'og:image:height': '630', 'og:image:alt': title,
  }
  const html = [
    ...Object.entries(tags).map(([name, content]) => `<meta property="${name}" content="${content}" />`),
    `<meta name="description" content="${description}" />`,
    '<meta name="twitter:card" content="summary_large_image" />',
  ].join('\n    ')
  const res = await c.env.ASSETS.fetch(new Request(`${origin}/`))
  return new HTMLRewriter().on('head', { element: (head) => { head.append(html, { html: true }) } }).transform(res)
}

app.get('/', (c) => page(c, null))
app.get('/s/:id', async (c) => page(c, await findShare(c.env.DB, c.req.param('id'))))

app.get('/og/:file', async (c) => {
  const id = c.req.param('file').replace(/\.png$/, '')
  const share = id === 'top' ? null : await findShare(c.env.DB, id)
  if (id !== 'top' && !share) return c.notFound()
  const png = await renderCard(share)
  return c.body(png, 200, {
    'Content-Type': 'image/png',
    // 共有した記録は変わらない。トップの絵は、顔画像の差し替えなどで変わりうる
    'Cache-Control': share ? 'public, max-age=31536000, immutable' : 'public, max-age=3600',
  })
})

/** 登録する前に、登録した場合の順位を返す。total は自分を含む人数。me は自分の以前の記録で、相手には数えない */
app.get('/api/standing', async (c) => {
  const score = Number(c.req.query('score') || NaN)
  if (!Number.isSafeInteger(score) || score < 0) return c.json({ error: 'スコアが正しくない' }, 400)
  const standing = await c.env.DB.prepare(
    `SELECT ?1 AS score, (SELECT COUNT(*) FROM scores WHERE score > ?1 AND id IS NOT ?2) + 1 AS rank,
       (SELECT COUNT(*) FROM scores WHERE id IS NOT ?2) + 1 AS total`,
  ).bind(score, parseId(c.req.query('me'))).first<Standing>()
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

  const problem = await checkPlay(c.env.DB, playId, stats)
  if (problem) return c.json({ error: problem }, 400)

  const score = scoreOf(stats).total
  // 同じ名前・同じ期は1人とみなし、これまでより高いときだけ書き換える
  const saved = await c.env.DB.prepare(
    `INSERT INTO scores (play_id, name, ki, score, remaining_ms, stats, created_at)
     SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7 WHERE NOT EXISTS (SELECT 1 FROM scores WHERE play_id = ?1)
     ON CONFLICT (name, COALESCE(ki, 0)) DO UPDATE SET
       play_id = excluded.play_id, score = excluded.score, remaining_ms = excluded.remaining_ms,
       stats = excluded.stats, created_at = excluded.created_at
     WHERE excluded.score > score
     RETURNING id`,
  ).bind(playId, name, ki, score, stats.remainingMs, JSON.stringify(stats), Date.now()).first<{ id: number }>()
    ?? await c.env.DB.prepare('SELECT id FROM scores WHERE name = ? AND ki IS ?').bind(name, ki).first<{ id: number }>()
  if (!saved) return c.json({ error: 'このプレイは登録済み' }, 409)

  return c.json({ id: saved.id }, 201)
})

/** 共有ページを作り、その時点の順位を返す。同じプレイなら何度呼んでも同じ結果 */
app.post('/api/shares', async (c) => {
  const body = await c.req.json<Record<string, unknown>>().catch(() => null)
  const stats = parseStats(body?.stats)
  const playId = body?.playId
  if (!stats || typeof playId !== 'string') return c.json({ error: 'スコアが正しくない' }, 400)
  const problem = await checkPlay(c.env.DB, playId, stats)
  if (problem) return c.json({ error: problem }, 400)

  const score = scoreOf(stats).total
  const id = crypto.randomUUID().replaceAll('-', '').slice(0, 12)
  await c.env.DB.prepare(
    `INSERT INTO shares (id, play_id, score, rank, total, created_at)
     VALUES (?1, ?2, ?3, (SELECT COUNT(*) FROM scores WHERE score > ?3 AND id IS NOT ?5) + 1,
       (SELECT COUNT(*) FROM scores WHERE id IS NOT ?5) + 1, ?4)
     ON CONFLICT (play_id) DO NOTHING`,
  ).bind(id, playId, score, Date.now(), parseId(body?.me)).run()
  const share = await c.env.DB.prepare('SELECT id AS shareId, score, rank, total FROM shares WHERE play_id = ?')
    .bind(playId).first<Standing>()
  return c.json(share, 201)
})

app.all('/api/*', (c) => c.json({ error: 'Not Found' }, 404))

app.onError((error, c) => {
  console.error(error)
  return c.json({ error: 'サーバーエラー' }, 500)
})

export default app
