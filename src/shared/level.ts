// ステージ配置。座標はすべてタイル単位。サーバー側のスコア上限チェックでも使用。
// 渋谷駅ハチ公前 → スクランブル交差点(地下のシブチカでも通過可)→ センター街 → 宇田川町(IKEA)→ RUNTEQ教室
export const TILE = 64
export const ROWS = 12
export const COLS = 196
export const GROUND_ROW = 10
export const ARENA_COL = 176

export const TIME_LIMIT_MS = 180_000
export const BOSS_HP = 5
/** VS Code と PHP がボスに与えるダメージ */
export const DAMAGE = { vscode: 1, php: 0.5 }
/** 間違えて Vim をぶつけると、ひさじゅが回復する量 */
export const VIM_HEAL = 1
/** PHP が当たったひさじゅが、しびれて動けない時間 */
export const STUN_MS = 3000

export const PLACES = [
  { col: 0, name: '渋谷駅 ハチ公前' },
  { col: 27, name: 'スクランブル交差点' },
  { col: 50, name: 'センター街' },
  { col: 104, name: '宇田川町' },
  { col: 166, name: 'RUNTEQ教室' },
  { col: ARENA_COL, name: 'RUNTEQ教室 5F' },
]

/** 横断歩道。タクシーは taxiCol で信号待ちし、赤信号の間だけ走る */
export const CROSSING = { from: 29, to: 44, taxiCol: 47.6 }
/** 信号の周期。1プレイごとに必ず同じ順番(赤から開始) */
export const SIGNAL = { redMs: 4500, greenMs: 3500 }

/** 横断歩道の真ん中で、観光客が集合写真を撮る位置 */
export const PHOTO_COL = 38
/** 写り込みで点が入る回数。信号を待ち続けて稼ぐのを防ぐ */
export const PHOTO_MAX = 10

/**
 * シブチカ。駅前のドカンに乗って下を押すと入り、交差点の下を抜けて A6a 出口へ出る近道。
 * 地上と同じ列の、ROWS 行ぶん下に配置。pipe はドカンの左端の列(幅2・高さ2)。
 */
export const SUBWAY = { name: 'シブチカ', from: 25, to: 53, pipe: 25, arrive: 27.6, exit: 51.2, groundRow: ROWS + GROUND_ROW, ceilingRow: ROWS + 3 }

/** ハチ公像。前で待つと小ネタ成立 */
export const HACHI_COL = 7
export const HACHI_WAIT_MS = 3000

/** 工事中の穴 [開始列, 終了列] */
export const GAPS: [number, number][] = [
  [20, 21], [70, 72], [98, 100], [125, 127], [148, 149],
]

export type PlatformKind = 'shelter' | 'sign' | 'scaffold' | 'awning' | 'shelf'
export type Platform = { col: number; row: number; width: number; kind: PlatformKind; text?: string }

/** 下からすり抜けられる足場。awning(店のテント)は乗ると跳ねる */
export const PLATFORMS: Platform[] = [
  { col: 13, row: 7, width: 5, kind: 'shelter', text: 'バスのりば' },
  { col: 34, row: 4, width: 5, kind: 'sign', text: '渋谷駅前' },
  { col: 57, row: 8, width: 3, kind: 'awning' },
  { col: 62, row: 4, width: 6, kind: 'sign', text: 'カラオケ' },
  { col: 76, row: 7, width: 4, kind: 'sign', text: 'ラーメン' },
  { col: 80, row: 4, width: 5, kind: 'sign', text: 'まんが喫茶' },
  { col: 87, row: 8, width: 3, kind: 'awning' },
  { col: 91, row: 4, width: 4, kind: 'sign', text: 'ゲーム' },
  { col: 104, row: 7, width: 5, kind: 'sign', text: '古着' },
  { col: 109, row: 4, width: 5, kind: 'scaffold' },
  { col: 117, row: 8, width: 3, kind: 'awning' },
  { col: 120, row: 4, width: 4, kind: 'sign', text: 'レコード' },
  { col: 133, row: 7, width: 5, kind: 'scaffold' },
  { col: 138, row: 4, width: 4, kind: 'scaffold' },
  { col: 155, row: 7, width: 5, kind: 'sign', text: '家具と雑貨' },
  { col: ARENA_COL + 5, row: 7, width: 4, kind: 'shelf' },
  { col: ARENA_COL + 11, row: 7, width: 3, kind: 'shelf' },
]

/** 壁。高さ2は自動販売機、3は工事の囲い */
export const OBSTACLES: { col: number; height: 2 | 3 }[] = [
  { col: 64, height: 2 }, { col: 85, height: 3 }, { col: 93, height: 2 },
  { col: 115, height: 3 }, { col: 140, height: 2 }, { col: 163, height: 2 },
]

