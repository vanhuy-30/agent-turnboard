// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { Board } from '@turnboard/core'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../src/App'
import { board, fakeApi, row } from './fake'

// jsdom has no WebGL, so this is also the browser that cannot draw the restaurant.
vi.mock('../src/kitchen/world', () => ({ createWorld: () => Promise.reject(new Error('no WebGL')) }))

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('turnboard.lang', 'en')
})
afterEach(cleanup)

async function show(first: Board) {
  const fake = fakeApi()
  await act(async () => void render(<App api={fake.api} />))
  const push = (b: Board) => act(async () => fake.push(b))
  await push(first)
  return { ...fake, push }
}
const ticket = (name: RegExp) => screen.getByRole('button', { name })
const press = (key: string) => act(async () => void fireEvent.keyDown(document.activeElement!, { key }))
const click = (el: HTMLElement) => act(async () => el.click())

test('the tab title counts what waits, without the old ones', async () => {
  const { push } = await show(board({ waiting: [row('a', 'asking'), row('b', 'done_unseen')], old: [row('c', 'done_unseen')] }))
  expect(document.title).toBe('(2) Turnboard')
  await push(board())
  expect(document.title).toBe('Turnboard')
  expect(screen.getByRole('heading', { name: 'Nothing is waiting for you' })).toBeTruthy()
})

test('shows a title as plain text, never as markup', async () => {
  const title = '<img src=x onerror=alert(1)>'
  await show(board({ waiting: [row('a', 'asking', { title, excerpt: '<b>ế 👨‍👩‍👧</b>?' })] }))
  expect(screen.getByText(title)).toBeTruthy()
  expect(screen.getByText('<b>ế 👨‍👩‍👧</b>?')).toBeTruthy()
  expect(document.querySelector('img')).toBeNull()
})

test.each([
  [row('a', 'needs_permission', { waitingTool: 'Bash' }), 'Wants to use Bash. Open the session to allow or deny it.'],
  [row('a', 'needs_permission'), 'Needs your permission. Open the session to allow or deny it.'],
  [row('a', 'asking', { waitingTool: 'AskUserQuestion' }), 'Has a question with choices for you. Open the session to answer.'],
  [row('a', 'asking', { excerpt: 'I found it.\n\nShip it?' }), 'Ship it?'],
  [row('a', 'interrupted'), 'Cut off while working. Open the session to continue.'],
  [row('a', 'done_unseen'), 'Finished. Open the session to read the answer.'],
])('says what a session waits for', async (r, words) => {
  await show(board({ waiting: [r] }))
  expect(screen.getByText(words)).toBeTruthy()
})

test('arrows move between tickets, Enter opens one, Escape closes it and keeps focus', async () => {
  await show(board({ waiting: [row('a', 'asking', { excerpt: 'First line.\n\nWhich one?' }), row('b', 'done_unseen')] }))
  ticket(/Title a/).focus()
  await press('ArrowDown')
  expect(document.activeElement).toBe(ticket(/Title b/))
  await press('ArrowDown')
  await press('ArrowUp')
  await click(document.activeElement as HTMLElement)
  expect(ticket(/Title a/).getAttribute('aria-expanded')).toBe('true')
  expect(screen.getByText(/First line/)).toBeTruthy()
  screen.getByRole('button', { name: 'Mark as seen' }).focus()
  await press('Escape')
  expect(ticket(/Title a/).getAttribute('aria-expanded')).toBe('false')
  expect(document.activeElement).toBe(ticket(/Title a/))
})

test('focus moves to a remaining ticket when the focused one goes', async () => {
  const { push } = await show(board({ waiting: [row('a', 'asking'), row('b', 'asking'), row('c', 'asking')] }))
  ticket(/Title b/).focus()
  await push(board({ waiting: [row('a', 'asking'), row('c', 'asking')] }))
  expect(document.activeElement).toBe(ticket(/Title c/))
  await push(board())
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Nothing is waiting for you' }))
})

