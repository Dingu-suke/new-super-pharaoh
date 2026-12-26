import { useCallback, useState } from 'react'
import { startPlay } from '../api.ts'
import { unlockSound } from '../game/sound.ts'
import type { Stats } from '../shared/score.ts'
import { GameScreen } from './GameScreen.tsx'
import { Ranking } from './Ranking.tsx'
import { GameOver, Result, Title } from './Screens.tsx'

type Screen =
  | { name: 'title' | 'playing' | 'guide' | 'gameover' | 'ranking' }
  | { name: 'result'; stats: Stats }

export function App() {
  const [screen, setScreen] = useState<Screen>({ name: 'title' })
  const [playId, setPlayId] = useState<Promise<string | null>>()

  const start = () => {
    unlockSound()
    setPlayId(startPlay())
    setScreen({ name: 'playing' })
  }
  const guide = () => {
    unlockSound()
    setScreen({ name: 'guide' })
  }
  const toTitle = () => setScreen({ name: 'title' })
  const toRanking = () => setScreen({ name: 'ranking' })
  const onClear = useCallback((stats: Stats) => setScreen({ name: 'result', stats }), [])
  const onGameOver = useCallback(() => setScreen({ name: 'gameover' }), [])

  switch (screen.name) {
    case 'title':
      return <Title onStart={start} onGuide={guide} onRanking={toRanking} />
    case 'playing':
      return <GameScreen key="game" mode="game" onClear={onClear} onGameOver={onGameOver} onQuit={toTitle} />
    case 'guide':
      return <GameScreen key="guide" mode="guide" onClear={onClear} onGameOver={onGameOver} onQuit={toTitle} />
    case 'gameover':
      return <GameOver onRetry={start} onTitle={toTitle} />
    case 'result':
      return <Result stats={screen.stats} playId={playId!} onRetry={start} onRegistered={toRanking} onTitle={toTitle} />
    case 'ranking':
      return <Ranking onStart={start} onTitle={toTitle} />
  }
}
