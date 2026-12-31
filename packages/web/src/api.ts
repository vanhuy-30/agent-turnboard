import type { Board } from '@turnboard/core'

const RETRY_MS = 3000

/** `locked`: the daemon answers but does not know this browser. */
export type Problem = 'lost' | 'locked'
export type Watcher = { onBoard(b: Board): void; onProblem(p: Problem): void }
export type Api = {
  watch(w: Watcher): () => void
  seen(ids: string[]): Promise<void>
  open(id: string): Promise<'opened' | 'unsupported'>
}

const post = (path: string, body?: unknown) => fetch(path, { method: 'POST', body: body === undefined ? null : JSON.stringify(body) })

/** `turnboard open` puts the token behind `#`, which browsers never send to a server. */
export async function login(): Promise<void> {
  const token = new URLSearchParams(location.hash.slice(1)).get('t')
  if (!token) return
  history.replaceState(null, '', location.pathname)
  await post('/api/login', { token }).catch(() => {})
}

export function createApi(): Api {
  return {
    watch({ onBoard, onProblem }) {
      let source: EventSource
      let retry: ReturnType<typeof setTimeout> | undefined
      let stopped = false

      function connect() {
        source = new EventSource('/api/events')
        source.onmessage = (e: MessageEvent<string>) => onBoard(JSON.parse(e.data) as Board)
        source.onerror = () => void explain()
      }

      async function explain() {
        // An EventSource never tells why it failed, so ask in a way that does.
        const locked = await fetch('/api/board').then((r) => r.status === 401, () => false)
        if (stopped) return
        onProblem(locked ? 'locked' : 'lost')
        if (source.readyState !== EventSource.CLOSED) return
        clearTimeout(retry)
        retry = setTimeout(connect, RETRY_MS)
      }

      connect()
      return () => {
        stopped = true
        clearTimeout(retry)
        source.close()
      }
    },

    async seen(ids) {
      const res = await post('/api/seen', { ids })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
    },

    async open(id) {
      const res = await post(`/api/sessions/${id}/open`)
      if (res.status === 501) return 'unsupported'
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return 'opened'
    },
  }
}
