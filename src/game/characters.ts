// src/assets/characters/ に顔の画像を置くと、仮の顔と自動で差し替わる
//   pharaoh.png     … ファラオの顔
//   hisaju.png      … ひさじゅの顔
//   hisaju-open.png … ひさじゅが Vim を吐くときの顔(なければ hisaju.png)
const files = import.meta.glob<string>('../assets/characters/*.{png,webp}', {
  eager: true, query: '?url', import: 'default',
})

const find = (name: string) => Object.entries(files).find(([path]) => path.includes(`/${name}.`))?.[1]

const hisaju = find('hisaju')
/** テクスチャ名と画像の対応 */
export const faceImages: Record<string, string | undefined> = {
  'player-head': find('pharaoh'),
  'boss-head': hisaju,
  'boss-head-open': find('hisaju-open') ?? hisaju,
}

/** 顔画像を読み込む。読めない画像は飛ばし、仮の顔のまま */
export async function loadFaces() {
  const faces: [string, HTMLImageElement][] = []
  for (const [key, url] of Object.entries(faceImages)) {
    if (!url) continue
    const image = new Image()
    image.src = url
    await image.decode().then(() => faces.push([key, image]), () => {})
  }
  return faces
}
