import { CHORDS, SONGS, type Song } from './songs.ts'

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

/** sustain は、長さのうち音量を保つ割合。残りで消えていく */
function tone(type: OscillatorType, from: number, to: number, at: number, length: number, volume: number, sustain = 0) {
  if (!ctx || !master) return
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(from, at)
  osc.frequency.exponentialRampToValueAtTime(to, at + length)
  gain.gain.value = 0 // 初期値の1のまま鳴り出すと、プチッと鳴る
  gain.gain.setValueAtTime(volume, at)
  if (sustain) gain.gain.setValueAtTime(volume, at + length * sustain)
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

let noise: AudioBuffer | null = null
function snare(at: number, volume: number) {
  if (!ctx || !master) return
  if (!noise) {
    noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.1), ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  const source = ctx.createBufferSource()
  const gain = ctx.createGain()
  source.buffer = noise
  gain.gain.value = 0
  gain.gain.setValueAtTime(volume, at)
  gain.gain.exponentialRampToValueAtTime(0.0008, at + 0.09)
  source.connect(gain).connect(master)
  source.start(at)
}

/** 16分音符1つぶんを鳴らす。伴奏は8分音符ごと */
function playStep(song: Song, step: number, at: number, length: number) {
  const slot = step % 16
  const { chords, melody, fill } = song.bars[Math.floor(step / 16) % song.bars.length]
  const { muffled } = song

  const note = melody[slot]
  if (note > 0) {
    let hold = 1
    while (hold < 6 && melody[slot + hold] === 0) hold++
    tone(muffled ? 'triangle' : 'square', hz(note), hz(note), at, length * hold * 0.95, muffled ? 0.05 : 0.016, 0.6)
  }

  if (slot % 2 === 1) return
  const beat = slot / 2
  const chord = CHORDS[chords[Math.floor((beat / 8) * chords.length)]]
  if (song.bass.includes(beat)) tone('triangle', hz(chord.root), hz(chord.root), at, length * (muffled ? 3.6 : 1.8), 0.11)
  if (beat % 4 === 0) tone('triangle', 150, 45, at, 0.09, muffled ? 0.07 : 0.12)
  if (muffled) return
  const arpeggio = hz(chord.notes[beat % chord.notes.length])
  tone('triangle', arpeggio, arpeggio, at, length * 2, 0.03)
  if (fill) snare(at, 0.01 + beat * 0.004)
  else if (beat % 4 === 2) snare(at, 0.025)
  tone('square', 5200, 300, at, 0.025, 0.008)
}

/** 曲の最後の音は、頭の「ラタッタン」の直前に入る「タ」。そこから始める */
const firstStep = (song: Song) => song.bars.length * 16 - 1

/** 止める関数と、場面に合わせて曲を変える関数を返す。rush は速さの倍率で、同じ曲なら続きから速くなる */
export function startMusic() {
  let song: Song = SONGS.street
  let speed = 1
  let step = firstStep(song)
  let next = 0
  let paused = false
  const timer = setInterval(() => {
    if (!ctx || paused || document.hidden || ctx.state !== 'running') return
    if (next < ctx.currentTime) next = ctx.currentTime + 0.05
    const length = 15 / song.tempo / speed
    while (next < ctx.currentTime + 0.2) {
      playStep(song, step++, next, length)
      next += length
    }
  }, 60)
  return {
    stop: () => clearInterval(timer),
    setPaused: (value: boolean) => { paused = value },
    change: (name: keyof typeof SONGS, rush = 1) => {
      speed = rush
      if (song === SONGS[name]) return
      song = SONGS[name]
      step = firstStep(song)
    },
  }
}
