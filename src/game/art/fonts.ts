import '@fontsource/dotgothic16'
import { PLACES, PLATFORMS } from '../../shared/level.ts'
import { FONT } from './draw.ts'

/** キャンバスに描く文字は、描く前にフォントの読み込みが必要 */
const GLYPHS = [
  ...PLACES.map((p) => p.name), ...PLATFORMS.map((p) => p.text ?? ''),
  '改札渋谷駅ハチ公口忠犬空車書店とカフェ前ビル渋センター街 薬居酒屋ドラッグカラオケ時間牛丼並ラーメン餃子中華そばまんが・ネット宿',
  'ゲームセンタープリ深夜営業ハンバーガー靴とスニーカー占い即日スマホ修理古着シャッターレコード交番珈琲満員ライブハウスIKEAカレー花',
  '工事中宇田川教室円家具雑貨買地下出婦人服写真ワールドピッワンワン待ち合わせ成立青信号で横断連続デバッグはいいぞこの先まいて跳ねる拾っぶつけろ秒足りない体力回復無敵秀丸古本占身代',
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789:!?-+~←↓↑→/×. ',
  // ひらがな・カタカナはすべて
  Array.from({ length: 0x30ff - 0x3041 }, (_, i) => String.fromCharCode(0x3041 + i)).join(''),
].join('')

export const loadGameFont = () => document.fonts.load(`32px ${FONT}`, GLYPHS)
