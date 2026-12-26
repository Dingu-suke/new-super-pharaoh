import type { Standing } from './score.ts'

type Place = Pick<Standing, 'rank' | 'total'>

/** ピラミッドの段。上から順に「上位何%まで」 */
export const TIERS = [1, 5, 10, 20, 30, 50, 100]
/** この順位率までは王冠つき */
export const CROWN = 5

const percentOf = ({ rank, total }: Place) => (rank / total) * 100
/** 人数が少ないうちも、1位は必ず頂上 */
export const tierOf = (place: Place) => (place.rank === 1 ? 0 : TIERS.findIndex((limit) => percentOf(place) <= limit))

/** 上位何%か。10%未満は小数1桁まで */
export function percentText(place: Place) {
  const percent = percentOf(place)
  return String(percent < 10 ? Math.ceil(percent * 10) / 10 : Math.ceil(percent))
}

export const formatNumber = (value: number) => value.toLocaleString('ja-JP')
export const placeText = (place: Place) => (place.rank === 1 ? '1位' : `上位 ${percentText(place)}%`)
export const rankText = ({ rank, total }: Place) => `${formatNumber(total)}人中 ${formatNumber(rank)}位`

/** X の投稿画面を開く URL。投稿するかどうかは本人が決める */
export function shareUrl(score: number, me: Standing | null, origin: string) {
  const place = !me ? '' : me.rank === 1 ? `${rankText(me)}\n` : `${placeText(me)}(${rankText(me)})\n`
  const text = `NEW スーパーファラオでひさじゅを撃破!\nスコア ${formatNumber(score)}\n${place}#RUNTEQ祭\n`
  const page = me?.shareId ? `${origin}/s/${me.shareId}` : origin
  return `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(page)}`
}