test('marks one, all finished, or all old sessions as seen', async () => {
  const waiting = [row('a', 'asking'), row('b', 'done_unseen'), row('c', 'done_unseen')]
  const { api } = await show(board({ waiting, old: [row('d', 'done_unseen'), row('e', 'done_unseen')] }))
  await click(ticket(/Title a/))
  await click(screen.getByRole('button', { name: 'Mark as seen' }))
  await click(screen.getByRole('button', { name: 'Mark finished ones as seen' }))
  await click(screen.getByText('Finished over 7 days ago: 2'))
  await click(screen.getByRole('button', { name: 'Mark all of these as seen' }))
  expect(api.seen.mock.calls).toEqual([[['a']], [['b', 'c']], [['d', 'e']]])
})

test('offers a command when Desktop cannot open the session', async () => {
  const { api } = await show(board({ waiting: [row('a', 'asking', { cwd: "/code/it's here" })] }))
  await click(ticket(/Title a/))
  await click(screen.getByRole('button', { name: 'Open session' }))
  expect(api.open).toHaveBeenCalledWith('a')
  expect(screen.queryByText(/claude --resume/)).toBeNull()

  api.open.mockResolvedValueOnce('unsupported')
  await click(screen.getByRole('button', { name: 'Open session' }))
  const command = `cd '/code/it'\\''s here' && claude --resume a`
  expect(screen.getByText(command)).toBeTruthy()
  const writeText = vi.fn(() => Promise.resolve())
  Object.assign(navigator, { clipboard: { writeText } })
  await click(screen.getByRole('button', { name: 'Copy command' }))
  expect(writeText).toHaveBeenCalledWith(command)
  expect(screen.getByRole('status').textContent).toBe('Copied')
})

test('says so when an action fails', async () => {
  const { api } = await show(board({ waiting: [row('a', 'asking')] }))
  api.seen.mockRejectedValueOnce(new Error('down'))
  await click(ticket(/Title a/))
  await click(screen.getByRole('button', { name: 'Mark as seen' }))
  expect(screen.getByRole('alert').textContent).toBe('That did not work. Try again.')
})

test('says when the connection is lost or the page is not signed in', async () => {
  const { status, push } = await show(board({ waiting: [row('a', 'asking')] }))
  await act(async () => status('lost'))
  expect(screen.getByRole('alert').textContent).toContain('turnboard start')
  expect(ticket(/Title a/)).toBeTruthy()
  await act(async () => status('locked'))
  expect(screen.getByRole('alert').textContent).toContain('turnboard open')
  await push(board())
  expect(screen.queryByRole('alert')).toBeNull()
})

test('announces a session that starts waiting, but not the ones already there', async () => {
  const { push } = await show(board({ waiting: [row('a', 'asking')], working: [row('b', 'working')] }))
  const status = screen.getByRole('status')
  expect(status.textContent).toBe('')
  await push(board({ waiting: [row('a', 'asking'), row('b', 'needs_permission')] }))
  expect(status.textContent).toBe('Title b: Needs approval')
})

test('a session keeps its number while others come and go', async () => {
  const { push } = await show(board({ waiting: [row('a', 'asking')], working: [row('b', 'working')] }))
  const numberOf = (name: string) => within(screen.getByText(name).closest('li')!).getByText(/^\d+$/).textContent
  expect([numberOf('Title a'), numberOf('Title b')]).toEqual(['1', '2'])
  await push(board({ working: [row('b', 'working')] }))
  expect(numberOf('Title b')).toBe('2')
})

test('switches language and remembers it', async () => {
  await show(board({ waiting: [row('a', 'asking')] }))
  await click(screen.getByRole('button', { name: 'VI, Tiếng Việt' }))
  expect(screen.getByRole('heading', { name: '1 phiên chờ bạn' })).toBeTruthy()
  expect(document.documentElement.lang).toBe('vi')
  expect(localStorage.getItem('turnboard.lang')).toBe('vi')
})

test('starts in the language of the browser', async () => {
  localStorage.clear()
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['fr-FR', 'vi-VN', 'en-US'])
  await show(board())
  expect(screen.getByRole('heading', { name: 'Không có phiên nào chờ bạn' })).toBeTruthy()
})

test('the bell is off until turned on', async () => {
  await show(board())
  const bell = screen.getByRole('button', { name: 'Bell sound' })
  expect(bell.getAttribute('aria-pressed')).toBe('false')
  await click(bell)
  expect(bell.getAttribute('aria-pressed')).toBe('true')
  expect(localStorage.getItem('turnboard.bell')).toBe('on')
})
