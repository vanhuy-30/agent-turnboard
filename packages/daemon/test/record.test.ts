import { spawnSync } from 'node:child_process'
import { chmodSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { fixture, recorded, runHook, spoolFiles, tempHome } from './hook'

const silent = { code: 0, stdout: '', stderr: '' }

test('writes one private file and leaves no temporary file', async () => {
  const home = tempHome()
  expect(await runHook(home, fixture('stop'))).toEqual(silent)
  const files = spoolFiles(home)
  expect(files).toEqual([expect.stringMatching(/^[^.].*\.json$/)])
  expect(statSync(join(home, '.turnboard/spool', files[0]!)).mode & 0o777).toBe(0o600)
})

test('never writes commands, tool output or what the user typed', async () => {
  for (const name of ['tool-end', 'permission', 'prompt']) {
    const event = await recorded(name)
    expect(Object.keys(event).sort()).toEqual([
      'agent_id', 'attended', 'auto_prompt', 'background_types', 'cwd', 'hook_event_name', 'host_session_id',
      'last_assistant_message', 'session_id', 'source', 'tool_name',
    ])
    expect(JSON.stringify(event)).not.toMatch(/touch|secret|login/)
  }
})

test('keeps what the board needs', async () => {
  expect(await recorded('stop-subagent-running', {}, { CLAUDE_CODE_SESSION_ATTENDED: '1', CLAUDE_CODE_HOST_SESSION_ID: 'local_1' }))
    .toMatchObject({ hook_event_name: 'Stop', background_types: ['subagent'], attended: '1', host_session_id: 'local_1' })
  expect(await recorded('prompt-from-subagent')).toMatchObject({ auto_prompt: true })
  expect(await recorded('prompt')).toMatchObject({ auto_prompt: false })
})

test('keeps the last 500 characters of a message', async () => {
  const event = await recorded('stop', { last_assistant_message: 'x'.repeat(5000) + 'ế👍' })
  expect([...(event.last_assistant_message as string)]).toHaveLength(500)
  expect(event.last_assistant_message).toMatch(/xế👍$/)
})

test('stays silent and succeeds when it cannot record', async () => {
  expect(await runHook(tempHome({ spool: false }), fixture('stop'))).toEqual(silent)

  const broken = tempHome()
  for (const input of ['{"session_id":', '[]', '']) expect(await runHook(broken, input)).toEqual(silent)
  expect(spoolFiles(broken)).toEqual([])

  const locked = tempHome()
  chmodSync(join(locked, '.turnboard/spool'), 0o500)
  expect(await runHook(locked, fixture('stop'))).toEqual(silent)

  const noJq = tempHome()
  const script = join(noJq, 'record.sh')
  const source = readFileSync(join(import.meta.dirname, '../../../plugin/hooks/record.sh'), 'utf8')
  writeFileSync(script, source.replaceAll('/usr/bin/jq', '/nowhere/jq'))
  expect(await runHook(noJq, fixture('stop'), {}, script)).toEqual(silent)
  expect(spoolFiles(noJq)).toEqual([])
})

test('50 hooks at once write 50 events', async () => {
  const home = tempHome()
  await Promise.all(Array.from({ length: 50 }, () => runHook(home, fixture('tool-start'))))
  expect(spoolFiles(home)).toHaveLength(50)
})

test('hooks.json calls the hook for every event the board uses', () => {
  const { hooks } = JSON.parse(readFileSync(join(import.meta.dirname, '../../../plugin/hooks/hooks.json'), 'utf8'))
  expect(Object.keys(hooks).sort()).toEqual([
    'Interrupt', 'PermissionRequest', 'PostToolUse', 'PostToolUseFailure', 'PreToolUse', 'SessionEnd', 'SessionStart', 'Stop', 'StopFailure',
    'UserPromptSubmit',
  ])
  for (const [group] of Object.values<[{ hooks: object[] }]>(hooks)) {
    expect(group.hooks).toEqual([{ type: 'command', command: 'sh "${CLAUDE_PLUGIN_ROOT}/hooks/record.sh" 2>/dev/null || true', timeout: 1 }])
  }
  // Sessions still open after an uninstall keep calling a hook that is gone.
  const { command } = hooks.Stop[0].hooks[0]
  const gone = spawnSync('/bin/sh', ['-c', command], { env: { CLAUDE_PLUGIN_ROOT: '/nowhere' }, encoding: 'utf8' })
  expect([gone.status, gone.stdout, gone.stderr]).toEqual([0, '', ''])
})
