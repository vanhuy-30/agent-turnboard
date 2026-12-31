import { expect, test } from 'vitest'
import { assignNumbers, pickChefs } from '../src/kitchen/pickChefs'
import { board, row } from './fake'

test('urgent sessions get a place first, then running ones, then finished ones', () => {
  const b = board({
    waiting: [row('ask', 'asking'), row('cut', 'interrupted'), row('done1', 'done_unseen'), row('done2', 'done_unseen')],
    working: [row('run', 'working')],
    old: [row('old', 'done_unseen')],
  })
  const ids = (places: number) => pickChefs(b, places).rows.map((r) => r.sessionId)
  expect(ids(8)).toEqual(['ask', 'cut', 'run', 'done1', 'done2'])
  expect(ids(3)).toEqual(['ask', 'cut', 'run'])
  expect(pickChefs(b, 3).outside).toBe(2)
  expect(pickChefs(b, 8).outside).toBe(0)
})

test('numbers stay with their session and free ones are used again', () => {
  const first = assignNumbers(new Map(), ['a', 'b', 'c'])
  expect([...first]).toEqual([['a', 1], ['b', 2], ['c', 3]])
  const second = assignNumbers(first, ['c', 'd', 'a'])
  expect(Object.fromEntries(second)).toEqual({ a: 1, c: 3, d: 2 })
})
