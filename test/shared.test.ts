import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  CHECKPOINTS, COINS, CROSSING, ENEMIES, GAPS, GROUND_ROW, LETTERS, OBSTACLES, PLATFORMS, PUFF, ROWS, SUBWAY, isGap, signalAt,
} from '../src/shared/level.ts'
import { emptyStats, parseKi, parseName, parseStats, playedMs, scoreOf } from '../src/shared/score.ts'
import { shareUrl, tierOf } from '../src/shared/standing.ts'

const base = { ...emptyStats(), remainingMs: 40_560 }
const combos = [5, 2, 1, 0, 0, 0, 0, 0]

test('点数は残り時間とボーナスの合計', () => {
  const s = scoreOf({ ...base, combos, coins: 10, letters: 1, hachi: 1, crossings: 1 })
  assert.deepEqual([s.time, s.bonus, s.total], [4056, 500 + 400 + 300 + 200 + 200 + 700 + 500, 6856])
  assert.equal(scoreOf({ ...base, letters: 6 }).bonus, 1200 + 2000)
  assert.equal(scoreOf({ ...base, photos: 10 }).bonus, 3000)
})

test('倒した瞬間の残り時間によるボーナス', () => {
  const points = (remainingMs: number) => scoreOf({ ...base, remainingMs }).finish?.points ?? 0
  assert.deepEqual([1, 999].map(points), [3000, 3000])
  assert.deepEqual([1000, 9999, 10_000, 10_099, 10_100].map(points), [0, 0, 2000, 2000, 0])
  assert.deepEqual([100_000, 111_000].map(points), [2000, 0])
  assert.deepEqual([33_300, 33_399, 33_400].map(points), [1000, 1000, 0])
  assert.equal(scoreOf({ ...base, combos, remainingMs: 500, hits: 1 }).total, 50 + 1200 + 3000 - 200)
})

test('ありえない成績は拒否', () => {
  assert.ok(parseStats({ ...base, combos }))
  for (const bad of [
    { combos: [1] }, { combos: [0, 1, 0, 0, 0, 0, 0, 0] }, { combos: [999, 0, 0, 0, 0, 0, 0, 0] },
    { combos: 'x' }, { combos: [1.5, 0, 0, 0, 0, 0, 0, 0] }, { coins: 9999 }, { letters: 7 }, { hachi: 2 }, { crossings: 2 }, { hachi: undefined }, { photos: 11 }, { photos: undefined },
    { hits: 1000 }, { softs: 2 }, { puffs: 2 }, { puffs: undefined }, { remainingMs: 0 }, { remainingMs: 155_000 }, { remainingMs: -1 }, { coins: '1' },
  ]) assert.equal(parseStats({ ...base, ...bad }), null, JSON.stringify(bad))
  assert.equal(parseStats(null), null)
})

test('ダメージは時間を減らさず、回数ぶん点数から引く', () => {
  assert.equal(playedMs({ ...base, remainingMs: 40_000, hits: 2 }), 140_000)
  assert.equal(scoreOf({ ...base, hits: 3 }).total, scoreOf(base).total - 600)
  assert.equal(scoreOf({ ...base, hits: 99 }).total, 0)
})

test('買い物で増えた時間は、遊んだ時間に数える', () => {
  assert.equal(playedMs({ ...base, remainingMs: 40_000, softs: 1 }), 145_000)
  assert.equal(playedMs({ ...base, remainingMs: 40_000, softs: 1, puffs: 1 }), 155_000)
})

test('名前と期', () => {
  assert.equal(parseName('  ファラオ '), 'ファラオ')
  assert.equal(parseName('   '), null)
  assert.equal(parseName('あ'.repeat(13)), null)
  assert.equal(parseKi(80), 80)
  assert.equal(parseKi(null), null)
  assert.equal(parseKi(0), undefined)
  assert.equal(parseKi('80'), undefined)
})

test('敵と復帰位置には床がある', () => {
  for (const e of ENEMIES.filter((e) => e.kind !== 'crow')) {
    const floor = e.row === GROUND_ROW
      ? !isGap(e.col) && !OBSTACLES.some((r) => r.col === e.col)
      : PLATFORMS.some((p) => p.row === e.row && e.col >= p.col && e.col < p.col + p.width)
    assert.ok(floor, JSON.stringify(e))
  }
  for (const col of CHECKPOINTS) assert.ok(!isGap(col) && !OBSTACLES.some((r) => r.col === col), `${col}`)
})

test('文字は6つで RUNTEQ、信号は赤から始まり赤→青→赤', () => {
  assert.equal(LETTERS.map((l) => l.char).join(''), 'RUNTEQ')
  assert.deepEqual([0, 4499, 4500, 7999, 8000].map((t) => signalAt(t).green), [false, false, true, true, false])
})

test('シブチカは交差点の手前から入り、渡った先に出る', () => {
  assert.ok(SUBWAY.pipe + 2 < CROSSING.from && SUBWAY.exit > CROSSING.to + 1)
  // ドカンの手前に、着地と踏み切りの場所がある
  for (const col of [-2, -1, 0, 1].map((d) => SUBWAY.pipe + d)) assert.ok(!isGap(col))
  assert.ok(!CHECKPOINTS.includes(SUBWAY.pipe) && !CHECKPOINTS.includes(SUBWAY.pipe + 1))
  for (const c of [...COINS.filter((c) => c.row >= ROWS), PUFF]) {
    assert.ok(c.col > SUBWAY.from && c.col < SUBWAY.to && c.row > SUBWAY.ceilingRow && c.row < SUBWAY.groundRow, JSON.stringify(c))
  }
})

test('カラスは、地上からのジャンプで届かない上空を飛ぶ', () => {
  // ジャンプの頂点で、頭の位置は地面からおよそ 5.6 タイル
  for (const { row } of ENEMIES.filter((e) => e.kind === 'crow')) assert.ok(GROUND_ROW - row > 6.5, `${row}`)
})

test('穴の手前には、踏み切りの邪魔をする敵がいない', () => {
  for (const e of ENEMIES.filter((e) => e.row === GROUND_ROW)) {
    for (let d = 1; d <= 5; d++) assert.ok(!GAPS.some(([from]) => from === e.col + d), JSON.stringify(e))
  }
})

test('X のシェア文には、スコアと順位と公開先が入る', () => {
  const textOf = (...args: Parameters<typeof shareUrl>) => new URL(shareUrl(...args)).searchParams
  const params = textOf(5411, { rank: 10, total: 43, score: 5411 }, 'https://example.com')
  assert.match(params.get('text')!, /スコア 5,411\n上位 24%\(43人中 10位\)/)
  assert.match(params.get('text')!, /#RUNTEQ祭\n$/)
  assert.equal(params.get('url'), 'https://example.com')
  assert.equal(textOf(5411, { rank: 10, total: 43, score: 5411, shareId: 'abc' }, 'https://example.com').get('url'), 'https://example.com/s/abc')
  assert.match(textOf(5411, { rank: 1, total: 1, score: 5411 }, 'https://example.com').get('text')!, /1人中 1位/)
  assert.doesNotMatch(textOf(5411, null, 'https://example.com').get('text')!, /位/)
})

test('ピラミッドの段は順位率で決まり、1位は必ず頂上', () => {
  assert.deepEqual([[1, 1], [1, 100], [2, 100], [5, 100], [6, 100], [24, 100], [100, 100]].map(([rank, total]) => tierOf({ rank, total })), [0, 0, 1, 1, 2, 4, 6])
})
