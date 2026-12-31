import { closeSync, openSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import type { Session } from '@turnboard/core'

const DAY_MS = 86_400_000
const KEEP_HANDLED_MS = 30 * DAY_MS

export interface Store {
  get(id: string): Session | null
  all(): Session[]
  save(s: Session): void
  purge(now: number): void
  close(): void
}

export function openStore(file: string): Store {
  // SQLite gives its side files the same permissions as this one.
  if (file !== ':memory:') closeSync(openSync(file, 'a', 0o600))
  const db = new DatabaseSync(file)
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA secure_delete = ON;
    CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    INSERT OR IGNORE INTO meta VALUES ('schema_version', '1');
    CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, turn TEXT NOT NULL, handled_at REAL, data TEXT NOT NULL);
  `)
  const get = db.prepare('SELECT data FROM sessions WHERE id = ?')
  const all = db.prepare('SELECT data FROM sessions')
  const save = db.prepare('INSERT OR REPLACE INTO sessions (id, turn, handled_at, data) VALUES (?, ?, ?, ?)')
  const purge = db.prepare("DELETE FROM sessions WHERE turn = 'seen' AND handled_at < ?")
  // Runs from scripts never show on the board, so nobody can mark them seen.
  const purgeScripts = db.prepare(
    "DELETE FROM sessions WHERE data ->> 'kind' = 'headless' AND data ->> 'alive' = 0 AND data ->> 'lastEventAt' < ?",
  )
  const read = (row: unknown) => JSON.parse((row as { data: string }).data) as Session

  return {
    get: (id) => {
      const row = get.get(id)
      return row ? read(row) : null
    },
    all: () => all.all().map(read),
    save: (s) => void save.run(s.sessionId, s.turn, s.handledAt, JSON.stringify(s)),
    purge: (now) => {
      purge.run(now - KEEP_HANDLED_MS)
      purgeScripts.run(now - DAY_MS)
    },
    close: () => db.close(),
  }
}
