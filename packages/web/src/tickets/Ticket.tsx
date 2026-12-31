import { formatWait, t, type Lang, type Row } from '@turnboard/core'
import { useState, type CSSProperties } from 'react'
import type { Api } from '../api'
import { clock, describe, lastParagraph, projectColor, resumeCommand } from '../words'

type Props = {
  row: Row
  number: number
  now: number
  lang: Lang
  api: Api
  isOpen: boolean
  onToggle: () => void
  say: (words: string) => void
}

export const projectStyle = (project: string) => ({ '--project': projectColor(project) }) as CSSProperties

export function Ticket({ row, number, now, lang, isOpen, onToggle, ...rest }: Props) {
  const words = describe(lang, row)
  return (
    <li className={`ticket ${row.turn === 'done_unseen' ? 'finished' : ''} ${isOpen ? 'open' : ''}`} style={projectStyle(row.project)}>
      <button type="button" data-ticket={row.sessionId} aria-expanded={isOpen} onClick={onToggle}>
        <span className="number">{number}</span>
        <strong>{row.title}</strong>
        <span className="project">{row.project}</span>
        {!isOpen && <span className="gist">{lastParagraph(words)}</span>}
        <span className="state">{t(lang, `turn.${row.turn as Exclude<Row['turn'], 'seen'>}`)}</span>
        <span className="wait">{formatWait(lang, now - row.since)}</span>
      </button>
      {isOpen && <Details row={row} words={words} lang={lang} {...rest} />}
    </li>
  )
}

function Details({ row, words, lang, api, say }: Pick<Props, 'row' | 'lang' | 'api' | 'say'> & { words: string }) {
  const [failed, setFailed] = useState(false)
  const [mustCopy, setMustCopy] = useState(false)
  const command = resumeCommand(row)

  const attempt = (action: () => Promise<void>) => () => {
    setFailed(false)
    action().catch(() => setFailed(true))
  }
  const copy = () =>
    navigator.clipboard.writeText(command).then(() => say(t(lang, 'ui.copied')), () => say(t(lang, 'ui.copy_failed')))

  return (
    <div className="details">
      <blockquote>{words}</blockquote>
      <p className="where">
        {row.cwd}, {t(lang, 'ui.since', { time: clock(row.since) })}
        {!row.alive && `, ${t(lang, 'ui.closed')}`}
      </p>
      <div className="actions">
        <button type="button" className="main" onClick={attempt(async () => setMustCopy((await api.open(row.sessionId)) === 'unsupported'))}>
          {t(lang, 'ui.open')}
        </button>
        <button type="button" onClick={attempt(() => api.seen([row.sessionId]))}>{t(lang, 'ui.seen')}</button>
      </div>
      {failed && <p role="alert">{t(lang, 'ui.failed')}</p>}
      {mustCopy && (
        <div className="command">
          <p>{t(lang, 'ui.cannot_open')}</p>
          <code>{command}</code>
          <button type="button" onClick={() => void copy()}>{t(lang, 'ui.copy')}</button>
        </div>
      )}
    </div>
  )
}
