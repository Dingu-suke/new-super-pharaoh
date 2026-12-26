import { useState } from 'react'
import { isMuted, setMuted } from '../game/sound.ts'

/** 音あり・音なしの切り替え。設定はブラウザに残り、タイトルとプレイ中で共通 */
export function SoundButton() {
  const [mute, setMute] = useState(isMuted)
  return (
    <button onClick={(e) => { setMuted(!mute); setMute(!mute); e.currentTarget.blur() }}>
      {mute ? '音なし' : '音あり'}
    </button>
  )
}
