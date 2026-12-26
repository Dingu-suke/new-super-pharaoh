/**
 * BGM の楽譜。RUNTEQ の広告の歌(嬰ヘ短調・テンポ172)がモチーフ。
 * 核になるのは「ランテック」の「タラタッタン」。音は ファ♯・ファ♯・ミ・ド♯ で、1音目は拍の直前に入る。
 */
export interface Bar {
  /** 1小節に1つか2つ。2つなら半分ずつ */
  chords: (keyof typeof CHORDS)[]
  /** 16分音符16個。MIDI の音の番号で、0 は前の音を伸ばし、-1 は音を切る */
  melody: number[]
  /** スネアの連打で、次の小節へつなぐ */
  fill?: boolean
}

export interface Song {
  tempo: number
  bars: Bar[]
  /** 1小節を8分音符8つに分けて、ベースを鳴らす位置 */
  bass: number[]
  /** 地下のこもった音にする */
  muffled?: boolean
}

export const CHORDS = {
  'F#m': { root: 42, notes: [57, 61, 66] },
  Bm: { root: 47, notes: [59, 62, 66] },
  'C#m': { root: 37, notes: [56, 61, 64] },
  'C#7': { root: 37, notes: [59, 61, 65] },
  A: { root: 45, notes: [57, 61, 64] },
  D: { root: 38, notes: [57, 62, 66] },
  E: { root: 40, notes: [56, 59, 64] },
  G: { root: 43, notes: [55, 59, 62] },
  C: { root: 36, notes: [55, 60, 64] },
}

const bar = (chords: Bar['chords'], ...melody: number[]): Bar => ({ chords, melody })
/** 2拍ぶんの「ラ・タッ・タン」。拍の直前に入る「タ」は、手前の up が受け持つ */
const run = (high: number, middle: number, low: number, up = 0) => [high, 0, middle, -1, low, 0, 0, up]
/** 8分音符で書く部分。up は次の小節の直前に入る音 */
const eighths = (notes: number[], up = 0) => notes.flatMap((note, i) => [note, i === notes.length - 1 ? up : 0])

const REST = Array<number>(16).fill(-1)

const THEME = [
  // ランテック ×3、でー
  bar(['F#m'], ...run(78, 76, 73, 78), ...run(78, 76, 73, 78)),
  bar(['F#m'], 78, 0, 76, -1, 73, 0, 76, 0, 0, 0, 0, -1, 0, 0, 0, 83),
  bar(['Bm'], ...run(83, 81, 78, 83), ...run(83, 81, 78, 83)),
  bar(['Bm'], 83, 0, 81, -1, 78, 0, 81, 0, 0, 0, 0, -1, 0, 0, 0, 78),
  // ランテック ×2、でー
  bar(['F#m'], ...run(78, 76, 73, 78), 78, 0, 76, -1, 73, 0, 76, 0),
  { ...bar(['F#m'], ...REST), fill: true },
  // プログラミングスクールなら、ランテック
  bar(['C#m', 'A'], 85, 85, 85, 0, 85, 85, 85, 0, 83, 0, 0, 0, 81, 0, 0, 0),
  bar(['F#m'], 78, 0, 0, 78, 78, 0, 76, -1, 78, 0, 0, 0, -1, 0, 0, 0),
]

// 4度下がる動きを、明るいコードの上で展開
const BRIGHT = [
  bar(['D'], ...eighths([81, 0, 0, 78, 74, 0, 76, 78])),
  bar(['E'], ...eighths([80, 0, 0, 76, 71, 0, 73, 74])),
  bar(['C#m'], ...eighths([76, 0, 0, 73, 68, 0, 71, 73])),
  bar(['F#m'], ...eighths([69, 71, 73, 76, 78, 0, 0, 0])),
  bar(['D'], ...eighths([81, 0, 81, 78, 81, 0, 83, 0])),
  bar(['E'], ...eighths([83, 0, 80, 0, 76, 0, 78, 80])),
  bar(['F#m'], ...eighths([81, 0, 78, 0, 73, 0, 76, 0])),
  bar(['F#m'], ...eighths([78, 0, 0, 0, 73, 74, 76, 77], 78)),
]

// ひと息ついてから、最後の小節で頭に戻る勢いをつける
const CALM = [
  bar(['D'], ...eighths([78, 0, 0, 0, 0, 0, 76, 74])),
  bar(['D'], ...eighths([73, 0, 0, 0, 69, 0, 0, 0])),
  bar(['E'], ...eighths([76, 0, 0, 0, 0, 0, 74, 73])),
  bar(['E'], ...eighths([71, 0, 0, 0, 68, 0, 0, 0])),
  bar(['F#m'], ...eighths([73, 0, 0, 73, 76, 0, 78, 0])),
  bar(['E'], ...eighths([80, 0, 0, 78, 76, 0, 0, 0])),
  bar(['D'], ...eighths([81, 0, 80, 0, 78, 0, 76, 0])),
  bar(['C#7'], ...eighths([77, 77, 80, 80, 83, 83, 85, -1], 78)),
]

export const SONGS = {
  street: { tempo: 172, bars: [...THEME, ...BRIGHT, ...THEME, ...CALM], bass: [0, 3, 4, 6] },

  // 同じ音型を低く、間を空けて。途中で半音ずれて不安になる
  subway: {
    tempo: 132,
    muffled: true,
    bass: [0, 5],
    bars: [
      bar(['F#m'], ...run(66, 64, 61), ...eighths([0, 0, 0, 0], 66)),
      bar(['F#m'], ...run(66, 64, 61), ...eighths([0, 0, 64, 65], 66)),
      bar(['C'], ...run(66, 64, 60), ...eighths([0, 0, 0, 0], 66)),
      bar(['C'], ...run(66, 64, 60), ...eighths([0, 0, 64, 62])),
      bar(['F#m'], ...eighths([61, 0, 0, 0, 66, 0, 0, 0], 67)),
      bar(['G'], ...run(67, 65, 62), ...eighths([0, 0, 0, 0], 66)),
      bar(['F#m'], ...run(66, 64, 61), ...eighths([57, 0, 0, 0])),
      bar(['C#7'], ...eighths([59, 0, 0, 0, 61, 0, 65, 0], 66)),
    ],
  },

  boss: {
    tempo: 188,
    bass: [0, 1, 2, 3, 4, 5, 6, 7],
    bars: [
      bar(['F#m'], ...run(78, 76, 73, 78), ...run(78, 76, 73, 78)),
      bar(['F#m'], ...run(78, 76, 73), ...eighths([76, 78, 80, 81], 79)),
      bar(['G'], ...run(79, 77, 74, 79), ...run(79, 77, 74, 79)),
      bar(['G'], ...run(79, 77, 74), ...eighths([83, 81, 79, 78], 78)),
      bar(['F#m'], ...run(78, 76, 73, 78), ...run(78, 76, 73, 83)),
      bar(['Bm'], ...run(83, 81, 78), ...eighths([86, 85, 83, 81])),
      bar(['C#7'], ...eighths([80, 0, 80, 83, 85, 0, 83, 80])),
      bar(['C#7'], ...eighths([77, 0, 77, 80, 83, 80, 77, 73], 78)),
    ],
  },
} satisfies Record<string, Song>
