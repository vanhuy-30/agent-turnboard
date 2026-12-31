import { formatWait, t, type Board, type Lang, type Row } from '@turnboard/core'
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react'
import type { Api, Problem } from './api'
import { ringBell } from './bell'
import { Kitchen, timeOfDay } from './kitchen/Kitchen'
import { assignNumbers } from './kitchen/pickChefs'
import { useBell, useLang } from './settings'
import { projectStyle, Ticket } from './tickets/Ticket'
import { clock } from './words'

const MINUTE = 60_000

type Shown = { board: Board; numbers: Map<string, number> }

export function App({ api }: { api: Api }) {
  const [lang, setLang] = useLang()
  const [bell, setBell] = useBell()
  const [shown, setShown] = useState<Shown | null>(null)
  const [problem, setProblem] = useState<Problem | null>(null)
  const [failed, setFailed] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [status, setStatus] = useState('')
  const [rings, setRings] = useState(0)
  const [canDraw, setCanDraw] = useState(true)
  const now = useNow(shown)
  const time = timeOfDay(now)

  const onBoard = useEffectEvent((board: Board) => {
    setProblem(null)
    const came = shown ? startedWaiting(shown.board, board) : []
    if (came.length) {
      setStatus(came.map((r) => `${r.title}: ${t(lang, `turn.${r.turn as 'asking'}`)}`).join('. '))
      setRings((n) => n + 1)
      if (bell) ringBell()
    }
    const ids = [...board.waiting, ...board.working].map((r) => r.sessionId)
    setShown({ board, numbers: assignNumbers(shown?.numbers ?? new Map(), ids) })
    if (!board.waiting.some((r) => r.sessionId === openId)) setOpenId(null)
  })
  useEffect(() => api.watch({ onBoard: (b) => onBoard(b), onProblem: setProblem }), [api])

  const waiting = shown?.board.waiting ?? []
  const list = useTicketFocus(waiting)
  const heading = !shown ? t(lang, 'ui.loading') : waiting.length ? t(lang, 'ui.waiting', { n: waiting.length }) : t(lang, 'ui.none')
  useEffect(() => {
    document.title = waiting.length ? `(${waiting.length}) Turnboard` : 'Turnboard'
  }, [waiting.length])
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  const seen = (rows: Row[]) => {
    setFailed(false)
    api.seen(rows.map((r) => r.sessionId)).catch(() => setFailed(true))
  }
  const select = (id: string | null) => {
    setOpenId(id && waiting.some((r) => r.sessionId === id) ? id : null)
    if (id) list.reveal(id)
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape' && openId) {
      list.focus(openId)
      setOpenId(null)
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (list.step(e.key === 'ArrowDown' ? 1 : -1)) e.preventDefault()
    }
  }

  const finished = waiting.filter((r) => r.turn === 'done_unseen')
  return (
    <div className={`app ${canDraw ? '' : 'flat'}`} data-time={time}>
      <main className="panel" onKeyDown={onKeyDown}>
        <header>
          <h1>Turnboard</h1>
          <time>{clock(now)}</time>
          <button type="button" className="bell" aria-pressed={bell} aria-label={t(lang, 'ui.bell')} title={t(lang, 'ui.bell')} onClick={() => setBell(!bell)}>
            <BellIcon off={!bell} />
          </button>
          <LangSwitch lang={lang} onChange={setLang} />
        </header>
        {problem && (
          <p role="alert" className="notice">
            {t(lang, problem === 'locked' ? 'ui.locked' : 'ui.lost')} <code>turnboard {problem === 'locked' ? 'open' : 'start'}</code>
          </p>
        )}
        {failed && <p role="alert" className="notice">{t(lang, 'ui.failed')}</p>}

        <h2 ref={list.heading} tabIndex={-1}>{heading}</h2>
        <ul ref={list.ref} className="tickets" onFocus={list.onFocus} onBlur={list.onBlur}>
          {waiting.map((row) => (
            <Ticket
              key={row.sessionId} row={row} number={shown!.numbers.get(row.sessionId)!} now={now} lang={lang} api={api}
              isOpen={openId === row.sessionId} onToggle={() => setOpenId(openId === row.sessionId ? null : row.sessionId)} say={setStatus}
            />
          ))}
        </ul>
        {finished.length > 1 && <button type="button" className="plain" onClick={() => seen(finished)}>{t(lang, 'ui.seen_all')}</button>}

        {shown && <Working rows={shown.board.working} numbers={shown.numbers} now={now} lang={lang} />}
        {shown && shown.board.old.length > 0 && (
          <details className="old">
            <summary>{t(lang, 'ui.old', { n: shown.board.old.length })}</summary>
            <ul>{shown.board.old.map((r) => <li key={r.sessionId}>{r.title}</li>)}</ul>
            <button type="button" className="plain" onClick={() => seen(shown.board.old)}>{t(lang, 'ui.old_seen')}</button>
          </details>
        )}
        <p role="status" className="status">{status}</p>
      </main>
      {canDraw && shown && (
        <Kitchen
          board={shown.board} numbers={shown.numbers} selected={openId} onSelect={select}
          onUnavailable={() => setCanDraw(false)} time={time} lang={lang} rings={rings}
        />
      )}
    </div>
  )
}

