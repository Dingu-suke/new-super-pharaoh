import { useRef } from 'react'

const CONTROLS = [
  ['移動', '← A / → D'],
  ['ジャンプ', '↑ W(長押しで高く)'],
  ['大ジャンプ', '敵を踏むときに ↑ W'],
  ['急降下', '空中で ↓ S'],
  ['段から降りる', '段の上で ↓ S'],
  ['投げる', 'E(ボス戦)'],
]

/** キー操作の一覧。スマホではゲーム中にタッチ操作の案内が出るため、ボタンごと隠す */
export function Controls({ onToggle }: { onToggle?: (open: boolean) => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const open = (button: HTMLButtonElement) => {
    // 閉じたあとボタンに焦点が戻ると、ジャンプの Space でまた開いてしまう
    button.blur()
    dialog.current?.showModal()
    onToggle?.(true)
  }
  return (
    <>
      <button className="for-keys" onClick={(e) => open(e.currentTarget)}>操作ガイド</button>
      <dialog ref={dialog} className="window" aria-labelledby="controls-title" onClose={() => onToggle?.(false)}>
        <h2 id="controls-title">操作ガイド</h2>
        <dl className="keys">
          {CONTROLS.map(([name, keys]) => <div key={name}><dt>{name}</dt><dd>{keys}</dd></div>)}
        </dl>
        <button className="primary" onClick={() => dialog.current?.close()}>とじる</button>
      </dialog>
    </>
  )
}
