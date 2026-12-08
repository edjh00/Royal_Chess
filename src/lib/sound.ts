let context: AudioContext | undefined
export function unlockAudio() {
  try { context ??= new AudioContext(); void context.resume().catch(() => {}) } catch { /* Audio is optional. */ }
}
export function playSound(kind: 'move' | 'capture' | 'check' | 'end', volume: number) {
  if (!context || context.state !== 'running' || volume <= 0) return
  const notes = { move: [330], capture: [220, 165], check: [440, 554], end: [330, 440, 660] }[kind]
  notes.forEach((frequency, i) => {
    const oscillator = context!.createOscillator()
    const gain = context!.createGain()
    const start = context!.currentTime + i * .1
    oscillator.type = 'sine'; oscillator.frequency.value = frequency
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(Math.min(1, volume) * .12, start + .012)
    gain.gain.exponentialRampToValueAtTime(.001, start + .18)
    oscillator.connect(gain); gain.connect(context!.destination)
    oscillator.start(start); oscillator.stop(start + .2)
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect() }
  })
}
