/** Where things stand. x runs along the counter, z from the back wall to the guests. */
export const STOVES = Array.from({ length: 8 }, (_, i) => -5.6 + i * 1.6)
export const DEPTH = { cook: -3.05, stove: -2.2, aisle: -0.55, serve: 1.2, counter: 2.05 }
export const DOOR = { x: -8.6, z: DEPTH.aisle }
/** Seen from the default camera, each place at the counter falls between two stoves, so nobody is hidden. */
export const servingX = (station: number) => STOVES[station]! + 0.24
