import { t, type Board, type Lang } from '@turnboard/core'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { hash, projectColor } from '../words'
import { pickChefs } from './pickChefs'
import type { World } from './world'

const PLACES = 8
const TIMES = { morning: 5, noon: 10, evening: 16, night: 19 }

export type TimeOfDay = keyof typeof TIMES
export function timeOfDay(now: number): TimeOfDay {
  const hour = new Date(now).getHours()
  if (hour < TIMES.morning || hour >= TIMES.night) return 'night'
  return hour < TIMES.noon ? 'morning' : hour < TIMES.evening ? 'noon' : 'evening'
}

type Props = {
  board: Board
  numbers: Map<string, number>
  selected: string | null
  onSelect: (id: string | null) => void
  onUnavailable: () => void
  time: TimeOfDay
  lang: Lang
  /** Grows by one each time a session starts to wait. */
  rings: number
}

/** The tickets hold everything there is to read, so assistive tech skips this. */
export function Kitchen({ board, numbers, selected, onSelect, onUnavailable, time, lang, rings }: Props) {
  const host = useRef<HTMLElement>(null)
  const [world, setWorld] = useState<World | null>(null)
  const select = useEffectEvent(onSelect)
  const giveUp = useEffectEvent(onUnavailable)

  useEffect(() => {
    let made: World | undefined
    let gone = false
    import('./world')
      .then(({ createWorld }) => createWorld(host.current!, (id) => select(id)))
      .then((w) => {
        if (gone) return w.dispose()
        made = w
        setWorld(w)
      })
      .catch((error: unknown) => {
        console.warn('The restaurant cannot be drawn here:', error)
        if (!gone) giveUp()
      })
    return () => {
      gone = true
      made?.dispose()
    }
  }, [])

  useEffect(() => world?.setTime(time), [world, time])
  useEffect(() => {
    const { rows, outside } = pickChefs(board, PLACES)
    world?.update({
      guests: rows.map((r) => ({
        id: r.sessionId, turn: r.turn, title: r.title, number: numbers.get(r.sessionId)!, color: projectColor(r.project), look: hash(r.sessionId),
      })),
      selected,
      outside: outside ? t(lang, 'ui.outside', { n: outside }) : '',
    })
  }, [world, board, numbers, selected, lang])
  useEffect(() => {
    if (rings) world?.ring()
  }, [world, rings])

  return <section className="stage" ref={host} aria-hidden="true" />
}
