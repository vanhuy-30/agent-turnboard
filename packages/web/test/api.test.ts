// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createApi, login } from '../src/api'
import { board } from './fake'

class FakeEvents {
  static all: FakeEvents[] = []
  static readonly CLOSED = 2
  readyState = 1
  onmessage?: (e: { data: string }) => void
  onerror?: () => void
  close = vi.fn(() => (this.readyState = 2))
  constructor(readonly url: string) {
    FakeEvents.all.push(this)
  }
}
const fetchMock = vi.fn<typeof fetch>()
beforeEach(() => {
  vi.useFakeTimers()
  FakeEvents.all = []
  vi.stubGlobal('EventSource', FakeEvents)
  vi.stubGlobal('fetch', fetchMock.mockReset().mockResolvedValue(new Response(null, { status: 204 })))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('trades the token in the link for a cookie and hides it', async () => {
  history.replaceState(null, '', '/#t=secret')
  await login()
  expect(fetchMock).toHaveBeenCalledWith('/api/login', expect.objectContaining({ method: 'POST', body: '{"token":"secret"}' }))
  expect(location.hash).toBe('')
  fetchMock.mockClear()
  await login()
  expect(fetchMock).not.toHaveBeenCalled()
})

test('passes on boards, reports a lost connection and opens a new one when the browser gave up', async () => {
  const w = { onBoard: vi.fn(), onProblem: vi.fn() }
  const stop = createApi().watch(w)
  const [first] = FakeEvents.all
  first!.onmessage!({ data: JSON.stringify(board()) })
  expect(w.onBoard).toHaveBeenCalledWith(board())

  fetchMock.mockRejectedValueOnce(new TypeError('down'))
  first!.onerror!()
  await vi.advanceTimersByTimeAsync(3000)
  expect(w.onProblem).toHaveBeenLastCalledWith('lost')
  expect(FakeEvents.all).toHaveLength(1)

  first!.readyState = 2
  fetchMock.mockResolvedValueOnce(new Response(null, { status: 401 }))
  first!.onerror!()
  await vi.advanceTimersByTimeAsync(3000)
  expect(w.onProblem).toHaveBeenLastCalledWith('locked')
  expect(FakeEvents.all).toHaveLength(2)

  stop()
  expect(FakeEvents.all[1]!.close).toHaveBeenCalled()
})

test('says when a session cannot be opened, and fails on other errors', async () => {
  const api = createApi()
  await expect(api.open('a')).resolves.toBe('opened')
  fetchMock.mockResolvedValueOnce(new Response(null, { status: 501 }))
  await expect(api.open('a')).resolves.toBe('unsupported')
  fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }))
  await expect(api.open('a')).rejects.toThrow()
  fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }))
  await expect(api.seen(['a'])).rejects.toThrow()
})
