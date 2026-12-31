import { classifyMessage, excerpt } from '@turnboard/core'
import { expect, test } from 'vitest'
import { parsePayload } from '../src/payload'
import { recorded } from './hook'

test.each([
  ['session-start', { type: 'started' }],
  ['session-resume', { type: 'started' }],
  ['prompt', { type: 'prompt' }],
  ['prompt-from-subagent', { type: 'auto_prompt' }],
  ['tool-start', { type: 'tool_start', tool: 'Bash' }],
  ['tool-start-subagent', { type: 'tool_start', tool: 'Bash', agentId: expect.any(String) }],
  ['tool-end', { type: 'tool_end', tool: 'Bash' }],
  ['permission', { type: 'permission_wait', tool: 'Bash' }],
  ['question-start', { type: 'question_wait', tool: 'AskUserQuestion' }],
  ['question-permission', { type: 'question_wait', tool: 'AskUserQuestion' }],
  ['question-end', { type: 'tool_end', tool: 'AskUserQuestion' }],
  ['stop', { type: 'stopped', lastMessage: 'The login button works again.', subagentsRunning: false }],
  ['stop-question', { type: 'stopped', lastMessage: 'Keep the old button or remove it?' }],
  ['stop-subagent-running', { type: 'stopped', subagentsRunning: true }],
  ['stop-failure', { type: 'failed' }],
  ['interrupt', { type: 'user_interrupt' }],
  ['session-end', { type: 'ended' }],
])('%s', async (name, expected) => {
  expect(parsePayload(await recorded(name), 42)).toMatchObject({
    sessionId: '11111111-2222-4333-8444-555555555555', cwd: '/Users/me/code/shop-app', at: 42, ...expected,
  })
})

test('a stop by something other than the user is a failure', async () => {
  expect(parsePayload(await recorded('interrupt', { source: 'session' }), 1)).toMatchObject({ type: 'failed' })
})

test('a failed tool has ended too', async () => {
  expect(parsePayload(await recorded('tool-end', { hook_event_name: 'PostToolUseFailure' }), 1)).toMatchObject({ type: 'tool_end' })
})

test.each([['1', 'interactive'], ['0', 'headless'], ['', 'unknown']])('attended %j is %s', async (attended, kind) => {
  expect(parsePayload(await recorded('prompt', {}, { CLAUDE_CODE_SESSION_ATTENDED: attended }), 1)).toMatchObject({ kind })
})

test('carries the Desktop id only when there is one', async () => {
  expect(parsePayload(await recorded('prompt', {}, { CLAUDE_CODE_HOST_SESSION_ID: 'local_1' }), 1)?.hostSessionId).toBe('local_1')
  expect(parsePayload(await recorded('prompt'), 1)?.hostSessionId).toBeUndefined()
})

test('a question after a long code block is still a question', async () => {
  const message = 'Here:\n\n```sh\n' + 'echo ok\n'.repeat(200) + '```\n\nShall I run it?'
  const event = parsePayload(await recorded('stop', { last_assistant_message: message }), 1)!
  expect(classifyMessage(event.lastMessage!)).toBe('asking')
  expect(excerpt(event.lastMessage!)).toBe([...message].slice(-500).join(''))
})

test.each([
  null, 'text', [], {}, { session_id: 'a' }, { session_id: 1, cwd: '/', hook_event_name: 'Stop' },
  { session_id: '', cwd: '/', hook_event_name: 'Stop' }, { session_id: 'a', cwd: '/', hook_event_name: 'Notification' },
])('ignores %j', (raw) => {
  expect(parsePayload(raw, 1)).toBeNull()
})
