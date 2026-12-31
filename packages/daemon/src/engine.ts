import { applyEvent, buildBoard, markSeen, reconcile, type Board, type SessionEvent } from '@turnboard/core'
import type { Claude } from './claude'
import { drainSpool, watchSpool } from './spool'
import type { Store } from './store'

const POLL_MS = 15_000
const PURGE_MS = 86_400_000

export class UnknownSession extends Error {
  override message = 'Unknown session'
}

export interface Engine {
  start(): Promise<void>
  stop(): Promise<void>
  board(): Board
  markSeen(ids: string[]): void
  open(id: string): Promise<void>
  onChange(cb: (b: Board) => void): () => void
}

/** Owns `store` and closes it on stop. */
export function createEngine(o: { store: Store; claude: Pick<Claude, 'listSessions' | 'open'>; spoolDir: string; now?: () => number }): Engine {
  const { store, claude, spoolDir, now = Date.now } = o
  const listeners = new Set<(b: Board) => void>()
  const timers: NodeJS.Timeout[] = []
  let spool: { stop(): void } | undefined
  let polling: Promise<void> | undefined
  let stopped = false
  let lastBoard = ''
  let lastProblem = ''

  const board = () => buildBoard(store.all(), now())

  function publish() {
    const current = board()
    const text = JSON.stringify(current)
    if (text === lastBoard) return
    lastBoard = text
    for (const listener of listeners) listener(current)
  }

  function onEvent(e: SessionEvent) {
    const s = applyEvent(store.get(e.sessionId), e)
    // `claude agents` cannot tell that a script runs this one, so we have to remember it, but not its words.
    store.save(s.kind === 'headless' ? { ...s, excerpt: null, heldQuestion: null } : s)
    publish()
  }

  async function pollOnce() {
    const askedAt = now()
    try {
      const live = await claude.listSessions()
      if (stopped) return
      const known = store.all()
      const before = new Set(known)
      for (const s of reconcile(known, live, askedAt)) if (!before.has(s)) store.save(s)
      lastProblem = ''
    } catch (error) {
      // Not knowing is not the same as every session being gone, so nothing changes.
      if (String(error) !== lastProblem) console.error('Could not list Claude Code sessions:', error)
      lastProblem = String(error)
    }
    if (!stopped) publish()
  }

  function poll() {
    polling ??= pollOnce().finally(() => (polling = undefined))
    return polling
  }

  return {
    async start() {
      store.purge(now())
      await drainSpool(spoolDir, onEvent).catch((error) => console.error('Could not read session events:', error))
      await poll()
      spool = watchSpool(spoolDir, onEvent)
      timers.push(setInterval(() => void poll(), POLL_MS), setInterval(() => store.purge(now()), PURGE_MS))
    },
    async stop() {
      if (stopped) return
      stopped = true
      spool?.stop()
      timers.forEach(clearInterval)
      await polling
      store.close()
    },
    board,
    markSeen(ids) {
      for (const id of ids) {
        const s = store.get(id)
        if (s) store.save(markSeen(s, now()))
      }
      publish()
    },
    async open(id) {
      const s = store.get(id)
      if (!s) throw new UnknownSession()
      await claude.open({ sessionId: s.sessionId, hostSessionId: s.hostSessionId, cwd: s.cwd })
    },
    onChange(cb) {
      listeners.add(cb)
      return () => void listeners.delete(cb)
    },
  }
}
