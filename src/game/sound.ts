// 効果音と BGM はその場で合成(音声ファイルなし)
let ctx: AudioContext | null = null
let master: GainNode | null = null
let muted = localStorage.getItem('muted') === '1'

/** ブラウザの制限で、最初のタップ時に呼ぶ必要あり */
export function unlockSound() {
  if (!ctx) {
    ctx = new AudioContext()
    master = ctx.createGain()
    master.gain.value = muted ? 0 : 1
    master.connect(ctx.destination)
  }
  void ctx.resume()
}

export const isMuted = () => muted
export function setMuted(value: boolean) {
  muted = value
  if (master) master.gain.value = value ? 0 : 1
  localStorage.setItem('muted', value ? '1' : '0')
}

function tone(type: OscillatorType, from: number, to: number, at: number, length: number, volume: number) {
  if (!ctx || !master) return
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(from, at)
  osc.frequency.exponentialRampToValueAtTime(to, at + length)
  gain.gain.setValueAtTime(volume, at)
  gain.gain.exponentialRampToValueAtTime(0.0008, at + length)
  osc.connect(gain).connect(master)
  osc.start(at)
  osc.stop(at + length)
}

type Note = [from: number, to: number, start: number, length: number]
const SOUNDS = {
  pipe: { type: 'square', notes: [[420, 160, 0, 0.11], [420, 160, 0.13, 0.11], [420, 160, 0.26, 0.13]] },
  gate: { type: 'square', notes: [[1760, 1760, 0, 0.07], [1760, 1760, 0.1, 0.09]] },
  jump: { type: 'square', notes: [[260, 620, 0, 0.14]] },
  bounce: { type: 'square', notes: [[200, 900, 0, 0.22]] },
  dive: { type: 'square', notes: [[700, 160, 0, 0.16]] },
  land: { type: 'triangle', notes: [[140, 50, 0, 0.12]] },
  stomp: { type: 'square', notes: [[420, 110, 0, 0.12]] },
  kick: { type: 'sawtooth', notes: [[180, 520, 0, 0.09]] },
  coin: { type: 'square', notes: [[990, 990, 0, 0.05], [1320, 1320, 0.05, 0.12]] },
  letter: { type: 'square', notes: [[660, 660, 0, 0.08], [880, 880, 0.08, 0.08], [1320, 1320, 0.16, 0.2]] },
  oneUp: { type: 'square', notes: [[660, 660, 0, 0.08], [784, 784, 0.08, 0.08], [1318, 1318, 0.16, 0.08], [1046, 1046, 0.24, 0.08], [1175, 1175, 0.32, 0.08], [1568, 1568, 0.4, 0.2]] },
  bark: { type: 'sawtooth', notes: [[320, 180, 0, 0.11], [340, 170, 0.18, 0.13]] },
  hurt: { type: 'sawtooth', notes: [[340, 70, 0, 0.3]] },
  charge: { type: 'triangle', notes: [[120, 480, 0, 0.6]] },
  shot: { type: 'square', notes: [[700, 180, 0, 0.09]] },
  pickup: { type: 'triangle', notes: [[520, 520, 0, 0.07], [780, 780, 0.07, 0.07], [1040, 1040, 0.14, 0.14]] },
  bossHit: { type: 'sawtooth', notes: [[600, 60, 0, 0.45]] },
  invincible: { type: 'square', notes: [[523, 523, 0, 0.07], [659, 659, 0.08, 0.07], [784, 784, 0.16, 0.07], [1046, 1046, 0.24, 0.07], [784, 784, 0.32, 0.07], [1046, 1046, 0.4, 0.07], [1318, 1318, 0.48, 0.25]] },
  heal: { type: 'triangle', notes: [[392, 392, 0, 0.1], [523, 523, 0.1, 0.1], [784, 784, 0.2, 0.25]] },
  zap: { type: 'sawtooth', notes: [[90, 900, 0, 0.08], [900, 90, 0.09, 0.08], [90, 900, 0.18, 0.08], [900, 90, 0.27, 0.14]] },
  clear: {
    type: 'square',
    notes: [[523, 523, 0, 0.12], [659, 659, 0.13, 0.12], [784, 784, 0.26, 0.12], [1046, 1046, 0.39, 0.45]],
  },
  over: { type: 'triangle', notes: [[392, 392, 0, 0.2], [330, 330, 0.22, 0.2], [220, 196, 0.44, 0.6]] },
} satisfies Record<string, { type: OscillatorType; notes: Note[] }>

export function play(name: keyof typeof SOUNDS) {
  if (!ctx) return
  for (const [from, to, start, length] of SOUNDS[name].notes) {
    tone(SOUNDS[name].type, from, to, ctx.currentTime + start, length, 0.07)
  }
}

/** 連続で踏むほど音が上がる */
export function playCombo(step: number) {
  if (!ctx) return
  const base = 440 * 2 ** ([0, 2, 4, 5, 7, 9, 11, 12][step] / 12)
  tone('square', base, base * 1.5, ctx.currentTime, 0.13, 0.08)
}

// ---- BGM ----

const hz = (note: number) => 440 * 2 ** ((note - 69) / 12)
const CHORDS = [
  { root: 41, notes: [57, 60, 64] }, { root: 40, notes: [56, 59, 62] },
  { root: 45, notes: [55, 60, 64] }, { root: 48, notes: [58, 60, 64] },
]
// 8分音符32個ぶんのメロディ。0 は休み
const MELODY = [
  76, 0, 72, 74, 76, 0, 79, 0, 76, 74, 71, 0, 68, 0, 71, 0,
  72, 0, 69, 72, 76, 0, 74, 72, 70, 0, 72, 74, 72, 0, 0, 0,
]

/** 止める関数と、ボス戦で速くする関数を返す */
export function startMusic() {
  let step = 0
  let boss = false
  let next = ctx ? ctx.currentTime + 0.1 : 0
  const timer = setInterval(() => {
    if (!ctx || document.hidden || ctx.state !== 'running') return
    if (next < ctx.currentTime) next = ctx.currentTime + 0.05
    const length = boss ? 0.19 : 0.235
    while (next < ctx.currentTime + 0.2) {
      const chord = CHORDS[Math.floor(step / 8) % CHORDS.length]
      const beat = step % 8
      if (boss || [0, 3, 4, 6].includes(beat)) tone('triangle', hz(chord.root), hz(chord.root), next, length * 0.9, 0.11)
      if (beat % 4 === 2) for (const n of chord.notes) tone('triangle', hz(n), hz(n), next, length * 1.4, 0.022)
      const note = MELODY[step % MELODY.length]
      if (note) tone('square', hz(note), hz(note), next, length * 0.95, 0.018)
      tone('square', beat % 4 === 2 ? 1800 : 5200, 300, next, 0.025, 0.012)
      next += length
      step++
    }
  }, 60)
  return { stop: () => clearInterval(timer), toBoss: () => { boss = true } }
}
