// The score: every sound is synthesised in the browser, and most of it is the mathematics on
// screen made audible. Counting plays the harmonic series (n × 55 Hz), primes pluck, the climb
// through large numbers is a Shepard–Risset glissando that rises forever without getting
// higher, and each Riemann zero rings at a pitch set by its height.

const midi = (m: number) => 440 * 2 ** ((m - 69) / 12)

export type Mood = 'nothing' | 'one' | 'primes' | 'continuum' | 'circle' | 'detail' | 'scale' | 'unknown' | 'return'

interface Setting {
  chord: number[]
  drone: number
  cutoff: number
  breath: number
  pad: number
  arp?: number[]
  shepard?: number
}

// Midi notes. A minor colours the foundations, F and C open up as the numbers do, D minor
// turns inward for the fractal, E suspended never resolves while numbers climb, and the
// return lands on A major.
// The hush sits well under the music: scene levels below are scaled by this.
const BREATH_LEVEL = 1

const MOODS: Record<Mood, Setting> = {
  nothing: { chord: [], drone: 0.05, cutoff: 160, breath: 0.12, pad: 0 },
  one: { chord: [33, 40], drone: 0.12, cutoff: 260, breath: 0.05, pad: 0.04 },
  primes: { chord: [45, 52, 59, 60, 64], drone: 0.1, cutoff: 420, breath: 0.03, pad: 0.07 },
  continuum: { chord: [41, 48, 52, 55, 57, 64], drone: 0.08, cutoff: 600, breath: 0.03, pad: 0.075 },
  circle: { chord: [48, 55, 59, 62, 64, 71], drone: 0.07, cutoff: 800, breath: 0.02, pad: 0.08 },
  detail: { chord: [38, 45, 53, 57, 60, 64], drone: 0.1, cutoff: 360, breath: 0.04, pad: 0.06, arp: [62, 65, 69, 72, 76, 72, 69, 65] },
  scale: { chord: [40, 47, 52, 54, 57], drone: 0.09, cutoff: 900, breath: 0.06, pad: 0.05, shepard: 0.09 },
  unknown: { chord: [45, 52, 60], drone: 0.06, cutoff: 300, breath: 0.04, pad: 0.05 },
  return: { chord: [45, 52, 57, 61, 64, 69], drone: 0.09, cutoff: 520, breath: 0.02, pad: 0.09 },
}

interface Voice {
  gain: GainNode
  stop: (at: number) => void
}

export class Score {
  readonly ctx: AudioContext
  private master: GainNode
  private bus: GainNode
  private wet: GainNode
  private echo: DelayNode
  private droneGain: GainNode
  private droneFilter: BiquadFilterNode
  private breathGain: GainNode
  private pads: Voice[] = []
  private harmonics: Voice[] = []
  private shepardGain: GainNode
  private shepardOsc: { osc: OscillatorNode; g: GainNode }[] = []
  private shepardPhase = 0
  private shepardLevel = 0
  private mood: Mood | null = null
  private arpNext = 0
  private arpStep = 0
  private volume = 0.8
  /** Which harmonics are sounding, so replaying a chapter does not stack them. */
  private held = new Set<number>()

