import type { SoundscapeId } from '../types'

/**
 * Procedural Web Audio synthesizer for Chronor:
 * - Zero external audio files (100% offline-ready)
 * - Generative ambient soundscapes (rain, warm brown noise, subtle focus drone)
 * - Horological brass chimes for task completions, coins, and Carillon d'Or game
 */
class ChronorAudioEngine {
  private ctx: AudioContext | null = null
  private ambientGain: GainNode | null = null
  private ambientNodes: AudioNode[] = []
  private currentSoundscape: SoundscapeId = 'silence'

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return null
    if (!this.ctx) {
      this.ctx = new AudioCtx()
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume()
    }
    return this.ctx
  }

  public stopSoundscape(): void {
    for (const node of this.ambientNodes) {
      try {
        if ('stop' in node && typeof (node as AudioScheduledSourceNode).stop === 'function') {
          ;(node as AudioScheduledSourceNode).stop()
        }
        node.disconnect()
      } catch {
        // ignore already stopped nodes
      }
    }
    this.ambientNodes = []
    if (this.ambientGain) {
      try {
        this.ambientGain.disconnect()
      } catch {
        // ignore
      }
      this.ambientGain = null
    }
    this.currentSoundscape = 'silence'
  }

  public startSoundscape(kind: SoundscapeId, volume = 0.28): void {
    if (kind === 'silence') {
      this.stopSoundscape()
      return
    }
    if (this.currentSoundscape === kind && this.ambientGain) {
      this.setSoundscapeVolume(volume)
      return
    }
    this.stopSoundscape()
    const ctx = this.ensureContext()
    if (!ctx) return

    const masterGain = ctx.createGain()
    masterGain.gain.setValueAtTime(0.001, ctx.currentTime)
    masterGain.gain.exponentialRampToValueAtTime(Math.max(0.01, Math.min(0.6, volume)), ctx.currentTime + 0.6)
    masterGain.connect(ctx.destination)
    this.ambientGain = masterGain
    this.currentSoundscape = kind

    if (kind === 'brown' || kind === 'rain') {
      const bufferSize = ctx.sampleRate * 3
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate)
      const data = buffer.getChannelData(0)
      let lastOut = 0
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1
        if (kind === 'brown') {
          data[i] = (lastOut + 0.025 * white) / 1.025
          lastOut = data[i]
          data[i] *= 2.8
        } else {
          // Pink-ish rain texture
          lastOut = 0.86 * lastOut + 0.14 * white
          data[i] = (lastOut * 0.7 + white * 0.15) * 1.4
        }
      }

      const source = ctx.createBufferSource()
      source.buffer = buffer
      source.loop = true

      const filter = ctx.createBiquadFilter()
      filter.type = kind === 'brown' ? 'lowpass' : 'bandpass'
      filter.frequency.value = kind === 'brown' ? 320 : 1250
      filter.Q.value = kind === 'brown' ? 0.7 : 0.45

      source.connect(filter)
      filter.connect(masterGain)
      source.start()
      this.ambientNodes = [source, filter]
    } else if (kind === 'focus') {
      // Gentle warm 180Hz + 186Hz gentle binaural/harmonic focus hum
      const oscA = ctx.createOscillator()
      const oscB = ctx.createOscillator()
      const subGain = ctx.createGain()
      oscA.type = 'sine'
      oscB.type = 'triangle'
      oscA.frequency.value = 174
      oscB.frequency.value = 180
      subGain.gain.value = 0.18

      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = 420

      oscA.connect(filter)
      oscB.connect(filter)
      filter.connect(subGain)
      subGain.connect(masterGain)
      oscA.start()
      oscB.start()
      this.ambientNodes = [oscA, oscB, filter, subGain]
    }
  }

  public setSoundscapeVolume(volume: number): void {
    if (!this.ambientGain || !this.ctx) return
    const clamped = Math.max(0.005, Math.min(0.6, volume))
    this.ambientGain.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.08)
  }

  public playTone(freq: number, durationSec = 0.22, gainPeak = 0.16, type: OscillatorType = 'sine'): void {
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, now)

    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec)

    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + durationSec + 0.03)
  }

  public playRewardChime(enabled: boolean): void {
    if (!enabled) return
    // Warm brass pentatonic arpeggio (D5 -> F#5 -> A5)
    this.playTone(587.33, 0.18, 0.12, 'triangle')
    setTimeout(() => this.playTone(739.99, 0.22, 0.12, 'triangle'), 75)
    setTimeout(() => this.playTone(880, 0.34, 0.14, 'sine'), 155)
  }

  public playFocusComplete(enabled: boolean): void {
    if (!enabled) return
    // Horological double bell
    this.playTone(523.25, 0.45, 0.16, 'sine')
    setTimeout(() => this.playTone(659.25, 0.5, 0.15, 'sine'), 140)
    setTimeout(() => this.playTone(783.99, 0.7, 0.16, 'triangle'), 280)
  }

  public playChimePad(index: number, enabled: boolean): void {
    if (!enabled) return
    // Warm pentatonic brass chimes
    const notes = [392.0, 440.0, 523.25, 659.25] // G4, A4, C5, E5
    const freq = notes[index % notes.length]
    this.playTone(freq, 0.32, 0.18, 'triangle')
  }

  public playTick(enabled: boolean): void {
    if (!enabled) return
    this.playTone(960, 0.045, 0.06, 'sine')
  }

  public playErrorTone(enabled: boolean): void {
    if (!enabled) return
    this.playTone(210, 0.26, 0.14, 'sawtooth')
  }
}

export const audioEngine = new ChronorAudioEngine()
