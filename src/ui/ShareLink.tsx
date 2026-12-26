import type { Standing } from '../shared/score.ts'
import { shareUrl } from '../shared/standing.ts'

export const ShareLink = ({ score, me }: { score: number; me: Standing | null }) => (
  <a className="button" href={shareUrl(score, me, window.location.origin)} target="_blank" rel="noopener noreferrer">Xでシェア</a>
)
