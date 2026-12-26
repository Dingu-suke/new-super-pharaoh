import { writeFile } from 'node:fs/promises'
import type { Plugin } from 'vite'

const PAGE = `<!doctype html><meta charset="utf-8"><canvas id="canvas"></canvas><p id="done"></p>
<script type="module">
  import { bakeCard } from '/tools/card-art.ts'
  const art = await bakeCard(document.getElementById('canvas'))
  const res = await fetch('/__bake', { method: 'POST', body: JSON.stringify(art) })
  document.getElementById('done').textContent = await res.text()
</script>`

/**
 * 共有用の画像の素材 worker/card-art.json を作り直す、開発時だけのページ。
 * 顔画像を差し替えたら、開発サーバーの /__bake を開くだけで更新される。
 */
export const bakeCardPage = (): Plugin => ({
  name: 'bake-card',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use('/__bake', async (req, res) => {
      if (req.method !== 'POST') {
        res.setHeader('Content-Type', 'text/html')
        return res.end(await server.transformIndexHtml('/__bake', PAGE))
      }
      const chunks: Buffer[] = []
      for await (const part of req) chunks.push(part)
      const art = JSON.parse(Buffer.concat(chunks).toString())
      await writeFile(new URL('../worker/card-art.json', import.meta.url), `${JSON.stringify(art)}\n`)
      res.end('done')
    })
  },
})
