import { scoreOf, type RankingRow, type Standing, type Stats } from './shared/score.ts'

async function request<T>(path: string, body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(path, body === undefined ? undefined : {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  } catch {
    throw new Error('通信エラー。電波の良い場所で再試行')
  }
  const data = await res.json().catch(() => null) as (T & { error?: string }) | null
  if (!res.ok || !data) throw new Error(data?.error ?? 'サーバーエラー')
  return data
}

/** プレイ開始をサーバーに記録。失敗しても遊べるよう null を返す */
export async function startPlay(): Promise<string | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return (await request<{ id: string }>('/api/plays', {})).id
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 500))
    }
  }
  return null
}

const ENTRY_KEY = 'entryId'

/** 上位の一覧と、この端末から最後に登録したスコアの順位 */
export const fetchRanking = () =>
  request<{ scores: RankingRow[]; me: Standing | null; share: Standing | null }>(`/api/scores?me=${localStorage.getItem(ENTRY_KEY) ?? ''}`)

/** 登録した場合の順位と、共有ページ。共有ページを作れなくても順位だけは返す */
export async function fetchStanding(playId: Promise<string | null>, stats: Stats): Promise<Standing> {
  const me = localStorage.getItem(ENTRY_KEY) ?? ''
  try {
    const id = await playId
    if (id) return await request<Standing>('/api/shares', { playId: id, stats, me })
  } catch { /* 下で順位だけを取得 */ }
  return request<Standing>(`/api/standing?score=${scoreOf(stats).total}&me=${me}`)
}

export async function submitScore(input: { playId: string; name: string; ki: number | null; stats: Stats }) {
  const { id } = await request<{ id: number }>('/api/scores', input)
  localStorage.setItem(ENTRY_KEY, String(id))
}
