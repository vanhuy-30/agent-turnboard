#!/usr/bin/env node
// Stands in for `claude`. FAKE_CLAUDE_DIR holds agents.txt, what `agents --json` prints; FAIL and HANG are special.
import { appendFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.env.FAKE_CLAUDE_DIR
const args = process.argv.slice(2)
appendFileSync(join(dir, 'calls.jsonl'), JSON.stringify({ args, cwd: process.cwd() }) + '\n')
const mode = readFileSync(join(dir, 'agents.txt'), 'utf8')
if (mode === 'FAIL') process.exit(1)
if (mode === 'HANG') setTimeout(() => {}, 60_000)
else if (args[0] === '--version') console.log('2.1.358 (Claude Code)')
else if (args[0] === 'agents') console.log(mode)
else if (args[1] === 'list') console.log(mode)