  constructor() {
    const ctx = new AudioContext({ latencyHint: 'playback' })
    this.ctx = ctx
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -18
    comp.ratio.value = 3
    comp.attack.value = 0.02
    comp.release.value = 0.4
    this.master = ctx.createGain()
    this.master.gain.value = 0
    this.master.connect(comp).connect(ctx.destination)

    // A long, dark hall made from decaying noise.
    const verb = ctx.createConvolver()
    verb.buffer = hall(ctx, 7.5)
    this.wet = ctx.createGain()
    this.wet.gain.value = 0.85
    verb.connect(this.wet).connect(this.master)
    this.bus = ctx.createGain()
    this.bus.connect(this.master)
    this.bus.connect(verb)

    // A tape-like echo for plucks and bells.
    this.echo = ctx.createDelay(2)
    this.echo.delayTime.value = 0.42
    const fb = ctx.createGain()
    fb.gain.value = 0.38
    const tone = ctx.createBiquadFilter()
    tone.type = 'lowpass'
    tone.frequency.value = 2400
    this.echo.connect(tone).connect(fb).connect(this.echo)
    tone.connect(verb)

    // The drone: two detuned saws on A, under a slowly breathing lowpass.
    this.droneFilter = ctx.createBiquadFilter()
    this.droneFilter.type = 'lowpass'
    this.droneFilter.frequency.value = 160
    this.droneFilter.Q.value = 0.7
    this.droneGain = ctx.createGain()
    this.droneGain.gain.value = 0
    this.droneFilter.connect(this.droneGain).connect(this.bus)
    for (const [f, d] of [[55, -6], [55, 7], [82.41, 3], [27.5, 0]] as const) {
      const o = ctx.createOscillator()
      o.type = f < 30 ? 'sine' : 'sawtooth'
      o.frequency.value = f
      o.detune.value = d
      const g = ctx.createGain()
      g.gain.value = f < 30 ? 0.9 : 0.35
      o.connect(g).connect(this.droneFilter)
      o.start()
    }
    const lfo = ctx.createOscillator()
    lfo.frequency.value = 0.05
    const depth = ctx.createGain()
    depth.gain.value = 70
    lfo.connect(depth).connect(this.droneFilter.frequency)
    lfo.start()

    // Breath: a low, soft hush, the sound of the empty room. Noise is kept under ~350 Hz by two
    // gentle lowpasses (no bright band, no fast sweep), and only its level drifts, very slowly.
    const noise = ctx.createBufferSource()
    noise.buffer = noiseBuffer(ctx, 8)
    noise.loop = true
    const low1 = ctx.createBiquadFilter()
    low1.type = 'lowpass'
    low1.frequency.value = 340
    low1.Q.value = 0.4
    const low2 = ctx.createBiquadFilter()
    low2.type = 'lowpass'
    low2.frequency.value = 340
    low2.Q.value = 0.4
    const floor = ctx.createBiquadFilter()
    floor.type = 'highpass'
    floor.frequency.value = 50
    const drift = ctx.createGain()
    drift.gain.value = 1
    const driftLfo = ctx.createOscillator()
    driftLfo.frequency.value = 0.03
    const driftDepth = ctx.createGain()
    driftDepth.gain.value = 0.25
    driftLfo.connect(driftDepth).connect(drift.gain)
    driftLfo.start()
    this.breathGain = ctx.createGain()
    this.breathGain.gain.value = 0
    noise.connect(low1).connect(low2).connect(floor).connect(drift).connect(this.breathGain).connect(this.bus)
    noise.start()

    // Shepard–Risset: nine octaves of one tone, each faded by a bell curve over pitch.
    this.shepardGain = ctx.createGain()
    this.shepardGain.gain.value = 0
    this.shepardGain.connect(this.bus)
    for (let k = 0; k < 9; k++) {
      const osc = ctx.createOscillator()
      osc.type = 'sine'
      const g = ctx.createGain()
      g.gain.value = 0
      osc.connect(g).connect(this.shepardGain)
      osc.start()
      this.shepardOsc.push({ osc, g })
    }
  }

  get running() {
    return this.ctx.state === 'running'
  }

  async start() {
    await this.ctx.resume()
    this.setVolume(this.volume)
  }

  setVolume(v: number) {
    this.volume = v
    this.master.gain.setTargetAtTime(v * 0.9, this.ctx.currentTime, 0.8)
  }

  suspend() {
    void this.ctx.suspend()
  }

  resume() {
    void this.ctx.resume()
  }

