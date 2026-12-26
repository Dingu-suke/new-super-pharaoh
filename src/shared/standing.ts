import type { Standing } from './score.ts'

type Place = Pick<Standing, 'rank' | 'total'>

/** 上位何%か。10%未満は小数1桁まで */
export const percentOf = ({ rank, total }: Place) => (rank / total) * 100
export const formatPercent = (percent: number) => (percent < 10 ? Math.ceil(percent * 10) / 10 : Math.ceil(percent))

/** X の投稿画面を開く URL。投稿するかどうかは本人が決める */
export function shareUrl(score: number, me: Place | null, pageUrl: string) {
  const place = !me ? '' : me.rank === 1
    ? `${me.total}人中 1位\n`
    : `上位 ${formatPercent(percentOf(me))}%(${me.total}人中 ${me.rank}位)\n`
  const text = `NEW スーパーファラオでひさじゅを撃破!\nスコア ${score.toLocaleString('ja-JP')}\n${place}#RUNTEQ祭\n`
  return `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(pageUrl)}`
}
