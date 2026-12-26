import {
  BOARD_STOMPS, COINS, ENEMIES, LETTERS, PHOTO_MAX, PUFF, SOFT, TIME_LIMIT_MS,
} from './level.ts'

/**
 * 着地せずに踏み続けるか、蹴ったキックボードがまとめて倒すと段階が上がる。
 * 最後の段階が 1UP で、取ると最初の段階に戻る。
 */
export const COMBO_POINTS = [100, 200, 300, 400, 500, 600, 800, 1000]
export const ONE_UP = COMBO_POINTS.length - 1

/** 1プレイの成績。点数はこれだけから決まる(サーバーでも同じ式で再計算)。 */
export type Stats = {
  /** 段階ごとの成立回数 */
  combos: number[]
  coins: number
  letters: number
  /** ハチ公の前で待った */
  hachi: number
  /** 青信号で横断した */
  crossings: number
  /** 観光客の集合写真に写り込んだ回数 */
  photos: number
  /** ダメージと落下の回数。残り時間は減らず、点数から引かれる */
  hits: number
  /** 買ったソフトクリームの数 */
  softs: number
  /** 取ったシュークリームの数 */
  puffs: number
  remainingMs: number
}

export const POINTS = { coin: 20, letter: 200, allLetters: 2000, hachi: 700, crossing: 500, photo: 300 }
/** ダメージ1回ごとに引く点数 */
const HIT_POINTS = 200

/** これより速いクリアは物理的に不可能 */
export const MIN_CLEAR_MS = 30_000

export const emptyStats = (): Stats => ({
  combos: COMBO_POINTS.map(() => 0), coins: 0, letters: 0, hachi: 0, crossings: 0, photos: 0, hits: 0, softs: 0, puffs: 0, remainingMs: TIME_LIMIT_MS,
})

/** 倒した瞬間の残り時間によるボーナス。画面の表示(0.1秒単位)で判定 */
function finishBonus(remainingMs: number): { label: string; points: number } | null {
  const tenths = Math.floor(remainingMs / 100)
  if (remainingMs <= 0) return null
  if (tenths < 10) return { label: 'ギリギリ', points: 3000 }
  if (tenths % 100 === 0) return { label: 'ぴったり', points: 2000 }
  // 11.1 / 22.2 / 33.3 ...
  if (tenths >= 111 && tenths < 1000 && tenths % 111 === 0) return { label: 'ゾロ目', points: 1000 }
  return null
}

export function scoreOf(s: Stats) {
  /** 残り1秒で100点、0.01秒単位 */
  const time = Math.floor(s.remainingMs / 10)
  const complete = s.letters === LETTERS.length
  const bonus =
    s.combos.reduce((sum, count, i) => sum + count * COMBO_POINTS[i], 0) +
    s.coins * POINTS.coin +
    s.letters * POINTS.letter +
    s.hachi * POINTS.hachi +
    s.crossings * POINTS.crossing +
    s.photos * POINTS.photo +
    (complete ? POINTS.allLetters : 0)
  const finish = finishBonus(s.remainingMs)
  const penalty = s.hits * HIT_POINTS
  return { time, bonus, complete, finish, penalty, total: Math.max(0, time + bonus + (finish?.points ?? 0) - penalty) }
}

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0

const RIDERS = ENEMIES.filter((e) => e.kind === 'rider').length

/** ステージ上ありえない成績なら null */
export function parseStats(input: unknown): Stats | null {
  if (typeof input !== 'object' || input === null) return null
  const { combos, coins, letters, hachi, crossings, photos, hits, softs, puffs, remainingMs } = input as Record<string, unknown>
  if (!Array.isArray(combos) || combos.length !== COMBO_POINTS.length || !combos.every(isCount)) return null
  if (![coins, letters, hachi, crossings, photos, hits, softs, puffs, remainingMs].every(isCount)) return null
  const s = { combos, coins, letters, hachi, crossings, photos, hits, softs, puffs, remainingMs } as Stats
  const possible =
    // 段階は1つずつしか上がらない
    combos.every((count, i) => i === 0 || count <= combos[i - 1]) &&
    combos.reduce((a, b) => a + b, 0) <= ENEMIES.length + RIDERS * BOARD_STOMPS &&
    s.coins <= COINS.length &&
    s.letters <= LETTERS.length &&
    s.hachi <= 1 &&
    s.crossings <= 1 &&
    s.photos <= PHOTO_MAX &&
    s.softs <= 1 &&
    s.puffs <= 1 &&
    s.hits < 1000 &&
    s.remainingMs > 0 &&
    playedMs(s) >= MIN_CLEAR_MS
  return possible ? s : null
}

/** 実際に遊んだ時間。ソフトクリームとシュークリームで増えた分も経過時間に含む */
export const playedMs = (s: Stats) => TIME_LIMIT_MS - s.remainingMs + s.softs * SOFT.gainMs + s.puffs * PUFF.gainMs

export const NAME_MAX = 12
export const KI_MAX = 999

export function parseName(input: unknown): string | null {
  if (typeof input !== 'string') return null
  const name = input.replace(/[\p{Cc}\p{Cf}]/gu, '').trim()
  const length = [...name].length
  return length >= 1 && length <= NAME_MAX ? name : null
}

/** null は「期なし」。不正な値は undefined */
export function parseKi(input: unknown): number | null | undefined {
  if (input === null) return null
  if (typeof input === 'number' && Number.isInteger(input) && input >= 1 && input <= KI_MAX) return input
  return undefined
}

export type RankingRow = { id: number; rank: number; name: string; ki: number | null; score: number; hits: number }
/** id は登録済みの記録、shareId は共有ページのある記録だけにある */
export type Standing = { id?: number; shareId?: string; rank: number; total: number; score: number }
