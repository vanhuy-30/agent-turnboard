import type { Board, Row, Turn } from '@turnboard/core'
import { vi } from 'vitest'
import type { Api, Watcher } from '../src/api'

const SINCE = Date.now() - 5 * 60_000

export function row(sessionId: string, turn: Turn, over: Partial<Row> = {}): Row {
  return {
    sessionId, turn, title: `Title ${sessionId}`, project: 'shop-app', cwd: '/code/shop-app', alive: true,
    since: SINCE, excerpt: null, waitingTool: null, ...over,
  }
}

export const board = (over: Partial<Board> = {}): Board => ({ waiting: [], old: [], working: [], ...over })

export function fakeApi() {
  let watcher: Watcher | undefined
  const api = {
    watch: (w: Watcher) => {
      watcher = w
      return () => (watcher = undefined)
    },
    seen: vi.fn<Api['seen']>(() => Promise.resolve()),
    open: vi.fn<Api['open']>(() => Promise.resolve('opened')),
  }
  return { api, push: (b: Board) => watcher!.onBoard(b), status: (s: 'lost' | 'locked') => watcher!.onProblem(s) }
}
