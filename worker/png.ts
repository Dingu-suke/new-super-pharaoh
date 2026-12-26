// 色数の少ないドット絵を PNG にする。1ドットを2倍に拡大して書き出す
const SCALE = 2

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1
  return n >>> 0
})

function chunk(type: string, data: Uint8Array) {
  const out = new Uint8Array(data.length + 12)
  const view = new DataView(out.buffer)
  view.setUint32(0, data.length)
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i)
  out.set(data, 8)
  let crc = 0xffffffff
  for (let i = 4; i < data.length + 8; i++) crc = CRC[(crc ^ out[i]) & 255] ^ (crc >>> 8)
  view.setUint32(data.length + 8, (crc ^ 0xffffffff) >>> 0)
  return out
}

const pipe = async (data: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer())

export const inflate = (data: Uint8Array<ArrayBuffer>) => pipe(data, new DecompressionStream('deflate'))

/** pixels は色番号の並び。palette は RGB の並び */
export async function encodePng(pixels: Uint8Array, width: number, height: number, palette: Uint8Array) {
  const stride = width * SCALE + 1
  const raw = new Uint8Array(stride * height * SCALE)
  for (let y = 0; y < height; y++) {
    const at = y * SCALE * stride
    for (let x = 0; x < width; x++) raw.fill(pixels[y * width + x], at + 1 + x * SCALE, at + 1 + (x + 1) * SCALE)
    // 2行目以降は「上の行と同じ」(種類2、差分0)
    for (let i = 1; i < SCALE; i++) raw[at + i * stride] = 2
  }
  const header = new Uint8Array(13)
  const view = new DataView(header.buffer)
  view.setUint32(0, width * SCALE)
  view.setUint32(4, height * SCALE)
  header.set([8, 3, 0, 0, 0], 8)
  const parts = [
    Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10),
    chunk('IHDR', header), chunk('PLTE', palette),
    chunk('IDAT', await pipe(raw, new CompressionStream('deflate'))), chunk('IEND', new Uint8Array()),
  ]
  const png = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
  let at = 0
  for (const part of parts) { png.set(part, at); at += part.length }
  return png
}
