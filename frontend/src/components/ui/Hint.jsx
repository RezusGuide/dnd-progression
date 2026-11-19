import { useState } from 'react'
import CatHead from '../brand/CatHead'
import { dismissHint, isHintDismissed } from '../../lib/hints'

// A tip from the cat: head avatar plus a speech-bubble note. With an `id`
// it is shown once: «Понятно» closes it for good (remembered in this
// browser). Without an id it always shows (warnings about the data).
export default function Hint({ children, className = '', id = null }) {
    const [hidden, setHidden] = useState(() => !!id && isHintDismissed(id))
    if (hidden) return null
    const close = () => { dismissHint(id); setHidden(true) }
    return (
        <aside className={`ui-hint ${className}`.trim()}>
            <CatHead size={44} />
            <div className="ui-hint-bubble">
                {children}
                {id && <button type="button" className="ui-hint-close" onClick={close}>Понятно</button>}
            </div>
        </aside>
    )
}
