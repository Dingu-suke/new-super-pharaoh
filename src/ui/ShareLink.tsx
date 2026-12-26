import { useRef } from 'react'
import type { Standing } from '../shared/score.ts'
import { shareUrl } from '../shared/standing.ts'

type Props = { score: number; me: Standing | null }

export const ShareLink = ({ score, me, label = 'Xでシェア', onClick }: Props & { label?: string; onClick?: () => void }) => (
  <a className="button" href={shareUrl(score, me, window.location.origin)} target="_blank" rel="noopener noreferrer" onClick={onClick}>{label}</a>
)

/** 未登録のときのシェアボタン。シェアだけではランキングに載らないことを、先に伝える */
export function ShareBeforeRegister({ score, me, onRegister }: Props & { onRegister: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const close = () => dialog.current?.close()
  return (
    <>
      <button onClick={() => dialog.current?.showModal()}>Xでシェア</button>
      <dialog ref={dialog} className="window" aria-labelledby="share-title">
        <h2 id="share-title">ランキングに登録する?</h2>
        <p>Xでシェアするだけでは、<br />ランキングに載らない。</p>
        <div className="buttons">
          <button className="primary" onClick={() => { close(); onRegister() }}>登録する</button>
          <ShareLink score={score} me={me} label="登録せずシェア" onClick={close} />
          <button onClick={close}>もどる</button>
        </div>
      </dialog>
    </>
  )
}