  close() {
    this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15)
    setTimeout(() => void this.ctx.close(), 600)
  }

  /** Moves the whole texture to a chapter's setting, over several seconds. */
  setMood(m: Mood) {
    if (m === this.mood) return
    this.mood = m
    const s = MOODS[m]
    const now = this.ctx.currentTime
    this.droneGain.gain.setTargetAtTime(s.drone, now, 2.5)
    this.droneFilter.frequency.setTargetAtTime(s.cutoff, now, 3)
    this.breathGain.gain.setTargetAtTime(s.breath * BREATH_LEVEL, now, 4)
    this.shepardLevel = s.shepard ?? 0
    this.shepardGain.gain.setTargetAtTime(this.shepardLevel, now, 3)
    for (const v of this.pads) v.stop(now)
    this.pads = s.chord.map((n, i) => this.padVoice(midi(n), s.pad / Math.sqrt(s.chord.length) * (i === 0 ? 1.4 : 1), (i / Math.max(1, s.chord.length - 1)) * 1.2 - 0.6))
    if (m !== 'one') this.releaseHarmonics()
    this.arpNext = now + 1.5
    this.arpStep = 0
  }

  private padVoice(f: number, level: number, pan: number): Voice {
    const ctx = this.ctx
    const now = ctx.currentTime
    const gain = ctx.createGain()
    gain.gain.value = 0
    gain.gain.setTargetAtTime(level, now, 2.2)
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = Math.min(4000, f * 5)
    const panner = ctx.createStereoPanner()
    panner.pan.value = pan
    gain.connect(filter).connect(panner).connect(this.bus)
    const oscs: OscillatorNode[] = []
    for (const [type, detune, g] of [['triangle', -7, 0.6], ['triangle', 6, 0.6], ['sine', 0, 0.9]] as const) {
      const o = ctx.createOscillator()
      o.type = type
      o.frequency.value = f
      o.detune.value = detune
      const og = ctx.createGain()
      og.gain.value = g
      o.connect(og).connect(gain)
      o.start(now)
      oscs.push(o)
    }
    // Slow vibrato, out of phase between voices.
    const vib = ctx.createOscillator()
    vib.frequency.value = 0.13 + Math.random() * 0.1
    const vd = ctx.createGain()
    vd.gain.value = 4
    vib.connect(vd)
    oscs.forEach((o) => vd.connect(o.detune))
    vib.start(now)
    return {
      gain,
      stop: (at) => {
        gain.gain.cancelScheduledValues(at)
        gain.gain.setTargetAtTime(0, at, 2.8)
        for (const o of [...oscs, vib]) o.stop(at + 14)
      },
    }
  }

  /** The n-th harmonic of A (n × 55 Hz), held until the chapter moves on. */
  harmonic(n: number) {
    const pan = Math.sin(n * 2.4) * 0.6
    this.bell(55 * n * 2, 0.05, pan)
    if (this.held.has(n)) return
    this.held.add(n)
    const ctx = this.ctx
    const now = ctx.currentTime
    const o = ctx.createOscillator()
    o.type = 'sine'
    o.frequency.value = 55 * n
    const gain = ctx.createGain()
    gain.gain.value = 0
    gain.gain.setTargetAtTime(0.11 / Math.sqrt(n), now, 0.9)
    const p = ctx.createStereoPanner()
    p.pan.value = pan
    o.connect(gain).connect(p).connect(this.bus)
    o.start(now)
    this.harmonics.push({
      gain,
      stop: (at) => {
        gain.gain.cancelScheduledValues(at)
        gain.gain.setTargetAtTime(0, at, 2.5)
        o.stop(at + 12)
      },
    })
  }

  releaseHarmonics() {
    const now = this.ctx.currentTime
    for (const h of this.harmonics) h.stop(now)
    this.harmonics = []
    this.held.clear()
  }

  /** A plucked note: a bright attack that darkens as it fades. */
  pluck(f: number, level = 0.12, pan = 0, decay = 1.6, at = 0) {
    const ctx = this.ctx
    const now = Math.max(at, ctx.currentTime + 0.01)
    const o = ctx.createOscillator()
    o.type = 'triangle'
    o.frequency.value = f
    const o2 = ctx.createOscillator()
    o2.type = 'sine'
    o2.frequency.value = f * 2.001
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(f * 8, now)
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, f * 1.2), now + decay)
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0, now)
    gain.gain.linearRampToValueAtTime(level, now + 0.006)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + decay)
    const p = ctx.createStereoPanner()
    p.pan.value = pan
    const g2 = ctx.createGain()
    g2.gain.value = 0.3
    o.connect(filter)
    o2.connect(g2).connect(filter)
    filter.connect(gain).connect(p)
    p.connect(this.bus)
    p.connect(this.echo)
    o.start(now)
    o2.start(now)
    o.stop(now + decay + 0.1)
    o2.stop(now + decay + 0.1)
  }

  /** A bell: inharmonic partials with long, separate decays. */
  bell(f: number, level = 0.08, pan = 0) {
    const ctx = this.ctx
    const now = ctx.currentTime + 0.01
    const p = ctx.createStereoPanner()
    p.pan.value = pan
    p.connect(this.bus)
    p.connect(this.echo)
    for (const [ratio, amp, decay] of [[1, 1, 5], [2.76, 0.4, 2.6], [5.4, 0.18, 1.4], [8.93, 0.08, 0.8]] as const) {
      const o = ctx.createOscillator()
      o.type = 'sine'
      o.frequency.value = f * ratio
      const g = ctx.createGain()
      g.gain.setValueAtTime(0, now)
      g.gain.linearRampToValueAtTime(level * amp, now + 0.004)
      g.gain.exponentialRampToValueAtTime(0.0001, now + decay)
      o.connect(g).connect(p)
      o.start(now)
      o.stop(now + decay + 0.1)
    }
  }

  /** A soft swell of noise and low sine, for arrivals. */
  swell(level = 0.2, length = 5) {
    const ctx = this.ctx
    const now = ctx.currentTime
    const o = ctx.createOscillator()
    o.frequency.setValueAtTime(41.2, now)
    o.frequency.exponentialRampToValueAtTime(55, now + length)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, now)
    g.gain.linearRampToValueAtTime(level, now + length * 0.7)
    g.gain.linearRampToValueAtTime(0, now + length)
    o.connect(g).connect(this.bus)
    o.start(now)
    o.stop(now + length + 0.1)
  }

  /** Per frame: the Shepard climb and the fractal's arpeggio. `climb` is octaves per second. */
  tick(dt: number, climb = 0.06) {
    const ctx = this.ctx
    if (this.shepardLevel > 0) {
      this.shepardPhase = (this.shepardPhase + dt * climb) % 1
      const now = ctx.currentTime
      this.shepardOsc.forEach(({ osc, g }, k) => {
        const oct = k + this.shepardPhase
        osc.frequency.setTargetAtTime(27.5 * 2 ** oct, now, 0.03)
        const x = (oct - 4.5) / 1.5
        g.gain.setTargetAtTime(Math.exp(-x * x) * 0.5, now, 0.05)
      })
    }
    const arp = this.mood ? MOODS[this.mood].arp : undefined
    if (arp) {
      const beat = 0.3
      while (this.arpNext < ctx.currentTime + 0.15) {
        const n = arp[this.arpStep % arp.length] + (Math.floor(this.arpStep / 32) % 2 ? -12 : 0)
        const step = this.arpStep
        this.pluck(midi(n), 0.05 + 0.03 * Math.sin(step * 0.4), Math.sin(step * 0.9) * 0.5, 1.1, this.arpNext)
        this.arpNext = Math.max(this.arpNext + beat, ctx.currentTime)
        this.arpStep++
      }
    }
  }
}

