import type { Lang } from '@turnboard/core'
import { useState } from 'react'

function read(key: string): string | null {
  try {
    return localStorage.getItem(`turnboard.${key}`)
  } catch {
    return null
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(`turnboard.${key}`, value)
  } catch {
    // Private windows may refuse; the choice then lasts until the page closes.
  }
}

function browserLang(): Lang {
  const known = navigator.languages.map((l) => l.slice(0, 2)).find((l) => l === 'vi' || l === 'en')
  return known === 'vi' ? 'vi' : 'en'
}

export function useLang(): [Lang, (l: Lang) => void] {
  const [lang, set] = useState<Lang>(() => {
    const saved = read('lang')
    return saved === 'vi' || saved === 'en' ? saved : browserLang()
  })
  return [lang, (l) => (write('lang', l), set(l))]
}

export function useBell(): [boolean, (on: boolean) => void] {
  const [on, set] = useState(() => read('bell') === 'on')
  return [on, (v) => (write('bell', v ? 'on' : 'off'), set(v))]
}
