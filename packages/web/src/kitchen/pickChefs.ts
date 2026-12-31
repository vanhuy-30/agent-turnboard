import type { Board, Row } from '@turnboard/core'

/** The restaurant has few places; the tickets beside it always show every session. */
export function pickChefs(board: Board, places: number): { rows: Row[]; outside: number } {
  const finished = (r: Row) => r.turn === 'done_unseen'
  const all = [...board.waiting.filter((r) => !finished(r)), ...board.working, ...board.waiting.filter(finished)]
  return { rows: all.slice(0, places), outside: Math.max(0, all.length - places) }
}

/** Small numbers that tie a ticket to a chef. A session keeps its number while it is shown. */
export function assignNumbers(previous: Map<string, number>, ids: string[]): Map<string, number> {
  const taken = new Set(ids.flatMap((id) => previous.get(id) ?? []))
  let next = 1
  return new Map(ids.map((id) => {
    const kept = previous.get(id)
    if (kept !== undefined) return [id, kept]
    while (taken.has(next)) next++
    taken.add(next)
    return [id, next]
  }))
}