function Working({ rows, numbers, now, lang }: { rows: Row[]; numbers: Map<string, number>; now: number; lang: Lang }) {
  if (!rows.length) return null
  return (
    <>
      <h2>{t(lang, 'ui.cooking', { n: rows.length })}</h2>
      <ul className="working">
        {rows.map((r) => (
          <li key={r.sessionId} style={projectStyle(r.project)}>
            <span className="number">{numbers.get(r.sessionId)}</span>
            <strong>{r.title}</strong>
            <span className="wait">{formatWait(lang, now - r.since)}</span>
          </li>
        ))}
      </ul>
    </>
  )
}

function LangSwitch({ lang, onChange }: { lang: Lang; onChange: (l: Lang) => void }) {
  return (
    <div className="lang" role="group" aria-label={t(lang, 'ui.language')}>
      <button type="button" lang="vi" aria-label="VI, Tiếng Việt" aria-pressed={lang === 'vi'} onClick={() => onChange('vi')}>VI</button>
      <button type="button" lang="en" aria-label="EN, English" aria-pressed={lang === 'en'} onClick={() => onChange('en')}>EN</button>
    </div>
  )
}

function BellIcon({ off }: { off: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M4 17h16M6 17a6 6 0 0 1 12 0M12 11V8M10 8h4" />
      {off && <path d="M4 4l16 16" />}
    </svg>
  )
}

function startedWaiting(before: Board, after: Board): Row[] {
  const known = new Set([...before.waiting, ...before.old].map((r) => `${r.sessionId} ${r.turn} ${r.since}`))
  return after.waiting.filter((r) => !known.has(`${r.sessionId} ${r.turn} ${r.since}`))
}

/** The time, renewed on each full minute and whenever `trigger` changes. */
function useNow(trigger: unknown): number {
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const timer = setTimeout(() => setTick((n) => n + 1), MINUTE - (Date.now() % MINUTE))
    return () => clearTimeout(timer)
  }, [tick])
  return useMemo(() => Date.now(), [tick, trigger])
}

/** Keyboard position in the list, which must survive a ticket leaving on its own. */
function useTicketFocus(rows: Row[]) {
  const ref = useRef<HTMLUListElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const focused = useRef<string | null>(null)
  const order = useRef<string[]>([])
  const buttons = () => [...(ref.current?.querySelectorAll<HTMLElement>('[data-ticket]') ?? [])]
  const find = (id: string) => buttons().find((b) => b.dataset.ticket === id)

  useLayoutEffect(() => {
    const lost = focused.current
    if (lost && !find(lost)) {
      const next = buttons()[Math.min(order.current.indexOf(lost), rows.length - 1)] ?? heading.current
      focused.current = null
      next?.focus()
    }
    order.current = rows.map((r) => r.sessionId)
  }, [rows])

  return {
    ref,
    heading,
    focus: (id: string) => find(id)?.focus(),
    reveal: (id: string) => requestAnimationFrame(() => find(id)?.scrollIntoView({ block: 'nearest' })),
    step(by: number): boolean {
      const all = buttons()
      const at = all.findIndex((b) => b.dataset.ticket === focused.current)
      if (at < 0) return false
      all[Math.max(0, Math.min(all.length - 1, at + by))]!.focus()
      return true
    },
    onFocus(e: FocusEvent) {
      focused.current = e.target.closest('li')?.querySelector<HTMLElement>('[data-ticket]')?.dataset.ticket ?? null
    },
    onBlur(e: FocusEvent) {
      if (e.relatedTarget || e.target.isConnected) focused.current = null
    },
  }
}
