let audio: AudioContext | undefined

/** A counter bell: two slightly sharp partials that die away. */
export function ringBell() {
  audio ??= new AudioContext()
  void audio.resume()
  const at = audio.currentTime
  for (const [frequency, volume, length] of [[1870, 0.16, 1.1], [4990, 0.05, 0.5]] as const) {
    const tone = audio.createOscillator()
    const gain = audio.createGain()
    tone.frequency.value = frequency
    gain.gain.setValueAtTime(volume, at)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
    tone.connect(gain).connect(audio.destination)
    tone.start(at)
    tone.stop(at + length)
  }
}