function noiseBuffer(ctx: BaseAudioContext, seconds: number) {
  // Brown-leaning noise (a leaky integral of white): warm and low rather than hissy.
  const n = Math.floor(ctx.sampleRate * seconds)
  const fade = Math.floor(ctx.sampleRate * 0.5)
  const raw = new Float32Array(n + fade)
  let last = 0
  for (let i = 0; i < raw.length; i++) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02
    raw[i] = last * 3.5
  }
  // Fold the extra tail into the head so the loop has no seam.
  for (let i = 0; i < fade; i++) {
    const t = i / fade
    raw[i] = raw[i] * t + raw[n + i] * (1 - t)
  }
  const b = ctx.createBuffer(1, n, ctx.sampleRate)
  b.getChannelData(0).set(raw.subarray(0, n))
  return b
}

function hall(ctx: BaseAudioContext, seconds: number) {
  const n = Math.floor(ctx.sampleRate * seconds)
  const b = ctx.createBuffer(2, n, ctx.sampleRate)
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c)
    let lp = 0
    for (let i = 0; i < n; i++) {
      const t = i / n
      // Darker as it decays: a one-pole lowpass whose cutoff falls with time.
      const k = 0.5 - 0.42 * t
      lp += k * (Math.random() * 2 - 1 - lp)
      d[i] = lp * (1 - t) ** 3.2 * (i < 400 ? i / 400 : 1)
    }
  }
  return b
}

export const PENTATONIC = [57, 60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84].map(midi)
export { midi }
