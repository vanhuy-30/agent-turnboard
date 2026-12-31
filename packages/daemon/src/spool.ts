import { mkdirSync, watch } from 'node:fs'
import { mkdir, readFile, readdir, rename, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { SessionEvent } from '@turnboard/core'
import { parsePayload } from './payload'

const KEEP_BAD = 100
const ABANDONED_AFTER_MS = 60_000
const RESCAN_MS = 5000

type OnEvent = (e: SessionEvent) => void

/** Handles waiting events, oldest first. A file goes only after `onEvent` returned, so a crash repeats events, never loses them. */
export async function drainSpool(dir: string, onEvent: OnEvent, isStopped = () => false): Promise<number> {
  const files = await list(dir)
  let handled = 0
  let bad = 0
  for (const { name, at } of files) {
    if (isStopped()) break
    const path = join(dir, name)
    if (name.startsWith('.tmp.')) {
      if (Date.now() - at > ABANDONED_AFTER_MS) await rm(path, { force: true })
      continue
    }
    const event = await readEvent(path, at)
    if (isStopped()) break
    if (event) {
      onEvent(event)
      await rm(path, { force: true })
      handled++
    } else {
      await mkdir(join(dir, 'bad'), { recursive: true, mode: 0o700 })
      await rename(path, join(dir, 'bad', name))
      bad++
    }
  }
  if (bad > 0) await trimBad(join(dir, 'bad'))
  return handled
}

export function watchSpool(dir: string, onEvent: OnEvent, onError: (error: unknown) => void = console.error): { stop(): void } {
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  let stopped = false
  let running = false
  let again = false

  async function drain() {
    if (running) {
      again = true
      return
    }
    running = true
    do {
      again = false
      await drainSpool(dir, onEvent, () => stopped).catch(onError)
    } while (again && !stopped)
    running = false
  }

  const watcher = watch(dir, () => void drain())
  watcher.on('error', onError)
  // fs.watch can miss changes.
  const timer = setInterval(() => void drain(), RESCAN_MS)
  void drain()
  return {
    stop() {
      stopped = true
      watcher.close()
      clearInterval(timer)
    },
  }
}

async function list(dir: string): Promise<{ name: string; at: number }[]> {
  const names = await readdir(dir).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return []
    throw error
  })
  const files = await Promise.all(
    names
      .filter((n) => n.startsWith('.tmp.') || n.endsWith('.json'))
      .map(async (name) => ({ name, at: (await stat(join(dir, name)).catch(() => null))?.mtimeMs })),
  )
  return files.filter((f): f is { name: string; at: number } => f.at !== undefined).sort((a, b) => a.at - b.at)
}

async function readEvent(path: string, at: number): Promise<SessionEvent | null> {
  const content = await readFile(path, 'utf8')
  try {
    return parsePayload(JSON.parse(content), at)
  } catch {
    return null
  }
}

async function trimBad(dir: string): Promise<void> {
  const files = await list(dir)
  await Promise.all(files.slice(0, Math.max(0, files.length - KEEP_BAD)).map(({ name }) => rm(join(dir, name), { force: true })))
}