/** bug: バグ / rider: キックボードに乗ったネズミ / crow: カラス */
export type EnemyKind = 'bug' | 'rider' | 'crow'
const on = (kind: EnemyKind, row: number, cols: number[]) => cols.map((col) => ({ kind, row, col }))

/** row は敵が立つ床の行。カラスだけは飛ぶ高さ */
export const ENEMIES: { kind: EnemyKind; row: number; col: number }[] = [
  ...on('bug', GROUND_ROW, [
    11, 14, 59, 62, 80, 82, 87, 90, 108, 111, 113, 118, 135, 137, 156, 159, 169,
  ]),
  ...on('bug', 7, [107]),
  ...on('bug', 4, [65, 83, 112, 122, 140]),
  ...on('rider', GROUND_ROW, [12, 57, 78, 105, 133, 154]),
  // 地上からのジャンプでは届かない高さ
  ...on('crow', 2, [51, 74, 96, 116, 132, 161]),
]

const coinRow = (row: number, from: number, count: number) =>
  Array.from({ length: count }, (_, i) => ({ col: from + i, row }))

export const COINS: { col: number; row: number }[] = [
  ...coinRow(6, 13, 5), ...coinRow(3, 34, 5), ...coinRow(8, 31, 3), ...coinRow(8, 40, 3),
  ...coinRow(5, 57, 3), ...coinRow(3, 62, 6), ...coinRow(7, 70, 4), ...coinRow(6, 76, 4),
  ...coinRow(3, 80, 5), ...coinRow(5, 87, 3), ...coinRow(3, 91, 4), ...coinRow(6, 104, 5),
  ...coinRow(3, 109, 5), ...coinRow(5, 117, 3), ...coinRow(3, 120, 4), ...coinRow(7, 125, 4),
  ...coinRow(6, 133, 5), ...coinRow(3, 138, 4), ...coinRow(6, 155, 5),
  ...coinRow(ROWS + 8, 30, 4), ...coinRow(ROWS + 5, 34, 4), ...coinRow(ROWS + 8, 45, 4),
]

/** ひさじゅが苦手な PHP。拾っておくとボス戦で投げられる */
export const PHPS = [
  { col: 48, row: 7 }, { col: 83, row: 2 }, { col: 111, row: 2 }, { col: 157, row: 5 },
]

/** 古のエディタ。取ると無敵になる。サクラエディタはボス戦で1回だけ落ちてくる */
export const EDITORS = { hidemaru: '秀丸エディタ', terapad: 'TeraPad', sakura: 'サクラエディタ' }
export type Editor = keyof typeof EDITORS
export const EDITOR_SPOTS: { key: Editor; col: number; row: number }[] = [
  { key: 'hidemaru', col: 78, row: 5 }, { key: 'terapad', col: 134, row: 5 },
]
export const INVINCIBLE_MS = 8000
/** ひさじゅの残り体力がこれ以下になると、サクラエディタが落ちてくる */
export const SAKURA_HP = 3

/** IKEA の50円ソフトクリーム。売り場の前で立ち止まると買えて、時間が増える(1回だけ) */
export const SOFT = { col: 144.5, buyMs: 900, gainMs: 5000 }

/**
 * シブチカの「ビムーノパパ」のシュークリーム。取ると時間が増え、ダメージを1回だけ身代わりに受ける。
 * shop は店の左端の列。
 */
export const PUFF = { shop: 38, col: 40.5, row: ROWS + 7, gainMs: 10_000 }

/** 街に散らばった文字。全部集めるとボーナス */
export const LETTERS = [
  { char: 'R', col: 21, row: 5 },
  { char: 'U', col: 36, row: 2 },
  { char: 'N', col: 66, row: 2 },
  { char: 'T', col: 99, row: 8 },
  { char: 'E', col: 140, row: 2 },
  { char: 'Q', col: 165, row: 4 },
]

/** キックボードはこの回数踏むと壊れる(無限かせぎ防止) */
export const BOARD_STOMPS = 12

/** 小ネタの数(ハチ公前で待ち合わせ / 青信号で横断) */
export const SECRETS = 2

/** 落下時の復帰位置 */
export const CHECKPOINTS = [2, 18, 23, 52, 67, 75, 96, 103, 123, 130, 146, 152]

export const isGap = (col: number) => GAPS.some(([from, to]) => col >= from && col <= to)

export function signalAt(elapsedMs: number) {
  const t = elapsedMs % (SIGNAL.redMs + SIGNAL.greenMs)
  return t < SIGNAL.redMs
    ? { green: false, leftMs: SIGNAL.redMs - t }
    : { green: true, leftMs: SIGNAL.redMs + SIGNAL.greenMs - t }
}
